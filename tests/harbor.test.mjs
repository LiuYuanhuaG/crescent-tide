import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harbor, HARBOR_KEY, PORT, PIER, BEACON, MID_SCHOOL, BENDS } from '../src/crescent/Harbor.js';
import { newTurn, steer } from '../src/crescent/Carving.js';
import { sampleTrail, trailPoint, validTrail } from '../src/crescent/Trail.js';
import { Observations, evaluatePhoto, MAX_PHOTOS } from '../src/crescent/Observations.js';
import { COURSE } from '../src/crescent/Race.js';

function memory(){
  const db=new Map();
  return {getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
}
const pass=(h,p,dt=2,surf=true)=>h.update(dt,p,p,surf);
function launch(h,route='near'){
  h.start('sprint',route);
  pass(h,BEACON,3);
  pass(h,{x:43,z:80});
}

test('beacon repair, ordered gates and port survive a story checkpoint without granting a timed record',()=>{
  const store=memory(),h=new Harbor(store);
  h.start('story');h.lock(PIER);
  pass(h,BEACON);
  assert.equal(h.repair('010'),false);
  assert.equal(h.repair('100'),true);
  h.choose('outer');pass(h,COURSE[4]);pass(h,COURSE[3],3,false);
  assert.equal(h.run.index,0);
  pass(h,COURSE[3]);
  const restored=new Harbor(store);restored.start('story');
  assert.equal(restored.gate,5);
  pass(restored,COURSE[4]);pass(restored,PORT);pass(restored,PORT);
  assert.equal(restored.run.score,400);
  assert.equal(restored.data.voyages,1);
  assert.deepEqual(restored.data.records,{});
  assert.equal(new Harbor(store).start('story'),false);
});

test('sprint starts outside the launch circle and keeps fastest splits separate from best precision and route',()=>{
  const store=memory(),h=new Harbor(store);
  launch(h);
  assert.equal(h.run.elapsed,0);
  pass(h,COURSE[2],0);assert.equal(h.run.index,0);
  pass(h,{x:32,z:74});pass(h,COURSE[5]);pass(h,PORT);
  launch(h);pass(h,COURSE[2],5);pass(h,COURSE[5]);pass(h,PORT);
  assert.equal(h.run.record,false);
  launch(h,'outer');pass(h,COURSE[3],4);pass(h,COURSE[4]);pass(h,PORT);
  const d=new Harbor(store).data;
  assert.deepEqual(d.records.near,{splits:[2,4,6],score:400});
  assert.deepEqual(d.records.outer,{splits:[4,6,8],score:400});
});

test('approaching the edge at normal frame intervals still allows a precise crossing',()=>{
  const h=new Harbor(memory());launch(h);
  for(let x=35;x>25;x-=.125)h.update(1/60,{x,z:74},{x:x-.125,z:74},true);
  assert.equal(h.run.score,150);
  h.update(.1,{x:60,z:34},{x:75,z:34},true);
  assert.equal(h.run.score,250);
});

test('a different sardine vortex cannot complete the mid-bay dive or bypass the second gate',()=>{
  const h=new Harbor(memory());
  h.start('silver');pass(h,COURSE[2]);pass(h,COURSE[5]);pass(h,PORT);
  const school=index=>({x:0,y:0,z:6,size:1,species:0,visible:true,school:{index,vortex:1,alert:0}});
  const view={x:0,y:0,z:0,yaw:0,pitch:0,aspect:1.5,fov:60,underwater:true};
  const fish=[school(3)];
  assert.ok(evaluatePhoto(fish,view).vortex);
  assert.equal(h.photograph(evaluatePhoto(fish,view,{},MID_SCHOOL),'wrong'),false);
  assert.equal(h.photograph({species:0,vortex:true,score:49},'low'),false);
  fish.push(school(MID_SCHOOL));
  assert.ok(h.photograph(evaluatePhoto(fish,view,{},MID_SCHOOL),'mid'));
  pass(h,PORT);assert.equal(h.data.voyages,0);
  pass(h,COURSE[5]);pass(h,PORT);
  assert.ok(h.data.silver>=50);assert.deepEqual(h.data.records,{});
});

test('exhibit references the album; removal and eviction do not erase observation progress',()=>{
  const store=memory(),o=new Observations(store);
  o.data.started=true;
  const snap=()=>o.record({species:0,vortex:true,count:8,score:92},'data:image/jpeg;base64,AA');
  snap();const id=o.data.photos[0].id;
  o.mountPhoto(id);assert.equal(new Observations(store).exhibit.id,id);
  o.removePhoto(id);assert.equal(new Observations(store).data.exhibit,null);
  snap();o.mountPhoto(o.data.photos[0].id);
  for(let i=0;i<MAX_PHOTOS;i++)snap();
  assert.equal(o.exhibit,undefined);assert.equal(o.data.vortex.score,92);
});

test('unknown storage versions stay intact and quota failures leave the run playable',()=>{
  const store=memory();store.setItem(HARBOR_KEY,'{"version":20}');
  const h=new Harbor(store);h.start('story');h.lock(PIER);
  assert.equal(store.getItem(HARBOR_KEY),'{"version":20}');
  const temp=new Harbor(null);launch(temp);pass(temp,COURSE[2]);pass(temp,COURSE[5]);pass(temp,PORT);
  assert.ok(temp.warning);assert.equal(temp.data.records.near.score,400);
});

test('a bend requires forward entry between flags, sustained speed and a continuous turn',()=>{
  const zone={x:0,z:0,dx:0,dz:1,side:1};
  function ride({x=0,speed=5,surf=true,angle=.65,reverse=false,start=-1}={}){
    const t=newTurn();
    const move=(z,end,turn)=>steer(zone,t,{x,z},{x,z:end},surf,speed,turn);
    move(start,1,0);move(1,6,angle);move(6,8,reverse?-.2:0);move(8,11,.25);move(11,15,-.25);
    return t.passed;
  }
  assert.ok(ride());
  for(const invalid of [{x:5.2},{speed:2.9},{surf:false},{angle:-.65},{start:.1},{reverse:true,angle:.5}])
    assert.equal(ride(invalid),false,JSON.stringify(invalid));
});

test('double carve requires one complete return; single-bend practice and misses do not overwrite it',()=>{
  const store=memory(),h=new Harbor(store);
  function bend(i){
    const b=BENDS[i],p=t=>({x:b.x+t*b.dx,z:b.z+t*b.dz});
    h.update(.1,p(-1),p(1),true,7,0);
    h.update(.6,p(1),p(5),true,7,.7*b.side);
    h.update(1.5,p(5),p(15),true,7,-.3*b.side);
    pass(h,COURSE[b.gate-1]);
  }
  h.start('carve','outer',1);bend(1);
  assert.equal(h.run.phase,'finished');assert.equal(h.data.voyages,0);assert.equal(h.data.carve,null);
  h.start('carve');bend(0);bend(1);
  assert.equal(h.data.carve,null);pass(h,PORT);
  assert.equal(h.data.carve,2);assert.deepEqual(h.data.records,{});
  h.start('carve');pass(h,COURSE[3]);pass(h,COURSE[4]);pass(h,PORT);
  assert.equal(h.data.voyages,2);assert.equal(new Harbor(store).data.carve,2);
});

test('only a faster complete run replaces its route replay; corrupt paths retain split records',()=>{
  const store=memory(),h=new Harbor(store);
  launch(h);pass(h,COURSE[2]);pass(h,COURSE[5]);pass(h,PORT);
  const best=new Harbor(store).data.trails.near;
  assert.ok(validTrail(best,6));assert.equal(trailPoint(best,2).x,28);
  assert.equal(trailPoint(best,3).x,47.5);assert.equal(trailPoint(best,7),null);
  launch(h);pass(h,COURSE[2],4);pass(h,COURSE[5]);pass(h,PORT);
  launch(h);pass(h,COURSE[2],.5);
  assert.deepEqual(new Harbor(store).data.trails.near,best);
  pass(h,COURSE[5]);pass(h,PORT);
  assert.ok(validTrail(h.data.trails.near,4.5));
  h.data.trails.near[1][1]=999;h.save();
  const restored=new Harbor(store).data;
  assert.equal(restored.trails.near,undefined);assert.equal(restored.records.near.splits[2],4.5);
});

test('long detours retain bounded, ordered traces including both ends',()=>{
  const run={trail:[],interval:.2};
  for(let i=0;i<=20000;i++){
    run.elapsed=i/10;sampleTrail(run,{x:Math.sin(i),z:20},i===20000);
  }
  assert.ok(validTrail(run.trail,2000));assert.equal(trailPoint(run.trail,2000).z,20);
});
