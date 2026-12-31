import test from 'node:test';
import assert from 'node:assert/strict';
import {Island} from '../src/crescent/Island.js';
import {Launch,voyage,DOCK,target} from '../src/crescent/Launch.js';
import {ENTRY,GATE,VAULT,EXIT,expedition,turnDial,nextDial,matches,openGate,explore,
  readGrotto,constrainCave,grottoPay} from '../src/crescent/Grotto.js';
import {recover,breathe} from '../src/crescent/Salvage.js';

function solve(c){
  for(let i=0;i<6&&!matches(c);i++)turnDial(c,nextDial(c));
  assert.equal(openGate(c),true);
}
test('a hint always leads to a solution, including after arbitrary wheel turns',()=>{
  const digits=n=>[n%3,Math.floor(n/3)%3,Math.floor(n/9)];
  for(let i=0;i<27;i++)for(let j=0;j<27;j++){
    const c={goal:digits(i),dials:digits(j),read:true,steps:0};
    if(i!==j)assert.equal(openGate(c),false);
    solve(c);assert.ok(matches(c));assert.equal(openGate(c),false);
  }
  for(let n=0;n<27;n++){
    const choices=[0,.5,.9,...digits(n).map(x=>x/3),0];
    const c=expedition(()=>choices.shift());
    assert.ok(!matches(c));c.read=true;solve(c);assert.ok(c.steps>=2);
  }
});
const anchor={x:135,z:163,y:0,yaw:.3};
function start(b,tide){
  const r=voyage('grotto');r.cave.tide=tide;
  assert.equal(b.act(r,anchor),'dive');
  return r;
}
function collect(r,b,roll){
  const d=b.data.grotto;
  assert.equal(explore(r,VAULT,d),undefined);
  assert.equal(explore(r,GATE,d),undefined);
  assert.equal(explore(r,ENTRY,d),'inscription');
  assert.equal(explore(r,GATE,d),'puzzle');solve(r.cave);
  assert.equal(explore(r,VAULT,d),undefined);
  r.cave.inside=true;
  assert.ok(explore(r,VAULT,d,()=>roll));
  assert.equal(explore(r,VAULT,d),undefined);assert.equal(target(r),EXIT);
  r.cave.inside=false;assert.equal(target(r),r.anchor);
}
test('the third delivery guarantees a rare find, and assisted star tide does not pay the extra bonus',()=>{
  let saved;
  const load=()=>new Launch(new Island({getItem:()=>saved,setItem:(_,s)=>{saved=s;}}));
  for(const [i,roll] of [.3,.8,.5].entries()){
    const b=load(),r=start(b,2);r.cave.assisted=i===1;r.elapsed=80-i;
    collect(r,b,roll);assert.equal(b.data.grotto.runs,i);
    assert.equal(grottoPay(r),[42,42,75][i]);
    assert.equal(b.act(r,DOCK),undefined);
    assert.equal(recover(r,anchor),'board');
    assert.equal(b.act(r,DOCK),'finished');assert.equal(b.act(r,DOCK),undefined);
  }
  const b=load();assert.equal(b.wallet.coins,159);
  assert.deepEqual(b.data.grotto,{runs:3,items:['jade','amber','moon'],misses:0,best:78});
  assert.deepEqual(b.data.relics,[]);
});
test('oxygen spring triggers once; losing a treasure does not change the reward record',()=>{
  const b=new Launch(new Island(null)),r=start(b,0);
  breathe(r,ENTRY,12,false);assert.ok(r.oxygen<48);
  collect(r,b,.1);assert.equal(r.oxygen,48);
  assert.equal(breathe(r,VAULT,80,false),'empty');assert.equal(r.cargo.length,0);
  assert.equal(b.act(r,anchor),'dive');assert.equal(r.cave.inside,false);
  assert.equal(explore(r,ENTRY,b.data.grotto),undefined);
  assert.deepEqual(b.data.grotto,readGrotto());assert.equal(b.wallet.coins,0);
});
test('the ceiling, back wall and sealed gate block shortcuts, and the mouth allows a return',()=>{
  const c=expedition(),p={x:137,y:-10,z:181.2};
  constrainCave(c,p,{z:180.8},0);assert.ok(c.inside);
  p.z=186;constrainCave(c,p,{z:185},0);assert.ok(p.z<GATE.z);
  c.opened=true;p.z=193;p.y=-3;constrainCave(c,p,{z:192},0);
  assert.equal(p.z,193);assert.ok(p.y<=-8);
  p.z=196;constrainCave(c,p,{z:194},0);assert.ok(p.z<195);
  p.z=180.9;constrainCave(c,p,{z:181.1},0);assert.ok(!c.inside);
});
