import * as E from '../engine/index.js';
import { Material, ShaderModule, UniformBlock, Texture, ComputeKernel, commonModule, loadGLB } from '../engine/webgpu.js';
import { COURSE } from './Race.js';
import { STATION } from './Observations.js';
import { BEACON, PORT, BEACH, PIER, BENDS } from './Harbor.js';
import { ENTRY_WIDTH, ZONE_WIDTH, ZONE_LENGTH } from './Carving.js';
import { makeBoard, makeCamera } from './Equipment.js';
import { makeArms, makeBody } from './Character.js';
import { plantCoast } from './Vegetation.js';
import { makeWreck } from './Wreck.js';
import { CAMP, RADII, islandHeight } from './Island.js';
import { makeIsland } from './IslandWorld.js';
import { HOUSE } from './Home.js';
import { makeFishing } from './FishingWorld.js';
import { makeLaunch } from './LaunchWorld.js';
export { setBoardSkin } from './Equipment.js';

export const shoreZ = x => -30 + .0008 * x * x;
export function heightAt(x, z) {
  const d = z - shoreZ(x);
  const hills = 27 * Math.exp(-(((x + 160) / 155) ** 2) - (((d + 205) / 95) ** 2))
    + 35 * Math.exp(-(((x - 210) / 130) ** 2) - (((d + 180) / 85) ** 2));
  return Math.max(islandHeight(x,z),-.066 * Math.max(-180, Math.min(900, d)) + 5 * Math.exp(-(((d + 95) / 60) ** 2)) + hills);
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
  let uv = ( xz - vec2f(${CAMP.x}.0,${CAMP.z}.0) ) / vec2f(${RADII.x}.0,${RADII.z}.0);
  return max(2.8 * (1.0 - dot(uv,uv)), -0.066 * clamp( d, -180.0, 900.0 ) + 5.0 * exp( -pow2( ( d + 95.0 ) / 60.0 ) ) + hills);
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

function makeExhibit(station) {
  const texture=new Texture({width:768,height:384,format:'rgba8unorm-srgb',label:'station photograph'});
  const frame=new E.Group();station.add(frame);
  const paper=new Material({name:'station print',lit:false,textures:{stationPrint:texture},
    surface:`s.albedo = textureSample(stationPrint, smpLinearClamp, vec2f(in.uv.x, 1.0-in.uv.y)).rgb * 1.7;`});
  for(const side of [1,-1]){
    const print=piece(frame,new E.PlaneGeometry(2.12,1.06),paper,0,1.65,.18*side);
    print.rotation.y=side===1?0:Math.PI;print.castShadow=false;
  }
  frame.visible=false;
  let revision=0;
  return async photo=>{
    const ticket=++revision;
    frame.visible=false;
    if(!photo)return;
    const image=new Image();image.src=photo.image;
    try {await image.decode();} catch {return;}
    if(ticket!==revision)return;
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=384;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#f2efdb';ctx.fillRect(0,0,768,384);
    const scale=Math.min(744/image.width,360/image.height),w=image.width*scale,h=image.height*scale;
    ctx.drawImage(image,(768-w)/2,(384-h)/2,w,h);
    texture.upload(ctx.getImageData(0,0,768,384).data);
    frame.visible=true;
  };
}

function makeRouteMarkers(scene,white,dark){
  const amber=new Material({name:'turn amber',color:0xff7a20,emissive:0x943600,side:'double'});
  const aqua=new Material({name:'trail aqua',color:0x46f4ce,emissive:0x16b59c,side:'double'});
  const turns=BENDS.map(zone=>{
    const root=new E.Group();scene.add(root);
    root.position.set(zone.x,0,zone.z);root.rotation.y=zone.yaw;root.visible=false;
    const paint=zone.side>0?amber:aqua;
    for(const side of [-1,1]){
      const x=side*ZONE_WIDTH;
      piece(root,new E.CylinderGeometry(.18,.44,1.6,8),paint,x,.25,ZONE_LENGTH);
      const pole=side*ENTRY_WIDTH;
      piece(root,new E.CylinderGeometry(.09,.14,4.6,8),white,pole,1.4);
      piece(root,new E.CylinderGeometry(.3,.45,1.4,8),paint,pole,.25);
      piece(root,new E.PlaneGeometry(2.4,1.45),paint,pole,3,-.15);
      for(const sign of [-1,1]){
        piece(root,new E.BoxGeometry(.86,.19,.07),white,pole,3+sign*.22,-.2).rotation.z=-zone.side*sign*.63;
      }
    }
    return root;
  });
  const pennants=new E.Group();scene.add(pennants);pennants.position.set(94.5,1.72,9);
  piece(pennants,new E.CylinderGeometry(.05,.085,5.3,10),dark,0,2.65);
  for(const [i,mat] of [amber,aqua].entries()){
    piece(pennants,new E.PlaneGeometry(2.3,.82),mat,-1.15,4.74-i*1.05);
    piece(pennants,new E.BoxGeometry(.28,.82,.025),white,-1.84,4.74-i*1.05);
  }
  pennants.visible=false;
  const ghost=Array.from({length:7},(_,i)=>{
    const root=new E.Group();scene.add(root);root.visible=false;
    const w=i===0?.54:.2;
    for(const side of [-1,1]){
      const arm=piece(root,new E.BoxGeometry(.13,.09,w*2.5),aqua,w*side*.7,0,0);
      arm.rotation.y=-side*.68;arm.castShadow=false;
    }
    return root;
  });
  return {turns,pennants,ghost};
}

function makeHarbor(scene,{red,white,dark}) {
  const signal=new Material({name:'beacon glass',color:0xffac53,emissive:0x43220a});
  const pole=new E.Group();scene.add(pole);pole.position.set(BEACON.x,0,BEACON.z);
  const floor=heightAt(BEACON.x,BEACON.z);
  piece(pole,new E.CylinderGeometry(.64,.9,.8,16),red,0,.25);
  piece(pole,new E.CylinderGeometry(.17,.24,3,12),white,0,1.9);
  piece(pole,new E.CylinderGeometry(.19,.21,.6,12),red,0,2.35);
  piece(pole,new E.CylinderGeometry(.42,.42,.8,12),signal,0,3.7);
  piece(pole,new E.ConeGeometry(.6,.4,12),dark,0,4.3);
  piece(pole,new E.CylinderGeometry(.045,.045,1-floor,8),white,0,(floor+1)/2);
  piece(pole,new E.BoxGeometry(1.35,1.45,1.35),red,0,floor+.8);
  piece(pole,new E.BoxGeometry(1.4,.32,1.4),signal,0,floor+1.15);
  const port=new E.Group();scene.add(port);port.position.set(PORT.x,0,PORT.z);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    piece(port,new E.SphereGeometry(.34,10,6),i%2?white:signal,10*Math.cos(a),.2,10*Math.sin(a));
  }
  port.visible=false;
  for(const p of [PIER,BEACH]){
    const y=p===PIER?1.725:heightAt(p.x,p.z);
    piece(scene,new E.CylinderGeometry(.075,.09,1.6,8),dark,p.x+1.2,y+.8,p.z);
    piece(scene,new E.BoxGeometry(.42,.35,.3),red,p.x+1.2,y+1.5,p.z);
  }
  return {signal,port,boxY:floor+1.15,...makeRouteMarkers(scene,white,dark)};
}

export async function buildWorld(scene, terrain, sim) {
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
let duneNoise = perlin2( in.P.xz * 0.18 );
let ripple = sin( in.P.z * 5.8 + duneNoise * 2.4 ) * 0.012;
let grain = ( hash21( in.P.xz * 160.0 ) - 0.5 ) * 0.025;
let inland = crescentShore( in.P.x ) - in.P.z;
let coverNoise = perlin2( in.P.xz * 0.045 ) + duneNoise * 0.48;
let grass = smoothstep( 12.0, 52.0, inland + coverNoise * 27.0 );
let turf = mix( vec3f( 0.075, 0.115, 0.043 ), vec3f( 0.24, 0.235, 0.092 ), smoothstep( -0.6, 0.65, coverNoise ) );
s.albedo = mix( vec3f( 0.59, 0.54, 0.43 ) + ripple + grain + duneNoise * 0.025, turf + grain * 2.0, grass );
let damp = max( wet.y, smoothstep( 0.25, -0.2, h ) );
s.albedo *= 1.0 - damp * 0.38;
s.roughness = mix( 0.96, 0.42, damp );
s.normal = normalize( s.normal + vec3f( sin( in.P.x * 94.0 ), 0.0, sin( in.P.z * 87.0 ) ) * 0.025 );
let foam = shoreSimSandFoam( in.P.xz, wet, h );
s.albedo = mix( s.albedo, vec3f( 0.85 ), foam );`
  });
  // Keep the old coast vertices and add tightly spaced rows through the walkable island.
  function axis(size,n,centre){
    const values=Array.from({length:n+1},(_,i)=>i*size/n-size/2).filter(v=>Math.abs(v-centre)>32);
    for(let i=-32;i<=32;i++)values.push(centre+i);
    return values.sort((a,b)=>a-b);
  }
  const xs=axis(2600,350,CAMP.x),zs=axis(2000,280,CAMP.z);
  const grid=new E.PlaneGeometry(2600,2000,xs.length-1,zs.length-1).rotateX(-Math.PI/2);
  const pos=grid.attributes.position.array;
  for(let j=0;j<zs.length;j++)for(let i=0;i<xs.length;i++){
    const k=(j*xs.length+i)*3;pos[k]=xs[i];pos[k+2]=zs[j];
  }
  const ground=piece(scene,grid,landMat);
  ground.frustumCulled=false; ground.staticVelocity=true; ground.castShadow=false;
  const white = new Material({name:'chalk white',color:0xe0e5da,roughness:.68});
  const red = new Material({name:'signal coral',color:0xb64832,roughness:.6});
  const dark = new Material({name:'painted iron',color:0x243d3c,roughness:.55,metalness:.3});
  const wood = new Material({name:'pier timber',color:0x7d8174,roughness:.85,
    surface: /* wgsl */`
let grain = sin( in.P.x * 92.0 + perlin2( in.P.xz * vec2f( 4.0, 0.5 ) ) * 8.0 );
let seams = smoothstep( 0.42, 0.49, abs( fract( ( in.P.z + 23.0 ) / 0.42 ) - 0.5 ) );
s.albedo *= 0.82 + grain * 0.09 - seams * 0.12;
let damp = 1.0 - smoothstep( 0.1, 1.5, in.P.y );
s.albedo *= 1.0 - damp * 0.27;
s.roughness = mix( 0.86, 0.52, damp );`});
  const stone = new Material({name:'coastal rock',color:0x78847c,roughness:.95,
    surface: /* wgsl */`
let rockNoise = perlin2( in.P.xz * 1.4 );
let crack = smoothstep( 0.015, 0.06, abs( sin( in.P.x * 3.0 + rockNoise * 5.0 ) ) );
s.albedo *= 0.76 + rockNoise * 0.23 + crack * 0.1;
let algae = ( 1.0 - smoothstep( -0.6, 0.9, in.P.y ) ) * ( 0.5 + rockNoise * 0.4 );
s.albedo = mix( s.albedo, vec3f( 0.10, 0.18, 0.09 ), algae );
s.roughness = mix( 0.94, 0.56, algae );`});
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
  const station = new E.Group();
  station.position.set(STATION.x,heightAt(STATION.x,STATION.z),STATION.z);
  scene.add(station);
  const stationGreen = new Material({name:'observation station enamel',color:0x376c5f,roughness:.48});
  for(const x of [-1.05,1.05]) piece(station,new E.BoxGeometry(.14,2.2,.16),wood,x,1.1);
  piece(station,new E.BoxGeometry(2.5,1.15,.14),stationGreen,0,1.65);
  piece(station,new E.BoxGeometry(2.2,.055,.02),white,0,2.08,.085);
  piece(station,new E.BoxGeometry(1.25,.07,.025),white,.35,1.78,.085);
  piece(station,new E.BoxGeometry(.9,.04,.025),white,.18,1.56,.085);
  const emblem=piece(station,new E.SphereGeometry(1,12,8),white,-.7,1.7,.1);
  emblem.scale.set(.22,.11,.035);
  const tail=piece(station,new E.ConeGeometry(.11,.2,3),white,-.94,1.7,.1);
  tail.rotation.z=-Math.PI/2;
  piece(station,new E.BoxGeometry(2.7,.12,.8),wood,0,2.3);
  piece(station,new E.CylinderGeometry(.075,.075,.18,8),red,1.04,2.48);
  colliders.push({x:STATION.x,z:STATION.z,radius:.9,top:station.position.y+2.4});
  const shellGeo=new E.SphereGeometry(1,8,5);
  const shellMat=new Material({name:'shell fragments',color:0xe5ded1,roughness:.73});
  const shells=new E.InstancedMesh(shellGeo,shellMat,96),shellPose=new E.Object3D();
  for(let i=0;i<96;i++){
    const x=48+(i*37%92),z=shoreZ(x)-4-(i*13%24);
    shellPose.position.set(x,heightAt(x,z)+.025,z);
    shellPose.scale.set(.035+(i%4)*.012,.018,.05+(i%3)*.015);
    shellPose.rotation.set(0,i*2.4,0);shellPose.updateMatrix();shells.setMatrixAt(i,shellPose.matrix);
  }
  shells.instanceMatrix.needsUpdate=true;shells.castShadow=false;scene.add(shells);
  // Deterministic rock clusters on the two headlands.
  for(let i=0;i<34;i++){
    const side=i%2?1:-1, x=side*(169+(i*17%60)), z=shoreZ(x)+(i*13%24)-5;
    const mesh=piece(scene,new E.IcosahedronGeometry(1,1),stone,x,heightAt(x,z)+.4,z);
    mesh.scale.set(1.3+(i*7%13)*.2,1+(i%5)*.35,1+(i*3%9)*.2);
    mesh.rotation.set(i*.3,i*1.7,i*.13); mesh.staticVelocity=true;
    colliders.push({x,z,radius:Math.max(mesh.scale.x,mesh.scale.z)*.83,top:mesh.position.y+mesh.scale.y});
  }
  await plantCoast(scene, colliders, heightAt, shoreZ);
  const island=makeIsland(scene,colliders,heightAt,{stone,wood,white,red,dark});
  const walkHeightAt=(x,z,feet=Infinity)=>{
    const floor=heightAt(x,z);
    if(island.home.root.visible&&Math.abs(x-HOUSE.x)<3.8){
      const front=HOUSE.z-z;
      if(Math.abs(front)<=3.2)return Math.max(floor,HOUSE.y);
      if(Math.abs(x-HOUSE.x)<1.3&&front>3.2&&front<4.24){
        const step=Math.floor((front-3.2)/.35);
        return Math.max(floor,HOUSE.y-.12-step*.14);
      }
    }
    if(Math.abs(x-96)<1.7&&z>=-36&&z<=14.6){
      const deck=z< -23?rampStart+(1.725-rampStart)*(z+36)/13:1.725;
      if(feet>=deck-.4)return Math.max(floor,deck);
    }
    return floor;
  };
  return {ground,landMat,colliders,walkHeightAt,station,wreck:makeWreck(scene,station,colliders,heightAt),
    island,
    fishing:makeFishing(scene,{white,red,dark,wood},heightAt,colliders),
    launch:makeLaunch(scene,{white,red,dark,stone}),
    displayPhoto:makeExhibit(station),harbor:makeHarbor(scene,{red,white,dark})};
}

export function makeSurfer(scene) {
  const root=new E.Group(); scene.add(root);
  const board=makeBoard(root);
  return {root,board};
}

export async function makeFirstPersonRig(scene,viewTexture) {
  const model=await loadGLB(new URL('../../assets/character/surfer.glb',import.meta.url));
  const root=new E.Group();scene.add(root);
  const arms=makeArms(root,model);
  const heldBoard=makeBoard(root);
  heldBoard.position.set(.68,-.72,-.42);heldBoard.rotation.set(.12,0,-.25);
  heldBoard.scale.setScalar(.8);
  const cameraProp=makeCamera(root,viewTexture);
  cameraProp.position.set(.42,-.29,-.82);
  cameraProp.visible=false;
  root.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  return {root,arms,heldBoard,cameraProp,body:makeBody(scene,model)};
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
    return {group,accent,arch,yaw};
  });
}
