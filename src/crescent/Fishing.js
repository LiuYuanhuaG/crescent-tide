export const ANGLING=[
  {name:'沙丁鱼',min:12,max:32,price:5,color:'#6599b8',body:10},
  {name:'鲭鱼',min:25,max:61,price:8,color:'#298e85',body:13},
  {name:'鲷鱼',min:21,max:56,price:9,color:'#d97360',body:19},
  {name:'霞鳍鲷',min:42,max:78,price:24,color:'#e59531',body:21,rare:true},
  {name:'星点鲈',min:48,max:98,price:32,color:'#7864b8',body:16,rare:true},
  {name:'珊瑚虾',min:8,max:24,price:7,color:'#dc795c',unit:'只'},
  {name:'岩蟹',min:15,max:38,price:16,color:'#bd613a',unit:'只'},
  {name:'墨云章鱼',min:35,max:95,price:25,color:'#9455a0',unit:'只',rare:true},
  {name:'紫刺海胆',min:6,max:18,price:19,color:'#66509d',unit:'颗'},
];
export const SPOTS=[
  {name:'月牙栈桥',x:96,z:13.6,yaw:0,rare:3,common:[0,1]},
  {name:'风铃岛外滩',x:14,z:190,yaw:0,rare:4,common:[2,1]},
];
export const PROJECTS=[
  {id:'reel',name:'精工线轮',price:15,wood:0,detail:'扩大收线安全区，咬钩多留半秒。'},
  {id:'stand',name:'海鲜摊',price:18,wood:1,x:20,z:173,detail:'营地开摊，每条售出的鱼多赚 3 贝。'},
  {id:'bait',name:'制饵台',price:28,wood:2,x:7,z:172,detail:'自动调制诱饵，稀有鱼基础机会从 10% 提到 25%。'},
];
const natural=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9?n:0;
export function readFishery(raw){
  const log=ANGLING.map(({min,max},i)=>{
    const rec=raw?.log?.[i];
    const best=natural(rec?.best);
    const total=best>=min&&best<=max?natural(rec?.total):0;
    return {best:total?best:0,total,stock:Math.min(total,natural(rec?.stock))};
  });
  const owned=PROJECTS.filter(p=>Array.isArray(raw?.owned)&&raw.owned.includes(p.id)).map(p=>p.id);
  return {log,owned,coins:natural(raw?.coins),orders:natural(raw?.orders),
    dry:SPOTS.map((_,i)=>Math.min(3,natural(raw?.dry?.[i]))),bait:raw?.bait===1?1:0};
}

// The entire trade (including lumber spent on a structure) shares one camp save.
export class Fishery {
  constructor(island,rand=Math.random){
    this.island=island;this.rand=rand;
  }
  get data(){return this.island.data.fishery;}
  has(id){return this.data.owned.includes(id);}
  available(i){return i===0||i===1&&this.island.data.trips>0;}
  price(i){return ANGLING[i].price+(this.has('stand')?3:0);}
  get order(){
    const pool=this.island.data.trips?[0,1,2]:[0,1];
    const i=pool[this.data.orders%pool.length];
    return {i,price:this.price(i)+7};
  }
  sell(i,order=false){
    const d=this.data;
    if(!Number.isInteger(i)||!d.log[i]?.stock||(order&&this.order.i!==i))return 0;
    const amount=order?this.order.price:this.price(i);
    d.log[i].stock--;d.coins+=amount;
    if(order)d.orders++;
    this.island.save();return amount;
  }
  buy(id){
    const p=PROJECTS.find(item=>item.id===id),camp=this.island.data,d=this.data;
    if(!p||this.has(id)||d.coins<p.price||camp.wood<p.wood)return false;
    d.coins-=p.price;camp.wood-=p.wood;d.owned.push(id);
    this.island.save();return true;
  }
  bait(i){
    if(i!==0&&i!==1)return;
    this.data.bait=i;this.island.save();
  }
  cast(spot){
    if(!this.available(spot))return null;
    return {spot,bait:this.data.bait,phase:'wait',elapsed:0,wait:1.8+this.rand()*2.6,
      window:this.has('reel')?2.4:1.9,low:this.has('reel')?19:27,high:this.has('reel')?86:77,
      tension:48,progress:0,slack:0};
  }
  strike(s){
    if(s.phase==='wait')return this.end(s,'early');
    if(s.phase==='bite'){
      s.perfect=s.elapsed<=.65;
      const spot=SPOTS[s.spot];
      const chance=(this.has('bait') ? .25 : .1)+(s.perfect ? .15 : 0);
      const rare=this.data.dry[s.spot]===3||this.rand()<chance;
      s.fish=rare?spot.rare:spot.common[this.rand()<.8?s.bait:1-s.bait];
      s.phase='reel';s.elapsed=0;
      return 'hook';
    }
    if(s.phase==='reel'){
      s.tension+=21;
      if(s.tension>=100)return this.end(s,'snap');
    }
  }
  end(s,reason){s.phase='end';s.reason=reason;return reason;}
  update(s,dt){
    if(dt<=0||s.phase==='end')return;
    s.elapsed+=dt;
    if(s.phase==='wait'){
      if(s.elapsed>=s.wait){s.phase='bite';s.elapsed=0;return 'bite';}
      return;
    }
    if(s.phase==='bite'){
      if(s.elapsed>=s.window)return this.end(s,'late');
      return;
    }
    const fish=ANGLING[s.fish];
    const pull=fish.rare?28:22;
    s.tension=Math.max(0,s.tension-dt*(pull+9*Math.sin(s.elapsed*3.6)));
    s.slack=s.tension<8?s.slack+dt:0;
    if(s.slack>.85||s.elapsed>=18)return this.end(s,'escape');
    if(s.tension>=s.low&&s.tension<=s.high)s.progress+=dt/(fish.rare?5:3.6);
    if(s.progress<1)return;
    s.progress=1;
    const d=this.data,record=d.log[s.fish];
    s.length=fish.min+Math.floor(this.rand()*(fish.max-fish.min+1));
    s.record=s.length>record.best;
    record.best=Math.max(s.length,record.best);record.total++;record.stock++;
    d.dry[s.spot]=fish.rare?0:Math.min(3,d.dry[s.spot]+1);
    this.island.yard.record('fish');
    this.island.save();
    return this.end(s,'landed');
  }
}
