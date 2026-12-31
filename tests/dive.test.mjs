import test from 'node:test';
import assert from 'node:assert/strict';
import {DiveCatch} from '../src/crescent/DiveCatch.js';
import {Island,ISLAND_KEY} from '../src/crescent/Island.js';

function setup(raw={},random=.2){
  let saved=JSON.stringify({version:1,trips:3,wood:9,fishery:{log:[null,null,null,null,null]},...raw});
  const store={getItem:k=>k===ISLAND_KEY?saved:null,setItem:(k,v)=>{if(k===ISLAND_KEY)saved=v;}};
  const island=new Island(store,()=>random);
  island.yard.clock=()=>Date.now();
  return {island,load:()=>new Island(store,()=>random)};
}

test('a successful underwater catch adds one fish and survives reload',()=>{
  const {island,load}=setup();
  const dive=new DiveCatch(island,()=>.2),r=dive.start('shallows');
  const school={index:r.site.school,cx:0,cz:0,depth:3};
  const fish={id:1,school,visible:true,x:0,y:-3,z:4,size:1};
  const view={x:0,y:-3,z:0,yaw:0,pitch:0,underwater:true,depth:4};
  assert.equal(dive.press(fish,view),'lock');dive.update(.8,view);assert.equal(dive.press(fish,view),'landed');
  assert.equal(dive.press({...fish,visible:true},view),undefined);
  assert.equal(island.data.fishery.log[0].stock,1);assert.equal(island.data.dive.catches[0],1);
  assert.equal(load().data.fishery.log[0].stock,1);assert.equal(load().data.dive.catches[0],1);
});

test('shallow water and oxygen exhaustion block capture without inventing stock',()=>{
  const {island}=setup();
  const dive=new DiveCatch(island),r=dive.start('reef');
  const school={index:r.site.school,cx:0,cz:0,depth:3};
  const fish={id:2,school,visible:true,x:0,y:-3,z:4,size:1};
  assert.equal(dive.press(fish,{x:0,y:-3,z:0,yaw:0,pitch:0,underwater:true,depth:1}),undefined);
  r.oxygen=.1;assert.equal(dive.update(1,{x:0,y:-3,z:0,yaw:0,pitch:0,underwater:true,depth:4}),'oxygen');
  assert.equal(island.data.fishery.log[2].stock,0);
});

test('moving away during the lock lets the fish escape and cannot double settle',()=>{
  const {island}=setup();
  const dive=new DiveCatch(island),r=dive.start('shallows');
  const school={index:r.site.school,cx:0,cz:0,depth:3};
  const fish={id:3,school,visible:true,x:0,y:-3,z:4,size:1};
  const good={x:0,y:-3,z:0,yaw:0,pitch:0,underwater:true,depth:4};
  assert.equal(dive.press(fish,good),'lock');
  assert.equal(dive.update(.2,{...good,x:20}),'escape');
  assert.equal(dive.press(fish,good),'lock');
  assert.equal(dive.update(2,good),'escape');
  assert.equal(island.data.fishery.log[0].stock,0);
});

test('corrupt dive saves are reduced to bounded counters',()=>{
  const {island}=setup({dive:{dives:-5,escapes:'bad',catches:[99,99,99],deepest:999}});
  assert.equal(island.data.dive.dives,0);assert.equal(island.data.dive.escapes,0);
  assert.deepEqual(island.data.dive.catches,Array(9).fill(0));
  assert.equal(island.data.fishery.log.reduce((n,f)=>n+f.stock,0),0);
});

const view={x:0,y:-3,z:0,yaw:0,pitch:0,underwater:true,depth:3};
const target=(id,z=4)=>({id,school:{index:6},visible:true,x:0,y:-3,z,size:1});
function land(dive,id){
  const f=target(id);
  assert.equal(dive.press(f,view),'lock');dive.update(.9,view);
  assert.equal(dive.press(f,view),'landed');
}
test('a wider net trades oxygen for range and time; shared gear and free swaps survive reload',()=>{
  const {island,load}=setup({fishery:{coins:14},launch:{owned:['tank','fins']}});
  const dive=new DiveCatch(island),f=target(1,8);
  const run=dive.start('shallows');
  assert.equal(run.swimScale,1.35);assert.equal(run.oxygen,150);
  assert.equal(dive.press(f,view),undefined);assert.equal(dive.switchNet(),false);
  dive.leave();assert.ok(dive.switchNet());assert.equal(island.data.fishery.coins,0);
  const next=new DiveCatch(load()),wide=next.start('shallows');
  assert.equal(next.press(f,view),'lock');assert.equal(wide.oxygen,142);
  next.update(2,view);assert.equal(next.press(f,view),'landed');
  next.leave();assert.ok(next.switchNet());assert.equal(next.island.data.fishery.coins,0);
  assert.equal(load().data.dive.useWide,false);
  assert.equal(new DiveCatch(setup().island).switchNet(),false);
});
test('surfacing and escapes break a streak; medals pay once and improve the matching grill only',()=>{
  const {island,load}=setup({home:{level:1},yard:{stock:[2,0,0]}});
  const dive=new DiveCatch(island),r=dive.start('shallows');
  land(dive,0);land(dive,1);assert.equal(dive.update(1,{...view,underwater:false}),'surface');
  land(dive,2);assert.equal(r.chain,1);assert.equal(r.paid,0);
  dive.press(target(3),view);assert.equal(dive.update(2,view),'escape');
  assert.equal(r.chain,0);assert.equal(r.peak,2);
  for(let i=3;i<6;i++)land(dive,i);
  assert.equal(r.paid,8);assert.equal(island.restaurant.serveGrill(0,false),12);
  land(dive,6);land(dive,7);assert.equal(r.paid,20);
  const saved=load(),repeat=new DiveCatch(saved);
  assert.equal(saved.restaurant.serveGrill(0,true),17);
  assert.equal(saved.restaurant.grillPrice(1),12);
  repeat.start('shallows');for(let i=0;i<5;i++)land(repeat,i);
  assert.equal(repeat.run.paid,0);assert.equal(load().data.fishery.coins,49);
  assert.deepEqual(load().data.dive.best,[5,0,0,0,0,0,0,0,0]);
});

const deep={...view,depth:8};
const animal=(school,id=0,z=3)=>({...target(id,z),school:{index:school}});
test('one scoop banks up to three nearby shrimp, charging once and preserving medals',()=>{
  const {island,load}=setup({dive:{wide:true,useWide:true}});
  const dive=new DiveCatch(island),run=dive.start('coral');
  run.members=[animal(16),animal(16,1),animal(16,2),animal(16,3),animal(16,4,8),animal(17,5)];
  assert.equal(dive.press(run.members[0],deep),'landed');
  assert.equal(run.oxygen,94);assert.equal(run.haul,3);assert.equal(run.paid,8);
  assert.equal(dive.press(run.members[0],deep),undefined);
  assert.equal(dive.press(run.members[3],deep),'landed');
  assert.equal(run.haul,1);assert.equal(load().data.fishery.log[5].stock,4);
  assert.equal(load().data.fishery.coins,8);
});
test('a crab stays in the cage when looking away, but is released by leaving or timing out',()=>{
  const {island}=setup(),dive=new DiveCatch(island),crab=animal(17);
  dive.start('rockpool');dive.press(crab,deep);
  const away={...deep,yaw:Math.PI};
  dive.update(2,away);assert.equal(dive.press(crab,deep),undefined);
  dive.update(.5,away);assert.equal(dive.press(crab,away),undefined);
  assert.ok(crab.trapped);dive.leave();assert.ok(!crab.trapped);
  dive.start('rockpool');dive.press(crab,deep);assert.equal(dive.update(15,deep),'escape');
  assert.equal(island.data.fishery.log[6].stock,0);
  dive.press(crab,deep);dive.update(2.5,away);assert.equal(dive.press(crab,deep),'landed');
  assert.equal(island.data.fishery.log[6].stock,1);
});
test('three pulls must complete before timeout; hand gathering tolerates swell but not swimming away',()=>{
  const {island}=setup(),dive=new DiveCatch(island),octopus=animal(18),urchin=animal(19);
  dive.start('ink');dive.press(octopus,deep);
  assert.equal(dive.press(octopus,deep),'pull');assert.equal(dive.update(3.1,deep),'escape');
  assert.equal(island.data.fishery.log[7].stock,0);
  dive.press(octopus,deep);
  for(const expected of ['pull','pull','landed'])assert.equal(dive.press(octopus,deep),expected);
  dive.leave();dive.start('urchin');dive.press(urchin,deep);
  assert.equal(dive.update(.9,{...deep,z:-2}),'escape');assert.equal(island.data.fishery.log[8].stock,0);
  dive.press(urchin,deep);assert.equal(dive.update(1.3,{...deep,z:-.8}),'landed');
  assert.equal(island.data.fishery.log[8].stock,1);
});
