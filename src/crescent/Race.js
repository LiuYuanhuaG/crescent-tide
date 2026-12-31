export const COURSE = Object.freeze([
  { x: -68, z: 88 }, { x: -23, z: 60 }, { x: 28, z: 74 },
  { x: 80, z: 102 }, { x: 112, z: 64 }, { x: 67, z: 30 },
  { x: 12, z: 21 }, { x: -45, z: 38 }
].map(Object.freeze));
export const START = Object.freeze({ x: -108, z: 111, yaw: 2.09 });
export const RETURN_COURSE = Object.freeze([4, 3, 2, 1, 0, 7, 6, 5].map(i => COURSE[i]));
export const RETURN_START = Object.freeze({ x: 137, z: 44, yaw: -Math.atan2(25, 20) });
export const GATE_RADIUS = 8;
export const formatTime = seconds => {
  const ticks = Math.max(0, Math.floor(seconds * 100));
  return `${String(Math.floor(ticks / 6000)).padStart(2, '0')}:${String(Math.floor(ticks / 100) % 60).padStart(2, '0')}.${String(ticks % 100).padStart(2, '0')}`;
};
// Segment distance prevents missing a checkpoint when frame rate drops.
export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len)) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export class Race {
  constructor(best = null) { this.best = Number.isFinite(best) && best > 0 ? best : null; this.reset(); }
  reset() {
    this.state = 'free'; this.elapsed = 0; this.index = 0; this.distance = 0; this.topSpeed = 0;
    this.course = COURSE; this.practice = false; this.route = 'classic';
    this.score = 0; this.combo = 0; this.lastGateTime = -Infinity; this.lastGateScore = 0;
  }
  start({ practice = false, route = 'classic' } = {}) {
    this.reset(); this.state = 'racing'; this.practice = practice; this.route = route;
    this.course = route === 'return' ? RETURN_COURSE : COURSE;
    if (route === 'freestyle') this.course = [];
    this.record = false;
  }
  pause() { if (this.state === 'racing') this.state = 'paused'; }
  resume() { if (this.state === 'paused') this.state = 'racing'; }
  update(dt, previous, position, speed, eligible = true) {
    if (this.state !== 'racing') return null;
    this.elapsed += dt;
    this.distance += Math.hypot(position.x - previous.x, position.z - previous.z);
    this.topSpeed = Math.max(this.topSpeed, speed);
    if (this.route === 'freestyle') {
      if (this.elapsed < 90) return null;
      this.elapsed = 90; this.state = 'finished';
      return 'finished';
    }
    if (!eligible) { this.combo = 0; return null; }
    if (this.elapsed - this.lastGateTime > 14) this.combo = 0;
    const gate = this.course[this.index];
    const distance = segmentDistance(gate.x, gate.z, previous.x, previous.z, position.x, position.z);
    if (distance > GATE_RADIUS) return null;
    this.combo = Math.min(4, this.combo + 1);
    this.lastGateScore = Math.round((100 + (1 - distance / GATE_RADIUS) * 100 + Math.min(14, speed) * 6) * this.combo);
    this.score += this.lastGateScore; this.lastGateTime = this.elapsed;
    this.index++;
    if (this.index === this.course.length) {
      this.state = 'finished';
      this.record = !this.practice && this.route === 'classic' && (this.best === null || this.elapsed < this.best);
      if (this.record) this.best = this.elapsed;
      return 'finished';
    }
    return 'checkpoint';
  }
}
