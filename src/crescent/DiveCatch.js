import {ANGLING} from './Fishing.js';
import {HABITATS} from './FishSimulation.js';

// Each destination uses a live school. Deep-water varieties share a swimming rig.
export const DIVE_SITES=[
  {id:'shallows',name:'中湾浅礁',school:6,depth:1,window:1.15,cost:4},
  {id:'channel',name:'西湾海峡',school:0,depth:1.6,window:.9,cost:6},
  {id:'reef',name:'礁石回廊',school:2,depth:2.6,window:.78,cost:7},
  {id:'sunset',name:'落霞断崖',school:14,depth:4.5,window:.62,cost:10},
  {id:'deep',name:'星沙深谷',school:15,depth:5.5,window:.52,cost:12},
  {id:'coral',name:'珊瑚花园',school:16,depth:1.4,cost:6,method:'scoop',reach:4.8},
  {id:'rockpool',name:'潮池岩滩',school:17,depth:4.8,cost:5,method:'trap',reach:7,wait:2.4},
  {id:'ink',name:'墨云水道',school:18,depth:3.1,cost:8,method:'line',reach:7,wait:3},
  {id:'urchin',name:'紫刺海床',school:19,depth:6.5,cost:4,method:'grab',reach:3.5,wait:1.25},
];
export const METHODS={net:'渔网',scoop:'抄网',trap:'诱捕笼',line:'钩索',grab:'手采'};
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
export const WIDE_NET={price:14,reach:2,extraTime:.35,cost:4};
export const MEDALS=[
  {goal:3,name:'银章',reward:8,bonus:2},
  {goal:5,name:'金章',reward:12,bonus:4},
];
export const medalFor=n=>MEDALS.findLast(m=>n>=m.goal);
const safe=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1e9):0;
export function readDive(raw,log=[]){
  const catches=ANGLING.map((_,i)=>Math.min(safe(raw?.catches?.[i]),log[i]?.total??0));
  const best=DIVE_SITES.map(({school},i)=>Math.min(safe(raw?.best?.[i]),catches[i],HABITATS[school][3]));
  const wide=raw?.wide===true;
  return {dives:safe(raw?.dives),escapes:safe(raw?.escapes),catches,best,wide,useWide:wide&&raw.useWide===true};
}
export class DiveCatch{
  constructor(island){this.island=island;this.run=null;}
  get data(){return this.island.data.dive;}
  switchNet(){
    const d=this.data,wallet=this.island.data.fishery;
    if(this.run)return false;
    if(!d.wide){
      if(wallet.coins<WIDE_NET.price)return false;
      wallet.coins-=WIDE_NET.price;d.wide=true;
    }
    d.useWide=!d.useWide;this.island.save();return true;
  }
  start(id){
    const i=Math.max(0,DIVE_SITES.findIndex(s=>s.id===id));
    const site=DIVE_SITES[i],gear=this.island.data.launch.owned,method=site.method??'net';
    const wide=this.data.useWide&&method==='net';
    const maxAir=gear.includes('tank')?150:100;
    this.run={i,site,method,maxAir,oxygen:maxAir,swimScale:gear.includes('fins')?1.35:1,
      reach:site.reach??6.5+(wide?WIDE_NET.reach:0),cost:site.cost+(wide?WIDE_NET.cost:0),
      window:(site.window??0)+(wide?WIDE_NET.extraTime:0),
      count:0,chain:0,peak:0,paid:0,elapsed:0,target:null,caught:new Set(),ended:false};
    this.data.dives++;this.island.save();return this.run;
  }
  leave(){this.release();this.run=null;}
  release(){
    if(this.run?.target){delete this.run.target.trapped;this.run.target=null;}
  }
  // The lock follows one individual, even if a nearer fish crosses the view.
  range(f,view,locked=false){
    const r=this.run;
    if(!r||r.ended||!f?.visible||f.school.index!==r.site.school||r.caught.has(f.id))return false;
    const dx=f.x-view.x,dy=f.y-view.y,dz=f.z-view.z,d=Math.hypot(dx,dy,dz);
    const dot=((dx*Math.sin(view.yaw)+dz*Math.cos(view.yaw))*Math.cos(view.pitch)+dy*Math.sin(view.pitch))/d;
    if(locked&&r.method==='trap')return view.underwater&&d<=12;
    // Once grasped, tolerate a little vertical bob from the waves.
    const slack=locked?(r.method==='grab'?.55:1.5):0;
    return view.underwater&&view.depth>=r.site.depth-(locked?.4:0)&&d<=r.reach+slack&&dot>=(locked?.58:.85);
  }
  get hit(){
    const r=this.run;
    if(!r?.target)return false;
    if(r.method==='trap')return r.elapsed>=r.site.wait;
    if(r.method==='line')return r.elapsed<=r.site.wait;
    return r.method==='net'&&r.elapsed>=.7&&r.elapsed<=.7+r.window;
  }
  sweep(f,view){
    if(!this.range(f,view))return [];
    return [f,...(this.run.members??[]).filter(v=>v!==f&&distance(f,v)<=2.3&&this.range(v,view)).slice(0,2)];
  }
  press(f,view){
    const r=this.run;
    if(!r||r.ended)return;
    if(!r.target){
      if(!this.range(f,view)||r.oxygen<=r.cost)return;
      r.oxygen-=r.cost;r.elapsed=0;r.pulls=0;r.haul=0;r.award=null;
      if(r.method==='scoop'){
        for(const v of this.sweep(f,view))this.land(v);
        return 'landed';
      }
      r.target=f;
      if(r.method==='trap')f.trapped=true;
      return 'lock';
    }
    if(!this.range(r.target,view,true))return this.miss();
    if(r.method==='grab'||(r.method==='trap'&&(!this.hit||!this.range(r.target,view))))return;
    if(!this.hit)return this.miss();
    if(r.method==='line'&&++r.pulls<3)return 'pull';
    this.land(r.target);this.release();return 'landed';
  }
  land(f){
    const r=this.run;
    const fish=ANGLING[r.i],rec=this.island.data.fishery.log[r.i];
    const length=fish.min+Math.round((fish.max-fish.min)*Math.max(0,Math.min(1,(f.size-.8)/.4)));
    r.caught.add(f.id);f.visible=false;r.count++;r.haul++;r.length=length;
    rec.best=Math.max(rec.best,length);rec.total++;rec.stock++;this.data.catches[r.i]++;
    // Record and pay the crossing in the same save as the catch.
    r.chain++;r.peak=Math.max(r.peak,r.chain);
    const best=this.data.best[r.i];
    const award=MEDALS.find(m=>best<m.goal&&r.chain===m.goal);
    if(award){
      r.award=award;r.paid+=award.reward;
      this.island.data.fishery.coins+=award.reward;
    }
    this.data.best[r.i]=Math.max(best,r.chain);
    this.island.yard.record('fish');this.island.save();
  }
  miss(){
    this.release();this.run.chain=0;this.data.escapes++;this.island.save();return 'escape';
  }
  update(dt,view){
    const r=this.run;
    if(!r||r.ended||!(dt>0))return;
    const drain=view.underwater?1+view.depth*.13+(r.target?1:0):-12;
    r.oxygen=Math.min(r.maxAir,Math.max(0,r.oxygen-dt*drain));
    if(!r.oxygen){r.ended=true;this.release();return 'oxygen';}
    if(!view.underwater&&r.chain&&!r.target){r.chain=0;return 'surface';}
    if(!r.target)return;
    r.elapsed+=dt;
    if(!this.range(r.target,view,true))return this.miss();
    if(r.method==='grab'){
      if(r.elapsed>=r.site.wait){this.land(r.target);this.release();return 'landed';}
    }else if(r.method==='trap'){
      if(r.elapsed>r.site.wait+12)return this.miss();
    }else if(r.elapsed>(r.site.wait??.7+r.window))return this.miss();
  }
}
