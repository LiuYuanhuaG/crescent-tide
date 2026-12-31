import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {group,box,taper,mesh} from './Props.js';
import {RESTAURANT} from './Restaurant.js';

export function makeRestaurant(parent,colliders,heightAt,{wood,white,teal,red,gold,dark}){
  const {x,z}=RESTAURANT,y=heightAt(x,z);
  const root=group(parent,x,y,z);root.visible=false;
  const linen=new Material({name:'diner canvas',color:0xffe4aa,roughness:.7});
  const light=new Material({name:'diner lights',color:0xffbb55,emissive:0xff9632});
  const walls=[];
  for(const dx of [-1.48,-.74,0,.74,1.48])for(const dz of [-.64,.3,.93]){
    const wall={x:x+dx,z:z+dz,radius:.44,top:-100};walls.push(wall);colliders.push(wall);
  }
  box(root,wood,0,-.06,0,3.78,.65,2.44);
  box(root,teal,0,1.08,-1,3.55,1.95,.14);
  for(const side of [-1,1]){
    for(const dz of [-1,1])box(root,white,side*1.77,1.32,dz,.14,3.2,.14);
    box(root,teal,side*1.77,.62,0,.11,1.14,2);
    box(root,white,side*1.77,1.2,0,.14,.1,2);
  }
  box(root,teal,0,.66,.93,3.56,.98,.52);
  for(let i=-6;i<=6;i++)box(root,wood,i*.268,.69,1.2,.242,.72,.05);
  box(root,linen,0,1.18,.92,3.91,.15,.89);
  for(let i=-5;i<=5;i++){
    const m=i%2?red:linen;
    box(root,m,i*.38,2.94,0,.38,.115,3.2).rotation.x=.156;
    box(root,m,i*.38,2.56,1.54,.38,.32,.08);
  }
  // The hanging sign faces the player approaching from the north.
  box(root,teal,0,3.04,1.46,1.68,.65,.13);
  const fish=mesh(root,new E.SphereGeometry(1,14,8),linen,0,3.04,1.57);fish.scale.set(.39,.182,.06);
  box(root,linen,-.39,3.04,1.55,.246,.246,.056).rotation.z=Math.PI/4;
  mesh(root,new E.SphereGeometry(.034,8,6),teal,.208,3.09,1.627);
  const stove=group(root,-.87,1.26,.93);
  taper(stove,dark,0,.061,0,.34,.37,.125);
  taper(stove,red,0,.26,0,.32,.24,.31);
  taper(stove,linen,0,.434,0,.16,.34,.063);
  taper(stove,dark,0,.5,0,.057,.057,.1);
  for(const i of [-1,1])box(stove,dark,i*.355,.3,0,.17,.05,.09);
  const plate=group(root,.8,1.26,.98);
  taper(plate,white,0,.04,0,.358,.24,.076);
  taper(plate,gold,0,.116,0,.272,.255,.108);
  for(let i=0;i<6;i++)mesh(plate,new E.SphereGeometry(.064,8,6),red,.179*Math.cos(i),.182,.179*Math.sin(i));
  const kitchen=group(root),lanterns=group(root);
  box(kitchen,wood,0,1.57,-.78,3.32,.1,.36);
  for(let i=-3;i<=3;i++){
    taper(kitchen,i%2?red:linen,i*.392,1.8,-.75,.13,.14,.36);
    taper(kitchen,wood,i*.392,2,-.75,.14,.14,.064);
  }
  for(const side of [-1,1]){
    taper(lanterns,dark,side*1.52,2.3,1.26,.02,.02,.52);
    taper(lanterns,light,side*1.52,2,1.26,.124,.2,.35);
    taper(lanterns,wood,side*1.52,2.2,1.26,.072,.169,.07);
  }
  const steam=[0,1,2].map(i=>mesh(kitchen,new E.SphereGeometry(.048,8,6),white,-.87,1.85,.91+i*.05));
  return {root,kitchen,lanterns,plate,update(d,time){
    if(root.visible!==!!d.level){
      root.visible=!!d.level;for(const wall of walls)wall.top=d.level?y+2.8:-100;
    }
    if(!d.level)return;
    kitchen.visible=d.level>=2;lanterns.visible=d.level>=3;
    plate.visible=Object.values(d.prepared).some(n=>n>0);
    if(kitchen.visible)steam.forEach((p,i)=>{
      const u=(time*.58+i/3)%1;
      p.position.y=1.8+u*.58;p.position.x=-.87+.06*Math.sin(time*3+i);
      p.scale.set(1-u,1-u,1-u);
    });
  }};
}
