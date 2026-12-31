import {segmentDistance} from './Race.js';
import {readFishery} from './Fishing.js';
import {readLaunch} from './Launch.js';
import {readHome,LEVELS} from './Home.js';
import {Yard,readYard} from './Yard.js';
import {Restaurant,readRestaurant,RESTAURANT_LEVELS} from './Restaurant.js';
import {readDive} from './DiveCatch.js';

export const ISLAND_KEY='crescent-tide-island-v1';
export const CAMP={x:14,z:176,name:'风铃岛 · 工作台'};
export const RADII={x:22,z:18};
export const islandHeight=(x,z)=>2.8*(1-((x-CAMP.x)/RADII.x)**2-((z-CAMP.z)/RADII.z)**2);
export const SITES=[
  {x:1,z:173,name:'双生石',clue:'找两块高低不同的灰岩，箱子埋在石头朝营地的一侧。'},
  {x:26,z:172,name:'红帆架',clue:'找一片红色斜帆，检查帆架旁的沙地。'},
  {x:12,z:187,name:'白木拱',clue:'找一道白色木拱，箱子就在拱门下方。'},
];
export const GEMS=[
  {name:'日落琥珀',color:0xff9c38,story:'松脂里封着一片金色的小叶。'},
  {name:'冰蓝潮晶',color:0x3ededf,story:'转动晶体，能看见三重潮线。'},
  {name:'紫雾星石',color:0xd58aff,story:'晶面藏着一颗六角星。'},
];
export const PLANS=[
  {id:'tent',name:'帆布帐篷',cost:2,detail:'从日志直接回到岛上工作台。'},
  {id:'mast',name:'风铃塔',cost:3,detail:'登岛后直接标出宝箱，塔灯随珍宝变色。'},
  {id:'case',name:'陈列台',cost:3,detail:'把找到的珍宝并排陈列在营地。'},
];
export const EVENTS=[
  {name:'穿风双环',tip:'保持冲浪，依次穿过两道金环。'},
  {name:'落水货箱',tip:'按 F 收板，按住 C 或 ↓ 潜到 3 米，靠近货箱。'},
  {name:'校准浮标',tip:'按 F 收板，在浮标 5 米内静浮 3 秒。'},
];
const approach=[[0,-1],[1,0],[-1,0]];
const range=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const index=n=>Number.isInteger(n)&&n>=0&&n<3;
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const pick=(options,rand)=>options[Math.floor(rand()*options.length)];
const different=(last,rand)=>pick([0,1,2].filter(i=>i!==last),rand);

export class Island {
  constructor(storage,rand=Math.random){
    this.storage=storage;this.rand=rand;
    this.data={version:1,trips:0,wood:0,misses:0,streak:0,best:0,built:[],gems:[],lit:null,last:null,trip:null,fishery:readFishery(),launch:readLaunch(),dive:readDive()};
    this.data.home=readHome();
    this.data.yard=readYard();
    this.data.restaurant=readRestaurant();
    this.yard=new Yard(this);
    this.restaurant=new Restaurant(this);
    this.warning=false;
    try{
      const raw=JSON.parse(storage?.getItem(ISLAND_KEY)||'null');
      if(raw?.version>1){this.newer=this.warning=true;return;}
      if(raw?.version!==1)return;
      const d=this.data;
      d.fishery=readFishery(raw.fishery);
      d.launch=readLaunch(raw.launch);
      d.dive=readDive(raw.dive,d.fishery.log);
      d.trips=count(raw.trips);
      d.best=Math.min(d.trips,count(raw.best));
      d.streak=Math.min(d.best,count(raw.streak));
      d.misses=Math.min(2,count(raw.misses),d.trips);
      const owned=(arr,v)=>Array.isArray(arr)&&arr.includes(v);
      d.gems=[0,1,2].filter(i=>owned(raw.gems,i)).slice(0,d.trips);
      d.lit=d.gems.includes(raw.lit)?raw.lit:d.gems[0]??null;
      let budget=3*d.trips;
      for(const plan of PLANS)if(owned(raw.built,plan.id)&&budget>=plan.cost){
        d.built.push(plan.id);budget-=plan.cost;
      }
      d.home=readHome(raw.home,d,budget);
      d.yard=readYard(raw.yard,d.home.level);
      for(const plan of LEVELS.slice(0,d.home.level))budget-=plan.wood;
      d.restaurant=readRestaurant(raw.restaurant,d,budget);
      for(const plan of RESTAURANT_LEVELS.slice(1,d.restaurant.level+1))budget-=plan.wood;
      d.wood=Math.min(budget,count(raw.wood));
      const valid=t=>t&&index(t.event)&&index(t.site)&&index(t.route)&&index(t.gem);
      if(valid(raw.last))d.last=this.fields(raw.last);
      if(valid(raw.trip)){
        const t=raw.trip;
        d.trip={...this.fields(t),bonus:t.bonus===true,landed:t.landed===true,lucky:t.lucky===true};
      }
    }catch{this.warning=true;}
  }
  fields({event,site,route,gem}){return {event,site,route,gem};}
  save(){
    if(this.newer)return;
    try{this.storage.setItem(ISLAND_KEY,JSON.stringify(this.data));this.warning=false;}
    catch{this.warning=true;}
  }
  depart(){
    const d=this.data;
    if(d.trip)return;
    const missing=[0,1,2].filter(i=>!d.gems.includes(i));
    d.trip={event:different(d.last?.event,this.rand),route:d.trips?different(d.last?.route,this.rand):0,
      site:different(d.last?.site,this.rand),gem:pick(missing.length?missing:[0,1,2],this.rand),
      lucky:d.misses>=2||this.rand()<.25,bonus:false,landed:false};
    this.save();
  }
  point(radius){
    const [x,z]=approach[this.data.trip.route];
    return {x:CAMP.x+x*radius,z:CAMP.z+z*radius,yaw:Math.atan2(-x,-z)};
  }
  get pending(){const t=this.data.trip;return t&&!t.landed&&!t.bonus;}
  get site(){return SITES[this.data.trip?.site];}
  arrive(p,mode){
    const t=this.data.trip;
    if(!t||t.landed||mode!=='walk'||islandHeight(p.x,p.z)<.2)return false;
    t.landed=true;this.save();return true;
  }
  // Temporary steering and drift progress reset on leaving. Only a completed event banks a bonus.
  advance(run,dt,prev,p,mode,speed,underwater){
    if(!this.pending)return;
    const t=this.data.trip;
    if(t.event===0){
      const ring=this.point(run.rings?43:62);
      if(mode!=='surf'||segmentDistance(ring.x,ring.z,prev.x,prev.z,p.x,p.z)>3.6)return;
      if(!run.rings){run.rings=1;return 'ring';}
    }else if(t.event===2){
      run.drift=mode==='swim'&&!underwater&&speed<.7&&range(p,this.point(52))<=5?run.drift+dt:0;
      if(run.drift<3)return;
    }else return;
    return this.reward();
  }
  canDive(p,mode,eye,underwater){
    return this.pending&&this.data.trip.event===1&&mode==='swim'&&underwater&&
      Math.hypot(range(p,this.point(52)),eye+3)<=2.6;
  }
  reward(){
    if(!this.pending)return;
    this.data.trip.bonus=true;this.save();return 'bonus';
  }
  canDig(p,mode){return this.data.trip?.landed&&mode==='walk'&&range(p,this.site)<2.6;}
  dig(p,mode){
    if(!this.canDig(p,mode))return null;
    const d=this.data,t=d.trip;
    const rare=t.bonus||t.lucky;
    const gem=rare&&!d.gems.includes(t.gem)?t.gem:null;
    const wood=2+Number(t.bonus);
    const firstLights=d.best<3&&t.bonus&&d.streak===2;
    d.streak=t.bonus?d.streak+1:0;
    d.best=Math.max(d.best,d.streak);
    d.wood+=wood;d.trips++;d.misses=rare?0:d.misses+1;
    if(gem!==null){d.gems.push(gem);d.lit=gem;}
    d.last=this.fields(t);d.trip=null;this.yard.record('trip');this.save();
    return {wood,gem,firstLights};
  }
  build(id){
    const plan=PLANS.find(p=>p.id===id),d=this.data;
    if(!plan||d.built.includes(id)||d.wood<plan.cost)return false;
    d.wood-=plan.cost;d.built.push(id);this.save();return true;
  }
  light(i){
    if(!this.data.built.includes('mast')||!this.data.gems.includes(i))return;
    this.data.lit=i;this.save();
  }
}
