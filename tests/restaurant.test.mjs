import test from 'node:test';
import assert from 'node:assert/strict';
import {Island} from '../src/crescent/Island.js';
function setup(raw={}){
  let now=new Date(2026,11,31,9).getTime();
  let saved=JSON.stringify({version:1,trips:6,wood:18,gems:[0,1,2],fishery:{coins:160,log:[{best:20,total:3,stock:3},{best:40,total:2,stock:2},{best:40,total:2,stock:2},{best:55,total:1,stock:1},{best:70,total:1,stock:1}]},launch:{grotto:{runs:1,items:['moon']}},home:{level:3},...raw});
  const store={getItem:()=>saved,setItem:(_,v)=>{saved=v;}};
  const island=new Island(store,()=>.4);island.yard.clock=()=>now;island.yard.sync();island.restaurant.random=()=>.2;
  return {island,r:island.restaurant,advance:day=>{now+=day*86400000;island.yard.clock=()=>now;},load:()=>new Island(store)};
}
test('the diner stays locked before the sea-view house and shares the camp wallet',()=>{
  const {island,r}=setup({trips:3,wood:9,home:{level:1}});
  assert.equal(r.data.level,0);assert.equal(r.build(),false);
  island.data.home.level=2;island.data.wood=6;island.data.fishery.coins=10;
  assert.ok(r.build());assert.equal(r.data.level,1);assert.equal(island.data.wood,4);assert.equal(island.data.fishery.coins,0);
  assert.equal(r.build(),false);
});
test('orders choose unlocked recipes, cooking consumes ingredients and perfect heat earns a tip',()=>{
  const {island,r,load}=setup();
  assert.equal(r.data.level,0);island.data.wood=9;island.data.fishery.coins=70;
  assert.ok(r.build());r.sync();const ticket=r.data.today.tickets[0];assert.equal(ticket.id,'tart');
  island.data.yard.stock[0]=4;island.data.fishery.log[0].stock=2;
  assert.ok(r.cook('tart',true));assert.equal(island.data.yard.stock[0],2);assert.equal(island.data.fishery.log[0].stock,2);
  const pay=r.serve(r.data.today.day,'tart',true);assert.equal(pay,14);assert.equal(r.data.orders.tart,1);
  assert.ok(r.cook('tart'));assert.equal(r.serve(r.data.today.day,'tart',true),0);
  assert.equal(load().data.fishery.coins,74);assert.equal(load().data.restaurant.prepared.tart,1);
});
test('散客料理 can be sold without consuming a reservation, and a reservation can be swapped once',()=>{
  const {island,r}=setup();island.data.wood=9;island.data.fishery.coins=100;
  r.build();r.build();r.sync();const day=r.data.today.day,first=r.data.today.tickets[0].id;
  assert.ok(r.swap(day,first));assert.equal(r.data.today.swapped,true);assert.equal(r.swap(day,r.data.today.tickets[0].id),false);
  island.data.yard.stock[1]=2;island.data.fishery.log[2].stock=2;
  assert.ok(r.cook('chowder'));assert.equal(r.serve(day,'chowder',false),21);assert.equal(r.data.orders.chowder,0);
  assert.equal(r.serve(day,'chowder',true),0);
});
test('the moon menu needs the collected crystal, caps at two tables and survives a reload',()=>{
  const {island,r,advance,load}=setup();island.data.wood=9;island.data.fishery.coins=100;
  r.build();r.build();r.build();assert.equal(r.data.level,3);r.sync();assert.equal(r.data.today.tickets.length,2);
  island.data.yard.stock=[4,2,4];
  assert.ok(r.cook('moonpot',true));assert.ok(r.cook('bass'));
  const a=r.data.today.tickets[0].id,b=r.data.today.tickets[1].id;
  for(const id of [a,b]){if(!r.data.prepared[id])assert.ok(r.cook(id));assert.ok(r.serve(r.data.today.day,id,true));}
  assert.equal(r.data.today.tickets.filter(t=>t.done).length,2);assert.equal(r.data.today.tickets.length,2);
  const saved=load().data;assert.equal(saved.restaurant.level,3);
  assert.deepEqual(saved.restaurant.today,r.data.today);assert.equal(saved.wood,0);
  assert.deepEqual(saved.launch.grotto.items,['moon']);assert.equal(saved.restaurant.prepared.moonpot,1);
  const old=r.data.today.day;advance(1);assert.ok(r.sync());
  assert.equal(r.data.today.day,20270101);assert.ok(r.data.today.tickets.every(t=>!t.done&&t.id!==a&&t.id!==b));
  assert.equal(r.serve(old,'moonpot',false),0);
  advance(-1);assert.equal(r.sync(),false);
});
test('broken diner data is reduced to room capacity and never invents dishes',()=>{
  const {island}=setup({trips:3,restaurant:{level:99,prepared:{tart:99,moonpot:99},today:{day:20261231,tickets:[{id:'unknown',guest:99}]}}});
  const r=island.restaurant;
  assert.equal(r.data.level,0);assert.deepEqual(r.data.prepared,{tart:0,skewer:0,grill:0,chowder:0,bass:0,moonpot:0,jelly:0,prawn:0,crab:0,octopus:0,urchin:0});
});
test('an uncollected moon crystal blocks the dish without spending either ingredient',()=>{
  const {island,r}=setup({launch:{},yard:{stock:[0,0,1]}});
  assert.ok(r.build()&&r.build()&&r.build());assert.equal(r.cook('moonpot'),false);
  assert.equal(island.data.yard.stock[2],1);assert.equal(r.wallet.log[3].stock,1);
  assert.equal(r.cook('unknown'),false);assert.equal(r.cook('grill'),false);
  assert.equal(r.wallet.log[1].stock,2);
});
test('new seafood dishes consume the matching catches and crops and persist after cooking',()=>{
  const {island,r,load}=setup({yard:{stock:[1,1,1]}});
  assert.ok(r.build()&&r.build()&&r.build());
  for(const [i,id] of ['prawn','crab','octopus','urchin'].entries()){
    assert.equal(r.cook(id),false);
    Object.assign(r.wallet.log[i+5],{total:1,stock:1,best:[18,22,55,12][i]});
    assert.ok(r.cook(id));assert.equal(r.wallet.log[i+5].stock,0);
    assert.equal(load().data.restaurant.prepared[id],1);
  }
  assert.deepEqual(island.data.yard.stock,[0,0,0]);
});
