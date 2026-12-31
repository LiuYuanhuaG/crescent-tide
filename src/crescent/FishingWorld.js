import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {V,group,mesh,box,taper,loop,beam} from './Props.js';
import {PROJECTS} from './Fishing.js';

export function makeFishing(scene,{white,red,dark,wood},heightAt,colliders){
  const amber=new Material({name:'reel brass',color:0xf2b050,roughness:.4,metalness:.38});
  const floatPaint=new Material({name:'fishing float',color:0xfc5129,emissive:0xd62806});
  const wire=new Material({name:'fishing line',color:0xf4edcf,emissive:0x6f674e});
  const gear=group(scene),rod=group(gear);
  const base=V(-.42,-.53,.42),tip=V(-.44,.25,2.9);
  beam(rod,wood,base,V(-.42,-.33,1.06),.067);
  beam(rod,dark,V(-.42,-.36,.96),tip,.024);
  for(let i=1;i<=5;i++){
    const p=base.clone().lerp(tip,i/5);
    loop(rod,amber,p.x,p.y+.03,p.z,.034,.007);
    beam(rod,red,p,p.clone().add(V(0,.012,.04)),.031);
  }
  const spool=taper(rod,amber,-.42,-.39,1.13,.094,.094,.1);
  spool.rotation.z=Math.PI/2;
  loop(rod,dark,-.36,-.39,1.13,.1,.015).rotation.y=Math.PI/2;
  const float=group(gear);
  taper(float,white,0,.12,0,.065,.074,.41);
  taper(float,floatPaint,0,.41,0,.045,.066,.2);
  mesh(float,new E.SphereGeometry(.128,12,8),floatPaint,0,.08,0);
  const ring=loop(float,wire,0,.04,0,.42,.014);ring.rotation.x=Math.PI/2;
  const line=box(gear,wire,0,0,0,.006,1,.006);
  const site=id=>{
    const {x,z}=PROJECTS.find(p=>p.id===id);
    return group(scene,x,heightAt(x,z),z);
  };
  const stand=site('stand');
  box(stand,wood,0,.45,0,3,1.25,1.28);
  for(const x of [-1.38,1.38])box(stand,dark,x,1.23,0,.1,2.9,.1);
  for(let i=-4;i<=4;i++){
    const m=i%2?white:red;
    box(stand,m,i*.4,2.61,0,.403,.08,2.15).rotation.x=-.16;
    box(stand,m,i*.4,2.33,-1.02,.4,.28,.08);
  }
  for(let i=-2;i<=2;i++){
    const x=i*.55;
    const body=mesh(stand,new E.SphereGeometry(1,12,6),i%2?white:amber,x,1.17,0);
    body.scale.set(.18,.11,.37);
    taper(stand,red,x,1.17,.42,.16,.024,.22).rotation.x=Math.PI/2;
    mesh(stand,new E.SphereGeometry(.035,6,4),dark,x,1.26,-.19);
  }
  const bait=site('bait');
  box(bait,dark,0,.56,0,2,1.36,1.14);
  box(bait,white,0,1.26,0,2.1,.1,1.21);
  for(const i of [-1,0,1]){
    taper(bait,[white,red,amber][i+1],i*.56,1.56,0,.21,.23,.54);
    taper(bait,wood,i*.56,1.86,0,.227,.227,.08);
  }
  const stalls=[{obj:stand,id:'stand',radius:1.25},{obj:bait,id:'bait',radius:.91}];
  for(const s of stalls){
    s.wall={x:s.obj.position.x,z:s.obj.position.z,radius:s.radius,top:-100};
    colliders.push(s.wall);
  }
  const up=V(0,1,0),dir=V(),a=V(),b=V();
  return {gear,stand,bait,update(g,slot,time){
    const f=g.voyage.fishing;
    for(const s of stalls){
      s.obj.visible=f.book.has(s.id);s.wall.top=s.obj.visible?s.obj.position.y+2.7:-100;
    }
    gear.visible=f.active;
    if(!gear.visible)return;
    const s=g.harbor.run.line,bite=s?.phase==='bite',reel=s?.phase==='reel';
    gear.position.copy(g.camera.position);
    rod.rotation.x=.015*Math.sin(time*2)+(reel?(s.tension-45)*.002:bite?.1:0);
    const dist=s?10-(s.progress||0)*4.2:3.6;
    const offset=reel?Math.sin(time*3)*.86:0;
    g.query.setPoint(slot,g.position.x+offset,g.position.z+dist);
    const wave=g.query.cpuValid?g.query.get(slot).height:0;
    float.position.set(offset,(Number.isFinite(wave)?wave:0)-gear.position.y-(bite?.39:0),dist);
    ring.visible=!!s;ring.scale.setScalar(bite?1.8+Math.sin(time*15)*.4:1+.12*Math.sin(time*3));
    if(bite)ring.position.y=.45;else ring.position.y=.04;
    a.copy(tip).applyQuaternion(rod.quaternion);b.copy(float.position);b.y+=.48;
    dir.subVectors(b,a);line.position.copy(a).lerp(b,.5);line.scale.y=dir.length();
    line.quaternion.setFromUnitVectors(up,dir.normalize());
  }};
}
