import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {CAMP,SITES,GEMS} from './Island.js';
import {V,group,mesh,box,taper,loop,beam} from './Props.js';
import {makeHome} from './HomeWorld.js';
import {makeYard} from './YardWorld.js';
import {makeRestaurant} from './RestaurantWorld.js';
import {makeFestival} from './FestivalWorld.js';

export function makeIsland(scene,colliders,heightAt,{wood,stone,white,red,dark}){
  const paint=(name,color,emissive=0)=>new Material({name,color,emissive,roughness:.65});
  const gold=paint('brass bells',0xffb040,0x9f4906),sail=paint('ochre canvas',0xf1a643);
  const teal=paint('lagoon cloth',0x207774),lamp=paint('bell tower lantern',0xffffff,0xffbd51);
  const jewels=GEMS.map(g=>paint(g.name,g.color,g.color));
  const island=group(scene);
  const home=makeHome(island,colliders,{wood,white,dark,teal,red,gold,lamp,sail});
  home.root.visible=false;
  const yard=makeYard(island,colliders,heightAt,{wood,white,teal,red,gold,sail});
  const restaurant=makeRestaurant(island,colliders,heightAt,{wood,white,teal,red,gold,sail,dark});
  const festival=makeFestival(restaurant.root,{wood,dark,gold,lamp});
  const at=(x,z)=>group(island,x,heightAt(x,z),z);
  function block(root,radius,h){
    const {x,y,z}=root.position;
    const wall={x,z,radius,top:y+h};colliders.push(wall);return wall;
  }
  const bench=at(CAMP.x,CAMP.z);
  block(bench,.77,.98);
  for(const x of [-.85,.85])for(const z of [-.34,.34])box(bench,wood,x,.36,z,.12,1,.12);
  box(bench,wood,0,.86,0,2.16,.15,1.06);
  box(bench,white,0,.95,0,.86,.02,.62).rotation.y=.2;
  box(bench,teal,0,.97,0,.52,.02,.22).rotation.y=-.45;
  for(const x of [-.86,.86]){
    taper(bench,dark,x,1.26,0,.05,.05,.65);
    taper(bench,gold,x,1.68,0,.1,.17,.32);
    taper(bench,dark,x,1.89,0,.04,.22,.16);
  }
  const pole=at(15.4,176.4);
  taper(pole,wood,0,2.2,0,.065,.095,4.7);
  for(let i=0;i<3;i++)box(pole,[teal,white,red][i],-.81,4.38-i*.25,0,1.6,.25,.04);
  block(pole,.1,4.5);
  const lights=group(island);
  const line=t=>V(6.3+9.1*t,6.56+.22*t-3.4*t*(1-t),176.4);
  taper(lights,wood,6.3,4.36,176.4,.052,.085,4.55);
  const post={x:6.3,z:176.4,radius:.08,top:-100};colliders.push(post);
  for(let i=1;i<=12;i++){
    const p=line(i/12);
    beam(lights,dark,line((i-1)/12),p,.021);
    if(i<12)mesh(lights,new E.SphereGeometry(.116,10,8),i%2?gold:jewels[i%3],p.x,p.y-.1,p.z);
  }
  for(const [x,z,h,w] of [[-2,172,3,1.65],[-1.5,175,1.8,1.3],[30,182,1.6,2],[28,184,.9,1.4],[4,163,1,1.7]]){
    const rock=at(x,z);
    const boulder=mesh(rock,new E.IcosahedronGeometry(1,1),stone,0,.15,0);
    boulder.scale.set(w,h,w*.87);boulder.rotation.y=z;block(rock,w*.86,h);
  }
  const frame=at(28,172);
  taper(frame,wood,0,2,0,.07,.12,4.4);block(frame,.14,4.2);
  for(let i=0;i<12;i++){
    const w=.18+i*.19;
    box(frame,i===9?white:red,-w/2,3.88-i*.234,0,w,.246,.065);
  }
  const arch=at(12,187);
  for(const x of [-1.9,1.9]){
    box(arch,white,x,1.35,0,.25,3.5,.25);
    colliders.push({x:12+x,z:187,radius:.15,top:5});
  }
  box(arch,white,0,3,0,4.65,.32,.32);
  for(let i=-2;i<=2;i++)taper(arch,gold,i*.65,2.66,0,.08,.16,.34);

  const tent=at(19,179);
  const tentWall=block(tent,1.75,2.9);
  box(tent,teal,0,.1,0,4.2,.3,4.7);
  for(const s of [-1,1]){
    const panel=box(tent,sail,s*1.15,1.4,0,3.72,.1,4.85);
    panel.rotation.z=-s*.89;
    beam(tent,white,V(0,2.86,-2.43),V(s*2.3,0,-2.43),.13);
    box(tent,red,s*.92,.48,-1.1,1.3,.26,1.9);
  }
  box(tent,wood,0,2.86,0,.16,.16,5.2);
  const mast=at(8,179);
  const mastWall=block(mast,.88,8);
  for(const s of [-1,1])for(const t of [-1,1]){
    beam(mast,wood,V(s*1.16,-.34,t*1.16),V(s*.52,6,t*.52),.18);
    beam(mast,white,V(s*1.05,.5,t*1.05),V(-s*.74,4.2,t*.74),.1);
  }
  box(mast,teal,0,5.8,0,2,.25,2);
  taper(mast,lamp,0,6.63,0,.64,.64,1.44);
  taper(mast,red,0,7.86,0,.04,1.42,1.1);
  for(let i=0;i<5;i++){
    const x=(i-2)*.4,h=1.1-.14*Math.abs(i-2);
    taper(mast,dark,x,5.66-h/2,-.94,.022,.022,h);
    taper(mast,gold,x,5.6-h,-.94,.08,.18,.4);
  }
  const shelf=at(10.7,175.7);
  const shelfWall=block(shelf,.79,1.5);
  box(shelf,teal,0,.49,0,2.75,1,.96);
  box(shelf,white,0,1,0,2.88,.09,1.08);
  const display=jewels.map((m,i)=>{
    const g=group(shelf,(i-1)*.88,1.06,0);
    taper(g,gold,0,.09,0,.31,.38,.16);
    const gem=mesh(g,new E.IcosahedronGeometry(.26,0),m,0,.47,0);
    gem.scale.y=1.36;return g;
  });
  const boxSpot=group(scene);
  box(boxSpot,wood,0,.16,0,1.45,.44,.88);
  for(const x of [-.5,.5])box(boxSpot,gold,x,.17,0,.12,.46,.91);
  const spark=mesh(boxSpot,new E.IcosahedronGeometry(.13,0),gold);
  const rings=[62,43].map(radius=>{
    const ring=group(scene);loop(ring,gold,0,0,0,3.6,.13);return {ring,radius};
  });
  const float=group(scene);
  taper(float,teal,0,.25,0,.62,.98,1);
  taper(float,white,0,1,0,.12,.12,1.65);
  taper(float,gold,0,1.92,0,.31,.31,.42);
  const crate=group(scene);
  box(crate,teal,0,0,0,1.65,1.16,1.22);
  for(const x of [-.52,.52])box(crate,gold,x,0,0,.13,1.21,1.26);
  taper(crate,white,0,1.68,0,.026,.026,2.25);
  const buildings=[['tent',tent,tentWall],['mast',mast,mastWall],['case',shelf,shelfWall]];
  for(const [,,wall] of buildings)wall.builtTop=wall.top;
  return {tent,mast,shelf,display,lights,home,yard,restaurant,festival,update(book,run,time){
    const d=book.data,t=run?.mode==='island'?d.trip:null;
    home.update(d.home,time);
    yard.update(book.yard,time);
    restaurant.update(d.restaurant,time);
    festival.update(book.restaurant,time);
    lights.visible=d.best>=3;post.top=lights.visible?6.64:-100;
    for(const [id,obj,wall] of buildings){
      obj.visible=d.built.includes(id);wall.top=obj.visible?wall.builtTop:-100;
    }
    const tint=GEMS[d.lit]?.color??0xffbd51;
    lamp.uniforms.color.value.setHex(tint);
    lamp.uniforms.emissive.value.setHex(tint);
    display.forEach((g,i)=>{g.visible=d.gems.includes(i);g.rotation.y=time*.5+i;});
    boxSpot.visible=!!t?.landed;
    if(boxSpot.visible){
      const {x,z}=SITES[t.site];boxSpot.position.set(x,heightAt(x,z),z);
      spark.position.y=1.1+.22*Math.sin(time*3);spark.rotation.y=time;
    }
    const event=t&&book.pending?t.event:null;
    rings.forEach(({ring,radius},i)=>{
      ring.visible=event===0&&run.rings<=i;
      if(ring.visible){
        const p=book.point(radius);ring.position.set(p.x,.45,p.z);ring.rotation.y=p.yaw;
      }
    });
    float.visible=event===1||event===2;crate.visible=event===1;
    if(float.visible){
      const {x,z}=book.point(52);float.position.set(x,.24*Math.sin(time*2),z);crate.position.set(x,-3,z);
    }
  }};
}
