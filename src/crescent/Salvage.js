import {caveAction,caveTarget,grottoPay} from './Grotto.js';

export const MOORING={x:87,z:238,name:'白鲸号潜标'};
export const RELICS=[
  {id:'bell',name:'铜制船钟',x:87,y:-15.4,z:241,pay:18,note:'钟沿刻着白鲸号首航的那个月牙。'},
  {id:'lens',name:'琥珀灯芯',x:80,y:-16,z:249,pay:12,note:'沉入沙中的桅灯仍透着暖光。'},
  {id:'star',name:'六芒星盘',x:95,y:-16.4,z:253,pay:15,note:'星盘背面标出了风铃岛的航向。'},
];
export const DIVE_GEAR=[
  {id:'tank',name:'双联气瓶',price:18,detail:'氧气容量从 48 提至 72。'},
  {id:'fins',name:'长刃脚蹼',price:24,detail:'潜水时游速和升降速度提高 35%。'},
];
export const capacity=gear=>gear.includes('tank')?72:48;
export const salvagePay=r=>r.cave?grottoPay(r):r.cargo.reduce((sum,i)=>sum+RELICS[i].pay,0)+(r.cargo.length===RELICS.length?15:0);
const distance=(p,t)=>Math.hypot(p.x-t.x,p.z-t.z);
export function diveTarget(r){
  if(r.cave)return caveTarget(r);
  return r.home?r.anchor:RELICS.find((_,i)=>!r.cargo.includes(i))??r.anchor;
}
export function diveAction(r,p){
  if(r.phase!=='diving')return null;
  const canReturn=r.home||r.cargo.length||r.oxygen<r.maxAir;
  if(canReturn&&(p.surfaceDepth??-p.y)<=.65&&distance(r.anchor,p)<=5)return 'board';
  if(r.cave)return caveAction(r,p);
  const index=RELICS.findIndex((t,i)=>!r.cargo.includes(i)&&Math.hypot(distance(p,t),p.y-t.y)<2.85);
  return index<0?null:index;
}
export function beginDive(r,p,gear){
  if(r.cave)r.cave.inside=false;
  r.anchor={x:p.x,z:p.z,y:0,yaw:p.yaw,name:'海燕号'};
  r.maxAir=capacity(gear);r.oxygen=r.maxAir;r.home=false;r.warned=false;r.cargo=[];
  r.speed=r.turn=0;r.steer=false;r.phase='diving';r.index=1;
}
export function recover(r,p){
  const action=diveAction(r,p);
  if(action===null||r.cave&&action!=='board')return;
  if(action==='board'){
    r.phase=r.cargo.length?'return':'anchor';r.index=r.cargo.length?2:0;
    return 'board';
  }
  r.cargo.push(action);
  if(r.cargo.length===RELICS.length)r.home=true;
  return RELICS[action];
}
export function breathe(r,p,dt,fast){
  if(r.phase!=='diving'||dt<=0||p.y>=-.3)return;
  r.oxygen=Math.max(0,r.oxygen-dt*(1-p.y*.012+(fast ? .25 : 0)));
  if(!r.oxygen){
    r.cargo=[];r.phase='anchor';r.index=0;
    return 'empty';
  }
  const reserve=5+Math.max(distance(p,r.anchor)/1.8,-p.y/1.6)*1.3;
  if(!r.warned&&r.oxygen<=reserve){
    r.warned=true;r.home=true;
    return 'low';
  }
}
