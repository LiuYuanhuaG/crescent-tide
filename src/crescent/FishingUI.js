import {ANGLING,Fishery,PROJECTS,SPOTS} from './Fishing.js';

const $=id=>document.getElementById(id);
function add(parent,tag,text='',cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function button(parent,text,fn,cls='voyage-choice'){
  const b=add(parent,'button',text,cls);b.onclick=fn;return b;
}
function fishArt(parent,i){
  const {color,body:h,rare}=ANGLING[i];
  const parts=[
    [`M35 30 L7 ${30-h*.85} L11 30 L7 ${30+h*.85} Z`,color],
    [`M44 26 Q49 ${26-h*1.5} 72 ${26-h*1.2} L74 26Z`,color],
    [`M27 30 Q66 ${30-h*2} 108 30 Q66 ${30+h*2} 27 30Z`,color],
    [`M33 32 Q72 ${31+h*1.45} 104 31 Q74 ${34+h*.63} 33 32Z`,'#fff9e2'],
    [`M80 ${30-h*.67} Q73 30 80 ${30+h*.65}`,'none','#143b4b'],
    [`M69 30 L53 ${30+h*.65} L56 30Z`,'#254b53'],
  ];
  if(i===1||i===3)for(let j=0;j<5;j++)parts.push([`M${42+j*6} ${28-h*.52}l4 ${h*.59}`,'none','#164653']);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 114 60');svg.setAttribute('aria-hidden','true');
  function shape(tag,attrs){
    const el=document.createElementNS(svg.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    svg.append(el);
  }
  for(const [d,fill,stroke='none'] of parts)shape('path',{d,fill,stroke,'stroke-width':1.6});
  if(rare)for(let j=0;j<6;j++)shape('circle',{cx:42+j*6,cy:23+(j%2)*4,r:1.7,fill:'#fff4a5'});
  for(const [r,fill] of [[4,'white'],[2.4,'#102f38']])shape('circle',{cx:89,cy:28,r,fill});
  parent.append(svg);
}
const reasons={
  early:['提竿太早','等浮漂下沉、出现「咬钩了」再按。'],
  late:['鱼饵被吃掉了','浮漂下沉时立即提竿。'],
  snap:['鱼线断了','张力超过 100%。下次等指针回落再收。'],
  escape:['鱼挣脱了','保持张力，把指针留在绿色区里。'],
};
export class FishingUI {
  constructor(ui){
    this.ui=ui;this.g=ui.game;this.book=new Fishery(ui.island.book);
    $('fish-action').onclick=()=>this.press();
    $('fish-market').onclick=()=>this.g.openJournal('fishing');
    $('fish-leave').onclick=()=>this.g.freeMode();
  }
  get active(){return this.ui.run?.mode==='fishing';}
  get shop(){
    const g=this.g,p=g.position;
    if(g.player.mode!=='walk')return null;
    return PROJECTS.find(s=>s.wood&&this.book.has(s.id)&&Math.hypot(p.x-s.x,p.z-s.z)<3);
  }
  get nearby(){
    const g=this.g,p=g.position;
    if(g.player.mode!=='walk')return -1;
    return SPOTS.findIndex((s,i)=>this.book.available(i)&&Math.hypot(p.x-s.x,p.z-s.z)<1.8&&(i!==0||p.y>1.4));
  }
  start(i){
    const g=this.g;
    if(!this.book.available(i))return;
    if($('journal').open)g.closeJournal();
    if(this.ui.dialog.open)this.ui.dismiss();
    g.freeMode();g.tracked=null;g.unlockPointer();
    g.harbor.start('fishing');this.ui.run.spot=i;
    g.resetPosition(false,SPOTS[i]);g.pitch=-.19;
    g.syncMode();g.updateGateColors();this.hud();
    g.engine.canvas.focus({preventScroll:true});
  }
  press(){
    if(!this.active||this.g.paused)return;
    const r=this.ui.run;
    if(!r.line)r.line=this.book.cast(r.spot);
    else this.notify(this.book.strike(r.line));
    this.hud();
  }
  update(dt){
    const s=this.ui.run.line;
    if(s)this.notify(this.book.update(s,dt));
  }
  notify(event){
    if(!event)return;
    if(event==='bite'||event==='hook'){this.g.chime(event==='bite'?950:610);this.hud();return;}
    const s=this.ui.run.line,win=event==='landed',fish=ANGLING[s.fish];
    const [title,detail]=win?[
      `${fish.name} · ${s.length} 厘米`,
      [fish.rare?'稀有鱼':'',s.record?'刷新个人纪录':'',s.perfect?'精准提竿':'','已放入鱼篓'].filter(Boolean).join(' · '),
    ]:reasons[event];
    this.g.chime(win?1160:260);
    const choices=this.ui.show(title,detail);
    if(win){
      const body=$('voyage-body');
      fishArt(add(body,'div','','landed-fish'),s.fish);
      add(body,'p',`渔市 ${this.book.price(s.fish)} 贝${this.book.order.i===s.fish?` · 订单 ${this.book.order.price} 贝`:''}`);
      if(this.book.island.warning)add(body,'p','本地存储不可用，本次收获可能无法保留。');
    }
    button(choices,'再抛一竿',()=>{this.ui.dismiss();this.press();},'primary').id='fish-again';
    button(choices,'查看鱼篓与渔市',()=>{this.ui.dismiss();this.g.openJournal('fishing');}).id='fish-basket';
    if(win)this.ui.island.home.rewardLink(choices,'fish');
    button(choices,'收竿离开',()=>{this.ui.dismiss();this.g.freeMode();},'text-button');
    this.ui.run.line=null;
  }
  hud(){
    const r=this.ui.run,s=r.line,phase=s?.phase||'ready';
    const reel=phase==='reel',bite=phase==='bite',t=s?.tension;
    const panel=$('fishing-panel'),gauge=$('fish-gauge');
    panel.dataset.phase=phase;
    $('fish-spot').textContent=`${SPOTS[r.spot].name}  /  ${['虾饵','亮片'][s?.bait??this.book.data.bait]}`;
    $('fish-status').textContent=reel?`收线 ${Math.floor(s.progress*100)}%`:bite?`${Math.max(0,s.window-s.elapsed).toFixed(1)} 秒`:`${this.book.data.coins} 贝`;
    const heading=reel?`张力 ${Math.round(t)}%`:bite?'咬钩了！':s?'等待浮漂下沉':'准备抛竿';
    if($('fish-title').textContent!==heading)$('fish-title').textContent=heading;
    $('fish-action').textContent=({ready:'抛竿',wait:'提前收竿',bite:'立即提竿',reel:'收线'})[phase]+(matchMedia('(pointer:coarse)').matches?'':' · E');
    $('fish-tip').textContent=reel?(t>=s.high?'停一下，等张力回落':t<s.low?'鱼线太松，点按收线！':'点按收线，保持在绿色区。每次 +21%'):
      bite?'现在提竿！越快越有机会遇到稀有鱼。':s?'先别按，等出现咬钩提示。':'点按抛竿，浮漂下沉后再提竿。';
    gauge.hidden=!reel;
    if(reel){
      gauge.style.setProperty('--low',s.low+'%');gauge.style.setProperty('--high',s.high+'%');
      gauge.style.setProperty('--pos',t+'%');panel.style.setProperty('--caught',s.progress*100+'%');
    }
  }
  render(parent){
    const b=this.book,d=b.data,order=b.order,g=this.g,busy=this.active&&!!this.ui.run.line;
    const refresh=()=>g.journal.render();
    $('journal-stage').textContent=`渔市　${d.coins} 贝　·　木料 ${b.island.data.wood} 份　·　交付 ${d.orders} 单`;
    if(b.island.warning)add(parent,'p','存储不可用或版本较新，本次钓获与交易可能无法保留。');
    const log=add(parent,'div','','watch-log fish-log');
    add(log,'small','潮汐钓场　/　两处钓点');
    add(log,'h3',busy?'海钓已暂停':'选好鱼饵，点击钓点出发');
    add(log,'p','按 E 或点按钮提竿。咬钩后 0.65 秒内提竿，稀有机会增加 15 个百分点。每处钓点连续钓到 3 条普通鱼，下条必出稀有鱼。');
    if(busy)button(log,'继续海钓',()=>g.closeJournal()).id='fish-resume';
    else{
      const baits=add(log,'div','','fish-pair');
      for(const [i,label] of ['虾饵 · 偏好沙丁鱼 / 鲷鱼','亮片 · 偏好鲭鱼'].entries()){
        const el=button(baits,label,()=>{b.bait(i);refresh();},'');
        el.dataset.bait=i;el.setAttribute('aria-pressed',String(d.bait===i));
      }
      const spots=add(log,'div','','fish-pair');
      SPOTS.forEach((spot,i)=>{
        const el=button(spots,spot.name,()=>this.start(i),'');
        el.dataset.spot=i;el.disabled=!b.available(i);
        add(el,'small',el.disabled?'风铃岛开箱 1 次解锁':`${ANGLING[spot.rare].name} · ${d.dry[i]===3?'下条必出':`保底 ${d.dry[i]}/3`}`);
      });
    }
    const trade=button(parent,'',()=>{if(b.sell(order.i,true))refresh();},'voyage-choice fish-order');
    trade.id='fish-order';trade.disabled=!d.log[order.i].stock;
    const title=add(trade,'span',`加价收购 · ${ANGLING[order.i].name} × 1`);
    add(title,'small',`比市价多 7 贝 · 交付后换单`);add(trade,'b',`${trade.disabled?'缺货':'交付'} · ${order.price} 贝`);
    add(parent,'h3',`鱼篓与图鉴　${d.log.filter(r=>r.total).length} / 5`,'equipment-heading');
    const grid=add(parent,'div','','fish-grid');
    ANGLING.forEach((fish,i)=>{
      const rec=d.log[i],card=add(grid,'div','',fish.rare?'rare':'');
      fishArt(card,i);add(card,'h3',fish.name);
      add(card,'p',rec.total?`最长 ${rec.best} cm · 共 ${rec.total} 条`:['栈桥','两处均有','风铃岛','栈桥 · 稀有','风铃岛 · 稀有'][i]);
      const sell=button(card,`售 1 条 · ${b.price(i)} 贝`,()=>{if(b.sell(i))refresh();});
      sell.disabled=!rec.stock;sell.dataset.sell=i;
      add(card,'b',`库存 ${rec.stock}`);
    });
    add(parent,'h3','营地经营','equipment-heading');
    add(parent,'p','直接订购，自动安装。木料来自风铃岛宝箱。靠近海鲜摊或制饵台也能按 E 打开渔市。');
    for(const p of PROJECTS){
      const owned=b.has(p.id),row=button(parent,'',()=>{if(b.buy(p.id))refresh();},'voyage-choice island-plan');
      row.dataset.project=p.id;row.disabled=owned||d.coins<p.price||b.island.data.wood<p.wood;
      const label=add(row,'span',p.name);add(label,'small',p.detail);
      add(row,'b',owned?'已安装':`${p.price} 贝${p.wood?' + '+p.wood+' 木料':''}`);
    }
  }
}
