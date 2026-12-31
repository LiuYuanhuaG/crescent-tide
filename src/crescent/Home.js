import {JEWELS} from './Grotto.js';
import {RELICS} from './Salvage.js';

export const HOUSE={x:24.35,z:184.75,y:2.22,name:'风铃小筑'};
export const LEVELS=[
  {name:'海风木屋',wood:2,price:0,detail:'两处家具位、珍宝展台和一张藤椅'},
  {name:'海景客舍',wood:3,price:12,detail:'开放窗边两处家具位，挂起条纹遮阳篷'},
  {name:'星灯旅舍',wood:4,price:24,detail:'点亮屋檐星灯与屋顶风向标'},
];
export const SLOTS=[
  {name:'左后角',x:2.38,z:1.55},{name:'右后角',x:-2.38,z:1.55},
  {name:'左窗边',x:2.38,z:-1.03},{name:'右窗边',x:-2.38,z:-1.03},
];
export const FURNITURE=[
  {id:'chair',name:'藤椅',price:0},
  {id:'palm',name:'矮棕榈',price:6},
  {id:'tea',name:'贝壳茶桌',price:10},
  {id:'lamp',name:'船灯',price:12},
  {id:'books',name:'航海书柜',price:16},
  {id:'sofa',name:'珊瑚沙发',price:20},
];
export const HOUR=3600000;
const LIMIT=8*HOUR;
const amount=n=>Number.isSafeInteger(n)&&n>=0?n:0;
export const slotsFor=level=>level===0?0:level===1?2:4;
export function exhibits(camp){
  return [
    ...camp.gems.map(i=>`gem${i}`),
    ...RELICS.filter(t=>camp.launch.relics.includes(t.id)).map(t=>t.id),
    ...JEWELS.filter(t=>camp.launch.grotto.items.includes(t.id)).map(t=>t.id),
  ];
}
export const rate=h=>h.level*2+h.layout.filter(Boolean).length+Number(!!h.display)*2;
export function readHome(raw,camp,budget=0,now=Date.now()){
  const h={level:0,owned:[],layout:[null,null,null,null],display:null,since:0,credit:0,accrued:0};
  let spent=0;
  for(const plan of LEVELS){
    if(h.level>=amount(raw?.level)||spent+plan.wood>budget)break;
    h.level++;spent+=plan.wood;
  }
  if(!h.level)return h;
  h.owned=FURNITURE.filter(p=>!p.price||Array.isArray(raw.owned)&&raw.owned.includes(p.id)).map(p=>p.id);
  const placed=new Set();
  for(let i=0;i<slotsFor(h.level);i++){
    const item=raw.layout?.[i];
    if(!h.owned.includes(item?.id)||placed.has(item.id))continue;
    h.layout[i]={id:item.id,turn:amount(item.turn)%4};placed.add(item.id);
  }
  if(exhibits(camp).includes(raw.display))h.display=raw.display;
  h.since=amount(raw.since)||now;
  h.accrued=Math.min(amount(raw.accrued),LIMIT);
  h.credit=Math.min(amount(raw.credit),h.accrued*(h.level*2+slotsFor(h.level)+2)+HOUR-1);
  return h;
}

export class Home {
  constructor(island,clock=Date.now){this.island=island;this.clock=clock;}
  get camp(){return this.island.data;}
  get data(){return this.camp.home;}
  get income(){return rate(this.data);}
  // Keep fractions in coin-milliseconds. Settle at the old rate before changing the room.
  elapsed(now){
    const h=this.data;
    return h.level?Math.max(0,Math.min(now-h.since,LIMIT-h.accrued)):0;
  }
  get earnings(){
    const h=this.data,now=this.clock(),elapsed=this.elapsed(now),income=this.income;
    const credit=h.credit+elapsed*income,remaining=LIMIT-h.accrued-elapsed;
    const next=income?Math.ceil((HOUR-credit%HOUR)/income):Infinity;
    return {ready:Math.floor(credit/HOUR),full:remaining===0,
      nextIn:next<=remaining?Math.max(0,h.since-now)+next:null};
  }
  get ready(){return this.earnings.ready;}
  settle(){
    const h=this.data,now=this.clock(),elapsed=this.elapsed(now);
    h.credit+=elapsed*this.income;h.accrued+=elapsed;h.since=Math.max(now,h.since);
  }
  claim(){
    const h=this.data;
    if(!this.ready)return 0;
    this.settle();
    const coins=Math.floor(h.credit/HOUR);
    this.camp.fishery.coins+=coins;h.credit-=coins*HOUR;h.accrued=0;this.island.save();return coins;
  }
  build(){
    const h=this.data,plan=LEVELS[h.level],c=this.camp;
    if(!plan||c.wood<plan.wood||c.fishery.coins<plan.price)return false;
    this.settle();
    c.wood-=plan.wood;c.fishery.coins-=plan.price;h.level++;
    if(h.level===1){h.owned.push('chair');h.layout[0]={id:'chair',turn:0};}
    this.island.save();return true;
  }
  validSlot(i){return Number.isInteger(i)&&i>=0&&i<slotsFor(this.data.level);}
  place(i,id){
    const h=this.data,wallet=this.camp.fishery;
    if(!this.validSlot(i)||(h.layout[i]?.id??null)===id)return false;
    const item=FURNITURE.find(p=>p.id===id);
    const buy=id!==null&&!h.owned.includes(id);
    if(buy&&(!item||wallet.coins<item.price))return false;
    this.settle();
    if(buy){wallet.coins-=item.price;h.owned.push(id);}
    const from=h.layout.findIndex(p=>p?.id===id);
    if(from>=0)[h.layout[from],h.layout[i]]=[h.layout[i],h.layout[from]];
    else h.layout[i]=id===null?null:{id,turn:0};
    this.island.save();return true;
  }
  rotate(i){
    const p=this.data.layout[i];
    if(!this.validSlot(i)||!p)return false;
    p.turn=(p.turn+1)%4;this.island.save();return true;
  }
  display(id){
    const h=this.data;
    if(!h.level||id===h.display||id!==null&&!exhibits(this.camp).includes(id))return false;
    this.settle();h.display=id;this.island.save();return true;
  }
}
