import {REGULARS,LETTER_GIFT,WISHES,readFestival,recordTable,festivalStage} from './Festival.js';
import {readNight,LanternPairs,ROUND_SIZE,SIGN_ROUNDS,SIGN_GIFT} from './NightMarket.js';
import {readWeek,nextWeek,complete,prize} from './TideWeek.js';
import {medalFor} from './DiveCatch.js';
import {ANGLING} from './Fishing.js';

export const RESTAURANT={x:23.35,z:166.5,y:4,name:'潮汐小馆'};
export const RESTAURANT_LEVELS=[
  null,
  {name:'海风小灶',wood:2,price:10,detail:'开放海莓派、沙丁鱼串和海莓脆虾，每日一桌预约。'},
  {name:'潮汐厨房',wood:3,price:20,detail:'新增四道海鲜料理，每道菜多赚 2 贝。'},
  {name:'月光餐馆',wood:4,price:40,detail:'开放海胆南瓜羹等三道料理，每天两桌预约，每道菜再多赚 2 贝。'},
];
export const RECIPES=[
  {id:'tart',name:'海莓派',crop:0,count:2,pay:3,level:1},
  {id:'skewer',name:'炭烤沙丁鱼串',fish:0,pay:10,level:1},
  {id:'grill',name:'蜜汁鲭鱼',crop:0,count:1,fish:1,pay:15,level:2},
  {id:'chowder',name:'潮汐浓汤',crop:1,count:1,fish:2,pay:19,level:2},
  {id:'bass',name:'星点鲈南瓜盅',crop:2,count:1,fish:4,pay:46,level:3},
  {id:'moonpot',name:'月光炖锅',crop:2,count:1,fish:3,pay:48,level:3,gem:'moon'},
  {id:'jelly',name:'海莓风铃冻',crop:0,count:3,pay:7,level:1,festival:2},
  {id:'prawn',name:'海莓脆虾',crop:0,count:1,fish:5,pay:16,level:1},
  {id:'crab',name:'胡萝卜蟹煲',crop:1,count:1,fish:6,pay:27,level:2},
  {id:'octopus',name:'炙烤章鱼足',fish:7,pay:35,level:2},
  {id:'urchin',name:'海胆南瓜羹',crop:2,count:1,fish:8,pay:36,level:3},
];
export const DINERS=REGULARS.map(v=>v.name);
export const TIP=3;
export const BONUS=8;
const amount=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,1e9):0;
const blank=()=>({day:0,tickets:[],swapped:false});
const known=(r,d,c)=>r.level<=d.level&&(!r.gem||c.launch.grotto.items.includes(r.gem))&&
  (!r.festival||festivalStage(d.festival,c)>=r.festival);
export function readRestaurant(raw,camp,budget=0){
  const d={level:0,orders:{},prepared:{},perfect:{},today:blank(),sales:0};
  if(camp?.home.level>=2){
    for(const plan of RESTAURANT_LEVELS.slice(1)){
      if(d.level>=amount(raw?.level)||plan.wood>budget)break;
      budget-=plan.wood;d.level++;
    }
  }
  if(d.level)d.sales=amount(raw.sales);
  d.festival=readFestival(raw?.festival,camp?.yard.today.day,d.sales);
  for(const r of RECIPES){
    const ok=known(r,d,camp);
    d.prepared[r.id]=ok?amount(raw?.prepared?.[r.id]):0;
    d.perfect[r.id]=Math.min(d.prepared[r.id],amount(raw?.perfect?.[r.id]));
    d.orders[r.id]=ok?amount(raw.orders?.[r.id]):0;
  }
  const walkins=d.sales-Object.values(d.orders).reduce((a,b)=>a+b,0);
  d.night=readNight(raw?.night,walkins,festivalStage(d.festival,camp));
  d.week=readWeek(d.festival.best>=2?raw?.week:null,camp?.yard.today.day,d.night,d.sales-walkins);
  if(!d.level)return d;
  const t=raw.today;
  if(t?.day===camp.yard.today.day&&Array.isArray(t.tickets)){
    d.today.day=t.day;d.today.swapped=t.swapped===true;
    for(const row of t.tickets.slice(0,d.level===3?2:1)){
      const r=RECIPES.find(v=>v.id===row?.id);
      if(r&&known(r,d,camp)&&!d.today.tickets.some(v=>v.id===r.id)){
        const guest=amount(row.guest)%DINERS.length;
        d.today.tickets.push({id:r.id,guest,done:row.done===true});
        // Old saves only identify diners on the last stored reservation sheet.
        if(!raw.festival&&row.done===true&&d.orders[r.id])recordTable(d.festival,t.day,guest);
      }
    }
  }
  return d;
}
export class Restaurant{
  constructor(island,random=Math.random){this.island=island;this.random=random;}
  get camp(){return this.island.data;}
  get data(){return this.camp.restaurant;}
  get wallet(){return this.camp.fishery;}
  get stage(){return festivalStage(this.data.festival,this.camp);}
  claimWeek(id){
    this.island.yard.sync();
    const w=this.data.week;
    if(this.stage<2||w.id!==id)return 0;
    const pay=prize(w);
    if(!pay)return 0;
    w.pending=0;if(complete(w))w.claimed=true;
    this.wallet.coins+=pay;this.island.save();return pay;
  }
  rollWeek(day){
    this.data.week=nextWeek(this.data.week,day);
  }
  claimLetter(i){
    const f=this.data.festival;
    if(!Number.isInteger(i)||f.visits[i]!==2||f.claimed.includes(i))return false;
    f.claimed.push(i);this.wallet.coins+=LETTER_GIFT;this.island.save();return true;
  }
  wish(i){
    if(this.stage<3||!Number.isInteger(i)||!WISHES[i])return false;
    this.data.festival.wish=i;this.island.save();return true;
  }
  claimNightMarket(){
    const n=this.data.night;
    if(this.stage<2||n.sold<ROUND_SIZE*SIGN_ROUNDS||n.claimed)return false;
    n.claimed=true;this.wallet.coins+=SIGN_GIFT;this.island.save();return true;
  }
  startPairs(){
    if(this.stage<2||this.data.night.sold<ROUND_SIZE)return false;
    this.pairs=new LanternPairs(this.stage===3?this.data.festival.wish:0,this.random);
    return true;
  }
  flipCard(i){
    const p=this.pairs;
    if(!p?.flip(i))return false;
    const records=this.data.night.records;
    if(p.won){
      this.island.yard.sync(false);
      const w=this.data.week;
      w.wins++;w.fastest=Math.min(w.fastest||p.moves,p.moves);
      records[p.wish]=Math.min(records[p.wish]||p.moves,p.moves);
      this.island.save();
    }
    return true;
  }
  get menu(){return RECIPES.filter(r=>known(r,this.data,this.camp));}
  get total(){return Object.values(this.data.orders).reduce((a,b)=>a+b,0);}
  available(id){return this.menu.some(r=>r.id===id);}
  canBuild(){
    const plan=RESTAURANT_LEVELS[this.data.level+1];
    return !!plan&&this.camp.home.level>=2&&this.camp.wood>=plan.wood&&this.wallet.coins>=plan.price;
  }
  build(){
    if(!this.canBuild())return false;
    const d=this.data,plan=RESTAURANT_LEVELS[d.level+1];
    this.camp.wood-=plan.wood;this.wallet.coins-=plan.price;d.level++;
    this.sync(false);this.island.save();return true;
  }
  ingredientState(r){
    const crop=this.camp.yard.stock[r.crop]??0,fish=this.wallet.log[r.fish]?.stock??0;
    return {crop,fish,ok:(r.crop===undefined||crop>=r.count)&&(r.fish===undefined||fish>=1)};
  }
  // Dock customers take the dish right off the grill, before table service unlocks.
  grillPrice(i){
    return ANGLING[i].price+([5,4,4,5,6][i]??5)+(medalFor(this.camp.dive.best[i])?.bonus??0);
  }
  serveGrill(i,perfect){
    const fish=this.wallet.log[i],yard=this.camp.yard;
    if(!Number.isInteger(i)||!fish?.stock||!yard.stock[0])return 0;
    const pay=this.grillPrice(i)+(perfect?TIP:0);
    fish.stock--;yard.stock[0]--;this.wallet.coins+=pay;
    this.island.save();return pay;
  }
  choose(pool){return pool[Math.floor(this.random()*pool.length)];}
  sync(persist=true){
    const d=this.data;if(!d.level)return false;
    this.island.yard.sync(false);
    const day=this.camp.yard.today.day,prev=d.today.tickets;
    if(d.today.day!==day)d.today={...blank(),day};
    const rows=d.today.tickets,limit=d.level===3?2:1;
    if(rows.length>=limit)return false;
    while(rows.length<limit){
      const choices=this.menu.filter(r=>!rows.some(v=>v.id===r.id));
      const fresh=choices.filter(r=>!prev.some(v=>v.id===r.id));
      const dish=!prev.length&&!rows.length?RECIPES[0]:this.choose(fresh.length?fresh:choices);
      const guest=this.choose(DINERS.map((_,i)=>i).filter(i=>!rows.some(v=>v.guest===i)));
      rows.push({id:dish.id,guest,done:false});
    }
    if(persist)this.island.save();return true;
  }
  swap(day,id){
    this.sync();const t=this.data.today,row=t.tickets.find(v=>v.id===id);
    if(!row||row.done||t.swapped||day!==t.day)return false;
    const choices=this.menu.filter(r=>!t.tickets.some(v=>v.id===r.id));
    const ready=choices.filter(r=>this.data.prepared[r.id]||this.ingredientState(r).ok);
    row.id=this.choose(ready.length?ready:choices).id;t.swapped=true;this.island.save();return true;
  }
  cook(id,perfect=false){
    const r=this.menu.find(v=>v.id===id),d=this.data;
    if(!r||!this.ingredientState(r).ok)return false;
    if(r.crop!==undefined)this.camp.yard.stock[r.crop]-=r.count;
    if(r.fish!==undefined)this.wallet.log[r.fish].stock--;
    d.prepared[id]++;if(perfect)d.perfect[id]++;
    this.island.save();return true;
  }
  price(r){return r.pay+2*(this.data.level-1);}
  serve(day,id,order){
    this.sync();const d=this.data,t=d.today,r=this.menu.find(v=>v.id===id);
    if(!r||!d.prepared[id]||t.day!==day)return 0;
    const row=t.tickets.find(v=>v.id===id&&!v.done);
    if(Boolean(row)!==order)return 0;
    const tip=d.perfect[id]>0?TIP:0;
    const pay=this.price(r)+tip+(row?BONUS:0);
    d.prepared[id]--;if(tip)d.perfect[id]--;
    if(row){row.done=true;d.orders[id]++;recordTable(d.festival,day,row.guest);}
    else if(this.stage>=2)d.night.sold++;
    if(this.stage>=2){
      if(row)d.week.tables++;
      else d.week.walkins++;
    }
    this.wallet.coins+=pay;d.sales++;this.island.save();return pay;
  }
}
