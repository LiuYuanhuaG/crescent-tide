import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {V,group,box,taper,mesh,loop,beam} from './Props.js';
import {MOORING,RELICS} from './Salvage.js';

export function makeSalvage(parent,{red,white,dark,lamp,glow,steel}){
  const root=group(parent),buoy=group(root,MOORING.x,0,MOORING.z);
  const timber=new Material({name:'flooded planking',color:0xb98351,emissive:0x523d27,roughness:.87});
  const brass=new Material({name:'salvage brass',color:0xf8ba50,emissive:0xff9a33,roughness:.36});
  const coral=new Material({name:'fan coral',color:0xed6f52,emissive:0xff5879});
  const ice=new Material({name:'blue anemone',color:0x77edfd,emissive:0x39e1ff});
  taper(buoy,red,0,.3,0,.81,1.12,.95);
  loop(buoy,white,0,.45,0,.95,.1).rotation.x=Math.PI/2;
  taper(buoy,steel,0,1.7,0,.045,.07,2.7);
  box(buoy,red,.77,2.53,0,1.56,.95,.05);
  box(buoy,white,.77,2.53,-.038,1.74,.18,.04).rotation.z=-.51;
  taper(buoy,lamp,0,3.18,0,.14,.19,.28);
  taper(buoy,dark,0,-8.6,0,.038,.04,17);
  for(let j=1;j<6;j++)taper(buoy,glow,0,-j*2.65,0,.085,.085,.2);

  // Two broken halves with an open lane between them.
  const ship=group(root,87,-17.55,247);
  ship.rotation.x=.066;
  for(const side of [-1,1]){
    const frame=(z,h)=>V(side*(4.2-.036*z*z+h*.33),h+.017*z*z,z);
    for(let i=-4;i<=4;i++){
      const z=i*2;
      if(!i||i===1||i===-3)continue;
      beam(ship,dark,frame(z,-.45),frame(z,3.6-(i%3)*.45),.28,.36);
      if(i===4)continue;
      for(let k=0;k<5;k++){
        if(i===-2&&k>1||i===2&&k===3)continue;
        const y=.24+k*.54;
        beam(ship,k===4?brass:timber,frame(z,y),frame(z+2,y),.54,.25);
      }
    }
    const mast=V(side*4,7.6,4);
    beam(ship,timber,V(side*3.4,0,5),mast,.34);
    beam(ship,dark,mast,V(side*2.4,2,-7),.061);
    beam(ship,dark,mast,V(side*2,2,8),.061);
    for(const z of [-7,-3,5]){
      const v=frame(z,1.55);
      const glass=taper(ship,glow,v.x,v.y,v.z,.23,.23,.26);
      glass.rotation.z=1.57;
      loop(ship,brass,v.x,v.y,v.z,.27,.052).rotation.y=1.57;
    }
    for(let j=0;j<5;j++){
      const fan=group(ship,side*(2.9+j*.81),.1,-7.7+j*3.65);
      for(let n=-2;n<=2;n++){
        const end=V(.37*n,1.3+.4*Math.cos(n+j),Math.sin(n)*.43);
        beam(fan,coral,V(),end,.106);
        beam(fan,coral,end,end.clone().add(V(n*.12,.43,0)),.06);
        mesh(fan,new E.IcosahedronGeometry(.075,0),ice,end.x+n*.12,end.y+.43,end.z);
      }
    }
  }
  beam(ship,timber,V(-4.8,6,4),V(4.8,6,4),.26);
  for(const x of [-3,3]){
    taper(ship,dark,x,5.55,4,.035,.035,.86);
    taper(ship,lamp,x,4.81,4,.17,.23,.58);
    taper(ship,brass,x,5.16,4,.12,.34,.23);
  }
  const bubbles=Array.from({length:22},(_,i)=>mesh(ship,new E.SphereGeometry(.035+.018*(i%4),8,5),ice));
  for(let i=0;i<12;i++){
    const plank=box(ship,timber,Math.sin(i)*1.1,.13,-7.6+i*1.36,5,.23,.78);
    plank.rotation.y=Math.sin(i*6.7)*.32;
  }
  const prizes=RELICS.map((point,i)=>{
    const base=group(root,point.x,point.y,point.z);
    box(base,timber,0,-1.17,0,1.8,1.2,1.35);
    for(const x of [-.67,.67])box(base,brass,x,-1.17,0,.095,1.25,1.4);
    const item=group(base);
    if(i===0){
      taper(item,brass,0,0,0,.22,.48,.68);
      taper(item,lamp,0,-.34,0,.48,.59,.13);
      loop(item,brass,0,.47,0,.15,.05);
      mesh(item,new E.SphereGeometry(.12,10,8),dark,0,-.43,0);
    }else if(i===1){
      taper(item,lamp,0,.1,0,.28,.28,.8);
      for(const sign of [-1,1]){
        taper(item,brass,0,.1+sign*.44,0,.35,.35,.13);
        taper(item,dark,.31*sign,.1,0,.038,.038,.9);
      }
    }else{
      loop(item,brass,0,.16,0,.59,.075);
      for(let j=0;j<3;j++)box(item,lamp,0,.16,0,.076,1.15,.06).rotation.z=j*Math.PI/3;
    }
    const ring=loop(item,lamp,0,-.38,0,1.05,.025);
    ring.rotation.x=Math.PI/2;
    return item;
  });
  return {buoy,update(r,time){
    root.visible=r.call==='salvage';
    if(!root.visible)return;
    bubbles.forEach((b,i)=>{
      const y=(time*1.22+i*2.61)%12;
      b.position.set((i%2?1:-1)*(3.2+.32*Math.sin(i+y)),y,-5+i%5+.32*Math.sin(y));
      b.scale.setScalar(Math.min(1,y,12-y));
    });
    prizes.forEach((item,i)=>{
      item.visible=!r.cargo.includes(i);
      item.position.y=.18+.11*Math.sin(2*time+i);
      item.rotation.y=.55*time;
    });
  }};
}
