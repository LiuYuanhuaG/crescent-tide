const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export const BEACH_START = Object.freeze({x: 80, z: -34, yaw: .12});
export const EYE_HEIGHT = 1.65;

// Kinematic locomotion over the existing heightfield; water height is supplied by WaterQuery.
export class Player {
  constructor(position, groundAt, obstacles = []) {
    this.position = position;
    this.groundAt = groundAt;
    this.obstacles = obstacles;
    this.reset(BEACH_START, false);
  }
  reset(start, board = false) {
    this.position.x = start.x; this.position.z = start.z;
    this.position.y = board ? 0 : this.groundAt(start.x, start.z, Infinity);
    this.yaw = start.yaw; this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0;
    this.boardEquipped = board; this.mode = board ? 'surf' : 'walk';
    this.diveDepth = 0; this.grounded = !board; this.jumpHeld = false;
    this.waterHeight = 0; this.depth = 0; this.steps = 0;
    this.flow = 0; this.carve = 0; this.turnAmount = 0;
  }
  toggleBoard() {
    this.boardEquipped = !this.boardEquipped;
    this.diveDepth = 0;
    // Mounting/dismounting retains direction but sheds excess surfing momentum.
    this.vx *= .28; this.vz *= .28; this.speed *= .28;
    return this.boardEquipped;
  }
  stop() { this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0; }
  update(dt, input, water) {
    if (dt <= 0) return;
    const p = this.position;
    const h = Number.isFinite(water.height) ? water.height : this.waterHeight;
    this.waterHeight = h;
    const previousMode = this.mode;
    let ground = this.groundAt(p.x, p.z, p.y);
    this.depth = h - ground;
    const afloat = previousMode !== 'walk';
    const inWater = this.depth > (afloat ? 1.05 : 1.35) && (afloat || p.y < h + .45);
    this.mode = inWater ? (this.boardEquipped ? 'surf' : 'swim') : 'walk';
    if (this.mode !== previousMode) { this.vy = 0; this.diveDepth = 0; }

    const forward = clamp(input.forward || 0, -1, 1);
    const strafe = clamp(input.strafe || 0, -1, 1);
    const turn = clamp(input.turn || 0, -1, 1);
    this.yaw += turn * (this.mode === 'surf' ? .7 + Math.min(this.speed, 10) * .055 : 1.8) * dt;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    if (this.mode === 'surf') {
      const nx = water.nx || 0, nz = water.nz || 0;
      const slope = clamp(nx * s + nz * c, -.6, .6);
      this.flow = damp(this.flow, Math.max(0, slope) * 2.5, 3, dt);
      this.turnAmount = damp(this.turnAmount, turn, 5, dt);
      this.carve = Math.abs(turn) * clamp(this.speed / 8, 0, 1);
      const thrust = (forward > 0 ? (input.fast ? 4.5 : 3) : 0) + slope * 4.2;
      this.speed = clamp(this.speed + (thrust - this.speed * (forward < 0 ? 2.5 : .16)
        - this.speed * this.speed * .015 - this.carve * .7) * dt, 0, input.fast ? 14 : 11);
      this.vx = s * this.speed; this.vz = c * this.speed;
    } else {
      this.flow = 0; this.carve = 0; this.turnAmount = 0;
      const maxSpeed = this.mode === 'walk' ? (input.fast ? 5.6 : 3.1) : (input.fast ? 2.8 : 1.8)*(input.swimScale??1);
      const n = Math.max(1, Math.hypot(forward, strafe));
      const vx = (s * forward - c * strafe) / n * maxSpeed;
      const vz = (c * forward + s * strafe) / n * maxSpeed;
      const rate = this.mode === 'walk' ? 13 : 3.5;
      this.vx = damp(this.vx, vx, rate, dt); this.vz = damp(this.vz, vz, rate, dt);
    }
    const oldX = p.x, oldZ = p.z;
    const nx = clamp(p.x + this.vx * dt, -350, 350);
    const nz = clamp(p.z + this.vz * dt, -250, 480);
    const nextGround = this.groundAt(nx, nz, p.y);
    const step = Math.max(.32, Math.hypot(nx - p.x, nz - p.z) * .85);
    if (this.mode !== 'walk' || nextGround <= Math.max(p.y, ground) + step) {
      p.x = nx; p.z = nz;
    }
    for (const obstacle of this.obstacles) {
      if (p.y > obstacle.top + .1) continue;
      const dx = p.x - obstacle.x, dz = p.z - obstacle.z;
      const distance = Math.hypot(dx, dz), radius = obstacle.radius + .28;
      if (distance < radius) {
        p.x = obstacle.x + (distance > .001 ? dx / distance : 1) * radius;
        p.z = obstacle.z + (distance > .001 ? dz / distance : 0) * radius;
      }
    }
    ground = this.groundAt(p.x, p.z, p.y);
    this.speed = Math.hypot(p.x - oldX, p.z - oldZ) / dt;
    this.steps += this.speed * dt;

    if (this.mode === 'walk') {
      if (input.up && !this.jumpHeld && this.grounded) { this.vy = 4.7; this.grounded = false; }
      this.vy -= 12 * dt;
      p.y += this.vy * dt;
      if (p.y <= ground) { p.y = ground; this.vy = 0; this.grounded = true; }
      else this.grounded = false;
    } else if (this.mode === 'swim') {
      const pitch = input.pitch || 0;
      const lookSwim = Math.abs(pitch) > .25 ? forward * Math.sin(pitch) : 0;
      const vertical = Number(!!input.up) - Number(!!input.down)
        + (this.diveDepth > .2 ? lookSwim : Math.min(0, lookSwim));
      this.diveDepth = clamp(this.diveDepth - vertical * (input.fast ? 2.4 : 1.6) * (input.swimScale??1) * dt,
        0, Math.max(0, h - ground - .4));
      const feet = Math.max(ground, h - 1.41 - this.diveDepth);
      p.y = this.diveDepth < .05 ? feet : damp(p.y, feet, 9, dt);
      this.grounded = false;
    } else {
      this.diveDepth = 0;
      p.y = damp(p.y, Math.max(ground, h + .08), 10, dt);
      this.grounded = false;
    }
    // A rising beach catches the feet even in the frame before the next mode transition.
    p.y = Math.max(ground, p.y);
    this.jumpHeld = !!input.up;
  }
}
