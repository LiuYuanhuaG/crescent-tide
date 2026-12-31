import test from 'node:test';
import assert from 'node:assert/strict';
import {Launch,DOCK,STATIONS,CALLS,course,wrap,range,target,voyage,navigable} from '../src/crescent/Launch.js';
import {Island} from '../src/crescent/Island.js';
import {heightAt} from '../src/crescent/World.js';

function fixture(){
  let saved=null;
  const storage={getItem:()=>saved,setItem:(_,s)=>{saved=s;}};
  const load=()=>new Launch(new Island(storage));
  return {load,b:load()};
}
function driveTrip(b,r){
  const p={...DOCK,yaw:0};
  for(let i=0;i<3400&&r.phase!=='finished';i++){
    const d=range(p,target(r)),err=wrap(course(p,target(r))-p.yaw);
    const stopping=r.speed*r.speed/(b.has('rudder')?20:12);
    r.steer=true;
    b.drive(r,p,.05,{forward:Math.abs(err)<.18&&d>stopping+6,turn:0},heightAt);
    assert.ok(!r.blocked,`obstruction at ${p.x},${p.z} heading to ${target(r).name}`);
    if(b.action(r,p))b.act(r,p);
  }
  assert.equal(r.phase,'finished');return p;
}
test('both rescue routes and all three survey starts allow direct navigation on stock and upgraded craft',()=>{
  for(const upgraded of [false,true]){
    const {b}=fixture();
    if(upgraded){b.wallet.coins=100;b.buy('motor');b.buy('rudder');b.buy('winch');}
    for(const r of [voyage(0),voyage(1),voyage(),voyage(null,1),voyage(null,2)])driveTrip(b,r);
    assert.deepEqual(b.data.rescues,[1,1]);assert.equal(b.data.chart.length,3);
  }
});
test('survey bonuses pay only once, docking pays once, upgrading spends the same balance as fishing',()=>{
  const {load,b}=fixture(),r=voyage(0);
  assert.equal(b.buy('motor'),false);
  const p=driveTrip(b,r);
  assert.equal(b.wallet.coins,28);assert.equal(b.act(r,p),undefined);
  assert.equal(b.buy('motor'),true);assert.equal(b.buy('motor'),false);
  const next=load();
  assert.equal(next.wallet.coins,8);assert.equal(next.maxSpeed,21);
  assert.equal(next.data.best[0],r.elapsed);
  const retry=voyage(0);next.act(retry,STATIONS[0]);
  assert.equal(next.wallet.coins,8);assert.equal(retry.phase,'rescue');
});
test('moving too fast, premature handoff and losing the line cannot count as a rescue',()=>{
  const {b}=fixture(),r=voyage(1),p={...CALLS[1].raft,yaw:0,z:CALLS[1].raft.z-8};
  assert.equal(b.act(r,p),undefined);
  b.act(r,STATIONS[1]);r.speed=3;
  assert.equal(b.act(r,p),undefined);r.speed=0;
  assert.equal(b.act(r,p),'haul');
  const idle={turn:0,forward:false};
  b.drive(r,p,.1,idle,heightAt);
  const elapsed=r.elapsed;
  b.drive(r,p,0,idle,heightAt);assert.equal(r.elapsed,elapsed);
  p.z-=5;
  assert.equal(b.drive(r,p,.1,idle,heightAt),'loose');
  assert.equal(r.haul,0);assert.equal(b.act(r,DOCK),undefined);
  assert.equal(b.data.rescues[1],0);assert.equal(b.wallet.coins,8);
});
test('harbor, offshore limits, shoals and manual helm override',()=>{
  assert.equal(navigable(14,176,heightAt),false);
  assert.equal(navigable(96,12,heightAt),false);
  assert.equal(navigable(0,470,heightAt),false);
  assert.equal(navigable(81,16,heightAt),true);
  const {b}=fixture(),r=voyage(0),p={...DOCK,yaw:0};
  r.steer=true;b.drive(r,p,.1,{turn:1,forward:true},heightAt);
  assert.ok(!r.steer&&r.speed>0&&p.yaw>0);
  for(let i=0;i<5;i++)b.drive(r,p,.1,{turn:0,brake:true},heightAt);
  assert.ok(r.speed<0);
});
