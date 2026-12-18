import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Race, COURSE, RETURN_COURSE, segmentDistance, formatTime } from '../src/crescent/Race.js';
test('format clock without overflowing centiseconds', () => {
  assert.equal(formatTime(0), '00:00.00');
  assert.equal(formatTime(61.239), '01:01.23');
  assert.equal(formatTime(-5), '00:00.00');
});
test('crossing a gate between frames counts', () => {
  const r = new Race(); r.start();
  assert.equal(r.update(.1, {x:-80,z:88}, {x:-56,z:88}, 10), 'checkpoint');
  assert.equal(r.index, 1);
});
test('future gates do not count and pause does not advance', () => {
  const r = new Race(); r.start();
  r.update(1, COURSE[3], COURSE[3], 8);
  assert.equal(r.index, 0);
  r.pause(); r.update(50, COURSE[0], COURSE[0], 8);
  assert.equal(r.elapsed, 1); assert.equal(r.index, 0);
});
test('all gates in order finish once and persist a best time', () => {
  const r = new Race(100); r.start();
  for (const p of COURSE) r.update(2, p, p, 8);
  assert.equal(r.state, 'finished'); assert.equal(r.best, 16);
  assert.equal(r.update(10, COURSE[7], COURSE[7], 8), null);
  assert.equal(r.elapsed, 16);
  r.start(); assert.equal(r.best, 16); assert.equal(r.state, 'racing');
});
test('stationary distance and edge cases stay finite', () => {
  assert.equal(segmentDistance(3, 4, 0, 0, 0, 0), 5);
  assert.equal(segmentDistance(5, 0, 0, 0, 10, 0), 0);
});
test('swimming keeps the clock running but cannot claim a surfing checkpoint', () => {
  const r = new Race(); r.start();
  assert.equal(r.update(3, COURSE[0], COURSE[0], 2, false), null);
  assert.equal(r.elapsed, 3); assert.equal(r.index, 0);
  assert.equal(r.update(1, COURSE[0], COURSE[0], 5, true), 'checkpoint');
});
test('clean consecutive gates build a bounded multiplier and dismounting breaks it', () => {
  const r=new Race();r.start();
  for(let i=0;i<3;i++)r.update(2,COURSE[i],COURSE[i],8);
  assert.equal(r.combo,3);assert.ok(r.score>1000);
  r.update(1,{x:0,z:300},{x:0,z:300},2,false);assert.equal(r.combo,0);
  r.update(1,COURSE[3],COURSE[3],8);assert.equal(r.combo,1);
  r.update(15,{x:0,z:300},{x:0,z:300},8);assert.equal(r.combo,0);
});
test('practice and return route do not overwrite the classic time record', () => {
  for(const options of [{practice:true},{route:'return'}]){
    const r=new Race(100);r.start(options);
    const course=options.route==='return'?RETURN_COURSE:COURSE;
    assert.deepEqual(r.course,course);
    for(const p of course)r.update(1,p,p,8);
    assert.equal(r.state,'finished');assert.equal(r.best,100);assert.equal(r.record,false);
    assert.equal(r.combo,4);assert.ok(r.score>0);
  }
});
