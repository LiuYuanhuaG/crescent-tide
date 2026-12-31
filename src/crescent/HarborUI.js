import { BEACON, BEACH, PIER, PORT, MID_SCHOOL, ROUTES, BENDS, bearing, distance } from './Harbor.js';
import { bendPosition, TURN_GOAL } from './Carving.js';
import { trailPoint } from './Trail.js';
import { COURSE, formatTime } from './Race.js';
import { STATION } from './Observations.js';
import { TreasureUI } from './TreasureUI.js';
import { IslandUI } from './IslandUI.js';
import { FishingUI } from './FishingUI.js';
import { LaunchUI } from './LaunchUI.js';

const $ = id => document.getElementById(id);
const node = (tag,text='',cls='') => {
  const n=document.createElement(tag); n.textContent=text; n.className=cls; return n;
};
function button(parent,title,action,cls='primary') {
  const b=node('button',title,cls); b.onclick=action; parent.append(b); return b;
}
function choice(parent,title,detail,label,action) {
  const b=button(parent,'',action,'voyage-choice'), copy=node('span',title);
  copy.append(node('small',detail)); b.append(copy,node('b',label));return b;
}
function toggle(parent,id,label,checked,action){
  const row=node('label','','trail-toggle'),check=node('input');
  check.type='checkbox';check.checked=checked;check.id=id;
  check.onchange=()=>action(check.checked);
  row.append(check,node('span',label));parent.append(row);
}
const delta = t => Math.abs(t)<.005?'持平':`${t<0?'快':'慢'} ${Math.abs(t).toFixed(2)} 秒`;
const routeText = key => key==='near'?'3 → 6 → 港口 · 98 米 · 容差 5 米':'4 → 5 → 港口 · 147 米 · 容差 8 米';

export class HarborUI {
  constructor(game) {
    this.game=game;
    this.harbor=game.harbor;
    this.hunt=new TreasureUI(this);
    this.island=new IslandUI(this);
    this.fishing=new FishingUI(this);
    this.launch=new LaunchUI(this);
    this.dialog=$('voyage');
    $('voyage-close').onclick=()=>this.close();
    this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
    this.code=[0,1,0];
    this.aimTime=0;
  }
  get run(){return this.harbor.run;}
  get activeTrail(){
    const r=this.run,d=this.harbor.data;
    return r?.mode==='sprint'&&r.phase==='sail'&&d.showTrail?d.trails[r.route]:null;
  }
  renderLog(parent) {
    const g=this.game,d=this.harbor.data;
    $('journal-stage').textContent=`已回港 ${d.voyages} 次 · ${d.repaired?'中湾灯标已点亮':'中湾灯标失联'}`;
    const log=node('div','','watch-log');
    log.append(node('small','中湾　/　灯号  ━  ·  ·'),
      node('h3',d.delivered?'栈桥的灯，亮着。':d.repaired?'接力点灯':'失联的灯标'),
      node('p',d.delivered?'从灯标重新出发，追自己的分段纪录，或潜入中湾记录银色旋涡。':
        d.repaired?'沿亮起的浮标回港，已通过的门会保留。':'在栈桥接收信号，找到海面灯杆，沿缆下潜修灯。记住灯码：一长两短。'));
    if(this.run){
      button(log,'继续本趟',()=>g.closeJournal());
      button(log,'结束本趟',()=>{g.closeJournal();g.freeMode();});
    }
    if(!d.delivered&&this.run?.mode!=='story')button(log,d.bearings?'继续值守':'开始值守',()=>this.start('story'));
    if(d.delivered&&!this.run){
      const missing=!d.records.near?'near':!d.records.outer?'outer':null;
      if(missing)button(log,`跑通${ROUTES[missing].name} · 集齐双线升旗`,()=>this.start('sprint',missing));
      else if(d.carve!==2)button(log,'栈桥已升旗 · 去挑战双弯',()=>this.start('carve'));
      else if(!d.silver)button(log,'去拍一张银潮照',()=>this.start('silver'));
    }
    parent.append(log);
    choice(parent,'潜水与料理','播种海莓，潜入鱼群，回到码头掌勺','出海备菜',
      ()=>g.openJournal('fishing')).id='dive-link';
    if(this.harbor.warning)parent.append(node('p','本地存档不可用或版本较新，值守记录仅在本次有效。'));
    choice(parent,'海燕号 · 远洋救援','驾驶快艇、测绘外海、救援与沉船潜水','船坞',
      ()=>document.querySelector('[data-journal-tab=launch]').click()).id='launch-link';
    choice(parent,'白鲸号 · 深海寻宝','驶向潜标，下潜寻找三件遗物，带回港口',`图鉴 ${this.launch.book.data.relics.length} / 3`,
      ()=>this.launch.start('salvage')).id='salvage-link';
    choice(parent,'月轮石窟 · 遗迹解谜','寻找潮纹碑，解开石门，带回星砂宝藏',`收藏 ${this.launch.book.data.grotto.items.length} / 3`,
      ()=>this.launch.start('grotto')).id='grotto-link';
    choice(parent,'漂流瓶与沉船','从栈桥找回旧邮船的遗物',`图鉴 ${this.hunt.book.data.found.length} / 6`,
      ()=>document.querySelector('[data-journal-tab=treasure]').click()).id='treasure-link';
    choice(parent,'风铃岛远航','海上奇遇、挖宝与营地建设',`营地 ${this.island.book.data.built.length} / 3`,
      ()=>document.querySelector('[data-journal-tab=island]').click()).id='island-link';
    choice(parent,'海钓与渔市','选钓点、收线、交付订单',`${this.fishing.book.data.coins} 贝`,
      ()=>document.querySelector('[data-journal-tab=fishing]').click()).id='fishing-link';
    parent.append(node('h3','逐光快送 · 冲浪计时','equipment-heading'));
    for(const [key,route] of Object.entries(ROUTES)){
      const rec=d.records[key];
      const b=choice(parent,route.name,routeText(key),rec?`${formatTime(rec.splits[2])} / ${rec.score} 分`:'出发',
        ()=>this.start('sprint',key));
      b.dataset.sprint=key;
    }
    toggle(parent,'show-trail','回放个人最快航迹 · 青色箭头',d.showTrail,on=>{d.showTrail=on;this.harbor.save();});
    parent.append(node('p',d.records.near&&d.records.outer?'双线已完成 · 栈桥尽头已升起双色旗。':
      '跑通近线和外线，为栈桥升起双色旗。刷新个人纪录可更新航迹。'));
    parent.append(node('h3','外湾刻浪 · 方向挑战','equipment-heading'));
    choice(parent,'穿旗入弯 · 先左后右','保持 11 km/h，按旗标方向转满 35°，穿过两门回港。',
      d.carve===null?'出发':`最佳 ${d.carve} / 2`,()=>this.start('carve')).id='carve-start';
    const practice=node('div','','bend-practice');
    for(const [i,title] of ['单练 4 号左弯','单练 5 号右弯'].entries()){
      button(practice,title,()=>this.start('carve','outer',i),'voyage-choice').dataset.bend=i;
    }
    parent.append(practice);
    if(d.carve===2)toggle(parent,'twin-wake','自由探索 · 双尾迹水花',d.twinWake,on=>{d.twinWake=on;this.harbor.save();});
    else parent.append(node('p','一趟完成两弯并回港，解锁自由探索的双尾迹水花。'));
    parent.append(node('h3','银潮夜归 · 无计时','equipment-heading'));
    choice(parent,'寻找中湾银光',g.observations.data.started?'过 3 号门，拍到旋涡后经 6 号门回港':'先去观察站领取相机，再出海',
      d.silver?`最佳 ${d.silver} 分`:'出发',()=>this.start('silver')).id='silver-start';
    const photo=g.observations.exhibit;
    choice(parent,'观察站展板',photo?'已展出一张海湾照片':'从相册选一张喜欢的照片',photo?'换展':'打开相册',
      ()=>document.querySelector('[data-journal-tab=album]').click());
  }
  start(mode,route='near',practice=null) {
    const g=this.game;
    if($('journal').open)g.closeJournal();
    if(this.dialog.open)this.dismiss();
    g.freeMode();
    if(!this.harbor.start(mode,route,practice))return;
    const r=this.run;
    this.aimTime=0;
    if((mode==='story'||mode==='silver')&&!g.observations.data.started) {
      r.phase='camera';
      g.resetPosition();
    } else if(mode==='story' && !this.harbor.data.repaired) {
      g.resetPosition(false,{x:96,z:-36,yaw:0});
    } else {
      const target=this.harbor.target;
      if(practice!==null){
        const zone=BENDS[practice];
        g.resetPosition(true,{x:zone.x-12*zone.dx,z:zone.z-12*zone.dz,yaw:zone.yaw});
      }else if(mode==='story' && r.index>0){
        const prev=COURSE[ROUTES[r.route].gates[r.index-1]-1];
        g.resetPosition(true,{...prev,yaw:bearing(prev,target)});
      } else {
        const yaw=bearing(BEACON,target);
        g.resetPosition(true,{x:BEACON.x+2.5*Math.sin(yaw),z:BEACON.z+2.5*Math.cos(yaw),yaw});
      }
      g.setVoyageWeather(mode==='silver');
    }
    g.syncMode();g.updateGateColors();g.engine.canvas.focus({preventScroll:true});
    if(r.phase==='choose')this.routes();
  }
  show(title,detail) {
    const g=this.game;
    g.closeMenu();
    g.paused=true;g.unlockPointer();g.keys.clear();g.touch.clear();
    $('voyage-title').textContent=title;$('voyage-detail').textContent=detail;
    $('voyage-body').replaceChildren();$('voyage-choices').replaceChildren();
    if(!this.dialog.open)this.dialog.showModal();
    this.dialog.scrollTop=0;
    return $('voyage-choices');
  }
  dismiss() {
    this.dialog.close();this.game.paused=false;
    this.game.engine.canvas.focus({preventScroll:true});
  }
  close() {
    this.dismiss();
    if(this.run?.phase==='finished')this.game.freeMode();
  }
  repair() {
    const choices=this.show('锚箱配线','灯码：一长两短。轻触每个开关切换长短，再试灯。');
    this.code.forEach((bit,i)=>{
      const b=button($('voyage-body'),'',()=>{this.code[i]^=1;sync();},'signal-switch');
      const sync=()=>{b.textContent=this.code[i]?'━ 长':'● 短';b.setAttribute('aria-pressed',String(!!this.code[i]));};
      sync();
    });
    button(choices,'试灯',()=>{
      if(!this.harbor.repair(this.code.join(''))){
        const i=this.code.findIndex((bit,i)=>bit!==Number(i===0));
        $('voyage-detail').textContent=`第 ${i+1} 格应为${i?'短':'长'}闪。灯码：一长两短。`;return;
      }
      this.game.chime(940);this.dismiss();
      this.game.toast('锚箱已通电 · 上浮后选择返航线');
    });
  }
  routes() {
    const choices=this.show('灯亮了，选一条回港线','冲浪依次穿过两座亮起的浮标，再驶入港口浮球圈。');
    for(const [key,route] of Object.entries(ROUTES)){
      choice(choices,route.name,routeText(key),key==='near'?'短而精准':'宽容好转',()=>{
        this.harbor.choose(key);this.dismiss();
        this.game.useItem('board');
        this.game.yaw=bearing(this.game.position,this.harbor.target);this.game.pitch=-.06;
        this.game.updateGateColors();
      });
    }
  }
  finish() {
    const g=this.game,r=this.run,route=ROUTES[r.route],silver=r.mode==='silver';
    g.player.stop();g.chime(1050);
    if(r.mode==='carve'){this.finishCarve();return;}
    const choices=this.show(silver?'银潮已收录':r.mode==='story'?'三盏灯都亮了':r.record?'个人新纪录':'顺利回港',
      silver?'中湾沙丁鱼 · 银色旋涡':`${route.name} · ${r.score} / 400 分`);
    const body=$('voyage-body');
    if(silver){
      const photo=g.observations.data.photos.find(p=>p.id===r.photoId);
      if(photo){
        const img=node('img');img.src=photo.image;img.alt='本次银色旋涡';body.append(img);
        button(choices,'挂上照片，回观察站',()=>{
          g.observations.mountPhoto(photo.id);g.refreshExhibit();this.returnHome();
        });
      }
      body.append(node('div',`清晰度 ${r.photoScore} · 最佳 ${this.harbor.data.silver}`));
    }else{
      if(r.mode==='sprint'){
        body.append(node('div',formatTime(r.elapsed),'voyage-score'));
        const splits=node('div','','split-table');
        r.splits.forEach((t,i)=>{
          const cell=node('span',i===2?'抵港':`${route.gates[i]} 号门`);
          cell.append(node('strong',formatTime(t)));
          if(r.previous)cell.append(node('span',delta(t-r.previous.splits[i])));
          splits.append(cell);
        });
        body.append(splits);
      }
      const i=r.errors[0]>2?0:r.errors[1]>2?1:-1;
      body.append(node('p',i<0?r.route==='outer'?'双门精准！试试穿旗刻浪，左弯后接右弯。':'双门精准！试试在 3 号浮标附近收板，找找银光。':
        `${route.gates[i]} 号门离中心 ${(r.errors[i]).toFixed(1)} 米。进入 2 米内可再得 50 分。`));
      if(r.mode==='sprint'&&!r.previous&&g.world.harbor.pennants.visible)body.append(node('p','双线完成 · 栈桥升起了双色旗。'));
    }
    if(this.harbor.warning||g.observations.storageWarning)body.append(node('p','本地空间或存档异常，关闭后可能无法保留。'));
    button(choices,`再跑${route.name}`,()=>this.start('sprint',r.route),silver?'voyage-choice':'primary');
    if(r.route==='outer')button(choices,'穿过方向旗 · 外湾刻浪',()=>this.start('carve'),'voyage-choice');
    else if(!silver)button(choices,'去找银光 · 潜水摄影',()=>this.start('silver'),'voyage-choice');
    button(choices,'返回海滩',()=>this.returnHome(),'text-button');
  }
  finishCarve(){
    const r=this.run,practice=r.practice!==null;
    const indices=practice?[r.practice]:[0,1];
    const missed=indices.find(i=>!r.turns[i].passed);
    const choices=this.show(practice?'单弯练习':missed===undefined?'双弯全中':'顺利回港',
      practice?'单练不会覆盖整趟纪录':`完成 ${r.turns.filter(t=>t.passed).length} / 2 弯 · 最佳 ${this.harbor.data.carve} / 2`);
    const body=$('voyage-body');
    for(const i of indices){
      const t=r.turns[i];
      body.append(node('p',`${i?'5 号右弯':'4 号左弯'} · ${t.passed?'完成':'未完成'} · ${Math.floor(t.best)}° · ${t.speed?(t.speed*3.6).toFixed(1)+' km/h':'未过出口'}`));
    }
    if(!practice&&missed===undefined)body.append(node('p','已解锁双尾迹水花 · 可在海湾值守页开关。'));
    if(missed!==undefined){
      const t=r.turns[missed];
      body.append(node('p',t.speed&&t.best<TURN_GOAL?`还差 ${Math.ceil(TURN_GOAL-t.best)}°，入旗后按住${missed?'右':'左'}转。`:
        '从双旗之间进入，保持 11 km/h，转够角度后松开方向键，穿过出口。'));
      button(choices,`重练 ${BENDS[missed].gate} 号弯`,()=>this.start('carve','outer',missed));
    }
    if(this.harbor.warning)body.append(node('p','值守记录仅在本次有效。'));
    button(choices,'挑战完整双弯',()=>this.start('carve'),missed===undefined?'primary':'voyage-choice');
    button(choices,'逐光快送 · 外线计时',()=>this.start('sprint','outer'),'voyage-choice');
    button(choices,'返回海滩',()=>this.returnHome(),'text-button');
  }
  returnHome(){
    this.dismiss();this.game.freeMode();
    this.game.resetPosition(false,{x:88,z:-38,yaw:0});
  }
  get school(){return this.game.marineLife.simulation.schools[MID_SCHOOL];}
  get station(){
    const g=this.game;
    if(g.player.mode!=='walk')return null;
    if(distance(g.position,PIER)<3&&g.position.y>1.4)return PIER;
    if(distance(g.position,BEACH)<3)return BEACH;
    return null;
  }
  get aimError(){
    const g=this.game,angle=bearing(g.position,BEACON)-g.yaw;
    return Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI;
  }
  get action(){
    const g=this.game,r=this.run;
    if(this.launch.active)return this.launch.action;
    if(r.mode==='treasure')return this.hunt.action;
    if(r.mode==='island')return this.island.action;
    if(r.phase==='camera'&&g.observations.nearStation(g.position,g.player.mode))return '领取相机并出发';
    if(['listen','search'].includes(r.phase)&&this.station&&this.aimTime>=.8)return '锁定信号';
    if(r.phase==='dive'&&g.player.mode==='swim'&&g.photoView().underwater&&
      Math.hypot(distance(g.position,BEACON),g.camera.position.y-g.world.harbor.boxY)<=2.5)return '打开锚箱';
    if(r.phase==='choose'&&!g.photoView().underwater)return '选择回港线';
    return '';
  }
  interact(){
    const g=this.game,h=this.harbor;
    if(this.launch.active){this.launch.interact();return;}
    if(this.fishing.active){this.fishing.press();return;}
    if(this.fishing.diveActive){this.fishing.divePress();return;}
    if(this.run.mode==='treasure'){this.hunt.interact();return;}
    if(this.run.mode==='island'){this.island.interact();return;}
    if(!this.action)return;
    switch(this.run.phase){
      case 'camera':
        g.observations.interact(g.position,g.player.mode);
        g.inventory.cameraOwned=true;this.start(this.run.mode);break;
      case 'listen':case 'search':
        h.lock(this.station);this.aimTime=0;g.chime(730);
        g.toast(h.data.bearings===3?'交点已确认 · 出海寻找灯标':'方向已锁定 · 可直航或到另一处测向');break;
      case 'dive':this.repair();break;
      case 'choose':this.routes();break;
    }
  }
  update(dt,prev,steering=0) {
    const g=this.game,h=this.harbor,r=this.run;
    if(r.mode==='divecatch'){this.fishing.diveUpdate(dt);return;}
    if(r.mode==='treasure'){this.hunt.update(dt);return;}
    if(r.mode==='island'){this.island.update(dt,prev);return;}
    const station=this.station,bit=station===PIER?1:2;
    this.aimTime=station&&!(h.data.bearings&bit)&&Math.abs(this.aimError)<=6?this.aimTime+dt:0;
    const turn=r.turns?.[r.index],met=turn?.angle>=TURN_GOAL;
    const event=h.update(dt,prev,g.position,g.player.mode==='surf',g.speed,steering);
    if(turn?.angle>=TURN_GOAL&&!met)g.chime(970);
    if(!event)return;
    g.updateGateColors();
    if(event==='finished'){this.finish();return;}
    if(event==='found'){g.toast('找到灯杆 · 收起冲浪板，沿缆下潜');return;}
    const i=r.index-1,number=ROUTES[r.route].gates[i];
    const diff=r.previous?' · 比最佳'+delta(r.elapsed-r.previous.splits[i]):'';
    g.toast(turn?`${number} 号门 · ${turn.passed?'刻浪完成':'已过门，可单练补弯'}`:
      r.phase==='photo'?'3 号门已亮 · 收板潜水，找中湾银光':
      `${number} 号门 · ${r.errors[i]<=2?'精准 +150':'+100'}${diff}`);
    g.chime(600+r.index*90);
  }
  photoHint(){
    const g=this.game,s=this.school,d=Math.hypot(g.position.x-s.cx,g.position.z-s.cz);
    if(d>=22)return '靠近中湾的沙丁鱼群';
    if(g.player.boardEquipped)return '收板下潜，停在鱼群外围';
    if(!g.photoView().underwater)return '下潜到水面以下，面向鱼群';
    if(d<=2.5)return '太近了，稍微后退';
    if(s.alert>.2||g.speed>=1.3)return '停下，等受惊的鱼群平静';
    if(s.vortex>.7)return '旋涡已形成 · 拍下清晰度 50+ 的照片';
    return `安静等待聚拢 · ${Math.max(1,Math.ceil(6-s.calmTime))} 秒`;
  }
  instruction(){
    const g=this.game,r=this.run,h=this.harbor,mask=h.data.bearings;
    if(this.launch.active)return this.launch.instruction();
    if(r.mode==='island')return this.island.instruction();
    const place=mask===2?PIER:BEACH;
    switch(r.phase){
      case 'camera':return [STATION,'领取防水相机','步行靠近栈桥旁的绿色站牌'];
      case 'listen':case 'search':{
        const p=this.station;
        if(p&&!(mask&(p===PIER?1:2))){
          const a=this.aimError;
          return [p,'转向海面，接收灯号',Math.abs(a)>6?`向${a>0?'左':'右'}转 ${Math.round(Math.abs(a))}°`:
            this.action?'已对准，锁定信号':`保持方向 · ${Math.floor(this.aimTime/.8*100)}%`];
        }
        if(!mask)return [PIER,'去栈桥尽头测向','从木桥斜坡上桥，寻找红色接收器'];
        if(mask!==3&&g.player.mode==='walk')return [place,'沿虚线直航，或再测一次',`可去${place===PIER?'栈桥':'西滩'}锁定第二条线`];
        return [BEACON,'寻找中湾灯杆','沿信号方向冲浪，靠近灯杆'];
      }
      case 'dive':return [BEACON,'沿缆下潜修灯',g.player.boardEquipped?'先收起冲浪板':
        this.action?'灯码：一长两短':`靠近红色锚箱 · 深度约 6 米`];
      case 'choose':return [BEACON,'灯标已亮 · 准备回港','上浮到水面，选择一条回港线'];
      case 'countdown':return [h.target,`逐光快送 · ${Math.ceil(r.countdown)}`,'准备出发 · 离开灯标 5 米开始计时'];
      case 'ready':return [h.target,'出发！','上板向前，离开起点圈开始计时'];
      case 'photo':return [{x:this.school.cx,z:this.school.cz},'拍摄中湾银色旋涡',this.photoHint()];
      case 'finished':return [PORT,'已抵港',''];
      default:{
        const next=h.gate?`${h.gate} 号浮标`:'港口浮球圈';
        if(r.mode==='carve'&&g.player.mode==='surf'){
          const zone=BENDS[r.index],turn=r.turns[r.index];
          if(!zone)return [PORT,'驶入港口浮球圈',r.turns.every(t=>t.passed)?'双弯完成 · 双尾迹已点亮':'可直接回港，结算后可单练漏弯'];
          const left=zone.side>0,dir=left?'左':'右',key=left?'A / ←':'D / →';
          const {along}=bendPosition(zone,g.position);
          if(along<0)return [zone,`${zone.gate} 号弯 · 准备${dir}转`,'加速到 11 km/h · 穿旗后按 '+key];
          if(turn.entered)return [h.target,`${dir}转 ${Math.floor(turn.angle)}° / ${TURN_GOAL}°`,
            turn.angle>=TURN_GOAL?'角度达标 · 回正，对准拱门':`按住 ${key} · 保持 11 km/h 以上`];
          return [h.target,`穿过 ${next}`,turn.passed?'刻浪完成 · 对准金色拱门':'本弯未完成 · 仍可过门'];
        }
        const detail=g.player.mode!=='surf'?'上板后继续返航':h.gate?'通过金色拱门 · 距中心 2 米内加分':'驶入浮球围成的接收圈';
        return [h.target,r.mode==='sprint'?`${formatTime(r.elapsed)}　${next}`:`前往${next}`,detail];
      }
    }
  }
  hud(){
    const g=this.game,r=this.run,h=this.harbor;
    if(this.fishing.active){this.fishing.hud();return;}
    if(this.fishing.diveActive){this.fishing.diveHud();return;}
    if(r.mode==='treasure'){this.hunt.hud();return;}
    const [p,title,detail]=this.instruction();
    this.mapPoint=p;
    const metres=`${Math.round(distance(g.position,p))} m`;
    const diff=bearing(g.position,p)-g.yaw;
    const angle=Math.atan2(Math.sin(diff),Math.cos(diff));
    $('objective-stage').textContent=({island:'风铃岛远航',story:'失联的灯标',silver:'银潮夜归',sprint:'逐光快送',carve:'外湾刻浪'})[r.mode]+
      (r.practice!==null?' / 单练':r.route?` / ${ROUTES[r.route].name}`:'');
    $('objective-title').textContent=title;$('objective-detail').textContent=detail;
    $('objective-distance').textContent=(Math.abs(angle)>.27?(angle>0?'← ':'→ '):'')+metres;
    document.querySelectorAll('.objective-progress span').forEach((el,i)=>el.classList.toggle('done',r.index>i));
    $('station-interact').hidden=!this.action;
    $('station-action').textContent=this.action+(matchMedia('(pointer:coarse)').matches?'':' · E');
    $('start-race').hidden=true;$('gate-marker').hidden=true;
    $('map-status').textContent=ROUTES[r.route]?.name||'海湾值守';
    $('best-time').textContent=r.turns?`刻浪 ${r.turns.filter(t=>t.passed).length} / ${r.practice===null?2:1}`:
      r.mode==='silver'?'摄影 / 50+':r.previous?'最佳 '+formatTime(r.previous.splits[2]):`${r.score} 分`;
    const marker=$('objective-marker');
    if(r.mode==='island')this.island.hud();
    if(this.launch.active)this.launch.hud();
    const y=p.y??(r.phase==='dive'?g.world.harbor.boxY:p===STATION?3:p===PIER?3.4:p===BEACH?2.6:p===BEACON?4:r.phase==='photo'?-3:3);
    const v=g.target.set(p.x,y,p.z).project(g.camera);
    marker.hidden=!!p.hideMarker||!!this.action||v.z<0||v.z>1||Math.abs(angle)>1.56;
    if(!marker.hidden){
      marker.style.left=`${Math.min(88,Math.max(12,v.x*50+50))}%`;
      const minTop=g.camera.aspect<1?43:35;
      marker.style.top=`${Math.min(67,Math.max(minTop,-v.y*50+50))}%`;
      $('objective-marker-label').textContent=this.launch.active||r.mode==='island'?p.name:p===BENDS[r.index]?(p.side>0?'← 左弯入口':'右弯入口 →'):p===PORT?'港口':p===BEACON?r.phase==='dive'?'锚箱':'灯标':
        p===PIER?'栈桥':p===BEACH?'西滩':p===STATION?'观察站':r.phase==='photo'?'鱼群':`${h.gate} 号门`;
      $('objective-marker-distance').textContent=metres;
    }
  }
  draw(ctx,mx,mz) {
    const h=this.harbor,r=this.run;
    if(this.fishing.active||this.fishing.diveActive)return;
    if(this.launch.active){this.launch.draw(ctx,mx,mz);return;}
    if(r.mode==='treasure'){this.hunt.draw(ctx,mx,mz);return;}
    const path=points=>{
      ctx.beginPath();points.forEach(p=>ctx.lineTo(mx(p.x),mz(p.z)));ctx.stroke();
    };
    ctx.save();ctx.strokeStyle='#ffd089';ctx.lineWidth=3;ctx.setLineDash([6,5]);
    if(r.mode==='island')this.island.drawRoute(ctx,mx,mz);
    else if(r.practice!==null)path([BENDS[r.practice],COURSE[BENDS[r.practice].gate-1]]);
    else if(r.route)path([BEACON,...ROUTES[r.route].gates.map(n=>COURSE[n-1]),PORT]);
    else {
      if(h.data.bearings&1)path([PIER,BEACON]);
      if(h.data.bearings&2)path([BEACH,BEACON]);
    }
    ctx.setLineDash([]);
    if(this.activeTrail){
      const ghost=trailPoint(this.activeTrail,r.elapsed);
      ctx.strokeStyle='#67ffd5';ctx.lineWidth=2;
      ctx.beginPath();
      for(const [,x,z] of this.activeTrail)ctx.lineTo(mx(x),mz(z));
      ctx.stroke();
      if(ghost){
        ctx.fillStyle='#67ffd5';ctx.beginPath();ctx.arc(mx(ghost.x),mz(ghost.z),5,0,Math.PI*2);ctx.fill();
      }
    }
    ctx.fillStyle='#e86d38';ctx.strokeStyle='white';ctx.lineWidth=2;
    const p=this.mapPoint;
    ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),7,0,2*Math.PI);ctx.fill();ctx.stroke();ctx.restore();
  }
}
