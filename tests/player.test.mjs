import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../src/crescent/Player.js';

const water = {height: 0, nx: 0, nz: 0};
const slope = (x, z) => -z * .1;
const make = (ground = slope, obstacles = []) => {
  const p = new Player({x: 0, y: 0, z: 0}, ground, obstacles);
  p.reset({x: 0, z: -8, yaw: 0}); return p;
};
const run = (p, n, input) => { for (let i = 0; i < n; i++) p.update(1 / 60, input, water); };

test('walk into sea, swim, and return onto dry land without a shoreline barrier', () => {
  const p = make();
  run(p, 900, {forward: 1});
  assert.equal(p.mode, 'swim'); assert.ok(p.position.z > 15);
  assert.ok(Math.abs(p.position.y + 1.41) < .05);
  run(p, 1400, {forward: -1});
  assert.equal(p.mode, 'walk'); assert.ok(p.position.z < -5);
  assert.equal(p.position.y, slope(p.position.x, p.position.z));
});
test('board is optional, mounts at sea, stows to swim, and can be carried ashore', () => {
  const p = make(); p.reset({x: 0, z: 35, yaw: 0});
  run(p, 60, {}); assert.equal(p.mode, 'swim');
  assert.equal(p.toggleBoard(), true);
  run(p, 180, {forward: 1, fast: true});
  assert.equal(p.mode, 'surf'); assert.ok(p.speed > 5);
  assert.equal(p.toggleBoard(), false);
  run(p, 60, {}); assert.equal(p.mode, 'swim'); assert.ok(p.speed < 1);
  p.toggleBoard(); p.position.z = -8; p.position.y = .8;
  run(p, 30, {}); assert.equal(p.mode, 'walk'); assert.equal(p.boardEquipped, true);
});
test('swimmer can dive and surface without crossing seabed', () => {
  const p = make(() => -8);
  run(p, 600, {down: true});
  assert.equal(p.mode, 'swim'); assert.ok(p.diveDepth > 5);
  assert.ok(p.position.y >= -8);
  run(p, 600, {up: true});
  assert.equal(p.diveDepth, 0); assert.ok(p.position.y > -1.5);
});
test('grounded jump, diagonal speed, obstacle collision, and pause are bounded', () => {
  const p = make(() => 0, [{x: 0, z: 0, radius: 1, top: 4}]);
  const before = {...p.position};
  p.update(0, {forward: 1}, water); assert.deepEqual(p.position, before);
  run(p, 10, {up: true}); assert.ok(p.position.y > 0);
  run(p, 100, {up: true}); assert.equal(p.position.y, 0);
  run(p, 300, {forward: 1}); assert.ok(p.position.z <= -1.28 + 1e-9);
  const diagonal = make(() => 0);
  run(diagonal, 300, {forward: 1, strafe: 1});
  assert.ok(diagonal.speed <= 3.100001); assert.ok(diagonal.position.x < 0);
});
test('steep steps block walking and invalid water queries use last known height', () => {
  const p = make((x, z) => z < 0 ? 0 : 5);
  run(p, 500, {forward: 1});
  assert.ok(p.position.z < 0);
  p.update(.016, {}, {height: NaN});
  assert.ok(Object.values(p.position).every(Number.isFinite));
});
test('surface swimming follows wave height without unintended diving at a neutral pitch', () => {
  const p = make(() => -8);
  for (let i = 0; i < 600; i++) {
    const height = Math.sin(i * .05) * .65;
    p.update(1 / 60, {forward: 1, pitch: -.04}, {height});
    assert.equal(p.diveDepth, 0);
    assert.ok(Math.abs(p.position.y + 1.65 - height - .24) < 1e-9);
  }
});
test('down-wave slopes add momentum while sustained carving sheds speed', () => {
  const flat=make(()=>-10),down=make(()=>-10),turn=make(()=>-10);
  for(const p of [flat,down,turn])p.reset({x:0,z:30,yaw:0},true);
  for(let i=0;i<120;i++){
    flat.update(1/60,{forward:1},water);
    down.update(1/60,{forward:1},{height:0,nx:0,nz:.35});
    turn.update(1/60,{forward:1,turn:1},water);
  }
  assert.ok(down.speed>flat.speed+.5);assert.ok(down.flow>.5);
  assert.ok(turn.speed<flat.speed);assert.ok(turn.carve>0);
});
