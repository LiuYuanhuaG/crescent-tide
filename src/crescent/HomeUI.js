import {Home,HOUSE,LEVELS,SLOTS,FURNITURE,exhibits} from './Home.js';
import {GEMS} from './Island.js';
import {RELICS} from './Salvage.js';
import {JEWELS} from './Grotto.js';
import {YardUI} from './YardUI.js';
import {RestaurantUI} from './RestaurantUI.js';
import {renderFestival} from './FestivalUI.js';
import {RESTAURANT} from './Restaurant.js';
import {BEDS,HUTCH,PERCH,TASKS} from './Yard.js';

const catalog=[
  ...GEMS.map((g,i)=>({...g,id:`gem${i}`,source:'风铃岛'})),
  ...RELICS.map(t=>({...t,source:'白鲸号'})),
  ...JEWELS.map(t=>({...t,source:'月轮石窟'})),
];
const add=(parent,tag,text,cls='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
};
const button=(parent,text,fn,cls='')=>{
  const el=add(parent,'button',text,cls);el.onclick=fn;return el;
};
const drawings={
  chair:'M6 11V4H19V11M4 10V17H21V10M6 17V21M19 17V21M5 13H20',
  palm:'M12 15Q12 1 4 7M12 12Q15 0 21 6M12 12Q4 6 2 13M12 12Q19 6 22 13M7 15H17L16 21H8Z',
  tea:'M2 12H22M5 13V20M19 13V20M8 5H15V11H8ZM15 6H18V9H15',
  lamp:'M12 2L8 6M12 2L16 6M6 7H18L20 20H4ZM9 12H15V17H9Z',
  books:'M4 3H20V21H4ZM4 12H20M8 6V11M11 5V11M14 6L17 11M8 16H15M8 19H16',
  sofa:'M5 11V6H19V11M2 10H6V14H18V10H22V18H2ZM5 18V21M19 18V21M12 6V14',
};
function glyph(el,id,turn=0){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',drawings[id]);svg.append(path);
  svg.style.transform=`rotate(${turn*90}deg)`;el.prepend(svg);
}
export class HomeUI{
  constructor(island){
    this.island=island;this.g=island.g;this.book=new Home(island.book);this.slot=0;
    this.garden=new YardUI(this);
    this.diner=new RestaurantUI(this);this.section='room';
  }
  get outside(){
    const p=this.g.position;
    return !!this.book.data.level&&this.g.player.mode==='walk'&&
      [HUTCH,PERCH,...BEDS.slice(0,this.book.data.level)].some(q=>Math.hypot(p.x-q.x,p.z-q.z)<2.35);
  }
  get atDiner(){
    const p=this.g.position;
    return !!this.book.camp.restaurant.level&&this.g.player.mode==='walk'&&Math.hypot(p.x-RESTAURANT.x,p.z-RESTAURANT.z)<3.1;
  }
  get action(){return this.atDiner?'经营小馆':this.outside?'打理庭院':this.near?'布置家园':'';}
  open(){this.section=this.atDiner?'diner':this.outside?'yard':'room';this.garden.note='';this.g.openJournal('home');}
  rewardLink(choices,id){
    const t=this.garden.yard.data.today,task=TASKS.find(v=>v.id===id);
    if(t.progress[id]<task.goal||t.claimed.includes(id))return;
    button(choices,`庭院委托完成 · 去领 ${task.pay} 贝`,()=>{
      this.island.ui.dismiss();this.section='yard';this.garden.note='';
      this.g.openJournal('home');
      document.querySelector(`[data-task="${id}"]`)?.scrollIntoView({block:'center'});
    },'voyage-choice').id='yard-reward';
  }
  get near(){
    const p=this.g.position;
    return !!this.book.data.level&&this.g.player.mode==='walk'&&Math.abs(p.x-HOUSE.x)<3.7&&Math.abs(p.z-HOUSE.z+1)<4.35;
  }
  visit(diner=false){
    const g=this.g,t=this.book.camp.trip;
    if(!this.book.data.level||t&&!t.landed)return;
    g.closeJournal();g.freeMode();g.tracked=null;g.harbor.start('island');
    g.resetPosition(false,diner?{x:RESTAURANT.x,z:RESTAURANT.z+5.6,yaw:Math.PI}:{x:HOUSE.x,z:HOUSE.z-11.2,yaw:0});
    g.pitch=diner?-.05:this.section==='yard'?-.09:.14;
    if(diner&&this.section==='festival')g.pitch=this.book.camp.restaurant.night.claimed?.025:.22;
    g.syncMode();g.updateGateColors();g.engine.canvas.focus({preventScroll:true});
  }
  tick(){
    const y=this.garden.yard;
    if(!y.level)return;
    const sec=Math.floor(y.clock()/1000);
    if(sec===this.lastSecond)return;
    this.lastSecond=sec;y.sync();
    if(!this.g.journal.dialog.open||this.g.journal.tab!=='home')return;
    this.updateIncome();
    this.yardLabel();
    if(this.section==='yard')this.garden.tick();
    if(this.section==='festival'&&this.festDay!==y.data.today.day)this.g.journal.render();
    if(this.section==='diner'&&this.island.book.restaurant.sync()){
      this.diner.note='新一天的预约到了，未出锅的食材已保留。';this.g.journal.render();
    }
  }
  yardLabel(){
    const el=document.getElementById('home-yard');
    if(!el)return;
    const y=this.garden.yard,d=y.data,t=d.today;
    const n=d.plots.filter(p=>p&&p.end<=y.clock()).length;
    const label=n?`庭院 · 可收获 ${n}`:!t.served?'庭院 · 有来客':'庭院与委托';
    if(el.textContent!==label)el.textContent=label;
  }
  updateIncome(){
    const claim=document.getElementById('home-claim');
    if(!claim)return;
    const {ready,full,nextIn}=this.book.earnings;
    const label=`领取 ${ready} 贝`;
    if(claim.textContent!==label){claim.textContent=label;claim.disabled=!ready;}
    const hint=document.getElementById('home-income');
    const text=full?'已累计 8 小时，领取后继续赚贝。':nextIn===null?'本轮不足再攒 1 贝，领取后继续累计。':
      `约 ${Math.ceil(nextIn/60000)} 分钟后再得 1 贝`;
    if(hint.textContent!==text)hint.textContent=text;
  }
  render(parent){
    const b=this.book,h=b.data,c=b.camp,g=this.g,coins=c.fishery.coins;
    const refresh=()=>g.journal.render();
    const commit=fn=>()=>{if(fn()){g.chime(790);refresh();}};
    const next=LEVELS[h.level];
    document.getElementById('journal-stage').textContent=`风铃岛  /  木料 ${c.wood}　·　${coins} 贝　·　${h.level} / 3 级`;
    const card=add(parent,'div','','home-cover');
    add(card,'small','风 铃 岛　 /　 东 岸');
    add(card,'h3',LEVELS[h.level-1]?.name??'风铃小筑');
    add(card,'p',h.level?`每小时 ${b.income} 贝 · 离线也累计，最多 8 小时`:'第一次登岛开箱就够建一间海风木屋。');
    const controls=add(card,'div','','home-actions');
    const travel=c.trip&&!c.trip.landed;
    if(h.level){
      button(controls,'',commit(()=>b.claim())).id='home-claim';
      if(!travel)button(controls,'回家看看',()=>this.visit()).id='home-visit';
      add(card,'small','').id='home-income';
      this.updateIncome();
    }
    if(travel||next&&next.wood>c.wood){
      button(controls,c.trip?'继续远航':'出海找木料',()=>this.island.start()).id='home-trip';
    }
    if(next&&next.price>coins)button(controls,'去海钓赚贝',()=>g.openJournal('fishing'));
    if(this.island.book.warning)add(parent,'p','无法保存家园，刷新后可能丢失本次变动。');
    if(next){
      const upgrade=button(parent,'',commit(()=>b.build()),'voyage-choice island-plan');
      upgrade.id='home-build';upgrade.disabled=next.wood>c.wood||next.price>coins;
      const copy=add(upgrade,'span',`${h.level?'升级':'建造'} · ${next.name}`);
      add(copy,'small',next.detail);
      add(upgrade,'b',`${next.wood} 木料${next.price?` · ${next.price} 贝`:''}`);
    }
    if(!h.level){
      add(parent,'p','在营地或这里用木料建房。建好后可回家、布置家具、展出珍宝。每摆放一件家具每小时多收 1 贝，展出一件珍宝再加 2 贝。');
      return;
    }
    this.garden.yard.sync();
    const nav=add(parent,'div','','home-switch');
    const f=c.restaurant.festival,mail=f.visits.some((n,i)=>n===2&&!f.claimed.includes(i));
    for(const [key,name] of [['room','家具与展品'],['yard','庭院'],['diner','潮汐小馆'],['festival',mail?'节庆 · 有来信':'风铃岛节庆']]){
      const tab=button(nav,name,()=>{this.section=key;this.garden.note=this.diner.note='';refresh();});
      tab.id='home-'+key;tab.setAttribute('aria-pressed',String(this.section===key));
    }
    this.yardLabel();
    if(this.section==='yard'){this.garden.render(parent);return;}
    if(this.section==='diner'){this.diner.render(parent);return;}
    if(this.section==='festival'){this.festDay=c.yard.today.day;renderFestival(parent,this);return;}
    add(parent,'h3','室内布置','equipment-heading');
    add(parent,'p','先选位置，再选家具。已摆出的家具会与所选位置互换。每摆一件每小时多收 1 贝。');
    const room=add(parent,'div','','home-room');
    const floor=add(room,'div','','home-floor');
    const current=h.layout[this.slot];
    SLOTS.forEach((s,i)=>{
      const p=h.layout[i],item=FURNITURE.find(t=>t.id===p?.id);
      const cell=button(floor,'',()=>{this.slot=i;refresh();});
      cell.dataset.homeSlot=i;cell.disabled=!b.validSlot(i);
      cell.setAttribute('aria-pressed',String(this.slot===i));
      add(cell,'small',s.name);
      add(cell,'span',cell.disabled?'二级开放':item?.name??'空位');
      if(p)glyph(cell,p.id,p.turn);
    });
    const tools=add(floor,'div','','home-tools');
    const turn=button(tools,'旋转 90°',commit(()=>b.rotate(this.slot)));
    const stash=button(tools,'收起',commit(()=>b.place(this.slot,null)));
    turn.id='home-rotate';stash.id='home-store';turn.disabled=stash.disabled=!current;
    const shop=add(room,'div','','home-shop');
    for(const item of FURNITURE){
      const from=h.layout.findIndex(p=>p?.id===item.id),owned=h.owned.includes(item.id);
      const row=button(shop,'',commit(()=>b.place(this.slot,item.id)));
      row.dataset.furniture=item.id;
      row.disabled=from===this.slot||!owned&&coins<item.price;
      glyph(row,item.id);add(row,'span',item.name);
      add(row,'small',from===this.slot?'已摆放':from>=0?'移到此处':owned?'摆放':`${item.price} 贝购入`);
    }
    const available=exhibits(c);
    add(parent,'h3',`珍宝展台　${available.length} / ${catalog.length}`,'equipment-heading');
    add(parent,'p','选一件放在窗前，每小时多收 2 贝。点击展品可取下，收藏会保留。');
    const gallery=add(parent,'div','','home-gallery');
    for(const t of catalog){
      const active=h.display===t.id;
      const tile=button(gallery,t.name,commit(()=>b.display(active?null:t.id)));
      tile.dataset.exhibit=t.id;tile.disabled=!available.includes(t.id);
      tile.setAttribute('aria-pressed',String(active));
      add(tile,'small',active?'展出中 · 取下':`${t.source}${tile.disabled?' · 未得':''}`);
    }
  }
}
