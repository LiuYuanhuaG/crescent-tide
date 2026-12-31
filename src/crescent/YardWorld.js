import * as E from '../engine/index.js';
import {Material} from '../engine/webgpu.js';
import {group,box,mesh,taper,loop} from './Props.js';
import {BEDS,CROPS,GUESTS,HUTCH,PERCH} from './Yard.js';

export function makeYard(parent,colliders,heightAt,{wood,white,teal,red,gold,sail}){
  const paint=(name,color)=>new Material({name,color,roughness:.76});
  const soil=paint('garden soil',0x73432f),green=paint('sprout',0x63ab44),mint=paint('leaf',0x92c947);
  const cream=paint('bunny fur',0xffe7c1),pink=paint('bunny ears',0xf39e8d),ink=paint('eyes',0x24202b);
  const plume=paint('visitor wings',0x60829a);
  const root=group(parent);root.visible=false;
  function base(point,r,h){
    const {x,z}=point,y=heightAt(x,z);
    const obj=group(root,x,y,z);
    const wall={x,z,radius:r,top:-100};colliders.push(wall);
    return {obj,show(active){obj.visible=active;wall.top=active?y+h:-100;}};
  }
  const round=new E.SphereGeometry(1,12,9);
  function oval(parent,m,x,y,z,w,h,d){
    const obj=mesh(parent,round,m,x,y,z);obj.scale.set(w,h,d);return obj;
  }
  const plots=BEDS.map((pos,i)=>{
    const bed=base(pos,.64,.54),b=bed.obj;
    box(b,wood,0,.11,0,1.44,.65,1.31);
    box(b,soil,0,.444,0,1.31,.06,1.18);
    for(const side of [-1,1]){
      box(b,cream,side*.69,.46,0,.1,.12,1.37);
      box(b,cream,0,.46,side*.63,1.32,.12,.1);
    }
    box(b,teal,0,.29,-.664,.52,.21,.03);
    for(let j=0;j<=i;j++)box(b,cream,(j-i/2)*.104,.29,-.689,.042,.105,.02);
    const plant=group(b,0,.47,0),fruit=paint('fruit',0xe76038);
    const berries=[];
    for(const [x,z] of [[-.31,-.28],[.31,-.28],[0,.28]]){
      const stem=group(plant,x,0,z);
      taper(stem,green,0,.235,0,.021,.039,.47);
      for(const s of [-1,1])oval(stem,s<0?green:mint,s*.14,.36,0,.18,.086,.104).rotation.z=s*.54;
      berries.push(oval(stem,fruit,0,.215,-.1,.147,.17,.147));
    }
    const drop=group(b,.51,.62,-.48);
    oval(drop,teal,0,0,0,.058,.089,.058);
    taper(drop,teal,0,.081,0,0,.053,.116);
    return {...bed,plant,berries,fruit,drop};
  });
  const home=base(HUTCH,.57,1.1),rabbit=group(home.obj);
  rabbit.rotation.y=-.51;
  oval(rabbit,cream,0,.37,.09,.36,.39,.42);
  oval(rabbit,white,0,.35,.49,.16,.16,.16);
  const head=group(rabbit,0,.74,-.2);
  oval(head,cream,0,0,0,.4,.345,.344);
  for(const s of [-1,1]){
    oval(rabbit,white,s*.245,.128,-.18,.145,.125,.23);
    const ear=group(head,s*.172,.2,0);ear.rotation.z=-s*.23;
    oval(ear,cream,0,.31,0,.114,.4,.104);
    oval(ear,pink,0,.33,-.051,.072,.318,.061);
    oval(head,ink,s*.16,.034,-.313,.048,.065,.036);
    oval(head,white,s*.16+.012,.055,-.344,.014,.016,.014);
    oval(head,pink,s*.247,-.066,-.265,.068,.038,.025);
    oval(head,white,s*.069,-.086,-.31,.096,.079,.062);
  }
  oval(head,ink,0,-.047,-.375,.043,.029,.026);
  const scarf=group(rabbit);
  taper(scarf,red,0,.497,-.12,.339,.316,.12);
  oval(scarf,gold,0,.442,-.45,.082,.083,.08);
  const post=base(PERCH,.46,1.36),stand=post.obj;
  taper(stand,wood,0,.29,0,.27,.31,1);
  for(const y of [.35,.68])taper(stand,teal,0,y,0,.32,.32,.085);
  taper(stand,cream,0,.797,0,.39,.39,.09);
  const bird=group(stand,0,.85,0);bird.rotation.y=-.72;
  for(const s of [-1,1]){
    taper(bird,sail,s*.109,.1,0,.029,.029,.25);
    oval(bird,sail,s*.109,.02,-.049,.07,.031,.111);
    oval(bird,plume,s*.233,.367,.072,.099,.183,.322).rotation.x=.28;
  }
  oval(bird,white,0,.33,0,.272,.284,.36);
  oval(bird,plume,0,.69,-.105,.25,.24,.248);
  oval(bird,white,0,.65,-.175,.234,.205,.212);
  for(const s of [-1,1])oval(bird,ink,s*.136,.688,-.343,.03,.042,.031);
  const beak=oval(bird,sail,0,.613,-.434,.075,.067,.159);
  const envelope=group(stand,0,.442,-.336);
  box(envelope,cream,0,0,0,.488,.319,.047);
  for(const s of [-1,1])box(envelope,wood,.116*s,.068,-.032,.277,.02,.016).rotation.z=s*.532;
  oval(envelope,red,0,-.013,-.05,.054,.052,.018);
  const seal=loop(stand,gold,0,.452,-.338,.105,.022);
  return {root,plots,bird,scarf,envelope,update(yard,time){
    if(!yard.level){root.visible=false;return;}
    root.visible=true;const d=yard.data,t=d.today,now=yard.clock();
    home.show(true);post.show(true);
    scarf.visible=yard.tier>0;
    head.rotation.z=.086*Math.sin(time*1.64);head.position.y=.75+.019*Math.cos(time*2.1);
    bird.position.y=.85+.054*Math.max(0,Math.sin(time*2.8));
    bird.rotation.y=-.72+.22*Math.sin(time*1.5);
    plume.uniforms.color.value.setHex(GUESTS[t.guest]?.color??0x9cbecd);
    beak.scale.y=t.guest===1?.111:.067;
    envelope.visible=!t.served;seal.visible=t.served;
    plots.forEach((bed,i)=>{
      const p=d.plots[i];bed.show(i<yard.level);bed.plant.visible=!!p;
      bed.drop.visible=!!p?.watered&&p.end>now;
      if(!p)return;
      const crop=CROPS[p.crop],ripe=now>=p.end;
      bed.plant.scale.y=ripe?1.4:.35+.64*Math.max(0,1-(p.end-now)/crop.ms);
      bed.fruit.uniforms.color.value.setHex(crop.color);
      for(const v of bed.berries){
        v.visible=ripe;
        if(p.crop===1)v.scale.set(.091,.202,.091);
        else if(p.crop===2)v.scale.set(.217,.146,.196);
        else v.scale.set(.147,.13,.147);
      }
    });
  }};
}
