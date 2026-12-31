import test from 'node:test';
import assert from 'node:assert/strict';
import {Fishery} from '../src/crescent/Fishing.js';
import {Island} from '../src/crescent/Island.js';

function store(raw={version:1,trips:1,wood:3}){
  let saved=JSON.stringify(raw);
  return {getItem:()=>saved,setItem:(_,value)=>{saved=value;}};
}
function hook(b,spot=0,delay=.1){
  const s=b.cast(spot);
  assert.equal(b.update(s,5),'bite');
  b.update(s,delay);
  assert.equal(b.strike(s),'hook');
  return s;
}
function land(b,spot=0){
  const s=hook(b,spot);
  for(let i=0;i<300&&s.phase==='reel';i++){
    if(s.tension<45)b.strike(s);
    b.update(s,.05);
  }
  assert.equal(s.reason,'landed');return s;
}
test('early strike, missed bite, snapped line and slack do not grant catches',()=>{
  const b=new Fishery(new Island(store()),()=>.5);
  assert.equal(b.strike(b.cast(0)),'early');
  const late=b.cast(0);b.update(late,5);assert.equal(b.update(late,2),'late');
  const snap=hook(b);b.strike(snap);b.strike(snap);assert.equal(b.strike(snap),'snap');
  const slack=hook(b);
  for(let i=0;i<50;i++)b.update(slack,.1);
  assert.equal(slack.reason,'escape');
  assert.ok(b.data.log.every(r=>!r.total));assert.deepEqual(b.data.dry,[0,0]);
});
test('independent pity at both locations survives reload and resets on landing, not hooking',()=>{
  const storage=store(),b=new Fishery(new Island(storage),()=>.5);
  for(let i=0;i<3;i++)land(b);
  const c=new Fishery(new Island(storage),()=>.9);
  assert.equal(hook(c).fish,3);
  assert.deepEqual(c.data.dry,[3,0]);
  assert.equal(land(c,1).fish,1);
  const rare=land(c);
  assert.equal(rare.fish,3);assert.deepEqual(c.data.dry,[0,1]);
  c.update(rare,.1);c.strike(rare);
  assert.equal(c.data.log[3].stock,1);
});
test('bait preference, quick hook and equipment affect actual play',()=>{
  const b=new Fishery(new Island(store()),()=>.32);
  assert.equal(hook(b).fish,0);b.bait(1);assert.equal(hook(b).fish,1);
  b.data.coins=43;
  const old=b.cast(1);
  assert.ok(b.buy('bait'));assert.ok(b.buy('reel'));
  const fresh=b.cast(1);
  assert.ok(fresh.low<old.low&&fresh.high>old.high&&fresh.window>old.window);
  assert.equal(hook(b,1).fish,4);assert.equal(hook(b,1,.8).fish,1);
});
test('sales and camp upgrades are single-spend, reload keeps the ledger and personal best',()=>{
  const storage=store(),b=new Fishery(new Island(storage),()=>.5);
  const fish=land(b);
  assert.equal(b.sell(1,true),0);
  assert.equal(b.sell(0,true),12);assert.equal(b.sell(0),0);
  assert.equal(b.buy('stand'),false);
  b.bait(1);land(b);assert.equal(b.sell(1,true),15);
  assert.equal(b.buy('stand'),true);assert.equal(b.buy('stand'),false);
  const next=new Fishery(new Island(storage),()=>.5);
  assert.equal(next.island.data.wood,2);assert.equal(next.data.coins,9);
  assert.equal(next.data.log[0].best,fish.length);assert.equal(next.data.log[0].stock,0);
  assert.equal(next.price(0),8);assert.equal(next.order.i,2);
  assert.equal(next.data.bait,1);
});
test('old, broken and newer camp saves do not unlock unearned fish or overwrite newer data',()=>{
  const old=new Fishery(new Island(store({version:1})));
  assert.equal(old.cast(1),null);assert.equal(old.cast(-1),null);
  assert.equal(old.data.coins,0);assert.equal(old.sell(0),0);
  const broken=new Fishery(new Island(store({version:1,fishery:{log:[{stock:90,total:10,best:-1}],coins:-2}})));
  assert.equal(broken.sell(0),0);assert.equal(broken.data.coins,0);
  const future=store({version:2});
  const b=new Fishery(new Island(future),()=>.5);
  land(b);assert.equal(future.getItem(),'{"version":2}');assert.ok(b.island.warning);
});
