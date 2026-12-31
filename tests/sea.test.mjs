import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from '../src/engine/index.js';
import {SeaCycle,SEAS} from '../src/crescent/SeaCycle.js';
import {Tricks} from '../src/crescent/Tricks.js';
import {Visitors} from '../src/crescent/Visitors.js';
import {Observations,evaluatePhoto} from '../src/crescent/Observations.js';
import {Race,START,COURSE} from '../src/crescent/Race.js';

test('Sea cycle pauses, eases through four states and preserves unrelated settings',()=>{
  const cycle=new SeaCycle(),s={...SEAS[0],quality:.55};
  cycle.update(59,s);cycle.update(0,s);
  assert.equal(s.wind,7);
  cycle.update(11,s);
  assert.equal(s.wind,8);assert.equal(cycle.blend,.5);
  cycle.advance(s);cycle.update(0,s);
  assert.equal(cycle.age,70);
  cycle.update(10,s);
  assert.equal(s.weather,2);
  for(const weather of [3,1,0]){
    cycle.advance(s);cycle.update(20,s);
    assert.equal(s.weather,weather);
  }
  assert.equal(s.wind,7);assert.equal(s.quality,.55);
});
const surfer=()=>({speed:8,mode:'surf',boardEquipped:true,flow:0,depth:6,vx:0,vz:8});
test('A shallow or slow launch is ignored, a held jump never repeats',()=>{
  const t=new Tricks(),p=surfer();
  t.update(.05,{...p,depth:1},0,true);
  assert.equal(t.airborne,false);
  t.update(.05,p,0,false);t.update(.05,{...p,speed:4.9},0,true);
  assert.equal(t.airborne,false);
  t.update(.05,p,0,false);
  for(let i=0;i<70;i++)t.update(.05,p,0,true);
  assert.equal(t.score,80);assert.equal(t.count,1);
});
test('Half turns preserve stance; an off-axis landing breaks the chain and sheds speed',()=>{
  const t=new Tricks(),p=surfer();
  for(let i=0;i<40;i++)t.update(.05,p,i<9?1:0,i===0);
  assert.equal(t.score,180);assert.equal(t.stance,180);
  for(let i=0;i<20;i++)t.update(.05,p,i<4?-1:0,i===0);
  assert.equal(t.combo,0);assert.equal(t.score,180);
  assert.ok(p.speed<5);assert.equal(p.vz,p.speed);
});
test('Carves alternate, cap at 4x and expire; dismount cancels flight',()=>{
  const t=new Tricks(),p=surfer();
  const carve=turn=>{for(let i=0;i<10;i++)t.update(.1,p,turn,false);};
  carve(1);carve(1);assert.equal(t.count,1);
  for(const turn of [-1,1,-1,1])carve(turn);
  assert.equal(t.score,65*(1+2+3+4+4));
  t.update(5.1,p,0,false);assert.equal(t.combo,0);
  t.update(.1,p,1,true);assert.ok(t.lift>0);
  t.update(.1,{...p,mode:'swim',boardEquipped:false},0,false);
  assert.equal(t.lift,0);assert.equal(t.count,5);
});
test('Freestyle ignores gates, pauses and ends exactly once without replacing classic time',()=>{
  const r=new Race(56);
  r.start({route:'freestyle'});
  r.update(45,START,COURSE[0],9);
  assert.equal(r.score,0);assert.equal(r.index,0);
  r.pause();r.update(50,START,START,0);
  assert.equal(r.elapsed,45);
  r.resume();assert.equal(r.update(45.1,START,START,0,false),'finished');
  assert.equal(r.update(.1,START,START,0),null);
  assert.equal(r.elapsed,90);assert.equal(r.best,56);assert.equal(r.record,false);
});
test('Visitors migrate, stay near a diver, respond to tracking and avoid shallow water',()=>{
  let bottom=-12;
  const visitors=new Visitors(new Group(),{allocate:()=>0,setPoint(){}},()=>bottom);
  const far={x:0,z:0,speed:0,mode:'swim'},[turtle,manta]=visitors.animals;
  visitors.update(.1,69,far);
  assert.ok(turtle.visible&&!manta.visible);
  visitors.update(.1,71,{...far,x:turtle.x,z:turtle.z});
  assert.ok(turtle.visible);
  visitors.update(.1,72,far);
  assert.ok(!turtle.visible);
  visitors.update(.1,73,far,manta.species);
  assert.ok(manta.visible);
  const view={x:manta.x,y:manta.y,z:manta.z-7,yaw:0,pitch:0,fov:76,aspect:1,underwater:true};
  assert.ok(evaluatePhoto(visitors.animals,view).score>=50);
  assert.equal(evaluatePhoto(visitors.animals,{...view,underwater:false}).species,null);
  bottom=-1;
  visitors.update(.1,74,far,manta.species);
  assert.equal(evaluatePhoto(visitors.animals,view).species,null);
});
test('Visitor and trick rewards persist separately from the three required observations',()=>{
  const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
  const o=new Observations(storage);
  o.interact({x:88,z:-34},'walk');
  o.record({species:3,score:68,count:1});o.record({species:4,score:49,count:1});
  assert.equal(o.setSkin('lagoon'),false);
  o.record({species:4,score:50,count:1});
  assert.ok(o.setSkin('lagoon'));assert.equal(new Observations(storage).data.skin,'lagoon');
  assert.equal(o.setSkin('spin'),false);o.data.freestyle=1000;
  assert.ok(o.setSkin('spin'));o.setPreference('dynamic',false);
  const restored=new Observations(storage);
  assert.equal(restored.data.skin,'spin');assert.equal(restored.data.dynamic,false);
  assert.equal(restored.stage,'bream');assert.equal(restored.setSkin('silver'),false);
});
