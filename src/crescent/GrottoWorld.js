import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {group,box,taper,loop,mesh} from './Props.js';
import {BUOY,ENTRY,GATE,VAULT} from './Grotto.js';

export function makeGrotto(parent,{stone,white,dark,teal,lamp,glow}){
  const root=group(parent);
  const paint=(name,color,emissive)=>new Material({name,color,emissive,roughness:.59});
  const masonry=paint('moon sandstone',0x598895,0x305869);
  const amber=paint('moon inlay',0xffba52,0xff9428);
  const violet=paint('amethyst vein',0xd591ff,0xbb53fc);
  const buoy=group(root,BUOY.x,0,BUOY.z);
  taper(buoy,teal,0,.2,0,.93,1.17,1.15);
  taper(buoy,white,0,.46,0,1.04,1.1,.24);
  taper(buoy,dark,0,1.49,0,.086,.13,2);
  loop(buoy,lamp,0,2.98,0,.78,.108);
  loop(buoy,glow,0,2.98,0,.46,.047);
  const rock=new E.IcosahedronGeometry(1,1);
  const crystal=new E.IcosahedronGeometry(1,0);
  const hall=group(root,ENTRY.x,0,GATE.z);
  box(hall,stone,0,-6.45,2.5,12.4,2.75,15);
  box(hall,stone,0,-10.4,10.25,12.4,7.5,1.15);
  for(let j=-3;j<=3;j++){
    const ledge=mesh(hall,rock,stone,j*1.96,-6.23+.29*Math.cos(j*4),-4.63);
    ledge.scale.set(2.15,1.65+.1*Math.abs(j),1.31);
    ledge.rotation.y=j*.37;
    const shard=mesh(hall,crystal,j%2?glow:violet,j*1.77,-7.47,-5.72);
    shard.scale.set(.19,.39+.28*Math.abs(Math.cos(j)),.17);
  }
  for(const side of [-1,1])for(let i=0;i<6;i++){
    const bank=mesh(hall,rock,stone,side*(5.95+i*.91),-12.41,-3.1+.77*Math.cos(i));
    bank.scale.set(2,7.2-i,2.7+.5*Math.sin(i));bank.rotation.z=-side*.21;
    for(let j=0;j<3;j++){
      const spire=mesh(hall,crystal,j%2?glow:violet,side*(5.4+i*.91)+j*.33,-12.3,-6.4);
      spire.rotation.z=-.43+j*.42;spire.scale.set(.28,1.17+Math.sin(i+j)*.7,.29);
    }
  }
  for(let i=0;i<6;i++){
    const z=-3.3+i*2.3;
    const ridge=mesh(hall,rock,stone,Math.sin(i),-6.6,z);
    ridge.scale.set(5.4,1.7+.25*Math.cos(i),2.8);
    for(const side of [-1,1]){
      const wall=mesh(hall,rock,stone,side*5.45,-10.6,z);
      wall.scale.set(1.55,5,2.92);
      if(i%2===0){
        const buttress=group(hall,side*4.05,-10.6,z);
        box(buttress,masonry,0,0,0,.68,6.9,.9);
        for(const y of [-1.73,1.62])box(buttress,amber,0,y,0,.81,.16,1.02);
        box(buttress,glow,-side*.355,0,0,.06,2.52,.07);
      }
      const light=group(hall,side*3.35,-11.68-.066*z,z);
      for(let j=-1;j<=1;j++){
        const gem=mesh(light,crystal,i%2?glow:violet,.3*j,-.36,0);
        gem.scale.set(.18,.82+.32*Math.cos(i+j),.22);gem.rotation.z=-.39*j;
      }
      box(hall,glow,side*2.9,-9.95,z,.075,.065,2.32);
    }
  }
  function rune(base,x,y,z,scale){
    const face=group(base,x,y,z);face.scale.setScalar(scale);
    loop(face,amber,0,0,0,.56,.052);
    const signs=[group(face),group(face),group(face)];
    loop(signs[0],lamp,0,0,0,.23,.066);
    for(let i=0;i<8;i++){
      const ray=group(signs[0]);ray.rotation.z=i*Math.PI/4;
      box(ray,lamp,0,.385,0,.046,.12,.058);
    }
    loop(signs[1],glow,0,0,0,.32,.073);
    taper(signs[1],dark,-.13,.09,-.074,.306,.306,.1).rotation.x=Math.PI/2;
    for(let j=0;j<4;j++)box(signs[2],violet,0,0,0,.075,.83,.07).rotation.z=j*Math.PI/4;
    return signs;
  }
  const tablet=group(root,ENTRY.x,ENTRY.y,ENTRY.z);
  box(tablet,masonry,0,-1.35,0,3,.85,1.34);
  box(tablet,dark,0,-.1,0,2.64,1.1,.59);
  box(tablet,amber,0,.48,0,2.86,.12,.73);
  box(tablet,amber,0,-.69,0,2.86,.12,.73);
  const door=group(hall,0,GATE.y,0);
  box(door,masonry,0,0,0,8.05,6.5,.89);
  loop(door,amber,0,0,-.5,2.52,.084);
  loop(door,glow,0,0,-.5,2.24,.033);
  box(door,dark,0,0,-.49,5.28,1.71,.1);
  const code=[],dials=[];
  for(let i=-1;i<=1;i++){
    // Looking along +Z, the leftmost symbol lies on the positive X side.
    code.push(rune(tablet,-i*.82,-.1,-.345,.59));
    dials.push(rune(door,-i*1.62,0,-.63,1.16));
  }
  const chest=group(root,VAULT.x,VAULT.y,VAULT.z);
  taper(chest,masonry,0,-1.44,0,1.32,1.61,1.4);
  box(chest,dark,0,-.33,0,1.95,.89,1.28);
  for(const s of [-1,1])box(chest,amber,s*.72,-.33,0,.115,.99,1.39);
  const lid=group(chest,0,.2,.64);
  box(lid,amber,0,0,-.64,2,.24,1.32);
  const heart=mesh(chest,crystal,violet);
  heart.scale.set(.47,.82,.47);
  const particles=Array.from({length:24},(_,i)=>mesh(hall,crystal,glow,(i%2?1:-1)*(2+.92*Math.sin(i)),0,-8+16*(i%7)/7));
  return {buoy,update(r,time){
    root.visible=!!r.cave;
    if(!root.visible)return;
    const c=r.cave;
    tablet.position.y=c.read?ENTRY.y-2.95:ENTRY.y;
    code.forEach((set,i)=>set.forEach((sign,j)=>sign.visible=c.goal[i]===j));
    dials.forEach((set,i)=>set.forEach((sign,j)=>sign.visible=c.dials[i]===j));
    door.visible=!c.opened;
    heart.visible=!r.cargo.length;lid.rotation.x=r.cargo.length?1.35:0;
    heart.position.y=1.45+.13*Math.sin(2*time);heart.rotation.y=time;
    particles.forEach((gem,i)=>{
      gem.position.y=-12+(time*(c.tide===1?1.9:.68)+i*.53)%4;
      gem.material=[glow,violet,lamp][c.tide];
      gem.scale.setScalar(.045+.025*Math.sin(time+i));
    });
  }};
}
