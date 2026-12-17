import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FishSimulation, SPECIES, HABITATS } from '../src/crescent/FishSimulation.js';

const floorAt = (x, z) => -.066 * (z + 30 - .0008 * x * x);

test('three species populate fixed habitats, including the launch bay', () => {
  const sim = new FishSimulation(floorAt);
  assert.equal(sim.fish.length, HABITATS.reduce((n, s) => n + s[3], 0));
  assert.equal(new Set(sim.fish.map(f => f.species)).size, 3);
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
      assert.ok(f.y >= floorAt(f.x, f.z) + radius + .24 - 1e-9);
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
