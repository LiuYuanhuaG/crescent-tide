import * as E from '../engine/index.js';
import { Material } from '../engine/webgpu.js';
import { SPECIES, VISITORS } from './FishSimulation.js';

function ellipsoid(group,material,x,y,z,w,h,l) {
  const mesh=new E.Mesh(new E.SphereGeometry(1,20,12),material);
  mesh.position.set(x,y,z);mesh.scale.set(w,h,l);group.add(mesh);
  return mesh;
}
const paint=(color,surface='')=>new Material({name:'marine visitor',roughness:.49,color,surface});
function turtle(root) {
  const skin=paint(0x93a56b,`
let tile = sin(in.uv.x * 65.0 + sin(in.uv.y * 32.0)) * sin(in.uv.y * 32.0);
s.albedo *= 0.76 + 0.23 * smoothstep(-0.5, 0.25, tile);`);
  const shell=paint(0x907344,`
let p = in.uv * vec2f(12.0,7.0);
let q = vec2f(p.x + 0.5 * floor(p.y), p.y);
let cell = abs(fract(q) - 0.5);
let d = max(cell.x, cell.x*0.5 + cell.y*0.88);
let seam = smoothstep(0.42,0.5,d);
s.albedo = mix(s.albedo * (0.7 + 0.16*sin(d*43.0)), vec3f(0.08,0.105,0.025), seam);
s.albedo += vec3f(0.12,0.1,0.035)*smoothstep(0.49,0.52,d);`);
  const pale=paint(0xe3d5a8),black=paint(0x121d1c);
  ellipsoid(root,shell,0,.06,-.08,.48,.27,.65);
  ellipsoid(root,pale,0,-.056,-.08,.49,.138,.66);
  ellipsoid(root,skin,0,0,.61,.164,.134,.245);
  ellipsoid(root,pale,0,-.054,.724,.144,.074,.15);
  const flippers=[];
  for(const side of [-1,1]){
    ellipsoid(root,black,side*.143,.044,.692,.026,.029,.036);
    ellipsoid(root,pale,side*.164,.054,.707,.008,.008,.009);
    const joint=new E.Group();root.add(joint);joint.position.set(side*.31,0,.27);
    ellipsoid(joint,skin,side*.305,-.046,-.08,.43,.052,.13).rotation.y=side*.39;
    ellipsoid(root,skin,side*.32,-.067,-.55,.135,.055,.245).rotation.y=-side*.53;
    flippers.push({joint,side});
  }
  return t=>{
    for(const {joint,side} of flippers){
      joint.rotation.z=side*(Math.sin(t*2.2)*.64-.19);
      joint.rotation.y=side*Math.cos(t*2.2)*.2;
    }
  };
}

function manta(root) {
  const dark=paint(0x193a50),white=paint(0xe4ece5),eyes=paint(0x050e13);
  const positions=[],indices=[],uv=[];
  for(let i=0;i<=40;i++)for(let j=0;j<=12;j++){
    const x=i/20-1,s=Math.abs(x),v=j/12;
    const front=.68-.82*s+.13*Math.sin(s*3.14);
    const back=-.95+.88*s-.12*s*s;
    positions.push(x*1.88,.25*(1-s)*Math.sin(v*Math.PI)-.08*s,back+(front-back)*v);
    uv.push(x,v);
    if(i&&j){const a=i*13+j;indices.push(a-14,a-13,a,a-14,a,a-1);}
  }
  const geometry=new E.BufferGeometry();
  geometry.setAttribute('position',new E.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new E.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const wing=new Material({name:'manta wings',side:'double',color:0x1c4057,roughness:.45,
    vertex:`let span = abs(v.uv.x);
v.position.y += sin(frame.time*1.7 - span*1.7) * span*span*0.62;`,
    surface:`let stripe = smoothstep(0.76,0.92,in.uv.y) * smoothstep(0.14,0.35,abs(in.uv.x));
s.albedo = mix(s.albedo, vec3f(0.53,0.67,0.64),max(stripe*0.8,step(in.N.y,0.0)));`});
  root.add(new E.Mesh(geometry,wing));
  ellipsoid(root,dark,0,0,0,.61,.225,.87);
  ellipsoid(root,white,0,-.082,.012,.585,.179,.836);
  ellipsoid(root,dark,0,0,-1.39,.023,.021,.99);
  ellipsoid(root,dark,0,.16,-.56,.041,.145,.17);
  for(const s of [-1,1]){
    ellipsoid(root,dark,s*.395,.015,.733,.1,.077,.34).rotation.y=-s*.22;
    ellipsoid(root,eyes,s*.495,.045,.452,.06,.06,.055);
  }
  return ()=>{};
}

export class Visitors {
  constructor(parent,query,heightAt) {
    this.heightAt=heightAt;this.query=query;
    this.slot=query.allocate('visitors',VISITORS.length);
    this.animals=VISITORS.map((sp,i)=>{
      const root=new E.Group();root.name=sp.name;parent.add(root);
      const animate=i===0?turtle(root):manta(root);
      return {species:SPECIES.length+i,root,animate,school:{index:-1-i,alert:0},
        size:1,visible:false,x:sp.x,y:-sp.depth,z:sp.z};
    });
  }
  update(dt,time,player,tracked) {
    this.animals.forEach((a,i)=>{
      const sp=VISITORS[i],t=time*sp.rate;
      const range=Math.hypot(player.x-a.x,player.z-a.z);
      const panic=range<10&&(player.mode==='surf'||player.speed>2);
      a.school.alert+=(Number(panic)-a.school.alert)*(1-Math.exp(-dt*1.5));
      a.x=sp.x+Math.sin(t)*sp.rx;a.z=sp.z+Math.cos(t)*sp.rz;
      const surface=this.query.cpuValid?this.query.get(this.slot+i).height:0;
      const floor=this.heightAt(a.x,a.z)+1.2;
      const ceiling=Math.min(-1.6,(Number.isFinite(surface)?surface:0)-1.3);
      a.y=Math.max(floor,Math.min(ceiling,-sp.depth+.35*Math.sin(t*2)-a.school.alert));
      // A sighting persists while the player is nearby, even across a migration window.
      a.visible=floor<ceiling&&(tracked===a.species||(time+i*90)%180<70||(a.visible&&range<32));
      a.root.visible=a.visible;
      a.root.position.set(a.x,a.y,a.z);
      a.root.rotation.set(.04*Math.sin(t*2),Math.atan2(Math.cos(t)*sp.rx,-Math.sin(t)*sp.rz),.07*Math.cos(t),'YXZ');
      a.animate(time);this.query.setPoint(this.slot+i,a.x,a.z);
    });
  }
}
