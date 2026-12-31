import test from 'node:test';
import assert from 'node:assert/strict';
import {CAMP,Island,ISLAND_KEY} from '../src/crescent/Island.js';
import {Home,HOUR} from '../src/crescent/Home.js';
import {Fishery} from '../src/crescent/Fishing.js';

function setup(raw={}){
  const saves=new Map([[ISLAND_KEY,JSON.stringify({version:1,...raw})]]);
  const storage={getItem:k=>saves.get(k),setItem:(k,v)=>saves.set(k,v)};
  let now=100*HOUR;
  const load=()=>new Home(new Island(storage,()=>.99),()=>now);
  return {home:load(),load,advance:hours=>{now+=hours*HOUR;}};
}

test('the first ordinary chest pays for a furnished house, sharing lumber with camp',()=>{
  const {home,load}=setup(),island=home.island;
  assert.equal(home.build(),false);
  assert.equal(home.place(0,'chair'),false);
  island.depart();island.arrive(CAMP,'walk');
  assert.equal(island.dig(island.site,'walk').wood,2);
  assert.ok(home.build());
  assert.equal(island.build('tent'),false);
  assert.equal(home.place(1,'lamp'),false);
  assert.equal(home.place(2,'chair'),false);
  assert.equal(home.income,3);
  const saved=load();
  assert.equal(saved.camp.wood,0);
  assert.deepEqual(saved.data.layout,[{id:'chair',turn:0},null,null,null]);
});

test('upgrades and the fishery debit one wallet; swaps, rotation and redecorating are free',()=>{
  const {home,load}=setup({trips:3,wood:9,fishery:{coins:47}});
  const market=new Fishery(home.island);
  assert.ok(home.build()&&home.build()&&home.place(3,'sofa'));
  assert.ok(home.rotate(3)&&home.place(0,'sofa'));
  assert.deepEqual(home.data.layout[0],{id:'sofa',turn:1});
  assert.equal(home.data.layout[3].id,'chair');
  assert.ok(home.place(0,null)&&home.place(1,'sofa'));
  assert.equal(market.data.coins,15);
  assert.ok(market.buy('reel'));
  assert.equal(home.build(),false);
  assert.equal(home.place(1,'unknown'),false);
  assert.equal(home.place(-1,'chair'),false);
  const saved=load();
  assert.equal(saved.camp.wood,4);
  assert.equal(saved.camp.fishery.coins,0);
  assert.deepEqual(saved.data.owned,['chair','sofa']);
  assert.deepEqual(saved.data.layout.map(p=>p?.id),[undefined,'sofa',undefined,'chair']);
});

test('the exhibit requires a collected treasure and never consumes it',()=>{
  const {home,load}=setup({trips:1,wood:2,gems:[0],launch:{relics:['bell'],grotto:{runs:1,items:['jade']}}});
  assert.equal(home.display('gem0'),false);
  home.build();
  for(const id of ['gem1','star','amber','unknown'])assert.equal(home.display(id),false);
  for(const id of ['gem0','bell','jade']){
    assert.ok(home.display(id));assert.equal(home.income,5);
    assert.equal(load().data.display,id);
  }
  assert.ok(home.display(null));assert.equal(home.income,3);
  assert.ok(load().display('jade'));
});

test('past hours retain their rate, and a fractional coin survives collection and reload',()=>{
  const {home,advance,load}=setup({trips:2,wood:5,gems:[0],fishery:{coins:12}});
  home.build();advance(.5); // 1.5
  assert.ok(home.build());advance(1); // +5
  home.display('gem0');advance(1); // +7
  const resumed=load();
  assert.equal(resumed.claim(),13);
  assert.equal(resumed.claim(),0);
  resumed.display(null);
  advance(.1);
  assert.equal(load().claim(),1);
  assert.equal(load().camp.fishery.coins,14);
});

test('redecorating does not restart the eight-hour cap or reprice hours already banked',()=>{
  const {home,advance,load}=setup({trips:1,wood:2,gems:[0]});
  home.build();advance(3);
  home.display('gem0');advance(4);
  home.place(0,null);advance(12);
  home.place(1,'chair');
  assert.equal(home.earnings.full,true);
  assert.equal(load().claim(),3*3+4*5+1*4);
  assert.equal(load().claim(),0);
  advance(1);
  assert.equal(load().claim(),5);
});

test('moving the clock back and changing the room cannot pay the same hour twice',()=>{
  const {home,advance,load}=setup({trips:1,wood:2});
  home.build();advance(1);
  assert.equal(home.claim(),3);
  advance(-2);home.place(0,null);advance(2);
  assert.equal(load().claim(),0);
  advance(1);
  assert.equal(load().claim(),2);
});

test('a damaged house record cannot exceed the remaining lumber, unlock slots or duplicate items',()=>{
  const {home}=setup({trips:2,wood:300,built:['tent'],home:{
    level:99,owned:['sofa','sofa','invalid'],display:'moon',accrued:-1,credit:999999999,
    layout:[{id:'sofa',turn:5},{id:'sofa'},{id:'chair'},{id:'invalid'}],
  }});
  assert.equal(home.data.level,1);
  assert.equal(home.camp.wood,2);
  assert.equal(home.data.display,null);
  assert.equal(home.ready,0);
  assert.deepEqual(home.data.owned,['chair','sofa']);
  assert.deepEqual(home.data.layout,[{id:'sofa',turn:1},null,null,null]);
});
