import test from 'node:test';
import assert from 'node:assert/strict';
import {Island} from '../src/crescent/Island.js';
import {Launch,DOCK,readLaunch,target,voyage} from '../src/crescent/Launch.js';
import {RELICS,MOORING,breathe,recover} from '../src/crescent/Salvage.js';
import {Player,EYE_HEIGHT} from '../src/crescent/Player.js';
import {heightAt} from '../src/crescent/World.js';

const anchor={...MOORING,z:MOORING.z-7,y:0,yaw:0};
function mission(){
  let saved;
  const load=()=>new Launch(new Island({getItem:()=>saved,setItem:(_,s)=>{saved=s;}}));
  const b=load(),r=voyage('salvage');
  assert.equal(b.act(r,DOCK),undefined);
  r.speed=6;assert.equal(b.act(r,anchor),undefined);
  r.speed=0;assert.equal(b.act(r,anchor),'dive');
  return {b,r,load};
}
test('oxygen tracks depth and effort, points to the boat on reserve, and allows retry without banking',()=>{
  const {b,r}=mission();
  assert.equal(recover(r,RELICS[0]),RELICS[0]);
  breathe(r,anchor,100,true);breathe(r,RELICS[1],0,false);
  assert.equal(r.oxygen,48);
  assert.equal(breathe(r,RELICS[1],26,true),'low');
  assert.equal(target(r),r.anchor);
  assert.equal(breathe(r,RELICS[1],20,false),'empty');
  assert.equal(r.phase,'anchor');assert.deepEqual(r.cargo,[]);
  assert.equal(b.wallet.coins,0);assert.deepEqual(b.data.relics,[]);
  assert.equal(b.act(r,anchor),'dive');assert.equal(r.oxygen,48);
  assert.equal(recover(r,anchor),undefined);
  r.home=true;assert.equal(recover(r,anchor),'board');assert.equal(r.phase,'anchor');
});
test('partial salvage requires both surfacing near the launch and docking; pays once, tank survives reload',()=>{
  const {b,r,load}=mission();
  assert.equal(recover(r,{...RELICS[0],y:0}),undefined);
  recover(r,RELICS[0]);assert.equal(recover(r,RELICS[0]),undefined);
  assert.equal(recover(r,{...anchor,y:-8}),undefined);
  assert.equal(recover(r,anchor),'board');assert.equal(b.wallet.coins,0);
  assert.equal(b.act(r,anchor),undefined);assert.equal(b.act(r,DOCK),'finished');
  assert.equal(b.act(r,DOCK),undefined);assert.equal(b.wallet.coins,18);
  assert.equal(b.buy('tank'),true);assert.equal(b.buy('tank'),false);
  const next=load(),retry=voyage('salvage');
  next.act(retry,anchor);assert.equal(retry.oxygen,72);
  assert.equal(next.wallet.coins,0);assert.deepEqual(next.data.relics,['bell']);assert.equal(next.data.fullBest,null);
});
test('all three prizes can be reached from real seabed and pay a full-load bonus in any order',()=>{
  const {b,r,load}=mission();
  for(const t of [...RELICS].reverse()){
    const p={},diver=new Player(p,heightAt);
    diver.reset({...t,yaw:0});diver.mode='swim';diver.diveDepth=30;
    diver.update(.05,{}, {height:0});
    assert.equal(recover(r,{...p,y:p.y+EYE_HEIGHT}),t);
  }
  assert.equal(target(r),r.anchor);assert.equal(recover(r,anchor),'board');
  r.elapsed=81;b.act(r,DOCK);const next=load();
  assert.equal(next.wallet.coins,60);assert.equal(next.data.fullBest,81);
  assert.equal(next.data.relics.length,3);assert.deepEqual(next.data.rescues,[0,0]);
});
test('legacy launch saves retain refits and ignore malformed salvage data',()=>{
  const d=readLaunch({owned:['motor','x','motor'],relics:['lens','lens',9],fullBest:-2});
  assert.deepEqual(d.owned,['motor']);assert.deepEqual(d.relics,['lens']);assert.equal(d.fullBest,null);
  assert.deepEqual(readLaunch().relics,[]);
});
