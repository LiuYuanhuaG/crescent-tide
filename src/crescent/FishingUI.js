import {ANGLING,Fishery,PROJECTS,SPOTS} from './Fishing.js';
import {DiveCatch,DIVE_SITES,MEDALS,medalFor,WIDE_NET,METHODS,distance} from './DiveCatch.js';
import {DIVE_GEAR} from './Salvage.js';

const $=id=>document.getElementById(id);
function add(parent,tag,text='',cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function button(parent,text,fn,cls='voyage-choice'){
  const b=add(parent,'button',text,cls);b.onclick=fn;return b;
}
function fishArt(parent,i){
  const {color,body:h,rare}=ANGLING[i];
  if(!h){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 114 60');svg.setAttribute('aria-hidden','true');
    const path=(d,fill=color,stroke='none',width=2)=>{
      const p=document.createElementNS(svg.namespaceURI,'path');
      for(const [key,v] of Object.entries({d,fill,stroke,'stroke-width':width,'stroke-linecap':'round'}))p.setAttribute(key,v);
      svg.append(p);
    };
    const dot=(x,y,r,c)=>path(`M${x-r} ${y}a${r} ${r} 0 1 0 ${r*2} 0a${r} ${r} 0 1 0 ${-2*r} 0`,c);
    const eye=(x,y)=>{dot(x,y,4,'#fff8db');dot(x+1,y,2.4,'#173342');};
    if(i===5){
      path('M66 18Q89 0 106 17M65 18Q94 10 100 30M38 26l10 15m1-15 9 13m1-12 9 10','none',color,2);
      path('M39 43C-1 24 45 -5 83 21Q84 33 47 29Q31 30 46 41L60 38 55 47 62 54Q43 55 39 43');
      path('M52 13l-5 14M39 16l-3 12M30 23l2 9M30 36l6-1','none','#ffd492',3);eye(69,21);
    }else if(i===6){
      path('M39 32L22 31 11 39M40 36L22 39 17 48M43 39L31 45 29 53M75 32L92 31 103 39M74 36L92 39 97 48M71 39L83 45 85 53','none',color,3);
      path('M37 36Q13 32 16 9L26 17 32 7Q39 16 30 25L43 30M77 36Q101 32 98 9L88 17 82 7Q75 16 84 25L71 30');
      path('M29 31Q57 5 85 31Q80 49 57 48Q34 49 29 31');eye(47,22);eye(67,22);
    }else if(i===7){
      for(let j=0;j<8;j++)path(`M${46+j*3} 29 Q${22+j*10} ${57-j%2*10} ${15+j*12} ${41+j%3*6}`,'none',color,5);
      dot(57,23,19,color);eye(49,25);eye(65,25);dot(53,12,3,'#e6bbee');
    }else{
      for(let j=0;j<32;j++){
        const a=j*Math.PI/16,k=j%2?25:29;
        path(`M57 30l${Math.cos(a)*k} ${Math.sin(a)*k}`,'none',color,2.6);
      }
      dot(57,30,18,color);dot(57,30,11,'#403463');
      for(let j=0;j<7;j++)dot(57+Math.cos(j*.9)*13,30+Math.sin(j*.9)*13,1.7,'#e3afff');
    }
    parent.append(svg);return;
  }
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
    this.ui=ui;this.g=ui.game;this.book=new Fishery(ui.island.book);this.dive=new DiveCatch(ui.island.book);
    $('fish-action').onclick=()=>this.press();
    $('fish-market').onclick=()=>this.g.openJournal('fishing');
    $('fish-leave').onclick=()=>this.g.freeMode();
    $('dive-action').onclick=()=>this.divePress();
    $('dive-leave').onclick=()=>this.returnWithFish();
  }
  get active(){return this.ui.run?.mode==='fishing';}
  get diveActive(){return this.ui.run?.mode==='divecatch';}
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
  startDive(id='shallows'){
    const g=this.g,sim=g.marineLife.simulation;
    if($('journal').open)g.closeJournal();
    if(this.ui.dialog.open)this.ui.dismiss();
    g.freeMode();g.tracked=null;g.unlockPointer();
    const r=this.dive.start(id),s=sim.schools[r.site.school];
    sim.caught=r.caught;
    r.members=sim.fish.filter(f=>f.school===s);
    g.harbor.start('divecatch',r.site.id);
    // Start facing across the school so the fish are visible in profile.
    const yaw=s.angle+Math.PI/2,offset=r.method==='grab'?3.4:r.method==='scoop'?4:5.7;
    g.resetPosition(false,{x:s.cx-offset*Math.sin(yaw),z:s.cz-offset*Math.cos(yaw),yaw});
    g.player.mode='swim';g.position.y=-1.41;g.pitch=({grab:-.92,trap:-.46})[r.method]??-.22;
    g.syncMode();g.syncEquipment();g.updateGateColors();g.engine.canvas.focus({preventScroll:true});
    $('dive-action').disabled=true;
    $('dive-catch-track').hidden=true;
    $('net-target').hidden=true;
  }
  returnWithFish(){
    if(!this.diveActive)return;
    const g=this.g,home=this.ui.island.home,r=this.dive.run;
    const note=`${r.ended?'氧气耗尽，已安全回港':'已回港'} · ${ANGLING[r.i].name} × ${r.count} · 最高 ${r.peak} 连捕${r.paid?` · 奖章 +${r.paid} 贝`:''}`;
    g.freeMode();
    if(home.diner.restaurant.menu.some(v=>v.fish===r.i)){
      home.section='diner';home.diner.note=note;g.openJournal('home');
      ($('dish-'+home.diner.restaurant.menu.find(v=>v.fish===r.i)?.id)||document.querySelector('.restaurant-panel')).scrollIntoView({block:'center'});
    }else{this.dockNote=note;this.grillFish=r.i;g.openJournal('fishing');}
  }
  diveView(){
    const view=this.g.photoView();view.depth=Math.max(0,this.g.player.waterHeight-view.y);return view;
  }
  aim(view){
    const g=this.g,r=this.dive.run;
    if(r.target)return r.target;
    let best=null,score=Infinity;
    for(const f of r.members){
      if(!this.dive.range(f,view))continue;
      const p=g.target.set(f.x,f.y,f.z).project(g.camera),d=p.x*p.x+p.y*p.y;
      if(Math.abs(p.x)<.89&&Math.abs(p.y)<.77&&d<score){score=d;best=f;}
    }
    return best;
  }
  divePress(){
    if(!this.diveActive||this.g.paused)return;
    const view=this.diveView();
    this.diveEvent(this.dive.press(this.aim(view),view));this.diveHud();
    this.g.engine.canvas.focus({preventScroll:true});
  }
  diveEvent(event){
    if(!event)return;
    const r=this.dive.run,g=this.g;
    if(event==='oxygen'){this.returnWithFish();return;}
    if(event==='surface'){g.toast('上浮补气 · 连捕计数已结算');return;}
    if(event==='lock'){g.chime(650);return;}
    if(event==='pull'){g.chime(710+r.pulls*100);return;}
    if(event==='escape'){
      g.chime(240);g.toast(({line:'脱钩了 · 3 秒内连续收线 3 次',grab:'采集中断 · 保持靠近并面向海胆',
        trap:'岩蟹逃走了 · 留在笼子附近，入笼后及时收笼'})[r.method]??'鱼挣脱了 · 保持朝向，等指针进绿区再收网');return;
    }
    g.chime(1120);
    g.toast(`${ANGLING[r.i].name}${r.haul===1?` · ${r.length} 厘米`:''}　鱼篓 +${r.haul}${r.award?` · ${r.award.name} +${r.award.reward} 贝`:''}`);
  }
  diveUpdate(dt){this.diveEvent(this.dive.update(dt,this.diveView()));}
  diveHud(){
    const g=this.g,r=this.dive.run,view=this.diveView(),f=this.aim(view),site=r.site;
    const marker=$('net-target'),s=r.members[0].school,fish=ANGLING[r.i];
    const full=r.count===r.members.length,low=r.oxygen<=r.cost;
    const dx=s.cx-view.x,dz=s.cz-view.z,angle=Math.atan2(dx,dz)-g.yaw;
    const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
    const dir=Math.abs(turn)<.32?'向前游':turn>0?'向左转':'向右转';
    const key=matchMedia('(pointer:coarse)').matches?'':' · E';
    $('dive-site').textContent=`${site.name}　${fish.name} × ${r.count}`;
    $('dive-air-value').textContent=`${view.depth.toFixed(1)} m　氧气 ${Math.ceil(r.oxygen)}/${r.maxAir}`;
    $('dive-air-fill').style.width=100*r.oxygen/r.maxAir+'%';
    $('dive-panel').classList.toggle('low',r.oxygen<r.maxAir*.2);
    const ready=this.dive.hit,method=r.method,waiting=r.target&&(method==='grab'||method==='trap'&&(!ready||!this.dive.range(f,view)));
    const left=Math.max(0,(site.wait??0)-r.elapsed).toFixed(1);
    const startTip={net:`${this.dive.data.useWide?'宽口网':'轻网'} · 绿区收网`,scoop:'瞄准密集虾群 · 最多抄 3 只',
      trap:'放笼后等 2.4 秒，再面向笼子收取',line:'抛钩后 3 秒内连按收线 3 次',grab:'手采时保持靠近并面向海胆'};
    const methodTip={net:'保持朝向，指针进绿区时收网',
      trap:ready?`对准笼子，${Math.ceil(site.wait+12-r.elapsed)} 秒内收笼 · ${distance(view,f).toFixed(1)} 米`:`等待岩蟹入笼 ${left} 秒 · 留在 12 米内`,
      line:`保持朝向 · 还需收线 ${3-r.pulls} 次 · 剩 ${left} 秒`,grab:`保持在 3.5 米内 · ${left} 秒后自动采起`};
    $('dive-tip').textContent=r.target?methodTip[method]:full?'本区已捕完，回港料理吧':low?'按住空格或 ↑ 上浮补气':
      view.depth<site.depth?`按住 C 或 ↓ 下潜至 ${site.depth} 米，使用${METHODS[method]}`:f?
      `${startTip[method]} · 耗氧 ${r.cost}`:
      `${dir} · ${fish.name}深约 ${s.depth} 米，靠近至 ${r.reach} 米内`;
    const start={net:'下网',scoop:'抄网',trap:'放笼',line:'抛钩',grab:'手采'}[method];
    const action={net:ready?'立即收网':'等待绿区',trap:ready?'收笼':'等待入笼',line:`收线 ${r.pulls}/3`,grab:'采集中'}[method];
    $('dive-action').disabled=!!waiting||!r.target&&(!f||low);
    $('dive-action').textContent=r.target?action+(waiting?'':key):f?start+key:`寻找${fish.name}`;
    const streak=$('net-streak');
    const best=this.dive.data.best[r.i],next=MEDALS.find(m=>m.goal>best);
    streak.querySelector('span').textContent=`${r.chain} 连捕 · 纪录 ${best}`;
    streak.querySelector('b').textContent=next?`再连捕 ${next.goal-r.chain} ${fish.unit??'条'}得${next.name}`:`金章 · 烧烤 +${medalFor(best).bonus} 贝`;
    $('dive-catch-track').hidden=!r.target;
    if(r.target){
      const duration=site.wait??.7+r.window;
      $('dive-catch-track').style.setProperty('--open',method==='net'?70/duration+'%':'0%');
      $('dive-catch-progress').style.left=Math.min(100,r.elapsed*100/duration)+'%';
    }
    const p=g.target.set(f?.x??s.cx,f?.y??-s.depth,f?.z??s.cz).project(g.camera);
    marker.hidden=full||p.z<0||p.z>1||Math.abs(p.x)>.92||Math.abs(p.y)>.85;
    marker.style.left=(p.x+1)*50+'%';marker.style.top=(1-p.y)*50+'%';
    marker.className=(ready&&!waiting?'hit':f?'ready':'')+(r.target&&method==='trap'?' cage':'');
    marker.firstChild.textContent=r.target?action:f&&method==='scoop'?`抄网 × ${this.dive.sweep(f,view).length}`:fish.name;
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
  renderGear(parent){
    const dock=this.ui.launch.book,d=this.dive.data;
    const gear=add(parent,'section','','net-gear');
    add(gear,'h3',`潜水装备　/　${dock.wallet.coins} 贝`);
    const list=add(gear,'div');
    const draw=(name,detail,label,disabled,action)=>{
      const el=button(list,'',()=>{
        if(!el.isConnected||!action())return;
        this.g.chime(850);this.g.journal.render();
        document.querySelector('.net-gear').scrollIntoView({block:'nearest'});
      },'');
      add(el,'strong',name);add(el,'small',detail);add(el,'b',label);
      el.disabled=disabled;
      return el;
    };
    const price=WIDE_NET.price,blocked=this.diveActive||this.ui.launch.active;
    const net=draw(d.useWide?'宽口网 · 使用中':'轻网 · 使用中',
      `宽口网射程 +${WIDE_NET.reach} 米，收网多 ${WIDE_NET.extraTime} 秒，每网多耗 ${WIDE_NET.cost} 氧气。`,
      blocked?'回港换网':!d.wide?`买宽口网 · ${price} 贝`:d.useWide?'换回轻网':'换宽口网',
      blocked||!d.wide&&dock.wallet.coins<price,()=>this.dive.switchNet());
    net.id='dive-net';
    for(const p of DIVE_GEAR){
      const owned=dock.has(p.id);
      draw(p.name,p.id==='tank'?'潜捕氧气 100 → 150，寻宝时也可用。':p.detail,
        owned?'已装备':blocked?'回港改装':`购买 · ${p.price} 贝`,
        owned||blocked||dock.wallet.coins<p.price,()=>dock.buy(p.id)).dataset.netGear=p.id;
    }
  }
  renderDive(parent){
    const g=this.g,home=this.ui.island.home,island=this.book.island,y=island.yard;
    const grid=add(parent,'section','','watch-log dive-log');
    const catches=this.dive.data.catches;
    add(grid,'small',`月牙渔场　/　已发现 ${catches.filter(Boolean).length} / ${DIVE_SITES.length} 种　·　潜捕 ${catches.reduce((a,b)=>a+b,0)} 次`);
    add(grid,'h3','选一片海域，潜水捕捞');
    add(grid,'p','按住 C 或点 ↓ 下潜，面向目标按 E 或点按捕获。潜点自动配备工具，渔网要等指针进入绿区再收网。');
    add(grid,'p','同一口气内 3 连捕得银章（+8 贝），5 连捕得金章（再 +12 贝）。每处各奖一次，失手或上浮会中断连捕。');
    if(this.diveActive){
      button(grid,'继续潜水',()=>g.closeJournal(),'').id='dive-resume';
      button(grid,'回港料理',()=>this.returnWithFish(),'');
    }else{
      const sites=add(grid,'div','','net-sites');
      DIVE_SITES.forEach((s,i)=>{
        const el=button(sites,'',()=>this.startDive(s.id),'');
        el.dataset.diveSite=s.id;el.dataset.method=s.method??'net';
        fishArt(el,i);add(el,'b',ANGLING[i].name);add(el,'small',s.name);add(el,'small',`${s.depth} m 起 · ${METHODS[s.method??'net']}`);
        const best=this.dive.data.best[i],medal=medalFor(best);
        const badge=add(el,'span',medal?`${medal.name} · ${best} 连`:`连捕 ${best}/3`);
        if(medal)badge.className=medal.goal===5?'gold':'silver';
      });
    }
    const stall=add(parent,'section','','restaurant-panel dock-grill');
    const stock=this.book.data.log;
    add(stall,'h3',`码头小摊　/　海莓烧烤`);
    add(stall,'p',this.dockNote||'先播种，趁海莓生长时出海捕捞。每单消耗 1 份海莓和 1 份海鲜，出锅即结账。').setAttribute('role','status');
    const box=button(stall,'',()=>{if(y.tendBox()){this.dockNote=y.data.box?'海莓已播种，20 秒后成熟。':'收获海莓 × 1';g.journal.render();}},'');box.id='dock-box';
    const tick=()=>{
      if(!box.isConnected||!$('journal').open)return;
      const left=Math.max(0,Math.ceil((y.data.box-y.clock())/1000));
      box.disabled=left>0;box.textContent=`海莓 ${y.data.stock[0]} · ${left?left+' 秒成熟':y.data.box?'收获':'播种'}`;
      if(left)setTimeout(tick,500);
    };
    setTimeout(tick,0);
    const select=add(stall,'select');select.setAttribute('aria-label','选择海鲜');
    ANGLING.forEach((f,i)=>{
      const option=add(select,'option',`${f.name} × ${stock[i].stock}`);option.value=i;
    });
    select.selectedIndex=stock[this.grillFish]?.stock?this.grillFish:Math.max(0,stock.findIndex(v=>v.stock));
    const cook=button(stall,'开始烤鱼',()=>{
      const i=select.selectedIndex;
      home.diner.heat(stall,{name:`海莓烤${ANGLING[i].name}`},hit=>{
        const pay=hit===null?0:island.restaurant.serveGrill(i,hit);
        this.dockNote=pay?`海莓烤${ANGLING[i].name}已售出${hit?'，完美火候':''}！收入 ${pay} 贝。`:'食材已保留。';
        g.journal.render();
      });
    },'');cook.id='dock-cook';
    select.onchange=()=>{
      const i=select.selectedIndex,bonus=medalFor(this.dive.data.best[i])?.bonus;
      cook.disabled=!y.data.stock[0]||!stock[i].stock;
      cook.textContent=`烧烤 · ${island.restaurant.grillPrice(i)} 贝${bonus?`（含奖章 +${bonus}）`:''}`;
    };select.onchange();
    button(stall,island.data.restaurant.level?'经营小馆':'筹备小馆',()=>{
      home.section='diner';home.diner.note='';g.openJournal('home');
      document.querySelector('.restaurant-panel')?.scrollIntoView({block:'start'});
    },'');
    this.renderGear(parent);
  }
  render(parent){
    const b=this.book,d=b.data,order=b.order,g=this.g,busy=this.active&&!!this.ui.run.line;
    const refresh=()=>g.journal.render();
    $('journal-stage').textContent=`渔市　${d.coins} 贝　·　木料 ${b.island.data.wood} 份　·　交付 ${d.orders} 单`;
    if(b.island.warning)add(parent,'p','存储不可用或版本较新，本次钓获与交易可能无法保留。');
    if(!busy)this.renderDive(parent);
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
    add(parent,'h3',`鱼篓与图鉴　${d.log.filter(r=>r.total).length} / ${ANGLING.length}`,'equipment-heading');
    const grid=add(parent,'div','','fish-grid');
    ANGLING.forEach((fish,i)=>{
      const rec=d.log[i],card=add(grid,'div','',fish.rare?'rare':'');
      fishArt(card,i);add(card,'h3',fish.name);
      add(card,'p',rec.total?`最大 ${rec.best} cm · 共 ${rec.total} ${fish.unit??'条'}`:
        ['栈桥','两处均有','风铃岛','栈桥 · 稀有','风铃岛 · 稀有'][i]??`${DIVE_SITES[i].name} · ${METHODS[DIVE_SITES[i].method]}`);
      const sell=button(card,`售 1 ${fish.unit??'条'} · ${b.price(i)} 贝`,()=>{if(b.sell(i))refresh();});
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
