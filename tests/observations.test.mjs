import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Observations, evaluatePhoto, isOccluded, STATION, SAVE_KEY, MAX_PHOTOS } from '../src/crescent/Observations.js';

const store = () => {
  const values = new Map();
  return { getItem: k => values.get(k) || null, setItem: (k, v) => values.set(k, v) };
};
const view = { x: 0, y: -3, z: 0, yaw: 0, pitch: 0, fov: 58, aspect: 16 / 9, underwater: true };
const fish = (overrides = {}) => ({ x: 0, y: -3, z: 7, species: 2, size: 1, visible: true,
  school: { alert: 0, vortex: 0 }, ...overrides });
const photo = (species, vortex = false) => ({ species, vortex, score: 80, count: 5 });
const image = 'data:image/jpeg;base64,TEST';

test('photography uses visible subjects in front of the underwater camera', () => {
  const result = evaluatePhoto([fish()], view);
  assert.equal(result.species, 2); assert.ok(result.score >= 70);
  for (const f of [fish({z: -5}), fish({x: 20}), fish({visible: false}), fish({z: 30})])
    assert.equal(evaluatePhoto([f], view).score, 0);
  assert.equal(evaluatePhoto([fish()], {...view, underwater: false}).score, 0);
});
test('framing works when looking sideways or pitching, not only at world north', () => {
  assert.equal(evaluatePhoto([fish({x: 7, z: 0})], {...view, yaw: Math.PI / 2}).species, 2);
  assert.equal(evaluatePhoto([fish({y: -8, z: 5})], {...view, pitch: -Math.PI / 4}).species, 2);
  assert.equal(evaluatePhoto([fish({x: 3, z: 7})], view).species, 2);
});
test('terrain, small solid obstacles and the pier deck occlude photographs', () => {
  const target = fish({z: 10});
  assert.equal(evaluatePhoto([target], view, {heightAt: (x, z) => z > 4 && z < 6 ? 0 : -10}).score, 0);
  assert.equal(evaluatePhoto([target], view, {colliders: [{x: 0, z: 5, radius: .12, top: 3}]}).score, 0);
  assert.equal(isOccluded({x:96,y:3,z:0}, {x:96,y:-3,z:4}, {pier:true}), true);
  assert.equal(isOccluded({x:96,y:-2,z:0}, {x:96,y:-3,z:4}, {pier:true}), false);
  assert.ok(evaluatePhoto([target], view, {heightAt:()=>-10}).score > 0);
});
test('quiet subjects score better and an actual vortex is tagged', () => {
  const calm = evaluatePhoto([fish()], view);
  const alarmed = evaluatePhoto([fish({school:{alert:1,vortex:0}})], view);
  assert.ok(calm.score > alarmed.score);
  const vortex = fish({species:0,school:{alert:0,vortex:1}});
  assert.equal(evaluatePhoto([vortex],view).vortex, true);
  assert.equal(evaluatePhoto([fish({species:0})],view).vortex, false);
});
test('fish outside the actual cropped photo frame cannot score', () => {
  const cropped={...view,crop:{left:-.25,right:.25,bottom:-.5,top:.5}};
  assert.equal(evaluatePhoto([fish({x:3,z:7})],cropped).score,0);
  assert.ok(evaluatePhoto([fish()],cropped).score>0);
});
test('station requires walking nearby and mission requires all three records plus return', () => {
  const o = new Observations(store());
  assert.equal(o.interact({x:0,z:0},'walk'),null);
  assert.equal(o.interact(STATION,'swim'),null);
  assert.equal(o.record(photo(2),image),null);
  assert.equal(o.interact(STATION,'walk'),'started');
  assert.equal(o.stage,'bream');
  o.record({...photo(2),score:49});assert.equal(o.stage,'bream');
  o.record(photo(2));assert.equal(o.stage,'mackerel');
  o.record(photo(1));assert.equal(o.stage,'vortex');
  o.record(photo(0));assert.equal(o.stage,'vortex');
  o.record(photo(0,true));assert.equal(o.stage,'return');
  assert.equal(o.data.completed,false);
  assert.equal(o.interact(STATION,'walk'),'completed');
  assert.equal(o.stage,'complete');assert.equal(o.data.skin,'silver');
});
test('best records never regress, album is bounded, progress survives reload', () => {
  const storage=store(),o=new Observations(storage);o.interact(STATION,'walk');
  for(let i=0;i<20;i++)o.record(photo(2),image,1000+i);
  o.record({...photo(2),score:52},'',3000);
  assert.equal(o.data.best.bream.score,80);assert.equal(o.data.photos.length,MAX_PHOTOS);
  assert.equal(new Set(o.data.photos.map(p=>p.id)).size,MAX_PHOTOS);
  o.setPreference('comfort',false);
  const restored=new Observations(storage);
  assert.equal(restored.stage,'mackerel');assert.equal(restored.data.photos.length,12);
  assert.equal(restored.data.comfort,false);
  restored.removePhoto(restored.data.photos[0].id);assert.equal(restored.data.photos.length,11);
  assert.equal(restored.data.best.bream.score,80);
});
test('rewards cannot be equipped before completion and malformed data cannot unlock them', () => {
  const storage=store(),o=new Observations(storage);
  assert.equal(o.setSkin('silver'),false);assert.equal(o.setSkin('unknown'),false);
  storage.setItem(SAVE_KEY,JSON.stringify({version:1,started:true,completed:true,skin:'silver',
    best:{bream:{score:Infinity},mackerel:{score:200}},photos:[{image:'javascript:alert(1)'}]}));
  const restored=new Observations(storage);
  assert.equal(restored.data.completed,false);assert.equal(restored.data.skin,'coral');
  assert.equal(restored.data.photos.length,0);
});
test('storage failures and corrupt JSON do not block play; quota fallback saves task metadata', () => {
  const bad=new Observations({getItem:()=>'{bad',setItem:()=>{throw Error('denied')}});
  assert.equal(bad.interact(STATION,'walk'),'started');assert.equal(bad.storageWarning,true);
  const storage=store(),originalSet=storage.setItem;
  storage.setItem=(k,v)=>{if(JSON.parse(v).photos.length)throw Error('quota');originalSet(k,v);};
  const o=new Observations(storage);o.interact(STATION,'walk');o.record(photo(2),image);
  assert.equal(o.storageWarning,true);
  const restored=new Observations(storage);
  assert.equal(restored.stage,'mackerel');assert.equal(restored.data.photos.length,0);
});
test('a corrupt primary restores mission backup and a newer schema is never overwritten', () => {
  const storage=store(),o=new Observations(storage);o.interact(STATION,'walk');o.record(photo(2),image);
  storage.setItem(SAVE_KEY,'{broken');
  const recovered=new Observations(storage);
  assert.equal(recovered.stage,'mackerel');assert.equal(recovered.storageWarning,true);
  assert.equal(recovered.data.photos.length,0);
  const future=JSON.stringify({version:99,precious:'future-data'});
  storage.setItem(SAVE_KEY,future);
  const newer=new Observations(storage);
  assert.equal(newer.newerSave,true);newer.interact(STATION,'walk');
  assert.equal(storage.getItem(SAVE_KEY),future);
});
