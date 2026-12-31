import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {V,group,mesh,taper,beam,box} from './Props.js';
import {WISHES} from './Festival.js';

export function makeFestival(parent,{wood,dark,gold}){
  const root=group(parent),sky=group(root),night=group(root);
  const colors=WISHES.map(({color,name})=>new Material({name,color,emissive:color}));
  const line=t=>V(3.84*t-1.92,4.65-2.4*t*(1-t),1.22);
  for(const side of [-1,1]){
    taper(root,wood,side*1.92,3.7,1.22,.035,.05,2);
    mesh(root,new E.SphereGeometry(.09,8,6),gold,side*1.92,4.72,1.22);
  }
  const flags=[];
  for(let i=1;i<=12;i++){
    const p=line(i/12);beam(root,dark,line((i-1)/12),p,.018);
    if(i===12)continue;
    const flag=group(root,p.x,p.y,p.z);
    const cloth=taper(flag,colors[i%3],0,-.18,0,.143,0,.36);
    cloth.scale.z=.06;flags.push(flag);
  }
  const lanterns=[];
  for(let i=0;i<12;i++){
    const light=group(sky),paper=taper(light,colors[0],0,0,0,.195,.15,.44);
    taper(light,gold,0,.24,0,.105,.196,.05);
    taper(light,gold,0,-.24,0,.155,.084,.06);
    box(light,gold,0,-.36,0,.042,.18,.04);
    lanterns.push({light,paper});
  }
  // Mount the lightbox on the customer side, below the countertop.
  box(night,dark,0,.73,1.28,1.84,.63,.11);
  for(const side of [-1,1]){
    box(night,gold,0,.73+side*.3,1.35,1.86,.035,.035);
    box(night,gold,side*.91,.73,1.35,.035,.6,.035);
    for(let j=0;j<3;j++)box(night,colors[1],side*(.43+j*.14),.73,1.36,.06,.11+j*.06,.04);
  }
  const nightLight=mesh(night,new E.IcosahedronGeometry(.21,0),colors[2],0,.73,1.36);
  const charms=colors.map((color,i)=>{
    const charm=group(root,(i-1)*.64,2.46,1.52);
    taper(charm,gold,0,-.09,0,.014,.014,.18);
    mesh(charm,new E.IcosahedronGeometry(.115,0),color,0,-.23,0);
    box(charm,gold,0,-.4,0,.038,.15,.04);
    return charm;
  });
  let lastWish=-1;
  return {root,sky,night,charms,update(r,time){
    const stage=r.stage;
    root.visible=stage>0;sky.visible=stage===3;
    night.visible=r.data.night.claimed;
    if(night.visible)nightLight.rotation.y=time;
    if(!root.visible)return;
    charms.forEach((charm,i)=>{
      charm.visible=!!r.data.night.records[i];
      if(charm.visible)charm.rotation.z=.15*Math.sin(time*2+i);
    });
    flags.forEach((flag,i)=>{flag.rotation.x=.25*Math.sin(time*3+i*.6);});
    if(!sky.visible)return;
    const wish=r.data.festival.wish;
    lanterns.forEach(({light,paper},i)=>{
      if(lastWish!==wish)paper.material=colors[wish];
      const u=(time*.089+i*.38197)%1;
      const size=Math.min(1,u*8,(1-u)*6);
      light.scale.set(size,size,size);
      light.position.set((i%2?1:-1)*(2.45+i%6*.48)+.26*Math.sin(time+i),1.7+u*7,-1.7-(i%4)*.82);
      light.rotation.z=.12*Math.sin(time*1.5+i);
    });
    lastWish=wish;
  }};
}
