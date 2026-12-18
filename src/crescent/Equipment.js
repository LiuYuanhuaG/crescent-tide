import * as E from '../engine/index.js';
import { Material } from '../engine/webgpu.js';

function part(parent, geometry, material, x=0, y=0, z=0) {
  const mesh=new E.Mesh(geometry,material);
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
  return mesh;
}
const rounded=(w,h,d,r=.012)=>new E.RoundedBoxGeometry(w,h,d,2,r);

export function makeBoard(parent) {
  const root=new E.Group();root.name='ivory longboard';parent?.add(root);
  const deck=new Material({name:'ivory surfboard',color:0xf0eee0,roughness:.32,
    surface: /* wgsl */`
let wax = hash21( in.uv * 180.0 );
s.roughness = 0.24 + wax * 0.18;
s.clearcoat = 0.55; s.clearcoatRoughness = 0.18;
s.albedo *= 0.96 + wax * 0.04;`});
  const stripe=new Material({name:'surfboard stripe',color:0xcb6346,roughness:.35,
    surface:'s.clearcoat = 0.5; s.clearcoatRoughness = 0.2;'});
  const black=new Material({name:'board traction and fins',color:0x203431,roughness:.83});
  const board=part(root,new E.SphereGeometry(1,48,24),deck,0,.06);
  board.scale.set(.43,.085,1.55);
  // Follow the curved deck rather than laying a floating rectangular stripe over it.
  const positions=[],indices=[],uvs=[];
  for(let i=0;i<=40;i++){
    const z=-1.43+i*2.86/40;
    for(const x of [-.058,.058]){
      positions.push(x,.062+.085*Math.sqrt(Math.max(0,1-(z/1.55)**2-(x/.43)**2)),z);
      uvs.push(x<0?0:1,i/40);
    }
    if(i<40){const k=i*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
  }
  const ribbon=new E.BufferGeometry();
  ribbon.setAttribute('position',new E.Float32BufferAttribute(positions,3));
  ribbon.setAttribute('uv',new E.Float32BufferAttribute(uvs,2));
  ribbon.setIndex(indices);ribbon.computeVertexNormals();part(root,ribbon,stripe);
  const pad=part(root,rounded(.29,.014,.42,.006),black,0,.134,-.87);
  pad.rotation.x=-.038;
  for(let i=0;i<5;i++){
    const offset=(i-2)*.068;
    part(root,new E.BoxGeometry(.25,.003,.008),deck,0,.1425+offset*.038,-.87+offset).rotation.x=pad.rotation.x;
  }
  for(const x of [-.24,0,.24]){
    const fin=new E.BufferGeometry(),z=x===0?-1.02:-.83,h=x===0?.25:.15;
    fin.setAttribute('position',new E.Float32BufferAttribute([
      -.012,0,.14,.012,0,.14,-.012,-h,-.12,.012,-h,-.12,-.012,0,-.22,.012,0,-.22,
    ],3));
    fin.setIndex([0,2,4,1,5,3,0,1,3,0,3,2,2,3,5,2,5,4,4,5,1,4,1,0]);
    fin.computeVertexNormals();part(root,fin,black,x,.015,z);
  }
  return root;
}

export function setBoardSkin(board,color) {
  board.traverse(o=>{if(o.material?.name==='surfboard stripe')o.material.color.setHex(color);});
}

export function makeCamera(parent,viewTexture) {
  const root=new E.Group();root.name='gold waterproof camera';parent?.add(root);
  const gold=new Material({name:'camera gold housing',color:0xe4b841,roughness:.34,
    surface:'s.clearcoat = 0.65; s.clearcoatRoughness = 0.18;'});
  const rubber=new Material({name:'camera textured rubber',color:0x183431,roughness:.76,
    surface:'s.roughness = 0.65 + hash21( in.uv * 140.0 ) * 0.2;'});
  const metal=new Material({name:'camera lens ring',color:0x899d9b,metalness:.8,roughness:.27});
  const glass=new Material({name:'camera coated optics',color:0x255e70,metalness:.38,roughness:.1,
    surface:'s.clearcoat = 1.0; s.clearcoatRoughness = 0.06;'});
  const dark=new Material({name:'camera optical aperture',color:0x06171d,roughness:.2});
  // The previous completed beauty pass is still available while drawing opaque props.
  // Crop around the optical axis to exclude the camera itself, including on tall screens.
  const screen=new Material({name:'camera rear display',color:0x549caa,lit:false,
    textures:viewTexture?{cameraFeed:viewTexture}:{},
    surface:viewTexture? /* wgsl */`
let dims = vec2f( textureDimensions( cameraFeed ) );
let crop = min( dims.x * 0.82, dims.y * 0.43 * 1.58 ) * vec2f( 1.0, 1.0 / 1.58 ) / dims;
let uv = vec2f( in.uv.x, 1.0 - in.uv.y );
let scene = textureSampleLevel( cameraFeed, smpLinearClamp, vec2f( 0.5, 0.47 ) + ( uv - 0.5 ) * crop, 0.0 ).rgb;
let d = abs( uv - 0.5 ) * vec2f( 1.58, 1.0 );
let reticle = 1.0 - smoothstep( 0.005, 0.014, abs( max( d.x, d.y ) - 0.055 ) );
let grid = step( 0.988, fract( uv.x * 3.0 ) ) + step( 0.988, fract( uv.y * 3.0 ) );
s.albedo = min( scene * 0.72, vec3f( 3.5 ) ) + vec3f( 0.01, 0.035, 0.04 ) + grid * 0.12 + reticle * 0.7;`:''});
  part(root,rounded(.294,.18,.118,.023),gold);
  part(root,rounded(.077,.183,.134,.022),rubber,.124,-.003,.002);
  part(root,rounded(.193,.133,.012,.012),rubber,-.034,-.006,.061);
  part(root,new E.PlaneGeometry(.171,.108),screen,-.034,-.006,.068);
  const dial=(radius,depth,material,x,y,z,axis='z')=>{
    const mesh=part(root,new E.CylinderGeometry(radius,radius,depth,32),material,x,y,z);
    if(axis==='z')mesh.rotation.x=Math.PI/2;
    return mesh;
  };
  dial(.073,.026,metal,-.025,0,-.065);
  dial(.068,.056,rubber,-.025,0,-.1);
  dial(.061,.009,gold,-.025,0,-.131);
  dial(.053,.008,glass,-.025,0,-.137);
  dial(.034,.002,dark,-.025,0,-.142);
  dial(.021,.003,glass,-.025,0,-.144);
  const glint=part(root,new E.SphereGeometry(1,12,8),metal,-.045,.02,-.146);
  glint.scale.set(.012,.004,.001);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const notch=part(root,new E.BoxGeometry(.003,.008,.038),metal,
      -.025+Math.sin(a)*.068,Math.cos(a)*.068,-.106);
    notch.rotation.z=-a;
  }
  part(root,rounded(.041,.023,.031,.007),metal,.096,.097,-.019);
  part(root,rounded(.025,.006,.021,.003),rubber,.096,.111,-.019);
  part(root,rounded(.044,.028,.007,.004),metal,-.096,.047,-.063);
  dial(.012,.005,rubber,.105,.043,.073);
  dial(.019,.006,metal,.105,-.003,.074);
  dial(.012,.008,rubber,.105,-.003,.078);
  dial(.006,.005,rubber,.103,-.045,.074);
  for(const x of [-.126,.063])for(const y of [-.07,.07]){
    dial(.0035,.002,metal,x,y,.06);
    part(root,new E.BoxGeometry(.004,.0008,.001),dark,x,y,.062);
  }
  const indicator=new Material({name:'camera status light',color:0x73e6ae,emissive:0x145132,roughness:.3});
  part(root,new E.SphereGeometry(.0035,8,6),indicator,.104,.07,.067);
  const strap=new E.TorusGeometry(.028,.004,6,20,Math.PI*1.7);
  const loop=part(root,strap,rubber,.176,-.017,.01);loop.scale.set(.65,1.8,1);
  return root;
}
