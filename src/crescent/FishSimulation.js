const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fract = v => v - Math.floor(v);
const noise = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

export const SPECIES = [
  { id: 'sardine', name: '沙丁鱼', length: .36, height: .092, width: .052, beat: 9 },
  { id: 'mackerel', name: '鲭鱼', length: .72, height: .135, width: .078, beat: 6.5 },
  { id: 'bream', name: '鲷鱼', length: .53, height: .235, width: .09, beat: 4.5 },
];

// Permanent habitats, not a camera-attached effect. The first three are near the launch point.
export const HABITATS = [
  [1, -105, 110, 20, 3, 2, 3.4],
  [0, -97, 98, 44, 6, 3.5, 3.7],
  [2, -112, 101, 9, 4, 3, 4.7],
  [0, -66, 84, 36, 8, 5, 3.5],
  [1, -35, 63, 16, 7, 4, 3.2],
  [2, 6, 42, 10, 5, 4, 3],
  [0, 45, 66, 38, 8, 5, 3.8],
  [1, 87, 37, 16, 5, 3, 2.5],
  [2, 110, 17, 8, 3, 2, 1.9],
  [0, 127, 104, 32, 8, 5, 4.2],
  [1, 65, 145, 16, 9, 6, 4.7],
  [2, -145, 61, 10, 4, 3, 3],
  [0, -173, 145, 32, 7, 5, 4.5],
  [1, -30, 191, 16, 9, 6, 5],
];

export class FishSimulation {
  constructor(heightAt) {
    this.heightAt = heightAt;
    this.time = 0;
    this.schools = HABITATS.map(([species, x, z, count, rx, rz, depth], index) => ({
      species, x, z, count, rx, rz, depth, index, surface: 0,
      cx: x, cz: z, angle: 0,
    }));
    this.fish = [];
    for (const school of this.schools) for (let i = 0; i < school.count; i++) {
      const id = this.fish.length, a = i * 2.399963;
      const r = Math.sqrt((i + .5) / school.count) * (school.species === 0 ? 4.2 : 3.1);
      this.fish.push({
        id, school, species: school.species, phase: noise(id + 7) * TAU,
        size: .8 + noise(id + 89) * .4,
        ox: Math.cos(a) * r, oz: Math.sin(a) * r * .8,
        oy: (noise(id + 191) - .5) * .85,
        fleeX: 0, fleeZ: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0,
      });
    }
    this.update(0);
  }
  update(dt, player = null) {
    // Zero dt is also used for initialization; it must not move a paused population.
    this.time += dt;
    const t = this.time;
    for (const s of this.schools) {
      const a = t * (.075 + s.species * .014) + s.index * .71;
      s.cx = s.x + Math.sin(a) * s.rx;
      s.cz = s.z + Math.sin(a * .83) * s.rz;
      s.angle = Math.atan2(Math.cos(a) * s.rx, Math.cos(a * .83) * s.rz * .83);
    }
    for (const f of this.fish) {
      const s = f.school, sp = SPECIES[f.species];
      const sn = Math.sin(s.angle), cs = Math.cos(s.angle);
      const x = s.cx + f.ox * cs + f.oz * sn;
      const z = s.cz - f.ox * sn + f.oz * cs;
      let fx = 0, fz = 0;
      if (player) {
        const dx = x - player.x, dz = z - player.z, dist = Math.hypot(dx, dz);
        const fear = Math.max(0, 1 - dist / 6) * (1 + Math.min(player.speed || 0, 10) * .12);
        fx = dx / Math.max(dist, .1) * fear * 2.3;
        fz = dz / Math.max(dist, .1) * fear * 2.3;
      }
      const blend = 1 - Math.exp(-dt * 2);
      f.fleeX += (fx - f.fleeX) * blend;
      f.fleeZ += (fz - f.fleeZ) * blend;
      f.x = x + f.fleeX; f.z = z + f.fleeZ;
      const radius = sp.length * f.size * Math.max(.27, sp.height * 1.9);
      // Leave a body-sized gap above the seabed and below sampled wave troughs.
      const floor = this.heightAt(f.x, f.z) + radius + .24;
      const ceiling = Math.min(-1.5, s.surface - 1.1) - radius;
      f.visible = floor < ceiling;
      f.y = clamp(-s.depth + f.oy + Math.sin(t * .7 + f.phase) * .15, floor, ceiling);
      f.yaw = s.angle + Math.sin(t * 1.1 + f.phase) * .09 + f.fleeX * .06;
      f.pitch = Math.cos(t * .7 + f.phase) * .025;
      f.roll = Math.sin(t * .9 + f.phase) * .045;
    }
  }
}
