const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fract = v => v - Math.floor(v);
const noise = n => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453);

export const SPECIES = [
  { id: 'sardine', name: '沙丁鱼', length: .36, height: .092, width: .052, beat: 9 },
  { id: 'mackerel', name: '鲭鱼', length: .72, height: .135, width: .078, beat: 6.5 },
  { id: 'bream', name: '鲷鱼', length: .53, height: .235, width: .09, beat: 4.5 },
];

export const VISITORS = [
  {id:'turtle',name:'绿海龟',length:1.65,area:'东湾浅礁',x:132,z:55,depth:2.9,rx:8,rz:5,rate:.11},
  {id:'manta',name:'蝠鲼',length:3.8,area:'西侧深湾',x:-78,z:137,depth:4.4,rx:15,rz:11,rate:.09},
];
// These four species are catchable resources rather than camera visitors. Their
// marine ids start after the two legacy visitors so old photo records retain
// their meaning across the expansion.
export const CAPTURE_SPECIES = [
  { id:'shrimp', name:'珊瑚虾', length:.42, height:.12, width:.07, beat:11, speed:.12 },
  { id:'crab', name:'岩蟹', length:.65, height:.22, width:.25, beat:5, speed:.065, bottom:true },
  { id:'octopus', name:'墨云章鱼', length:.96, height:.3, width:.22, beat:2.4, speed:.054 },
  { id:'urchin', name:'紫刺海胆', length:.43, height:.25, width:.25, beat:0, speed:0, bottom:true },
];
export const MARINE_SPECIES = [...SPECIES,...VISITORS,...CAPTURE_SPECIES];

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
  [2, -115, 155, 6, 4, 3, 6.4],
  [1, -76, 179, 5, 4, 3, 7.5],
  [5, 145, 74, 9, 5, 3, 2.6],
  [6, 176, 125, 7, 2, 1, 8.2],
  [7, -186, 91, 6, 4, 3, 4.9],
  [8, -205, 162, 8, 0, 0, 10],
];

export class FishSimulation {
  constructor(heightAt) {
    this.heightAt = heightAt;
    this.time = 0;
    this.schools = HABITATS.map(([species, x, z, count, rx, rz, depth], index) => ({
      species, x, z, count, rx, rz, depth, index, surface: 0,
      cx: x, cz: z, angle: 0, alert: 0, calmTime: 0, eventRemaining: 0, vortex: 0,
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
      const a = t * (MARINE_SPECIES[s.species].speed ?? (.075 + s.species * .014)) + s.index * .71;
      s.cx = s.x + Math.sin(a) * s.rx;
      s.cz = s.z + Math.sin(a * .83) * s.rz;
      s.angle = Math.atan2(Math.cos(a) * s.rx, Math.cos(a * .83) * s.rz * .83);
      const distance = player ? Math.hypot(player.x - s.cx, player.z - s.cz) : Infinity;
      const surfing = player?.mode === 'surf' || (!player?.mode && (player?.speed || 0) > 4);
      const disturbance = surfing ? .9 : clamp(((player?.speed || 0) - 1.1) / 1.7, 0, 1);
      const fear = clamp(1 - distance / (surfing ? 16 : 9), 0, 1) * disturbance;
      s.alert += (fear - s.alert) * (1 - Math.exp(-dt * (fear > s.alert ? 3 : .8)));
      const quiet = player?.mode === 'swim' && player.y < -.45 && player.speed < 1.3
        && distance < 22 && distance > 2.5 && s.alert < .2;
      if (s.eventRemaining > 0) {
        s.eventRemaining = Math.max(0, s.eventRemaining - dt);
        if (!s.eventRemaining) s.calmTime = 0;
      } else {
        s.calmTime = quiet ? s.calmTime + dt : Math.max(0, s.calmTime - dt * 2);
        if (s.species === 0 && s.calmTime >= 6) s.eventRemaining = 24;
      }
      const target = s.eventRemaining > 0 && s.alert < .35 ? 1 : 0;
      s.vortex += (target - s.vortex) * (1 - Math.exp(-dt * 1.5));
    }
    for (const f of this.fish) {
      if(f.trapped)continue;
      const s = f.school, sp = MARINE_SPECIES[f.species];
      const sn = Math.sin(s.angle), cs = Math.cos(s.angle);
      let x = s.cx + f.ox * cs + f.oz * sn;
      let z = s.cz - f.ox * sn + f.oz * cs;
      const orbit = t * .65 + f.phase, ring = 2.1 + noise(f.id + 23) * 2.2;
      x += (s.cx + Math.sin(orbit) * ring - x) * s.vortex;
      z += (s.cz + Math.cos(orbit) * ring - z) * s.vortex;
      let fx = 0, fz = 0;
      if (player && !sp.bottom) {
        const dx = x - player.x, dz = z - player.z, dist = Math.hypot(dx, dz);
        const quietSwim = player.mode === 'swim' && player.speed < 1.3;
        const fear = Math.max(0, 1 - dist / (quietSwim ? 2.2 : 6))
          * (1 + Math.min(player.speed || 0, 10) * .12);
        fx = dx / Math.max(dist, .1) * fear * 2.3;
        fz = dz / Math.max(dist, .1) * fear * 2.3;
      }
      const blend = 1 - Math.exp(-dt * 2);
      f.fleeX += (fx - f.fleeX) * blend;
      f.fleeZ += (fz - f.fleeZ) * blend;
      f.x = x + f.fleeX; f.z = z + f.fleeZ;
      const radius = sp.length * f.size * (sp.bottom ? .49 : Math.max(.27, sp.height * 1.9));
      // Leave a body-sized gap above the seabed and below sampled wave troughs.
      const floor = this.heightAt(f.x, f.z) + radius + (sp.bottom ? 0 : .24);
      const ceiling = Math.min(-1.5, s.surface - 1.1) - radius;
      f.visible = floor < ceiling && !this.caught?.has(f.id);
      f.y = sp.bottom ? floor : clamp(-s.depth + f.oy + Math.sin(t * .7 + f.phase) * .15
        + Math.sin(f.phase * 2 + t * .4) * .65 * s.vortex, floor, ceiling);
      const heading = s.angle + Math.sin(t * 1.1 + f.phase) * .09;
      const delta = Math.atan2(Math.sin(orbit + Math.PI / 2 - heading), Math.cos(orbit + Math.PI / 2 - heading));
      f.yaw = heading + delta * s.vortex + f.fleeX * .06;
      f.pitch = Math.cos(t * .7 + f.phase) * .025;
      f.roll = Math.sin(t * .9 + f.phase) * .045;
      if(sp.bottom){
        f.yaw=f.phase+(sp.speed?Math.sin(t*.6+f.phase)*.14:0);
        f.pitch=0;f.roll=0;
      }
    }
  }
}
