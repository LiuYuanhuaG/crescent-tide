import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FishSimulation, MARINE_SPECIES as SPECIES, HABITATS } from '../src/crescent/FishSimulation.js';

const floorAt = (x, z) => -.066 * (z + 30 - .0008 * x * x);

test('fish and invertebrates populate fixed habitats without taking visitor photo IDs', () => {
  const sim = new FishSimulation(floorAt);
  assert.equal(sim.fish.length, HABITATS.reduce((n, s) => n + s[3], 0));
  assert.deepEqual(new Set(sim.fish.map(f => f.species)),new Set([0,1,2,5,6,7,8]));
  assert.ok(sim.fish.filter(f => Math.hypot(f.x + 108, f.z - 111) < 20).length > 50);
});
test('schools move deterministically and pause without drifting', () => {
  const a = new FishSimulation(floorAt), b = new FishSimulation(floorAt);
  const before = a.fish.map(f => [f.x, f.y, f.z]);
  for (let i = 0; i < 120; i++) { a.update(1 / 60); b.update(1 / 60); }
  assert.deepEqual(a.fish, b.fish);
  assert.notDeepEqual(a.fish.map(f => [f.x, f.y, f.z]), before);
  const paused = structuredClone(a.fish);
  a.update(0);
  assert.deepEqual(a.fish, paused);
});
test('twenty minutes of swimming stay between seabed and wave clearance', () => {
  const sim = new FishSimulation(floorAt);
  for (let step = 0; step < 1200; step++) {
    for (const s of sim.schools) s.surface = Math.sin(step * .2 + s.index) * 2;
    sim.update(1, {x: -102, z: 107, speed: 12});
    for (const f of sim.fish) {
      assert.ok([f.x, f.y, f.z, f.yaw].every(Number.isFinite));
      if (!f.visible) continue;
      const sp = SPECIES[f.species], radius = sp.length * f.size * Math.max(.27, sp.height * 1.9);
      if(sp.bottom){
        const gap=f.y-floorAt(f.x,f.z);
        assert.ok(gap>0&&gap<=sp.length*f.size*.5);
      }else assert.ok(f.y >= floorAt(f.x, f.z) + radius + .24 - 1e-9);
      assert.ok(f.y <= Math.min(-1.5, f.school.surface - 1.1) - radius + 1e-9);
    }
  }
});
test('nearby moving board causes smooth avoidance; dry habitats are hidden', () => {
  const a = new FishSimulation(floorAt), b = new FishSimulation(floorAt);
  const p = {x: a.fish[0].x + 1, z: a.fish[0].z, speed: 10};
  a.update(.1, p); b.update(.1);
  assert.notEqual(a.fish[0].x, b.fish[0].x);
  assert.ok(Math.abs(a.fish[0].x - b.fish[0].x) < 1);
  assert.ok(new FishSimulation(() => 1).fish.every(f => !f.visible));
});
test('quiet underwater observation triggers a repeatable sardine vortex; surfing disturbs it', () => {
  const sim=new FishSimulation(floorAt),s=sim.schools[6];
  const quiet={x:s.x+10,y:-3,z:s.z,speed:0,mode:'swim'};
  for(let i=0;i<100;i++)sim.update(.1,quiet);
  assert.ok(s.vortex>.7);assert.ok(s.eventRemaining>0);assert.ok(s.alert<.1);
  const paused=structuredClone(sim.fish);sim.update(0,quiet);assert.deepEqual(sim.fish,paused);
  for(let i=0;i<20;i++)sim.update(.1,{x:s.cx,y:1,z:s.cz,speed:9,mode:'surf'});
  assert.ok(s.alert>.6);assert.ok(s.vortex<.4);
  let reformed=false;
  for(let i=0;i<500;i++){sim.update(.1,quiet);if(s.vortex>.7&&s.alert<.2)reformed=true;}
  assert.ok(reformed);
});
test('slow swimming causes less avoidance than a fast board', () => {
  const calm=new FishSimulation(floorAt),fast=new FishSimulation(floorAt);
  const f=calm.fish[0],p={x:f.x+3,y:f.y,z:f.z};
  for(let i=0;i<20;i++){
    calm.update(.1,{...p,speed:.5,mode:'swim'});
    fast.update(.1,{...p,speed:9,mode:'surf'});
  }
  assert.ok(Math.abs(calm.fish[0].fleeX)<Math.abs(fast.fish[0].fleeX));
});
