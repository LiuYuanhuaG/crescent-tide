import * as E from '../engine/index.js';
import { Material } from '../engine/webgpu.js';
import { FishSimulation, MARINE_SPECIES } from './FishSimulation.js';
import { makeInvertebrate } from './Invertebrates.js';
import { Visitors } from './Visitors.js';

const palettes = [
  { back: [ .055, .23, .24 ], flank: [ .49, .68, .68 ], belly: [ .83, .88, .8 ], fin: [ .24, .38, .35 ] },
  { back: [ .045, .19, .22 ], flank: [ .42, .64, .65 ], belly: [ .79, .85, .77 ], fin: [ .12, .27, .24 ] },
  { back: [ .24, .29, .28 ], flank: [ .65, .65, .51 ], belly: [ .85, .81, .67 ], fin: [ .37, .37, .23 ] },

];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function makeFishGeometry(species) {
  const p = [], colors = [], uv = [], indices = [];
  const sp = MARINE_SPECIES[species], palette = palettes[species];
  if(species>=5)return makeInvertebrate(sp.id);
  const vertex = (x, y, z, color, type = 0) => {
    const i = p.length / 3;
    p.push(x, y, z); colors.push(...color); uv.push(z, type); return i;
  };
  const triangle = (a, b, c) => indices.push(a, b, c);
  const fin = (points, color = palette.fin) => {
    const vs = points.map(v => vertex(...v, color, 1));
    for (let i = 1; i < vs.length - 1; i++) triangle(vs[0], vs[i], vs[i + 1]);
  };
  const rings = [
    [-.43, .13], [-.36, .28], [-.25, .63], [-.10, .94],
    [.07, 1], [.23, .86], [.35, .56], [.43, .23], [.46, .04],
  ];
  const segments = 20;
  for (const [z, r] of rings) for (let j = 0; j <= segments; j++) {
    const a = j / segments * Math.PI * 2, h = Math.sin(a);
    const c = h > .12 ? mix(palette.flank, palette.back, Math.min(1, (h - .12) / .63))
      : mix(palette.flank, palette.belly, Math.min(1, (.12 - h) / .8));
    vertex(Math.cos(a) * sp.width * r, h * sp.height * r, z, c);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < segments; j++) {
    const a = k * (segments + 1) + j, b = a + segments + 1;
    triangle(a, a + 1, b); triangle(a + 1, b + 1, b);
  }
  // Forked caudal fin with a narrow peduncle and a concave trailing edge.
  fin([[0, .018, -.38], [0, sp.height * 1.55, -.7], [0, sp.height * .6, -.65],
    [0, 0, -.52], [0, -sp.height * .6, -.65], [0, -sp.height * 1.55, -.7], [0, -.018, -.38]]);
  const dorsal = sp.height * (species === 2 ? 1.65 : 1.9);
  fin([[0, sp.height * .82, .22], [0, dorsal, .03], [0, sp.height * 1.4, -.16], [0, sp.height * .6, -.29]]);
  if (species === 1) fin([[0, .075, -.23], [0, .14, -.29], [0, .04, -.37]]);
  fin([[0, -sp.height * .65, -.12], [0, -sp.height * 1.5, -.25], [0, -sp.height * .3, -.35]]);
  for (const side of [-1, 1]) {
    fin([[side * sp.width * .85, -.025, .18], [side * sp.width * 2.3, -.09, -.1],
      [side * sp.width * .45, -.055, -.15]]);
    // Eye rim and pupil are real geometry, merged into the same instanced draw.
    for (const [radius, offset, color] of [
      [.021, 0, [.68, .64, .34]], [.013, .006, [.009, .019, .02]], [.004, .014, [.85, .94, .9]],
    ]) {
      const cx = side * (sp.width * .67 + offset), cy = sp.height * .24, cz = .335;
      const base = p.length / 3, lat = 6, lon = 10;
      for (let y = 0; y <= lat; y++) for (let x = 0; x <= lon; x++) {
        const a = y / lat * Math.PI, b = x / lon * Math.PI * 2;
        vertex(cx + Math.cos(a) * radius * .42, cy + Math.sin(a) * Math.cos(b) * radius,
          cz + Math.sin(a) * Math.sin(b) * radius, color, 2);
      }
      for (let y = 0; y < lat; y++) for (let x = 0; x < lon; x++) {
        const a = base + y * (lon + 1) + x, b = a + lon + 1;
        triangle(a, b, a + 1); triangle(a + 1, b, b + 1);
      }
    }
  }
  const geometry = new E.BufferGeometry();
  geometry.setAttribute('position', new E.Float32BufferAttribute(p, 3));
  geometry.setAttribute('color', new E.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new E.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return geometry;
}

function makeFishMaterial(species) {
  return new Material({
    name: `${MARINE_SPECIES[species].id} scales`, vertexColors: true, side: 'double',
    color: 0xffffff, roughness: .32, metalness: .12, receiveShadows: true,
    attributes: { swim: 'vec2f', prev0: 'vec4f', prev1: 'vec4f', prev2: 'vec4f', prev3: 'vec4f' },
    varyings: { fishLocal: 'vec3f' },
    vertex: /* wgsl */`
o.fishLocal = v.position;
let tail = ${species>=5?'v.uv.x':'clamp( ( 0.24 - v.position.z ) / 0.94, 0.0, 1.0 )'};
let a = frame.time * ${MARINE_SPECIES[species].beat} + v.swim.x - v.position.z * 5.4;
let bend = sin( a ) * tail * tail * 0.13;
let slope = cos( a ) * -5.4 * tail * tail * 0.13 - sin( a ) * tail * 0.2766;
let prevBend = sin( a - frame.dt * ${MARINE_SPECIES[species].beat} ) * tail * tail * 0.13;
let prevPosition = v.position + vec3f( prevBend, 0.0, 0.0 );
v.position.x += bend;
v.normal = normalize( vec3f( v.normal.x, v.normal.y, v.normal.z - slope * v.normal.x ) );
// The engine's default instance path reuses the current matrix for motion vectors.
// Supply the previous instance transform and previous tail pose for TAA instead.
v.useWorld = true;
v.worldPos = ( v.model * vec4f( v.position, 1.0 ) ).xyz;
v.worldNormal = mat3x3f( v.model[0].xyz, v.model[1].xyz, v.model[2].xyz ) * v.normal;
v.prevWorldPos = ( mat4x4f( v.prev0, v.prev1, v.prev2, v.prev3 ) * vec4f( prevPosition, 1.0 ) ).xyz;
`,
    surface: /* wgsl */`
let p = in.vs.fishLocal;
if ( in.uv.y < 0.5 ) {
  let back = smoothstep( 0.0, ${MARINE_SPECIES[species].height * .6}, p.y );
  ${species === 1 ? `
  let stripe = smoothstep( 0.72, 0.9, sin( p.z * 95.0 + sin( p.y * 68.0 ) * 1.8 ) );
  s.albedo *= 1.0 - stripe * back * 0.72;` : species === 2 ? `
  let band = smoothstep( 0.92, 1.0, sin( p.z * 44.0 + p.y * 3.0 ) );
  s.albedo *= 1.0 - band * 0.18;
  let gold = exp( -pow( ( p.z - 0.32 ) * 35.0, 2.0 ) ) * smoothstep( 0.08, 0.18, p.y );
  s.albedo = mix( s.albedo, vec3f( 0.64, 0.44, 0.1 ), gold * 0.8 );` : `
  let spots = smoothstep( 0.9, 0.99, sin( p.z * 86.0 ) ) * exp( -pow( ( p.y - 0.023 ) * 90.0, 2.0 ) );
  s.albedo *= 1.0 - spots * 0.48;`}
  let gill = exp( -pow( ( p.z - 0.255 + p.y * p.y * 3.0 ) * 120.0, 2.0 ) );
  s.albedo *= 1.0 - gill * 0.46;
  let scalePattern = sin( p.z * 280.0 + sin( p.y * 260.0 ) ) * sin( p.y * 260.0 );
  s.roughness = 0.27 + scalePattern * 0.045;
  s.clearcoat = 0.3;
} else if ( in.uv.y > 1.5 ) {
  s.roughness = 0.16;
} else {
  s.roughness = 0.48;
}
`,
  });
}

export class MarineLife {
  constructor(scene, heightAt, query) {
    this.simulation = new FishSimulation(heightAt);
    this.query = query;
    this.querySlot = query.allocate('fish schools', this.simulation.schools.length);
    this.root = new E.Group(); this.root.name = 'Marine fish'; scene.add(this.root);
    this.visitors=new Visitors(this.root,query,heightAt);
    this.subjects=[...this.simulation.fish,...this.visitors.animals];
    this.transform = new E.Object3D();
    this.batches = [0,1,2,2,1,5,6,7,8].map((species, variant) => {
      const sp=MARINE_SPECIES[species];
      const members = this.simulation.fish.filter(f => (f.school.index===14?3:f.school.index===15?4:f.species)===variant);
      const geometry = makeFishGeometry(species);
      geometry.setAttribute('swim', new E.InstancedBufferAttribute(
        new Float32Array(members.flatMap(f => [f.phase, f.size])), 2));
      const previous = new E.InstancedInterleavedBuffer(new Float32Array(members.length * 16), 16);
      for (let i = 0; i < 4; i++)
        geometry.setAttribute('prev' + i, new E.InterleavedBufferAttribute(previous, 4, i * 4));
      const mesh = new E.InstancedMesh(geometry, makeFishMaterial(species), members.length);
      if(variant===3||variant===4)mesh.material.uniforms.color.value.setHex(variant===3?0xff9841:0xb29cff);
      mesh.name = sp.name; mesh.frustumCulled = false; mesh.castShadow = false;
      this.root.add(mesh);
      return { mesh, members, previous, variant };
    });
    this.writeTransforms(true);
  }
  update(dt, player, tracked) {
    for (const s of this.simulation.schools) {
      if (this.query.cpuValid) {
        const h = this.query.get(this.querySlot + s.index).height;
        if (Number.isFinite(h)) s.surface = h;
      }
    }
    if (dt > 0) {
      this.simulation.update(dt, player);
    }
    this.writeTransforms();
    this.visitors.update(dt,this.simulation.time,player,tracked);
    for (const s of this.simulation.schools)
      this.query.setPoint(this.querySlot + s.index, s.cx, s.cz);
  }
  writeTransforms(initial = false) {
    const o = this.transform;
    for (const {mesh, members, previous, variant} of this.batches) {
      previous.array.set(mesh.instanceMatrix.array);
      for (let i = 0; i < members.length; i++) {
        const f = members[i], size = MARINE_SPECIES[f.species].length * f.size * (variant===3||variant===4?1.3:1);
        o.position.set(f.x, f.y, f.z);
        o.rotation.set(f.pitch, f.yaw, f.roll, 'YXZ');
        o.scale.setScalar(f.visible ? size : 0); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      }
      if (initial) previous.array.set(mesh.instanceMatrix.array);
      mesh.instanceMatrix.needsUpdate = true;
      previous.needsUpdate = true;
    }
  }
}
