import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMP,ISLAND_KEY,Island,SITES,islandHeight} from '../src/crescent/Island.js';
import {COURSE} from '../src/crescent/Race.js';
import {Player} from '../src/crescent/Player.js';

function storage(raw){
  const db=new Map([[ISLAND_KEY,JSON.stringify(raw)]]);
  return {getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
}
test('all approaches transition from water to walkable sand; the race stays offshore',()=>{
  const b=new Island(storage());b.depart();
  for(const route of [0,1,2]){
    b.data.trip.route=route;
    const pos={},player=new Player(pos,islandHeight);
    player.reset(b.point(88),true);
    for(let f=0;f<1200&&player.mode==='surf';f++)player.update(1/60,{forward:1},{height:0});
    assert.equal(player.mode,'walk');
    for(let f=0;f<240&&islandHeight(pos.x,pos.z)<.4;f++)player.update(1/60,{forward:1},{height:0});
    assert.ok(islandHeight(pos.x,pos.z)>.2);
  }
  for(const p of [...SITES,CAMP])assert.ok(islandHeight(p.x,p.z)>1);
  for(const p of COURSE)assert.ok(islandHeight(p.x,p.z)<-10);
});
test('reload retains the event and island clue; digging once banks exactly one reward',()=>{
  const store=storage(),b=new Island(store,()=>0);b.depart();
  const r={rings:0},at=n=>b.point(n);
  assert.equal(b.advance(r,.1,at(70),at(57),'swim'),undefined);
  assert.equal(b.advance(r,.1,at(70),at(57),'surf'),'ring');
  assert.equal(b.advance(r,.1,at(50),at(37),'surf'),'bonus');
  const resume=new Island(store);resume.depart();
  assert.deepEqual(resume.data.trip,b.data.trip);
  assert.equal(resume.dig(resume.site,'walk'),null);
  assert.ok(resume.arrive(CAMP,'walk'));
  const shore=new Island(store);
  assert.equal(shore.dig(CAMP,'walk'),null);
  assert.equal(shore.dig(shore.site,'swim'),null);
  const p=shore.site;
  assert.deepEqual(shore.dig(p,'walk'),{wood:3,gem:0,firstLights:false});
  assert.equal(shore.dig(p,'walk'),null);
  assert.equal(shore.build('tent'),true);
  assert.equal(shore.build('tent'),false);
  assert.equal(shore.build('mast'),false);
  assert.equal(new Island(store).data.wood,1);
});
test('drifting resets the buoy timer and salvage requires actual depth',()=>{
  const b=new Island(storage(),()=>.99);b.depart();
  const r={drift:0},p=b.point(52);
  const drift=(dt,speed)=>b.advance(r,dt,p,p,'swim',speed,false);
  drift(2,.1);drift(.1,1);
  assert.equal(r.drift,0);assert.equal(drift(2,.1),undefined);assert.equal(drift(1,.1),'bonus');
  assert.equal(drift(3,.1),undefined);
  b.arrive(CAMP,'walk');b.dig(b.site,'walk');b.depart();
  const crate=b.point(52);
  assert.ok(!b.canDive(crate,'swim',0,false));
  assert.ok(!b.canDive(crate,'swim',-8,true));
  assert.ok(b.canDive(crate,'swim',-3,true));
});
test('optional events, no consecutive repeats and bad-luck protection survive reloads',()=>{
  const store=storage();let last=null;
  for(let i=1;i<=9;i++){
    const b=new Island(store,()=>.99);b.depart();
    if(last)for(const field of ['site','event','route'])assert.notEqual(b.data.trip[field],last[field]);
    last=b.data.trip;
    b.arrive(CAMP,'walk');assert.equal(b.reward(),undefined);
    assert.equal(b.dig(b.site,'walk').wood,2);
    assert.equal(b.data.gems.length,Math.floor(i/3));
  }
  const d=new Island(store).data;
  assert.equal(new Set(d.gems).size,3);
});
test('only opening a chest advances the streak, skipping resets it without losing the lights',()=>{
  const store=storage();
  for(let i=1;i<=4;i++){
    const b=new Island(store);b.depart();
    if(i<4)b.reward();
    assert.equal(b.data.streak,i-1);
    b.arrive(CAMP,'walk');
    assert.equal(b.dig(b.site,'walk').firstLights,i===3);
  }
  const d=new Island(store).data;
  assert.equal(d.streak,0);assert.equal(d.best,3);
});
test('untrusted building lists are bounded, future saves read-only and full storage playable',()=>{
  const b=new Island(storage({version:1,trips:0,gems:[1],built:['tent'],trip:{event:99},wood:10}));
  assert.deepEqual(b.data.gems,[]);assert.equal(b.data.wood,0);assert.equal(b.data.trip,null);
  const future=storage({version:2});new Island(future).depart();
  assert.equal(future.getItem(ISLAND_KEY),'{"version":2}');
  const full=new Island({getItem:()=>null,setItem(){throw Error('quota');}});
  full.depart();full.arrive(CAMP,'walk');full.dig(full.site,'walk');
  assert.ok(full.warning);assert.equal(full.data.wood,2);
});
