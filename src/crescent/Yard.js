export const CROPS=[
  {name:'海莓',ms:60000,count:2,color:0xe74b51},
  {name:'甜胡萝卜',ms:600000,count:3,color:0xf48126},
  {name:'金瓜',ms:3600000,count:5,color:0xffbb28},
];
export const GUESTS=[
  {name:'白鸥 · 阿浪',quote:'我从双生石飞来，想带一点酸甜的果子回巢。',reply:'小家伙们把嘴边都吃红了。送你一枚双生石邮戳！',color:0x9cbecd},
  {name:'海鹦 · 圆嘴',quote:'在外湾绕了一大圈，最想吃一口脆甜的萝卜。',reply:'谢谢招待！回程看到了银色鱼群，我把它们画在了邮戳上。',color:0x243545},
  {name:'燕鸥 · 小帆',quote:'明早就要启程去南方了，想尝尝岛上的金瓜。',reply:'这顿饱饭够我飞过海峡了。下次见面，给你讲讲南方的小岛。',color:0x517b93},
];
export const TASKS=[
  {id:'pick',name:'收获 2 次',goal:2,pay:4},
  {id:'fish',name:'捕获 1 条鱼',goal:1,pay:6},
  {id:'trip',name:'远航开箱 1 次',goal:1,pay:8},
];
export const TIERS=[
  {at:0,name:'初识',gift:'摸摸和喂食增加亲密度'},
  {at:3,name:'熟悉',gift:'戴上铃铛领巾'},
  {at:9,name:'亲近',gift:'浇水后只需等三分之一的剩余时间'},
  {at:18,name:'挚友',gift:'每块田额外收获 1 份'},
];
export const BEDS=[{x:26.45,z:177.1},{x:26.45,z:178.68},{x:26.45,z:180.26}];
export const HUTCH={x:22.42,z:180.05},PERCH={x:22.48,z:177.38};
const valid=i=>Number.isInteger(i)&&i>=0&&i<CROPS.length;
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0?Math.min(n,max):0;
const dayAt=now=>{
  const d=new Date(now);
  return d.getFullYear()*10000+(d.getMonth()+1)*100+d.getDate();
};
function daily(day,guest){
  return {day,guest,served:false,pet:false,feeds:0,progress:{pick:0,fish:0,trip:0},claimed:[]};
}
export function readYard(raw,level=0){
  const d=level?raw:null,old=d?.today;
  const today=daily(0,-1);
  if(valid(old?.guest)&&count(old.day,99991231)===old.day){
    today.day=old.day;today.guest=old.guest;today.served=old.served===true;
    today.pet=old.pet===true;today.feeds=count(old.feeds,3);
    for(const {id,goal} of TASKS){
      today.progress[id]=count(old.progress?.[id],goal);
      if(today.progress[id]===goal&&Array.isArray(old.claimed)&&old.claimed.includes(id))today.claimed.push(id);
    }
  }
  const plots=BEDS.map((_,i)=>{
    const p=d?.plots?.[i];
    if(i>=level||!valid(p?.crop)||!count(p.end,Number.MAX_SAFE_INTEGER))return null;
    return {crop:p.crop,end:p.end,watered:p.watered===true};
  });
  const stock=CROPS.map((_,i)=>count(d?.stock?.[i],1e9));
  if(!level&&raw?.box!==undefined)stock[0]=count(raw?.stock?.[0],1e9);
  return {plots,today,stock,box:count(raw?.box,Number.MAX_SAFE_INTEGER),bond:count(d?.bond,18),
    stamps:GUESTS.map((_,i)=>!!d&&d.stamps?.[i]===true)};
}
export class Yard{
  constructor(island,clock=Date.now,random=Math.random){this.island=island;this.clock=clock;this.random=random;}
  get data(){return this.island.data.yard;}
  get level(){return this.island.data.home.level;}
  get tier(){return TIERS.findLastIndex(t=>this.data.bond>=t.at);}
  get wallet(){return this.island.data.fishery;}
  sync(persist=true){
    const d=this.data,day=dayAt(this.clock());
    if(!this.level||day<=d.today.day)return false;
    const pool=GUESTS.map((_,i)=>i).filter(i=>i!==d.today.guest);
    d.today=daily(day,pool[Math.floor(this.random()*pool.length)]);
    this.island.restaurant.rollWeek(day);
    if(persist)this.island.save();
    return true;
  }
  // Trip and fishing callers persist this progress with the corresponding reward.
  record(id){
    if(!this.level)return;
    this.sync(false);
    const p=this.data.today.progress,task=TASKS.find(t=>t.id===id);
    if(task&&p[id]<task.goal)p[id]++;
  }
  save(){this.island.save();return true;}
  tendBox(){
    const d=this.data,now=this.clock();
    if(!d.box)d.box=now+20000;
    else if(now>=d.box){d.box=0;d.stock[0]++;}
    else return false;
    return this.save();
  }
  plant(i,crop){
    if(!valid(i)||i>=this.level||!valid(crop)||this.data.plots[i])return false;
    this.data.plots[i]={crop,end:this.clock()+CROPS[crop].ms,watered:false};return this.save();
  }
  water(i){
    const p=this.data.plots[i],now=this.clock();
    if(!valid(i)||!p||p.watered||now>=p.end)return false;
    p.watered=true;p.end=now+Math.ceil((p.end-now)/(this.tier>=2?3:2));return this.save();
  }
  pick(i){
    const d=this.data,p=d.plots[i];
    if(!valid(i)||!p||this.clock()<p.end)return false;
    this.record('pick');d.stock[p.crop]+=CROPS[p.crop].count+Number(this.tier>=3);
    d.plots[i]=null;return this.save();
  }
  pet(crop=null){
    this.sync();const d=this.data,t=d.today;
    if(!this.level||d.bond>=18)return false;
    if(crop===null){if(t.pet)return false;t.pet=true;d.bond++;}
    else{
      if(!valid(crop)||!d.stock[crop]||t.feeds>=3)return false;
      d.stock[crop]--;t.feeds++;d.bond=Math.min(18,d.bond+crop+1);
    }
    return this.save();
  }
  serve(day,crop){
    this.sync();const d=this.data,t=d.today;
    if(!this.level||t.day!==day||t.served||!valid(crop)||!d.stock[crop]||crop!==0&&crop!==t.guest)return false;
    d.stock[crop]--;d.stamps[t.guest]=true;t.served=true;
    this.wallet.coins+=crop===t.guest?10:5;return this.save();
  }
  claim(day,id){
    this.sync();const t=this.data.today,task=TASKS.find(v=>v.id===id);
    if(!this.level||t.day!==day||!task||t.progress[id]<task.goal||t.claimed.includes(id))return false;
    t.claimed.push(id);this.wallet.coins+=task.pay;return this.save();
  }
  pack(){
    if(!this.level||this.data.stock.some(n=>!n))return false;
    this.data.stock=this.data.stock.map(n=>n-1);this.wallet.coins+=5;return this.save();
  }
}
