import {ordinal} from './Festival.js';
import {PAIRS,MOVE_LIMIT} from './NightMarket.js';

export const WEEK_GIFT=24;
const themes=[
  {name:'满街飘香',walkins:6,tables:2,wins:1},
  {name:'熟客相聚',walkins:3,tables:3,wins:1},
  {name:'灯火满湾',walkins:3,tables:1,wins:2},
];
// Day 4 since the Unix epoch was a Monday. Use the yard's local date, not elapsed hours.
export const weekOf=day=>Math.floor((ordinal(day)-4)/7);
export const theme=id=>themes[((id%themes.length)+themes.length)%themes.length];
export function weekLabel(id){
  const format=n=>new Date((id*7+4+n)*86400000).toISOString().slice(0,10).replaceAll('-','.');
  const first=format(0),last=format(6);
  return first+' – '+(first.slice(0,4)===last.slice(0,4)?last.slice(5):last);
}
export function complete(w){
  const goal=theme(w.id);
  return w.walkins>=goal.walkins&&w.tables>=goal.tables&&w.wins>=goal.wins;
}
export const prize=w=>WEEK_GIFT*(w.pending+Number(complete(w)&&!w.claimed));
export function points(w){
  return 2*w.walkins+6*w.tables+4*w.wins+(w.fastest?3*(MOVE_LIMIT-w.fastest):0);
}
export function ranking(w){
  const score=points(w);
  const list=score?[...w.history,{id:w.id,score}]:[...w.history];
  return list.sort((a,b)=>b.score-a.score||b.id-a.id).slice(0,3);
}
const blank=id=>({id,walkins:0,tables:0,wins:0,fastest:0,claimed:false,pending:0,history:[]});
export function nextWeek(w,day){
  const id=weekOf(day);
  if(!Number.isFinite(id)||w.id>=id)return w;
  const next=blank(id);
  next.history=ranking(w);
  next.pending=w.pending+Number(complete(w)&&!w.claimed);
  return next;
}
const count=(n,limit)=>Number.isSafeInteger(n)&&n>0?Math.min(limit,n):0;
export function readWeek(raw,day,night,orders){
  const id=weekOf(day);
  if(!Number.isFinite(id))return blank(null);
  if(!Number.isInteger(raw?.id)||raw.id<0||raw.id>id)return blank(id);
  const w=blank(raw.id);
  w.walkins=count(raw.walkins,night.sold);
  w.tables=count(raw.tables,Math.min(14,orders));
  if(night.records.some(Boolean)&&Number.isInteger(raw.fastest)&&raw.fastest>=PAIRS&&raw.fastest<=MOVE_LIMIT){
    w.wins=count(raw.wins,1e9);
    if(w.wins)w.fastest=raw.fastest;
  }
  w.claimed=raw.claimed===true&&complete(w);
  if(night.records.some(Boolean)){
    w.pending=count(raw.pending,Math.min(orders-w.tables,Math.floor((night.sold-w.walkins)/3)));
  }
  if(Array.isArray(raw.history)){
    for(const entry of raw.history.slice(0,3)){
      if(Number.isInteger(entry?.id)&&entry.id>=0&&entry.id<w.id&&Number.isSafeInteger(entry.score)&&entry.score>0&&
         !w.history.some(v=>v.id===entry.id))w.history.push({id:entry.id,score:entry.score});
    }
  }
  return nextWeek(w,day);
}
