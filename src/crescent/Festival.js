export const REGULARS=[
  {name:'巡灯人 · 阿岚',letter:'昨晚我去换灯芯，雾里先亮起的是你的小窗。下回收摊，留盏灯，我送你回去。'},
  {name:'船匠 · 小满',letter:'修船剩了一截香樟木，削了把小勺。勺柄上的两道波纹，是我来吃饭的两个好日子。'},
  {name:'潜水员 · 澄澄',letter:'今天潜到礁石底下，碰见两只小蟹在分一粒海莓。原来你的小馆，连海底都有熟客！'},
  {name:'渔夫 · 林叔',letter:'以前一靠岸就忙着补网。现在我会先把船系好，慢慢吃完你做的饭，再去看晚霞。'},
];
export const LETTER_GIFT=6;
export const WISHES=[
  {name:'丰收',color:0xff8846},
  {name:'顺风',color:0x39ded2},
  {name:'重逢',color:0xff87b7},
];

// Compare local calendar dates as civil days, even across a daylight saving change.
export function ordinal(day){
  if(!Number.isInteger(day)||day<10000101||day>99991231)return NaN;
  const y=Math.floor(day/10000),m=Math.floor(day/100)%100,d=day%100;
  const date=new Date(Date.UTC(y,m-1,d));
  return date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.getTime()/86400000:NaN;
}
export function readFestival(raw,today,sales=0){
  const d={last:0,streak:0,best:0,visits:REGULARS.map(()=>0),claimed:[],wish:0};
  if(!Number.isFinite(ordinal(raw?.last))||!(raw.last<=today)||!sales)return d;
  const count=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,sales):0;
  d.best=count(raw.best);d.streak=Math.min(d.best,count(raw.streak));
  if(!d.streak){d.best=0;return d;}
  d.last=raw.last;
  let remaining=sales;
  for(let i=0;i<REGULARS.length;i++){
    d.visits[i]=Math.min(2,remaining,count(raw.visits?.[i]));remaining-=d.visits[i];
    if(d.visits[i]===2&&Array.isArray(raw.claimed)&&raw.claimed.includes(i))d.claimed.push(i);
  }
  if(Number.isInteger(raw.wish)&&WISHES[raw.wish])d.wish=raw.wish;
  return d;
}
export function recordTable(d,day,guest){
  if(day<d.last||!Number.isFinite(ordinal(day)))return;
  d.visits[guest]=Math.min(2,d.visits[guest]+1);
  if(day===d.last)return;
  d.streak=ordinal(day)-ordinal(d.last)===1?d.streak+1:1;
  d.best=Math.max(d.best,d.streak);d.last=day;
}
export function currentStreak(d,today){
  return ordinal(today)-ordinal(d.last)<=1?d.streak:0;
}
export function festivalStage(d,camp){
  if(!d||!camp?.yard)return 0;
  if(!d.best)return 0;
  const stamps=camp.yard.stamps;
  if(d.best<2||!stamps.some(Boolean))return 1;
  return d.best>=3&&stamps.every(Boolean)&&camp.best>=3?3:2;
}
