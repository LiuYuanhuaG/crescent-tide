import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {V,group,mesh,box,taper,loop,beam} from './Props.js';
import {CALLS,STATIONS,rocks,course,wrap,target} from './Launch.js';
import {makeSalvage} from './SalvageWorld.js';
import {makeGrotto} from './GrottoWorld.js';

export function makeLaunch(scene,{white,dark,red,stone}){
  const paint=(name,color,emissive=0)=>new Material({name,color,emissive,roughness:.45});
  const blaze=paint('launch orange',0xf66c20),rubber=paint('rubber',0x132c35);
  const teal=paint('launch paint',0x196567),lamp=paint('signal lamp',0xffc565,0xff9c22);
  const glow=paint('navigation green',0x5fffc4,0x29cd85),steel=paint('handrails',0xaebcc0);
  const root=group(scene),hull=group(root);
  const salvage=makeSalvage(root,{red,white,dark,lamp,glow,steel});
  const grotto=makeGrotto(root,{stone,white,dark,teal,lamp,glow});
  box(hull,teal,0,.24,.5,2.4,.8,4.3);
  box(hull,white,0,.68,1.55,2.35,.14,2.5);
  for(const sign of [-1,1]){
    const a=V(sign*1.21,.72,-1.65),b=V(sign*1.21,.8,2.55),c=V(sign*.3,1.01,3.87);
    for(const [u,v] of [[a,b],[b,c]]){
      const mid=u.clone().lerp(v,.5),dir=v.clone().sub(u);
      const tube=taper(hull,blaze,mid.x,mid.y,mid.z,.24,.24,dir.length()+.21);
      tube.quaternion.setFromUnitVectors(V(0,1,0),dir.normalize());
      beam(hull,rubber,u.clone().add(V(0,.212,0)),v.clone().add(V(0,.212,0)),.088);
    }
    for(const z of [1.4,2.4])taper(hull,steel,sign,1.07,z,.021,.021,.66);
    beam(hull,steel,V(sign,1.4,1.4),V(sign,1.4,2.4),.045);
    beam(hull,steel,V(sign,1.4,2.4),V(sign*.3,1.46,3.55),.045);
    box(hull,sign>0?red:glow,sign*.34,1.26,3.54,.16,.12,.23);
  }
  taper(hull,white,0,.68,2.52,1.2,1.2,.15);
  box(hull,blaze,0,1,3.8,.83,.42,.48);
  box(hull,teal,0,.8,2.64,.97,.11,.89);
  box(hull,steel,0,.88,2.46,.28,.04,.08);
  box(hull,white,0,.84,1.32,1.72,.82,.43);
  box(hull,rubber,0,1.305,1.32,1.8,.11,.55);
  const dashboard=group(hull,0,1.06,1.01);dashboard.rotation.x=-.24;
  box(dashboard,dark,0,0,0,1.58,.39,.08);
  const hands=[];
  for(const x of [-.57,-.23]){
    const dial=group(dashboard,x,0,-.05);
    loop(dial,steel,0,0,0,.136,.015);
    taper(dial,rubber,0,0,0,.13,.13,.025).rotation.x=Math.PI/2;
    for(let i=-4;i<=4;i++){
      const a=i*.55;
      box(dial,i===-4?red:white,.105*Math.sin(a),.105*Math.cos(a),-.019,.009,.032,.01).rotation.z=-a;
    }
    const hand=group(dial);box(hand,lamp,0,.045,-.025,.012,.106,.01);hands.push(hand);
  }
  const wheel=group(hull,.22,1.08,.86);wheel.rotation.x=-.32;
  loop(wheel,rubber,0,0,0,.234,.03);
  for(let i=0;i<3;i++){
    const a=i*Math.PI*2/3;
    beam(wheel,steel,V(0,0,0),V(Math.sin(a)*.24,Math.cos(a)*.24,0),.035);
  }
  taper(wheel,teal,0,0,0,.075,.075,.09).rotation.x=Math.PI/2;
  box(wheel,lamp,0,.235,0,.034,.052,.06);
  for(let j=0;j<3;j++)box(dashboard,j===0?glow:blaze,.58,.1-j*.095,-.065,.12,.05,.03);

  const bases=STATIONS.map((p,i)=>{
    const base=group(root,p.x,0,p.z);
    taper(base,teal,0,.24,0,1.13,1.54,1.43);
    taper(base,white,0,.74,0,1.32,1.4,.21);
    taper(base,rubber,0,2.6,0,.18,.34,3.4);
    for(let j=0;j<3;j++)taper(base,white,0,1.4+j*.9,0,.35-j*.04,.36-j*.04,.32);
    taper(base,glow,0,4.42,0,.44,.44,.64);
    taper(base,teal,0,4.97,0,.03,.6,.47);
    if(i===2){
      taper(base,white,0,7,0,.1,.18,5);
      const rotor=group(base,0,9,-.38);
      for(let j=0;j<3;j++){
        const arm=group(rotor);arm.rotation.z=2*Math.PI*j/3;
        box(arm,white,0,1.37,0,.22,2.86,.12);box(arm,blaze,0,2.8,0,.2,.5,.12);
      }
      base.rotor=rotor;
    }
    return base;
  });
  for(const p of rocks){
    const rock=group(root,p.x,0,p.z);
    const high=p.i?4:11;
    mesh(rock,new E.IcosahedronGeometry(1,1),stone).scale.set(p.radius,high,p.radius);
    if(p.i)mesh(rock,new E.IcosahedronGeometry(1,1),white,0,high*.65,0).scale.set(4,1.6,4);
    else{
      const arch=mesh(rock,new E.IcosahedronGeometry(1,1),stone,0,high*.81,0);
      arch.scale.set(6,2.1,3.7);arch.rotation.z=p.side*.2;
    }
  }
  const raft=group(root);
  taper(raft,rubber,0,.17,0,1.85,1.6,.35);
  for(const y of [.32,.65])loop(raft,blaze,0,y,0,1.68,.235).rotation.x=Math.PI/2;
  for(const x of [-1.47,1.47])box(raft,white,x,.53,-.8,.27,.78,.49).rotation.y=x*.65;
  taper(raft,dark,-1.14,2,0,.042,.052,3.35);
  box(raft,blaze,-.59,3.31,0,1.08,.64,.04);
  box(raft,white,-.59,3.31,-.023,.25,.65,.01);
  const flare=mesh(raft,new E.SphereGeometry(.17,12,8),lamp,-1.14,3.81,0);
  const person=group(raft,.23,.46,0);
  taper(person,teal,0,.6,0,.27,.33,.96);
  box(person,blaze,0,.82,0,.67,.56,.5);
  box(person,white,0,.86,-.26,.69,.085,.02);
  const skin=paint('castaway',0xa56747);
  mesh(person,new E.SphereGeometry(.234,12,8),skin,0,1.37,0);
  taper(person,lamp,0,1.52,0,.14,.26,.21);
  const arm=group(person,.29,.95,0);
  box(arm,teal,0,.36,0,.15,.78,.15);
  mesh(arm,new E.SphereGeometry(.1,10,7),skin,0,.82,0);
  beam(person,teal,V(-.25,.97,0),V(-.62,.36,-.25),.15);
  const rope=box(root,lamp,0,0,0,.035,1,.035);
  const up=V(0,1,0),dir=V(),from=V(),to=V();
  return {root,raft,hull,update(g,slot,time){
    const r=g.harbor.run;
    root.visible=r?.mode==='launch';
    if(!root.visible)return;
    const p=g.position,diving=r.phase==='diving';
    salvage.update(r,time);
    grotto.update(r,time);
    if(r.cave)wave(grotto.buoy,4);
    if(r.call==='salvage')wave(salvage.buoy,4);
    if(diving){
      hull.position.x=r.anchor.x;hull.position.z=r.anchor.z;wave(hull,5);
    }else hull.position.set(p.x,p.y,p.z);
    hull.rotation.set(-Math.abs(r.speed)*.0017,diving?r.anchor.yaw:g.yaw,-r.turn*Math.abs(r.speed)*.003,'YXZ');
    wheel.rotation.z=r.turn*1.6;
    hands[0].rotation.z=-2.2+4.4*Math.abs(r.speed)/21;
    hands[1].rotation.z=wrap(course(p,target(r))-g.yaw);
    function wave(obj,index){
      const pos=obj.position;
      g.query.setPoint(slot+index,pos.x,pos.z);
      const h=g.query.cpuValid?g.query.get(slot+index).height:0;
      pos.y+=(Number.isFinite(h)?h-pos.y:0)*.38;
    }
    bases.forEach(wave);bases[2].rotor.rotation.z=time*.9;
    raft.visible=r.phase==='rescue'||r.phase==='haul';
    rope.visible=r.phase==='haul';
    if(!raft.visible)return;
    const dest=CALLS[r.call].raft;
    raft.position.x=dest.x;raft.position.z=dest.z;wave(raft,3);
    raft.rotation.y=course(p,dest);
    flare.scale.setScalar(1+.28*Math.sin(time*6));arm.rotation.z=-.5+Math.sin(time*4)*.47;
    if(rope.visible){
      from.set(0,1.12,3.85);hull.localToWorld(from);
      to.set(0,.7,-1.7);raft.localToWorld(to);
      dir.subVectors(to,from);rope.position.copy(from).lerp(to,.5);
      rope.scale.y=dir.length();rope.quaternion.setFromUnitVectors(up,dir.normalize());
    }
  }};
}
