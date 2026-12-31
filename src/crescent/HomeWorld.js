import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {V,group,box,taper,loop,beam,mesh} from './Props.js';
import {HOUSE,SLOTS} from './Home.js';
import {GEMS} from './Island.js';
import {JEWELS} from './Grotto.js';

export function makeHome(parent,colliders,{wood,white,dark,teal,red,gold,lamp,sail}){
  const paint=(name,color,emissive=0)=>new Material({name,color,emissive,roughness:.64});
  const cedar=paint('oiled cedar',0xae6538),linen=paint('oat linen',0xffdfac);
  const leaf=paint('palm',0x459049),roof=paint('sea tiles',0x226271);
  const light=paint('porch lantern',0xffcc75,0xff9734);
  const root=group(parent,HOUSE.x,HOUSE.y,HOUSE.z);
  const walls=[];
  function block(x,z,radius,top=3.2){
    const obstacle={x:HOUSE.x+x,z:HOUSE.z+z,radius,top:-100};
    walls.push({obstacle,top:HOUSE.y+top});colliders.push(obstacle);
    return obstacle;
  }
  for(let i=-5;i<=5;i++){
    block(i*.69,3.02,.34);
    if(Math.abs(i)>1)block(i*.69,-2.46,.34);
  }
  box(root,wood,0,-.2,0,7.6,.38,6.4);
  for(let i=-5;i<=5;i++)box(root,cedar,0,-.05,i*.58,7.58,.1,.56);
  for(let i=0;i<3;i++)box(root,wood,0,-.19-i*.14,-3.35-i*.35,2.6,.14,.38);
  for(const side of [-1,1]){
    for(let i=0;i<=8;i++)block(side*3.63,-2.46+i*.68,.32);
    for(const z of [-2.49,.23,3.03]){
      box(root,cedar,side*3.63,.71,z,.24,5.4,.24);
      box(root,white,side*3.63,1.62,z,.26,3.24,.26);
    }
    for(const y of [.46,2.89]){
      box(root,teal,side*3.63,y,.25,.14,.89,5.45);
      box(root,teal,side*2.37,y,-2.48,2.54,.89,.16);
    }
    for(const y of [.92,2.48]){
      box(root,white,side*3.63,y,.25,.21,.12,5.55);
      box(root,white,side*2.37,y,-2.48,2.54,.12,.22);
    }
    box(root,white,side*1.09,1.62,-2.49,.2,3.24,.23);
    box(root,white,side*2.3,1.7,-2.49,.08,1.6,.12);
    box(root,white,side*3.6,1.7,1.63,.12,1.6,.08);
    box(root,roof,side*2.04,4.02,0,4.67,.19,7.43).rotation.z=-side*.46;
    for(let i=-5;i<=5;i++)box(root,teal,side*2.06,4.13,i*.71,4.66,.08,.09).rotation.z=-side*.46;
    beam(root,white,V(0,5.08,-3.76),V(side*4.18,3,-3.76),.18);
    taper(root,dark,side*1.57,2.86,-2.89,.026,.026,.7);
    taper(root,light,side*1.57,2.4,-2.89,.16,.22,.42);
    taper(root,cedar,side*1.57,2.68,-2.89,.064,.28,.14);
  }
  for(let i=0;i<10;i++){
    const w=7.35-i*.75;
    for(const z of [-2.48,3.02])box(root,teal,0,3.12+i*.193,z,w,.2,.15);
  }
  box(root,white,0,3.07,-2.52,7.63,.18,.19);
  loop(root,gold,0,3.91,-2.6,.52,.068);
  taper(root,roof,0,3.91,-2.6,.48,.48,.09).rotation.x=Math.PI/2;
  for(const angle of [0,Math.PI/2])box(root,white,0,3.91,-2.68,.08,.95,.05).rotation.z=angle;
  for(const y of [.49,2.83])box(root,teal,0,y,3.02,7.32,.96,.16);
  for(const x of [-2.38,-1.18,0,1.18,2.38])box(root,white,x,1.68,3.02,.1,1.55,.18);
  for(const y of [1,2.37])box(root,white,0,y,3.02,7.32,.1,.22);
  box(root,linen,0,.016,-.1,2.45,.025,3.66);
  for(const i of [-1,1])box(root,red,0,.034,-.1+i*1.6,2.42,.016,.078);
  const canopy=group(root),festival=group(root);
  for(let i=-9;i<=9;i++){
    const m=i%2===0?linen:sail;
    box(canopy,m,i*.4,3.01,-3.16,.403,.07,1.53).rotation.x=-.16;
    box(canopy,m,i*.4,2.78,-3.9,.4,.24,.07);
    if(i%2===0)mesh(festival,new E.SphereGeometry(.09,8,6),i%4?light:lamp,i*.4,4.84-.2*Math.abs(i),-3.84);
  }
  taper(festival,cedar,0,5.67,0,.04,.067,1.61);
  box(festival,red,.59,6.16,0,1.15,.46,.052);
  mesh(festival,new E.SphereGeometry(.115,10,6),gold,0,6.54,0);
  const plinth=group(root,0,0,2.07);
  block(0,2.07,.59,1.18);
  taper(plinth,cedar,0,.49,0,.41,.56,1);
  for(const y of [.1,.92])taper(plinth,gold,0,y,0,.56,.57,.07);
  taper(plinth,white,0,1,0,.67,.61,.115);
  const display=group(plinth,0,1.57,0);
  const stoneMat=paint('home exhibit',0xffffff);
  const jewel=mesh(display,new E.IcosahedronGeometry(.365,0),stoneMat);
  jewel.scale.y=1.34;
  const bell=group(display),lens=group(display),star=group(display);
  taper(bell,gold,0,0,0,.145,.34,.45);taper(bell,gold,0,-.24,0,.33,.41,.1);
  loop(bell,gold,0,.31,0,.09,.025);
  taper(lens,light,0,0,0,.2,.2,.55);
  for(const sign of [-1,1])taper(lens,gold,0,.3*sign,0,.27,.28,.1);
  loop(star,gold,0,0,0,.43,.043);
  for(let i=0;i<3;i++)box(star,light,0,0,0,.043,.86,.06).rotation.z=i*Math.PI/3;
  const models={};
  for(const id of ['chair','palm','tea','lamp','books','sofa'])models[id]=group(root);
  for(const [seat,width,cloth] of [[models.sofa,1.71,red],[models.chair,1.06,sail]]){
    box(seat,cedar,0,.31,0,width,.27,.95);
    box(seat,linen,0,.53,-.07,width-.19,.19,.78);
    box(seat,cloth,0,.94,.37,width,.81,.22).rotation.x=.1;
    for(const s of [-1,1]){
      box(seat,cloth,s*(width/2-.085),.67,0,.18,.31,.98);
      for(const z of [-.36,.36])box(seat,cedar,s*(width/2-.14),.22,z,.13,.46,.13);
    }
  }
  taper(models.palm,red,0,.345,0,.39,.24,.69);
  taper(models.palm,cedar,0,1.07,0,.047,.096,1);
  for(let i=0;i<9;i++){
    const frond=group(models.palm,0,1.48,0);frond.rotation.y=i*2.4;
    const part=mesh(frond,new E.IcosahedronGeometry(1,1),leaf,0,.11,.39);
    part.scale.set(.18,.073,.53);part.rotation.x=-.25-.51*Math.sin(i);
  }
  taper(models.tea,cedar,0,.34,0,.28,.37,.68);
  taper(models.tea,linen,0,.72,0,.73,.73,.1);
  for(const x of [-.34,.34])taper(models.tea,teal,x,.87,0,.11,.09,.21);
  taper(models.tea,red,0,.94,.14,.16,.21,.33);
  taper(models.lamp,cedar,0,.88,0,.04,.12,1.76);
  taper(models.lamp,gold,0,.14,0,.24,.42,.28);
  taper(models.lamp,light,0,1.75,0,.31,.34,.65);
  taper(models.lamp,teal,0,2.21,0,.05,.49,.33);
  for(const x of [-.65,.65])box(models.books,cedar,x,1,0,.11,2,.56);
  for(let i=0;i<4;i++){
    box(models.books,cedar,0,.09+i*.63,0,1.31,.09,.56);
    if(i<3)for(let j=0;j<7;j++){
      const h=.38+.13*Math.sin(i+j);
      box(models.books,[teal,linen,red,sail][(i+j)%4],-.49+j*.15,.14+i*.63+h/2,0,.14,h,.36);
    }
  }
  const slots=SLOTS.map(s=>block(s.x,s.z,.61,1.6));
  return {root,display,models,festival,canopy,update(h,time){
    root.visible=h.level>0;
    if(!root.visible)return;
    for(const w of walls)w.obstacle.top=w.top;
    canopy.visible=h.level>=2;festival.visible=h.level>=3;
    for(const obj of Object.values(models))obj.visible=false;
    h.layout.forEach((item,i)=>{
      if(!item){slots[i].top=-100;return;}
      const s=SLOTS[i],obj=models[item.id];
      obj.visible=true;obj.position.set(s.x,0,s.z);obj.rotation.y=item.turn*Math.PI/2;
    });
    display.visible=!!h.display;
    if(display.visible){
      const id=h.display;
      display.rotation.y=.48*time;
      bell.visible=id==='bell';lens.visible=id==='lens';star.visible=id==='star';
      jewel.visible=!(bell.visible||lens.visible||star.visible);
      const tint=id.startsWith('gem')?GEMS[Number(id.slice(3))].color:JEWELS.find(j=>j.id===id)?.color??0xffffff;
      stoneMat.uniforms.color.value.setHex(tint);stoneMat.uniforms.emissive.value.setHex(tint);
    }
  }};
}
