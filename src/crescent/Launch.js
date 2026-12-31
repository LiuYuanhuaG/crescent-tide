import {MOORING,RELICS,DIVE_GEAR,salvagePay,diveTarget,beginDive} from './Salvage.js';
import {BUOY,readGrotto,expedition,deposit,grottoPay} from './Grotto.js';

export const DOCK={x:81,z:16,name:'月牙港'};
export const STATIONS=[
  {x:144,z:240,name:'东岬石门',note:'两根玄武岩柱之间，海面下藏着一条浅脊。'},
  {x:-129,z:268,name:'西湾白礁',note:'礁顶被海鸟染成白色，背风面常有小艇避浪。'},
  {x:18,z:416,name:'北境测风塔',note:'从这里回望，风铃岛和大陆连成了一条线。'},
];
export const CALLS=[
  {name:'东岬失联',signal:0,raft:{x:216,z:324,name:'橙色救生筏'},pay:20,time:15.6,wind:7},
  {name:'暮色归航',signal:1,raft:{x:-220,z:364,name:'橙色救生筏'},pay:30,time:17.6,wind:10},
];
export const REFITS=[
  {id:'motor',price:20,name:'双桨引擎',detail:'最高航速从 58 提至 76 km/h。'},
  {id:'winch',price:25,name:'长臂绞盘',detail:'救援距离从 10 米增至 16 米，绞收时间减半。'},
  {id:'rudder',price:18,name:'灵敏舵',detail:'转向加快 35%，松开油门更快停稳。'},
];
export const range=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export const course=(p,q)=>Math.atan2(q.x-p.x,q.z-p.z);
export const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function readLaunch(raw){
  const list=(a,v)=>Array.isArray(a)&&a.includes(v);
  return {
    chart:STATIONS.map((_,i)=>i).filter(i=>list(raw?.chart,i)),
    owned:[...REFITS,...DIVE_GEAR].map(p=>p.id).filter(id=>list(raw?.owned,id)),
    relics:RELICS.map(p=>p.id).filter(id=>list(raw?.relics,id)),
    fullBest:Number.isFinite(raw?.fullBest)&&raw.fullBest>0?raw.fullBest:null,
    grotto:readGrotto(raw?.grotto),
    rescues:CALLS.map((_,i)=>{
      const n=raw?.rescues?.[i];return Number.isSafeInteger(n)&&n>0?n:0;
    }),
    best:CALLS.map((_,i)=>{
      const s=raw?.best?.[i];return Number.isFinite(s)&&s>0?s:null;
    }),
  };
}
export function voyage(call=null,site=0){
  if(call==='grotto')return {...voyage('salvage'),call,cave:expedition()};
  if(call==='salvage')return {...voyage(),call,phase:'anchor',cargo:[]};
  if(call!==null&&(!Number.isInteger(call)||!CALLS[call])||!Number.isInteger(site)||!STATIONS[site])return null;
  return {mode:'launch',call,firstSite:site,site:CALLS[call]?.signal??site,phase:'survey',index:0,practice:null,
    speed:0,turn:0,elapsed:0,haul:0,steer:false,blocked:false,paid:0,found:[]};
}
export const target=r=>r.phase==='anchor'?(r.cave?BUOY:MOORING):r.phase==='diving'?diveTarget(r):r.phase==='survey'?STATIONS[r.site]:
  r.phase==='rescue'||r.phase==='haul'?CALLS[r.call].raft:DOCK;
export const rocks=STATIONS.flatMap((p,i)=>i===2?[]:[-1,1].map(side=>({
  x:p.x+(i?30:20)*side,z:p.z-9,radius:i?6:4.5,side,i,
})));
// The part of the chart open to the launch excludes sandbars, shoals and pier posts.
export function navigable(x,z,heightAt){
  if(Math.abs(x)>330||z>468||z<5||heightAt(x,z)>-1.65)return false;
  if(Math.abs(x-96)<4&&z<18||Math.hypot(x-43,z-86)<3)return false;
  return !rocks.some(p=>Math.hypot(p.x-x,p.z-z)<p.radius+2);
}
export class Launch {
  constructor(island){this.island=island;}
  get data(){return this.island.data.launch;}
  get wallet(){return this.island.data.fishery;}
  has(id){return this.data.owned.includes(id);}
  buy(id){
    const p=[...REFITS,...DIVE_GEAR].find(p=>p.id===id);
    if(!p||this.has(id)||this.wallet.coins<p.price)return false;
    this.wallet.coins-=p.price;this.data.owned.push(id);this.island.save();return true;
  }
  get cable(){return this.has('winch')?16:10;}
  get duration(){return this.has('winch')?1.4:2.8;}
  get maxSpeed(){return this.has('motor')?21:16;}
  radius(r){return r.phase==='survey'?13:r.phase==='return'||r.phase==='anchor'?10:this.cable;}
  action(r,p){
    if(range(p,target(r))>this.radius(r)||Math.abs(r.speed)>2)return '';
    return {anchor:'抛锚入水',survey:'读取浮标',rescue:'放下绞索',return:'靠港交接'}[r.phase]||'';
  }
  act(r,p){
    if(!this.action(r,p))return;
    const d=this.data;
    if(r.phase==='anchor'){beginDive(r,p,d.owned);return 'dive';}
    if(r.phase==='survey'){
      r.found.push(r.site);
      if(!d.chart.includes(r.site)){
        d.chart.push(r.site);this.wallet.coins+=8;r.paid+=8;this.island.save();
      }
      r.index++;
      if(r.call!==null)r.phase='rescue';
      else if(r.found.length===STATIONS.length)r.phase='return';
      else{
        const remaining=STATIONS.map((_,i)=>i).filter(i=>!r.found.includes(i));
        r.site=remaining.sort((i,j)=>range(p,STATIONS[i])-range(p,STATIONS[j]))[0];
      }
      return 'charted';
    }
    if(r.phase==='rescue'){r.phase='haul';r.haul=0;r.steer=false;return 'haul';}
    if(r.phase==='return'){
      r.phase='finished';r.speed=0;
      if(r.cave){
        deposit(r,d.grotto);r.paid=grottoPay(r);this.wallet.coins+=r.paid;
      }else if(r.call==='salvage'){
        const amount=salvagePay(r);
        this.wallet.coins+=amount;r.paid+=amount;
        for(const i of r.cargo)if(!d.relics.includes(RELICS[i].id))d.relics.push(RELICS[i].id);
        if(r.cargo.length===RELICS.length)d.fullBest=Math.min(d.fullBest??Infinity,r.elapsed);
      }else if(r.call!==null){
        const i=r.call,amount=CALLS[i].pay;
        d.rescues[i]++;d.best[i]=Math.min(d.best[i]??Infinity,r.elapsed);
        this.wallet.coins+=amount;r.paid+=amount;
      }else{this.wallet.coins+=15;r.paid+=15;}
      this.island.save();return 'finished';
    }
  }
  drive(r,p,dt,input,heightAt){
    if(dt<=0||r.phase==='finished')return;
    r.elapsed+=dt;
    const rudder=this.has('rudder');
    if(input.turn)r.steer=false;
    const angle=wrap(course(p,target(r))-p.yaw);
    const steering=r.steer?clamp(angle*2.25,-1,1):input.turn;
    r.turn+=(steering-r.turn)*(1-Math.exp(-dt*8));
    p.yaw=wrap(p.yaw+r.turn*(1.18-.38*Math.abs(r.speed)/this.maxSpeed)*(rudder?1.35:1)*dt);
    const speed=input.brake?(r.speed>0?0:-3.4):input.forward?this.maxSpeed:0;
    const rate=input.brake?16:input.forward?7:rudder?10:6;
    r.speed+=clamp(speed-r.speed,-rate*dt,rate*dt);
    const dx=Math.sin(p.yaw)*r.speed*dt,dz=Math.cos(p.yaw)*r.speed*dt;
    const at=target(r),clearance=r.phase==='return'?0:4.2;
    const blocked=(x,z)=>!navigable(x,z,heightAt)||range({x,z},at)<clearance;
    r.blocked=false;
    if(!blocked(p.x+dx,p.z+dz)){p.x+=dx;p.z+=dz;}
    else if(r.speed){
      r.speed=0;r.blocked=true;
    }
    if(r.phase==='haul'){
      if(range(p,at)>this.cable||Math.abs(r.speed)>2){
        r.phase='rescue';r.haul=0;return 'loose';
      }
      r.haul+=dt;
      if(r.haul>=this.duration){r.phase='return';r.index=2;return 'aboard';}
    }
  }
}
