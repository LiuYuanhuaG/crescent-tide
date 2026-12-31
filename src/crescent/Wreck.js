import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {BOTTLE,CHART,CHEST,WRECK,RELICS} from './Treasure.js';
import {V,group,mesh,box,taper,loop,beam} from './Props.js';

function buildHull(parent,colliders,mat){
  const {timber,iron,brass,rope}=mat;
  const hull=group(parent);
  hull.rotation.x=-.12;
  box(hull,timber,0,.25,0,16,.55,1.6);
  // Split planks follow a tapered hull. The facing side has an opening amidships.
  const offsets=[[-8,.92],[-6,1.86],[-3,2.15],[0,2.25],[3,2],[6,1.45],[8,.08]];
  for(const side of [-1,1]){
    const point=(i,j)=>{
      const [x,z]=offsets[i];
      return V(x,.25+.4*j+.009*x*x,z*side*(.56+j*.09));
    };
    for(let i=0;i<offsets.length;i++){
      const split=i===3&&side<0;
      beam(hull,iron,point(i,0),point(i,split?1.4:5.8),.22,.28);
      if(!i)continue;
      for(let j=0;j<6;j++){
        if(side<0&&((i===3&&j>1)||(i===4&&j>0)||(i===2&&j===4)))continue;
        beam(hull,j===5?iron:timber,point(i-1,j),point(i,j),.4,.39);
      }
    }
  }
  for(const x of [-5.45,-4.15,3.8,5.2]){
    const z=x<0?-2.03:-1.84;
    loop(hull,brass,x,1.64,z,.27,.049);
    taper(hull,iron,x,1.64,z,.248,.248,.045).rotation.x=Math.PI/2;
  }
  beam(hull,timber,V(-1,0,0),V(-2,4.45,-.65),.31);
  beam(hull,timber,V(-4,3.5,-.6),V(.45,3.16,-.5),.15);
  beam(hull,rope,V(-7,2.6,-1),V(-2,4.43,-.65),.033);
  beam(hull,rope,V(-2,4.43,-.65),V(6.8,2.7,-.4),.033);
  beam(hull,timber,V(-2,.1,-2.8),V(3.6,.6,-5),.23);
  for(let i=0;i<8;i++){
    const x=-7+i*2;
    colliders.push({x:WRECK.x+x,z:WRECK.z,radius:Math.abs(x)>5?1.23:1.92,top:parent.position.y+2.95});
  }
  colliders.push({x:WRECK.x-1.8,z:WRECK.z-.5,radius:.24,top:parent.position.y+4.5});
}

function relic(parent,id,m){
  const {brass,iron,glow,ivory,coral,glass}=m;
  const root=group(parent);
  if(id==='bell'){
    taper(root,brass,0,.35,0,.13,.31,.44);
    taper(root,brass,0,.13,0,.31,.39,.1);
    loop(root,brass,0,.62,0,.095,.04);
    taper(root,iron,0,.07,0,.075,.075,.13);
  }else if(id==='compass'){
    const face=group(root,0,.24,0);face.rotation.x=.96;
    loop(face,brass,0,0,0,.4,.066);
    taper(face,ivory,0,0,0,.38,.38,.1).rotation.x=Math.PI/2;
    for(const dir of [1,-1])taper(face,dir===1?coral:iron,0,.17*dir,-.07,.001,.085,.34).rotation.z=dir===1?0:Math.PI;
    face.rotation.z=.45;
  }else if(id==='lamp'){
    taper(root,glow,0,.36,0,.2,.2,.44);
    for(const x of [-.19,.19])taper(root,iron,x,.36,0,.023,.023,.48);
    taper(root,brass,0,.11,0,.24,.25,.11);
    taper(root,brass,0,.63,0,.1,.26,.14);
    loop(root,iron,0,.77,0,.12,.025);
  }else if(id==='shell'){
    for(let i=-4;i<=4;i++){
      const a=i*.24,part=mesh(root,new E.SphereGeometry(1,9,6),i%2?coral:ivory,.29*Math.sin(a),.29*Math.cos(a),0);
      part.scale.set(.078,.34,.12);part.rotation.z=-a;
    }
  }else if(id==='anchor'){
    loop(root,brass,0,.87,0,.115,.035);
    box(root,iron,0,.43,0,.11,.82,.11);box(root,brass,0,.63,0,.61,.09,.09);
    for(const side of [-1,1])beam(root,iron,V(0,.05,0),V(side*.47,.36,0),.11);
  }else{
    taper(root,glass,0,.1,0,.36,.25,.18);
    mesh(root,new E.SphereGeometry(.29,20,12),ivory,0,.4,0);
    loop(root,brass,0,.17,0,.36,.024).rotation.x=Math.PI/2;
  }
  return root;
}

export function makeWreck(scene,station,colliders,heightAt){
  const paint=(name,color,emissive=0)=>new Material({name,color,emissive,roughness:.57});
  const mat={
    timber:new Material({name:'shipwreck oak',color:0x975e36,roughness:.92,surface:`
let rings = sin(in.P.y*73.0 + 4.0*perlin2(in.P.xy*vec2f(.8,3.0)));
s.albedo *= .78 + .12*rings + .3*perlin2(in.P.xz*2.6);
s.albedo = mix(s.albedo, vec3f(.029,.12,.07), smoothstep(.1,.6,perlin2(in.P.xy*1.65)));`}),
    brass:paint('salt brass',0xeab467,0x663506),iron:paint('green patina',0x225456),
    rope:paint('old hemp',0xc5ad82),glow:paint('amber light',0xffc75e,0xffad30),
    glass:paint('bottle green',0x1a9a92,0x073f38),ivory:paint('pearl',0xfaf3cb,0x776349),
    coral:paint('shell red',0xe16947,0x802514),
  };
  const {timber,brass,glow,ivory,glass,iron,coral}=mat;
  const place=p=>group(scene,p.x,heightAt(p.x,p.z),p.z);
  const bottle=place(BOTTLE);
  taper(bottle,glass,0,.26,0,.14,.14,.48);
  taper(bottle,ivory,0,.27,0,.145,.145,.19);
  taper(bottle,glass,0,.55,0,.06,.14,.12);
  taper(bottle,glass,0,.67,0,.06,.06,.15);
  taper(bottle,brass,0,.78,0,.05,.05,.1);
  box(bottle,coral,.11,.65,0,.32,.07,.045).rotation.z=-.23;
  const paper=group(scene,CHART.x,1.93,CHART.z);
  box(paper,ivory,0,0,0,.52,.34,.07).rotation.z=-.18;
  box(paper,coral,0,0,-.04,.09,.35,.03);
  const site=place(WRECK);
  buildHull(site,colliders,mat);
  const chest=place(CHEST);
  box(chest,timber,0,.36,0,1.65,.72,.94);
  const lid=group(chest,0,.72,.47);
  box(lid,timber,0,.13,-.47,1.7,.26,.98);
  for(const x of [-.61,.61]){
    box(chest,brass,x,.36,0,.11,.73,.98);
    box(lid,brass,x,.13,-.47,.11,.29,1);
  }
  box(chest,glow,0,.55,-.49,.19,.22,.04);
  box(chest,glow,0,.723,0,1.4,.025,.68);
  const shelf=group(station,0,.81,0);
  box(shelf,iron,0,0,0,1.25,.09,1.2);
  const items=RELICS.map(r=>{
    const spot=place(r);
    const model=relic(spot,r.id,mat);
    const exhibit=relic(shelf,r.id,mat);exhibit.scale.setScalar(.7);exhibit.position.set(0,.05,-.31);
    const spark=mesh(spot,new E.IcosahedronGeometry(.087,0),glow,0,1.15,0);
    return {r,spot,model,exhibit,spark};
  });
  return {site,chest,lid,items,bottle,paper,update(data,player,time){
    const close=p=>Math.hypot(player.x-p.x,player.z-p.z)<65;
    bottle.visible=!data.bottle;
    paper.visible=data.bottle&&!data.chart;
    site.visible=close(WRECK);
    chest.visible=close(CHEST);
    lid.rotation.x=data.opened?1.25:0;
    shelf.visible=!!data.display;
    items.forEach(({r,spot,model,exhibit,spark},i)=>{
      exhibit.visible=data.display===r.id;
      spot.visible=close(r)&&!data.found.includes(r.id)&&(i<3?data.chart:data.opened);
      if(!spot.visible)return;
      model.rotation.y=Math.atan2(r.x-player.x,r.z-player.z);
      spark.position.y=1.16+Math.sin(time*2+i)*.14;
      spark.rotation.y=time;
    });
  }};
}
