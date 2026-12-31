import * as E from '../engine/index.js';
import { Material, Texture, generateMipmaps } from '../engine/webgpu.js';
import { Noise2D, mulberry32, smoothstep } from '../util/Noise.js';
import { decodeImage } from '../engine/loaders/GLTF.js';
import { STATION } from './Observations.js';
import { BEACH_START } from './Player.js';
import { BEDS } from './Yard.js';

const tau = Math.PI * 2;

// Local transparent bakes of the Poly Haven models listed in CREDITS.md.
async function foliageMaterial(kind) {
  const url = new URL(`../../assets/vegetation/${kind}.webp`, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${kind}: ${response.status}`);
  const image = await decodeImage(await response.arrayBuffer(), 'image/webp');
  const tex = new Texture({ ...image, label:kind, format:'rgba8unorm-srgb', mips:7 });
  generateMipmaps(tex);
  const grass = kind === 'grass';
  return new Material({
    name: `coastal ${kind}`, side:'double', alphaTest:grass ? .21 : .32,
    roughness:.93, underwaterLighting:'none', localLightsCheap:true,
    textures:{ leaves:tex },
    vertex: /* wgsl */`
let root = v.model[3].xz;
let phase = dot(root, vec2f(0.47, 0.31)) - frame.time * 2.2;
let gust = 0.48 + 0.36 * sin(phase) + 0.16 * sin(phase * 2.7 + root.y);
let bend = frame.windDir * min(frame.windSpeed, 16.0) * gust * v.uv.y * v.uv.y * ${grass ? '0.015' : '0.008'};
v.worldOffset = vec3f(bend.x, 0.0, bend.y);`,
    surface: /* wgsl */`
let leaf = textureSample(leaves, smpLinearClamp, vec2f(in.uv.x, 1.0 - in.uv.y));
s.alpha = leaf.a;
s.albedo *= leaf.rgb / max(leaf.a, 0.55) * mix(0.42, 1.0, in.uv.y);
s.normal = normalize(vec3f(in.N.x, 0.85 + in.uv.y, in.N.z));
s.translucency = s.albedo * 0.075;`,
  });
}

// Tilt the sprays away from a shared root so they have volume even from above.
function tuft(count, width, height, tilt) {
  const planes = [];
  for (let i = 0; i < count; i++) {
    planes.push(new E.PlaneGeometry(width, height).translate(0, height/2, 0)
      .rotateX(tilt * (i + .5) / count).rotateY(i * 2.4));
  }
  return E.mergeGeometries(planes);
}

function coastalTree() {
  const trunk = [new E.CylinderGeometry(.09, .23, 5.4, 8).translate(0, 2.7, 0)];
  const crown = [];
  for (let i = 0; i < 7; i++) {
    const angle = i * 2.4, start = 2.35 + i * .46;
    const tilt = 1.13 - i * .145, length = 2.35 - i * .18;
    trunk.push(new E.CylinderGeometry(.037, .115, length, 5)
      .translate(0, length/2, 0).rotateX(tilt).translate(0, start, 0).rotateY(angle));
    crown.push(tuft(5, 3.65, 2.15, 1.24)
      .translate(0, start + Math.cos(tilt)*length - .3, Math.sin(tilt)*length)
      .rotateY(angle));
  }
  return { trunk:E.mergeGeometries(trunk), crown:E.mergeGeometries(crown) };
}

function addInstances(scene, geometry, material, plants, bark = false) {
  const mesh = new E.InstancedMesh(geometry, material, plants.length);
  const pose = new E.Object3D();
  plants.forEach(({x, y, z, width, height, angle, color}, i) => {
    pose.position.set(x, y, z);
    pose.rotation.y = angle;
    pose.scale.set(width, height, width);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    if (!bark) mesh.setColorAt(i, color);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

function clearing(x, z) {
  // Keep the beach approach and the footpath from the ramp to the lighthouse open.
  return (x > BEACH_START.x - 3 && x < STATION.x + 3 && Math.abs(z - STATION.z) < 3)
    || (Math.abs(x - 96) < 3 && z > -39)
    || (x > 95 && x < 123 && Math.abs(z + 36 + (x - 96)*.59) < 2.4)
    || Math.hypot(x - 123, z + 52) < 6.5;
}

export async function plantCoast(scene, colliders, heightAt, shoreZ) {
  const [grassMat, shrubMat, crownMat] = await Promise.all(['grass','shrub','tree'].map(foliageMaterial));
  const rand = mulberry32(413), noise = new Noise2D(274);
  const grass = [], shrubs = [], trees = [];
  // Each patch follows the curved high-water line. Keep some open sand between patches.
  function scatter(plants, patches, depth, spread, count, palette) {
    for (let i = 0; i < patches; i++) {
      const cx = rand()*840 - 420, inland = rand()*depth;
      const cover = noise.noise(cx*.035, inland*.045);
      if (cover < -.2 && rand() > .18) continue;
      const tone = new E.Color(palette[Math.floor(rand()*palette.length)]);
      for (let j = 0; j < count; j++) {
        const a = rand()*tau, r = Math.sqrt(rand()) * spread;
        const x = cx + Math.cos(a)*r, d = inland + Math.sin(a)*r*.7;
        const z = shoreZ(x) - d;
        if (d < 9 || z < -320 || clearing(x, z)) continue;
        const y = heightAt(x, z);
        const color = tone.clone().multiplyScalar(.74 + rand()*.48);
        let size;
        if (plants === grass) {
          size = (.35 + rand()*.72) * (.58 + .42*smoothstep(9, 23, d));
        } else if (plants === shrubs) {
          if (d < 16 + rand()*12) continue;
          size = .48 + rand()*1.36;
        } else {
          if (d < 29 + rand()*30 || Math.hypot(x-123, z+52) < 13) continue;
          size = (.58 + rand()*.8) * (.72 + .42*smoothstep(30, 120, d));
          colliders.push({x, z, radius:.21*size, top:y + 5*size});
        }
        plants.push({x, y:y - .09*size, z, width:size, height:size*(.78 + rand()*.47),
          angle:rand()*tau, color});
      }
    }
  }
  scatter(grass, 4600, 86, 3.6, 9, [0xe1edbf, 0xc3e7ac, 0xffedca, 0xd2e9b4]);
  scatter(shrubs, 2900, 245, 6, 5, [0xb5d69f, 0xc6deab, 0x9cccb7, 0xe8e098]);
  scatter(trees, 730, 305, 13, 5, [0x87babe, 0xa3bc95, 0x95bdaa, 0xbac084]);
  for(const [x,z] of [[1,181],[4,183],[17.5,186.5],[28,179],[20,165],[6,168]]){
    const y=heightAt(x,z),size=1.1+rand()*.48;
    trees.push({x,z,y:y-.15,width:size,height:size,angle:rand()*tau,color:new E.Color(0x96b89b)});
    colliders.push({x,z,radius:.21*size,top:y+size*5});
    for(let i=0;i<28;i++){
      const a=rand()*tau,r=rand()*3,s=.42+rand()*.63;
      const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
      if(BEDS.some(b=>Math.abs(px-b.x)<1.2&&Math.abs(pz-b.z)<1.1))continue;
      (i<4?shrubs:grass).push({x:px,z:pz,y:heightAt(px,pz)-.07,width:s,height:s,angle:a,color:new E.Color(0xbed891)});
    }
  }
  const tree = coastalTree();
  const bark = new Material({name:'coastal bark', color:0x594734, roughness:1});
  addInstances(scene, tuft(3, 1.52, 1, .5), grassMat, grass);
  addInstances(scene, tuft(7, 1.85, 1.17, 1.12), shrubMat, shrubs);
  addInstances(scene, tree.crown, crownMat, trees);
  addInstances(scene, tree.trunk, bark, trees, true);
}
