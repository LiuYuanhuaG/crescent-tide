import test from 'node:test';
import assert from 'node:assert/strict';
import {Island,ISLAND_KEY,CAMP} from '../src/crescent/Island.js';
import {Home} from '../src/crescent/Home.js';
import {Fishery} from '../src/crescent/Fishing.js';

function setup(raw={}){
  let now=new Date(2026,11,31,23,58).getTime();
  const saves=new Map([[ISLAND_KEY,JSON.stringify({version:1,trips:3,wood:9,fishery:{coins:36},...raw})]]);
  const storage={getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)};
  const load=()=>{
    const island=new Island(storage,()=>.2),garden=island.yard;
    garden.clock=()=>now;garden.random=()=>.51;
    return garden;
  };
  const yard=load(),home=new Home(yard.island,()=>now);
  return {yard,home,load,advance:seconds=>{now+=seconds*1000;}};
}

test('only built rooms unlock plots, with one watering and a persistent harvest boundary',()=>{
  const {yard,home,load,advance}=setup();
  assert.equal(yard.plant(0,0),false);assert.equal(yard.pet(),false);
  home.build();assert.equal(yard.plant(1,0),false);assert.equal(yard.plant(0,-1),false);
  assert.ok(yard.plant(0,0));assert.equal(yard.plant(0,1),false);
  advance(20);assert.ok(yard.water(0));advance(19);
  const resumed=load();assert.equal(resumed.water(0),false);assert.equal(resumed.pick(0),false);
  advance(1);assert.ok(resumed.pick(0));assert.equal(load().pick(0),false);
  assert.deepEqual(load().data.stock,[2,0,0]);
});

test('a long absence ripens rather than spoils crops, and a crate spends only complete sets',()=>{
  const {yard,home,load,advance}=setup();
  for(let i=0;i<3;i++){assert.ok(home.build());assert.ok(yard.plant(i,i));}
  advance(7*86400);
  const y=load();y.pick(0);y.pick(1);assert.equal(y.pack(),false);y.pick(2);
  assert.ok(y.pack()&&y.pack());assert.equal(y.pack(),false);
  assert.deepEqual(load().data.stock,[0,1,3]);assert.equal(load().wallet.coins,10);
});

test('petting and feeding limits reset at midnight, while bond speeds watering and increases yield',()=>{
  const {yard,advance,load}=setup({home:{level:1},yard:{stock:[0,0,10]}});
  assert.ok(yard.pet());assert.equal(yard.pet(),false);
  for(let i=0;i<3;i++)assert.ok(yard.pet(2));
  assert.equal(yard.pet(2),false);assert.equal(yard.data.bond,10);
  yard.plant(0,0);yard.water(0);advance(19);assert.equal(yard.pick(0),false);
  advance(1);assert.ok(yard.pick(0));advance(100);
  const next=load();assert.ok(next.pet());
  assert.ok(next.pet(2)&&next.pet(2)&&next.pet(2));assert.equal(next.data.bond,18);
  next.plant(0,0);advance(60);assert.ok(next.pick(0));assert.equal(load().data.stock[0],5);
  assert.equal(next.pet(2),false);assert.equal(load().data.stock[2],4);
});

test('guest preference and stamps survive reload; neither stale clicks nor clock rollback repeat payouts',()=>{
  const {yard,advance,load}=setup({home:{level:1},yard:{stock:[4,2,3]}});
  yard.sync();const {day,guest}=yard.data.today;
  assert.equal(guest,1);assert.equal(load().data.today.guest,guest);
  assert.equal(yard.serve(day,2),false);assert.ok(yard.serve(day,0));
  assert.equal(yard.wallet.coins,41);assert.equal(load().serve(day,1),false);
  advance(121);assert.equal(yard.serve(day,0),false);
  const today=yard.data.today;assert.equal(today.guest,2);assert.ok(yard.serve(today.day,2));
  advance(-180);assert.equal(yard.sync(),false);assert.equal(yard.serve(day,1),false);
  assert.deepEqual(load().data.stamps,[false,true,true]);assert.equal(load().wallet.coins,51);
});

test('only landed fish and opened chests qualify, and payouts persist with the shared wallet',()=>{
  const {yard,home,load,advance}=setup();home.build();
  const b=yard.island,f=new Fishery(b,()=>.5);
  const early=f.cast(0);f.strike(early);b.depart();b.arrive(CAMP,'walk');
  yard.sync();const day=yard.data.today.day;
  assert.equal(yard.claim(day,'fish'),false);assert.equal(yard.claim(day,'trip'),false);
  b.dig(b.site,'walk');const s=f.cast(0);f.update(s,5);f.strike(s);
  for(let i=0;i<300&&s.phase==='reel';i++){
    if(s.tension<45)f.strike(s);
    f.update(s,.05);
  }
  const resumed=load();assert.ok(resumed.claim(day,'fish')&&resumed.claim(day,'trip'));
  assert.equal(load().claim(day,'fish'),false);assert.equal(load().wallet.coins,50);
  assert.equal(load().wallet.log[0].stock,1);assert.equal(load().island.data.trips,4);
  advance(121);assert.equal(resumed.claim(day,'trip'),false);
  assert.deepEqual(load().data.today.progress,{pick:0,fish:0,trip:0});
});

test('two separate harvests qualify once per day and next-day crops are not lost',()=>{
  const {yard,home,advance,load}=setup();home.build();
  for(let i=0;i<2;i++){
    yard.plant(0,0);yard.water(0);advance(30);yard.pick(0);
    assert.equal(yard.claim(yard.data.today.day,'pick'),i===1);
  }
  assert.equal(load().claim(yard.data.today.day,'pick'),false);
  yard.plant(0,0);advance(60);yard.pick(0);
  assert.equal(yard.data.today.progress.pick,1);assert.equal(yard.wallet.coins,40);
  assert.equal(load().data.stock[0],6);
});
