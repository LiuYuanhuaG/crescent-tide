import * as E from '../engine/index.js';
import { Material, ShaderModule, UniformBlock, Texture, ComputeKernel, commonModule } from '../engine/webgpu.js';
import { COURSE } from './Race.js';

export const shoreZ = x => -30 + .0008 * x * x;
export function heightAt(x, z) {
  const d = z - shoreZ(x);
  const hills = 27 * Math.exp(-(((x + 160) / 155) ** 2) - (((d + 205) / 95) ** 2))
    + 35 * Math.exp(-(((x - 210) / 130) ** 2) - (((d + 180) / 85) ** 2));
  return -.066 * Math.max(-180, Math.min(900, d)) + 5 * Math.exp(-(((d + 95) / 60) ** 2)) + hills;
}
export function makeTerrain() {
  const K = 2 / Math.sqrt(9.81 * .066), origin = -600, size = 1200, res = 512;
  const data = new Float32Array(res * res * 4);
  for (let j = 0; j < res; j++) for (let i = 0; i < res; i++) {
    const x = origin + (i + .5) / res * size, z = origin + (j + .5) / res * size;
    const len = Math.hypot(.0016 * x, 1), k = (j * res + i) * 4;
    data[k] = K * (20 - Math.sqrt(Math.max(z - shoreZ(x), .25)));
    data[k + 1] = .0016 * x / len; data[k + 2] = -1 / len; data[k + 3] = K * 19.5;
  }
  const module = new ShaderModule({
    name: 'crescentTerrain', deps: [commonModule],
    code: /* wgsl */`
fn crescentShore( x: f32 ) -> f32 { return -30.0 + 0.0008 * x * x; }
fn terrainHeightAt( xz: vec2f ) -> f32 {
  let d = xz.y - crescentShore( xz.x );
  let hills = 27.0 * exp( -pow2( ( xz.x + 160.0 ) / 155.0 ) - pow2( ( d + 205.0 ) / 95.0 ) )
    + 35.0 * exp( -pow2( ( xz.x - 210.0 ) / 130.0 ) - pow2( ( d + 180.0 ) / 85.0 ) );
  return -0.066 * clamp( d, -180.0, 900.0 ) + 5.0 * exp( -pow2( ( d + 95.0 ) / 60.0 ) ) + hills;
}
fn terrainNormalRock( p: vec2f ) -> vec4f {
  let e = 0.25;
  let dx = ( terrainHeightAt( p + vec2f( e, 0.0 ) ) - terrainHeightAt( p - vec2f( e, 0.0 ) ) ) / ( 2.0 * e );
  let dz = ( terrainHeightAt( p + vec2f( 0.0, e ) ) - terrainHeightAt( p - vec2f( 0.0, e ) ) ) / ( 2.0 * e );
  return vec4f( -dx, -dz, 0.0, 1.0 );
}
fn terrainNormalRockLevel( p: vec2f, level: f32 ) -> vec4f { return terrainNormalRock( p ); }
fn terrainShoreSample( xz: vec2f ) -> vec4f {
  let T = ${K} * ( 20.0 - sqrt( max( xz.y - crescentShore( xz.x ), 0.25 ) ) );
  let dir = normalize( vec2f( 0.0016 * xz.x, -1.0 ) );
  return vec4f( T, dir, ${K * 19.5} );
}
fn terrainUvOf( xz: vec2f ) -> vec2f { return ( xz + 600.0 ) / 1200.0; }
fn terrainSunShadowAt( p: vec3f ) -> f32 { return 1.0; }
`
  });
  return { module, origin, size, shoreRes: res, shoreField: { data, res }, cpu: { heightAt } };
}

export class PanoramaClouds {
  constructor() {
    this.uniforms = new UniformBlock('CrescentClouds', { coverage:['f32',.3] });
    this.texture = new Texture({label:'proceduralCloudPanorama',width:1024,height:512,format:'rgba16float',usage:['storage','sample'],sampler:'linearRepeat'});
    const noise = /* wgsl */`
fn ccHash( p: vec2f ) -> f32 { return fract( sin( dot( p, vec2f( 127.1, 311.7 ) ) ) * 43758.5453 ); }
fn ccNoise( p: vec2f ) -> f32 {
  let i = floor( p ); let f = fract( p ); let t = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( ccHash( i ), ccHash( i + vec2f( 1.0, 0.0 ) ), t.x ),
    mix( ccHash( i + vec2f( 0.0, 1.0 ) ), ccHash( i + vec2f( 1.0 ) ), t.x ), t.y );
}
fn ccFbm( p: vec2f ) -> f32 {
  var q = p; var a = 0.55; var n = 0.0;
  for ( var i = 0; i < 5; i++ ) { n += ccNoise( q ) * a; q = q * 2.03 + 7.4; a *= 0.48; }
  return n;
}`;
    this.bake = new ComputeKernel({
      label:'Cloud panorama bake', modules:[commonModule], bindings:{cloudOut:{storageTexture:this.texture}},
      workgroupSize:[8,8,1], code: /* wgsl */`${noise}
@compute @workgroup_size( WG_X, WG_Y, WG_Z )
fn main( @builtin( global_invocation_id ) id: vec3u ) {
  let uv = ( vec2f( id.xy ) + 0.5 ) / vec2f( 1024.0, 512.0 );
  let a = uv.x * 6.2831853;
  let radial = 1.0 / ( 0.18 + max( cos( uv.y * 3.1415926 ), 0.0 ) );
  let p = vec2f( cos( a ), sin( a ) ) * sin( uv.y * 3.1415926 ) * radial * 2.7 + vec2f( 0.7, 1.3 );
  let n = ccFbm( p + ccFbm( p * 0.4 ) * 2.0 );
  let detail = ccFbm( p * 4.0 );
  textureStore( cloudOut, vec2i( id.xy ), vec4f( n, detail, ccFbm( p + vec2f( 0.1, -0.2 ) ), 1.0 ) );
}`
    });
    this.bake.dispatch([128,64,1]);
    this.module = new ShaderModule({
      name:'crescentClouds',deps:[commonModule],uniforms:this.uniforms,uniformName:'cc',
      bindings:{ccPano:{texture:this.texture}},code: /* wgsl */`
fn cloudsSample( d: vec3f ) -> vec4f {
  let uv = vec2f( atan2( d.z, d.x ) / 6.2831853 + frame.time * 0.00012, acos( clamp( d.y, -1.0, 1.0 ) ) / 3.1415926 );
  let tex = textureSampleLevel( ccPano, smpLinearRepeat, uv, 0.0 );
  let cut = 0.74 - cc.coverage * 0.34;
  let dens = smoothstep( cut - 0.06, cut + 0.12, tex.r + ( tex.g - 0.5 ) * 0.12 );
  let alpha = dens * smoothstep( 0.015, 0.12, d.y ) * 0.96;
  let light = frame.sunColor * ( 0.24 + tex.b * 0.28 ) + frame.skyIrradiance * 1.6;
  return vec4f( light * alpha, 1.0 - alpha );
}
fn cloudsSampleView( d: vec3f ) -> vec4f { return cloudsSample( d ); }
fn cloudsSunTransmittance( t: f32 ) -> f32 { return t * smoothstep( 0.004, 0.04, t ); }
fn cloudsShadow( xz: vec2f ) -> f32 {
  let sun = normalize( vec3f( frame.sunDir.x + xz.x * 0.00007, 0.65, frame.sunDir.z + xz.y * 0.00007 ) );
  return mix( 0.7, 1.0, cloudsSample( sun ).a );
}`
    });
  }
}

function piece(parent, geometry, material, x=0, y=0, z=0) {
  const m = new E.Mesh(geometry, material); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m;
}
function bar(parent, a, b, radius, material) {
  const A = new E.Vector3(...a), B = new E.Vector3(...b), d=B.clone().sub(A);
  const mesh=piece(parent,new E.CylinderGeometry(radius,radius,d.length(),8),material);
  mesh.position.copy(A.add(B).multiplyScalar(.5));
  mesh.quaternion.setFromUnitVectors(new E.Vector3(0,1,0),d.normalize()); return mesh;
}

export function buildWorld(scene, terrain, sim) {
  const colliders=[];
  const landMat = new Material({
    name:'Crescent sand and dunes',roughness:.9,modules:[terrain.module,sim.module], color:0xc7bea1,
    vertex: /* wgsl */`
v.position.y = terrainHeightAt( v.position.xz );
let n = terrainNormalRock( v.position.xz );
v.normal = normalize( vec3f( n.x, 1.0, n.y ) );`,
    surface: /* wgsl */`
let h = in.P.y;
let wet = shoreSimSample( in.P.xz );
let ripple = sin( in.P.z * 8.0 + sin( in.P.x * 0.6 ) * 0.8 ) * 0.04;
let grain = hash21( in.P.xz * 120.0 ) * 0.035;
let grass = smoothstep( 2.0, 5.5, h ) * ( 0.6 + perlin2( in.P.xz * 0.045 ) * 0.4 );
s.albedo = mix( vec3f( 0.58, 0.52, 0.37 ) + ripple + grain, vec3f( 0.17, 0.25, 0.12 ), grass );
let damp = max( wet.y, smoothstep( 0.25, -0.2, h ) );
s.albedo *= 1.0 - damp * 0.38;
s.roughness = mix( 0.98, 0.26, damp );
let foam = shoreSimSandFoam( in.P.xz, wet, h );
s.albedo = mix( s.albedo, vec3f( 0.85 ), foam );`
  });
  const ground=piece(scene,new E.PlaneGeometry(2600,2000,350,280).rotateX(-Math.PI/2),landMat);
  ground.frustumCulled=false; ground.staticVelocity=true; ground.castShadow=false;
  const white = new Material({name:'chalk white',color:0xe0e5da,roughness:.68});
  const red = new Material({name:'signal coral',color:0xb64832,roughness:.6});
  const dark = new Material({name:'painted iron',color:0x243d3c,roughness:.55,metalness:.3});
  const wood = new Material({name:'pier timber',color:0x6e6456,roughness:.85,
    surface:'s.albedo *= 0.86 + 0.14 * sin( in.P.z * 15.0 + sin( in.P.x * 8.0 ) );'});
  const stone = new Material({name:'coastal rock',color:0x747d72,roughness:.95,
    surface:'s.albedo *= 0.85 + perlin2( in.P.xz * 1.4 ) * 0.23;'});
  // A small working lighthouse and timber jetty are entirely primitive geometry.
  const lighthouse = new E.Group(); lighthouse.position.set(123,heightAt(123,-52),-52); scene.add(lighthouse);
  piece(lighthouse,new E.CylinderGeometry(3.8,5.2,1.3,32),stone,0,.65);
  piece(lighthouse,new E.CylinderGeometry(2.4,3.4,15,32),white,0,8.5);
  piece(lighthouse,new E.CylinderGeometry(2.67,2.85,2.2,32),red,0,10.6);
  piece(lighthouse,new E.CylinderGeometry(3.1,3.1,.45,32),dark,0,16.2);
  piece(lighthouse,new E.CylinderGeometry(2.1,2.1,2.3,16),dark,0,17.4);
  piece(lighthouse,new E.ConeGeometry(3.2,2.6,32),red,0,19.6);
  const lamp = new Material({name:'lantern',color:0xe9d8aa,emissive:0x88662a});
  piece(lighthouse,new E.CylinderGeometry(1.55,1.55,1.8,16),lamp,0,17.4);
  for(let i=0;i<12;i++){
    const a=i/12*Math.PI*2;
    piece(lighthouse,new E.CylinderGeometry(.045,.045,1.1,6),dark,Math.cos(a)*3.05,16.9,Math.sin(a)*3.05);
  }
  const pier = new E.Group(); scene.add(pier);
  for(let j=0;j<90;j++){
    piece(pier,new E.BoxGeometry(3.4,.15,.36),wood,96,1.65,-23+j*.42);
  }
  for(let j=0;j<9;j++) for(const dx of [-1.45,1.45]){
    piece(pier,new E.CylinderGeometry(.12,.17,5,8),wood,96+dx,-.2,-22+j*4.5);
    piece(pier,new E.SphereGeometry(.13,8,5),white,96+dx,2.45,-22+j*4.5);
    colliders.push({x:96+dx,z:-22+j*4.5,radius:.17,top:2.6});
  }
  const rampStart=heightAt(96,-36),rampRise=1.725-rampStart;
  const ramp=piece(pier,new E.BoxGeometry(3.4,.16,Math.hypot(13,rampRise)),wood,
    96,(rampStart+1.725)/2-.08,-29.5);
  ramp.rotation.x=-Math.atan2(rampRise,13);
  colliders.push({x:123,z:-52,radius:5.2,top:heightAt(123,-52)+21});
  // Deterministic rock clusters on the two headlands.
  for(let i=0;i<34;i++){
    const side=i%2?1:-1, x=side*(169+(i*17%60)), z=shoreZ(x)+(i*13%24)-5;
    const mesh=piece(scene,new E.IcosahedronGeometry(1,1),stone,x,heightAt(x,z)+.4,z);
    mesh.scale.set(1.3+(i*7%13)*.2,1+(i%5)*.35,1+(i*3%9)*.2);
    mesh.rotation.set(i*.3,i*1.7,i*.13); mesh.staticVelocity=true;
    colliders.push({x,z,radius:Math.max(mesh.scale.x,mesh.scale.z)*.83,top:mesh.position.y+mesh.scale.y});
  }
  // Sparse dune grasses, gathered into a single mesh to keep draw calls low.
  const positions=[],normals=[],indices=[];
  for(let i=0;i<1600;i++){
    const x=Math.sin(i*127.1)*470, z=-55-((i*137)%145);
    const y=heightAt(x,z);
    if(y<2.3) continue;
    for(let b=0;b<3;b++){
      const a=i*1.2+b*2.1, w=.08, h=.4+(i%7)*.08;
      const k=positions.length/3, dx=Math.cos(a)*w,dz=Math.sin(a)*w;
      positions.push(x-dx,y,z-dz,x+dx,y,z+dz,x+.18,y+h,z+.1);
      normals.push(0,1,0,0,1,0,0,1,0); indices.push(k,k+1,k+2);
    }
  }
  const grassGeo=new E.BufferGeometry();
  grassGeo.setAttribute('position',new E.Float32BufferAttribute(positions,3));
  grassGeo.setAttribute('normal',new E.Float32BufferAttribute(normals,3));
  grassGeo.setIndex(indices);
  const grassMat=new Material({name:'dune grass',color:0x7b8855,side:'double',roughness:1});
  piece(scene,grassGeo,grassMat).staticVelocity=true;
  const walkHeightAt=(x,z,feet=Infinity)=>{
    const floor=heightAt(x,z);
    if(Math.abs(x-96)<1.7&&z>=-36&&z<=14.6){
      const deck=z< -23?rampStart+(1.725-rampStart)*(z+36)/13:1.725;
      if(feet>=deck-.4)return Math.max(floor,deck);
    }
    return floor;
  };
  return {ground,landMat,colliders,walkHeightAt};
}

function makeBoard(parent) {
  const root=new E.Group();parent.add(root);
  const deck=new Material({name:'ivory surfboard',color:0xf0eee0,roughness:.28,clearcoat:.5});
  const coral=new Material({name:'surfboard stripe',color:0xcb6346,roughness:.35});
  const black=new Material({name:'neoprene',color:0x172c2b,roughness:.85});
  const board=piece(root,new E.SphereGeometry(1,40,16),deck,0,.06);board.scale.set(.43,.085,1.55);
  const stripe=piece(root,new E.BoxGeometry(.12,.015,2.6),coral,0,.137);stripe.rotation.x=-.012;
  piece(root,new E.BoxGeometry(.065,.27,.35),black,0,-.12,-1);
  return root;
}

export function makeSurfer(scene) {
  const root=new E.Group(); scene.add(root);
  const board=makeBoard(root);
  const suit=new Material({name:'sea green wetsuit',color:0x375e59,roughness:.8});
  const black=new Material({name:'neoprene',color:0x172c2b,roughness:.85});
  const skin=new Material({name:'surfer skin',color:0xb78160,roughness:.88});
  const person=new E.Group();root.add(person);
  bar(person,[-.14,.18,-.48],[-.25,.58,-.22],.095,skin);
  bar(person,[-.25,.58,-.22],[0,.88,0],.13,black);
  bar(person,[.14,.18,.45],[.27,.57,.33],.095,skin);
  bar(person,[.27,.57,.33],[0,.88,0],.13,black);
  const torso=piece(person,new E.SphereGeometry(1,12,10),suit,0,1.12,0);torso.scale.set(.24,.38,.18);torso.rotation.z=.13;
  piece(person,new E.SphereGeometry(.16,14,12),skin,.05,1.65,.02);
  const hair=piece(person,new E.SphereGeometry(.166,12,8,0,Math.PI*2,0,Math.PI*.48),black,.05,1.7,.02);
  bar(person,[-.18,1.35,0],[-.55,1.18,.2],.07,suit);
  bar(person,[-.55,1.18,.2],[-.82,1.22,.36],.055,skin);
  bar(person,[.2,1.35,0],[.55,1.27,-.16],.07,suit);
  bar(person,[.55,1.27,-.16],[.8,1.34,-.26],.055,skin);
  return {root,person,board};
}

export function makeFirstPersonRig(scene) {
  const root=new E.Group();scene.add(root);
  const skin=new Material({name:'first person hands',color:0xb78160,roughness:.78});
  const suit=new Material({name:'first person sleeves',color:0x375e59,roughness:.82});
  const arms=[-1,1].map(side=>{
    const arm=new E.Group();root.add(arm);
    bar(arm,[side*.13,0,.13],[side*.035,-.04,-.33],.061,suit);
    bar(arm,[side*.035,-.04,-.33],[0,-.01,-.62],.048,skin);
    const hand=piece(arm,new E.SphereGeometry(1,12,8),skin,0,0,-.66);
    hand.scale.set(.055,.035,.10);
    arm.position.set(side*.32,-.45,-.15);
    return arm;
  });
  const heldBoard=makeBoard(root);
  heldBoard.position.set(.68,-.72,-.42);heldBoard.rotation.set(.12,0,-.25);
  heldBoard.scale.setScalar(.8);
  root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return {root,arms,heldBoard};
}

export function makeGates(scene) {
  return COURSE.map((p,i)=>{
    const group=new E.Group();group.position.set(p.x,0,p.z);scene.add(group);
    const previous=i?COURSE[i-1]:{x:p.x-40,z:p.z+24};
    const yaw=Math.atan2(p.x-previous.x,p.z-previous.z);
    group.rotation.y=yaw;
    const accent=new Material({name:`gate ${i}`,color:0x74a6a0,roughness:.48,emissive:0x062721});
    const white=new Material({name:`buoy ${i}`,color:0xe4eee6,roughness:.3});
    for(const x of [-7,7]){
      piece(group,new E.CylinderGeometry(.35,.52,1.2,16),white,x,.45);
      piece(group,new E.CylinderGeometry(.39,.47,.34,16),accent,x,.8);
      piece(group,new E.CylinderGeometry(.035,.035,2.3,6),white,x,2);
      const flag=piece(group,new E.PlaneGeometry(.85,.5),accent,x+.4,2.8);
      flag.material.side='double';
    }
    const arch=piece(group,new E.TorusGeometry(7,.045,5,64,Math.PI),accent,0,1.05);
    arch.castShadow=false;
    return {group,accent,arch};
  });
}
