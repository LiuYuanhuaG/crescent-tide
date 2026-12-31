export const TREASURE_KEY='crescent-tide-treasure-v1';
export const WRECK={x:78,z:72};
export const BOTTLE={id:'bottle',name:'漂流瓶',x:93.85,z:-34};
export const CHART={id:'chart',name:'白柱下的残图',x:97.1,z:13.7};
export const CHEST={id:'chest',name:'船长的邮箱',x:88,z:70};
export const RELICS=[
  {id:'bell',name:'铜船钟',x:70,z:67,mark:2,clue:'船尾，断木旁的沙窝。',story:'钟沿刻着两个小点。雾中两声短响，是邮船进港的信号。'},
  {id:'compass',name:'黄铜罗盘',x:77,z:63,mark:4,clue:'折断的桅杆前，朝岸的一面。',story:'表盘上有四道划痕，指针却一直停在灯塔的方向。'},
  {id:'lamp',name:'琥珀舷灯',x:84,z:66,mark:1,clue:'船头朝岸一侧的沙地上。',story:'灯罩内只刻了一颗星。每次夜航，港口也会亮起一盏灯。'},
  {id:'shell',name:'红扇贝',x:117,z:38,clue:'东湾浅礁 · 海底约 4 米',story:'贝壳上的白纹，像月牙堤退潮后的浪线。'},
  {id:'anchor',name:'小铁锚',x:13,z:56,clue:'中湾西侧 · 海底约 6 米',story:'锚柄还缠着一段褪色的红绳，与邮船的系绳相同。'},
  {id:'pearl',name:'夜光珠',x:-45,z:104,clue:'西湾深水 · 海底约 9 米',story:'它在暗处亮起，像一轮被海水托住的月亮。'},
];
export const LOCK_ORDER=['lamp','bell','compass'];
export const byId=id=>RELICS.find(r=>r.id===id);
const range=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class Treasure {
  constructor(storage){
    this.storage=storage;
    this.data={version:1,bottle:false,chart:false,flips:5,found:[],opened:false,dials:[0,0,0],display:null,guide:false};
    this.warning=false;
    try{
      const raw=JSON.parse(storage?.getItem(TREASURE_KEY)||'null');
      if(raw?.version>1){this.newer=this.warning=true;return;}
      if(raw?.version!==1)return;
      const d=this.data;
      d.bottle=raw.bottle===true;d.chart=d.bottle&&raw.chart===true;
      if(d.chart)d.flips=0;
      else if(d.bottle&&Number.isInteger(raw.flips)&&raw.flips>=0&&raw.flips<8)d.flips=raw.flips;
      d.guide=raw.guide===true;
      if(!d.chart)return;
      const has=r=>Array.isArray(raw.found)&&raw.found.includes(r.id);
      d.found=RELICS.slice(0,3).filter(has).map(r=>r.id);
      d.opened=d.found.length===3&&raw.opened===true;
      if(d.opened)d.found.push(...RELICS.slice(3).filter(has).map(r=>r.id));
      if(d.opened&&d.found.includes(raw.display))d.display=raw.display;
      if(Array.isArray(raw.dials)&&raw.dials.length===3&&raw.dials.every(n=>Number.isInteger(n)&&n>=0&&n<=4))
        d.dials=raw.dials;
    }catch{this.warning=true;}
  }
  save(){
    if(this.newer)return;
    try{this.storage.setItem(TREASURE_KEY,JSON.stringify(this.data));this.warning=false;}
    catch{this.warning=true;}
  }
  get stage(){
    const d=this.data;
    return !d.bottle?'bottle':!d.chart?'chart':!d.opened?(d.found.length<3?'wreck':'chest'):
      d.found.length<RELICS.length?'coast':'complete';
  }
  get remaining(){
    return RELICS.filter((r,i)=>(i<3||this.data.opened)&&!this.data.found.includes(r.id));
  }
  target(p,focus){
    if(this.stage==='bottle')return BOTTLE;
    if(this.stage==='chart')return CHART;
    if(this.stage==='chest')return CHEST;
    const list=this.remaining.sort((a,b)=>range(a,p)-range(b,p));
    return list.find(r=>r.id===focus)||list[0];
  }
  reachable(p,mode,eye,underwater,heightAt){
    if(this.stage==='bottle')return mode==='walk'&&range(p,BOTTLE)<2.3?BOTTLE:null;
    if(this.stage==='chart')return mode==='walk'&&p.y>1.4&&range(p,CHART)<2.3?CHART:null;
    if(mode!=='swim'||!underwater)return null;
    // Use the eye and the actual seabed, not the surface marker or the player's feet.
    const item=this.target(p);
    if(!item)return null;
    const gap=eye-heightAt(item.x,item.z)-.55;
    return Math.hypot(range(p,item),gap)<=2.85?item:null;
  }
  collect(item){
    if(!item||item===CHEST||this.target(item)!==item)return false;
    if(item===CHART&&this.data.flips)return false;
    if(item===BOTTLE)this.data.bottle=true;
    else if(item===CHART)this.data.chart=true;
    else this.data.found.push(item.id);
    this.save();return true;
  }
  flip(i){
    if(this.stage!=='chart'||![0,1,2].includes(i))return;
    this.data.flips^=1<<i;this.save();
  }
  dial(i){
    if(this.stage!=='chest'||![0,1,2].includes(i))return;
    this.data.dials[i]=(this.data.dials[i]+1)%5;this.save();
  }
  unlock(){
    if(this.stage!=='chest'||LOCK_ORDER.some((id,i)=>byId(id).mark!==this.data.dials[i]))return false;
    this.data.opened=true;this.data.display='lamp';this.save();return true;
  }
  exhibit(id){
    if(!this.data.opened||(id!==null&&!this.data.found.includes(id)))return false;
    this.data.display=id;this.save();return true;
  }
}
