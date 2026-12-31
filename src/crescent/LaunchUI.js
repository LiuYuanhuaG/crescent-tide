import {Launch,CALLS,STATIONS,DOCK,REFITS,range,course,wrap,target,voyage,rocks} from './Launch.js';
import {formatTime} from './Race.js';
import {heightAt} from './World.js';
import {DIVE_GEAR,RELICS,MOORING} from './Salvage.js';
import {SalvageUI} from './SalvageUI.js';
import {BUOY,ENTRY,GATE,VAULT,TIDES,JEWELS} from './Grotto.js';

const $=id=>document.getElementById(id);
function add(parent,tag,text='',cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function button(parent,text,fn,cls='voyage-choice'){
  const b=add(parent,'button',text,cls);b.onclick=fn;return b;
}
const title=r=>r.cave?'月轮石窟':r.call==='salvage'?'白鲸号寻宝':CALLS[r.call]?.name??'外海测绘';
export class LaunchUI{
  constructor(ui){
    this.ui=ui;this.g=ui.game;this.book=new Launch(ui.island.book);
    this.dive=new SalvageUI(this);
    $('launch-steer').onclick=()=>this.toggle();
    $('launch-log').onclick=()=>this.g.openJournal('launch');
  }
  get active(){return this.ui.run?.mode==='launch';}
  get action(){return this.dive.active?this.dive.action:this.book.action(this.ui.run,this.g.position);}
  toggle(){
    if(!this.active||this.g.paused)return;
    const r=this.ui.run;
    r.steer=!r.steer;
    this.g.toast(this.dive.active?(r.steer?'对准标记 · 按 W 前游':'自由潜泳'):r.steer?'自动对准目标 · 请自己加减速':'手动掌舵');
  }
  start(call=null,site=0){
    const g=this.g,r=voyage(call,site);
    if(!r)return;
    if($('journal').open)g.closeJournal();
    if(this.ui.dialog.open)this.ui.dismiss();
    g.freeMode();g.tracked=null;g.unlockPointer();
    g.harbor.run=r;
    g.resetPosition(false,{...DOCK,yaw:course(DOCK,target(r))});
    g.position.y=0;g.player.mode='boat';g.pitch=-.23;
    const mission=CALLS[call];
    if(call==='salvage'||r.cave)g.setVoyageWeather(false,{time:12.5,wind:4,swell:.3,weather:0});
    if(mission)g.setVoyageWeather(false,{time:mission.time,wind:mission.wind,weather:call});
    g.syncMode();g.syncEquipment();g.updateGateColors();this.ui.hud();
    g.engine.canvas.focus({preventScroll:true});
    g.toast(r.cave?`本趟遇到${TIDES[r.cave.tide].name} · ${TIDES[r.cave.tide].detail}`:'W 加速 · S 刹车 · A / D 掌舵');
  }
  render(parent){
    const g=this.g,b=this.book,d=b.data;
    $('journal-stage').textContent=`远洋船坞　/　已救援 ${d.rescues[0]+d.rescues[1]} 次　·　航海图 ${d.chart.length}/3　·　${b.wallet.coins} 贝`;
    const card=add(parent,'div','','watch-log');
    add(card,'small','海燕号　/　救援快艇');
    add(card,'h3',this.active?`${title(this.ui.run)} · ${formatTime(this.ui.run.elapsed)}`:'从月牙港启航');
    add(card,'p','W 加速，S 刹车，停稳后继续按可倒车。A / D 掌舵，H 辅助对准目标。靠近后降到 7 km/h 以下，按 E 互动。触屏用方向键和同名按钮。');
    add(card,'p','测绘浮标首次记录各得 8 贝。救援需读信号、放绞索、送人回港。离开会结束本趟。');
    if(this.active){
      button(card,this.dive.active?'继续潜水':'继续驾驶',()=>g.closeJournal(),'primary');
      button(card,'结束本趟，回栈桥',()=>{g.closeJournal();g.freeMode();},'primary');
    }else button(card,'自由航行 · 测绘三站后回港 +15 贝',()=>this.start(),'primary').id='launch-chart';
    if(b.island.warning)add(parent,'p','存储不可用或版本较新，本次记录和改装可能无法保留。');
    const cave=button(parent,'',()=>this.start('grotto'),'voyage-choice grotto-choice');
    cave.id='grotto-start';
    const summary=add(cave,'span',`月轮石窟 · 遗迹解谜　${d.grotto.items.length}/3`);
    add(summary,'small',`读碑、转动石门、入洞取宝　·　${d.grotto.misses===2?'下次开匣必得月蚀晶':'每趟随机潮汐'}`);
    add(cave,'b',this.active?'换航次':'出航');
    const dive=button(parent,'',()=>this.start('salvage'),'voyage-choice salvage-choice');
    dive.id='dive-start';
    const copy=add(dive,'span',`白鲸号 · 深海寻宝　${d.relics.length}/3`);
    add(copy,'small',d.fullBest?`全收集最快 ${formatTime(d.fullBest)}`:'约 17 米深 · 单件即可返港，带齐三件共 60 贝');
    add(dive,'b',this.active?'换航次':'出航');
    add(parent,'p','到潜标按 E 抛锚。C 下潜，空格上浮，H 对准目标，E 拾取。T 切换回船标记。深潜和加速更耗氧，耗尽会丢失本次收获，可在船上重试。');
    add(parent,'h3','海上救援','equipment-heading');
    CALLS.forEach((m,i)=>{
      const row=button(parent,'',()=>this.start(i));row.dataset.rescue=i;
      const t=add(row,'span',`${m.name} · ${m.pay} 贝`);
      add(t,'small',`${STATIONS[m.signal].name}　${i?'晚霞强风':'午后晴湾'} · ${d.best[i]?`最佳 ${formatTime(d.best[i])}`:'尚未完成'}`);
      add(row,'b',this.active?'换航次':'出航');
    });
    add(parent,'h3','船只改装 · 与渔市共用贝币','equipment-heading');
    for(const p of [...REFITS,...DIVE_GEAR]){
      if(p===DIVE_GEAR[0])add(parent,'h3','潜水装备','equipment-heading');
      const owned=b.has(p.id);
      const busy=this.active||this.ui.fishing.diveActive;
      const row=button(parent,'',()=>{if(!busy&&b.buy(p.id)){g.chime(850);g.journal.render();}},'voyage-choice island-plan');
      row.dataset.refit=p.id;row.disabled=busy||owned||b.wallet.coins<p.price;
      const t=add(row,'span',p.name);add(t,'small',p.detail);
      add(row,'b',owned?'已改装':busy?'回港改装':`${p.price} 贝`);
    }
    add(parent,'h3','白鲸号 · 遗物图鉴','equipment-heading');
    for(const t of RELICS)add(parent,'p',`${t.name} · ${t.pay} 贝　${d.relics.includes(t.id)?t.note:'带回月牙港后解锁'}`);
    add(parent,'h3','月轮石窟 · 星砂宝藏','equipment-heading');
    add(parent,'p',`交付 ${d.grotto.runs} 次　·　最快 ${d.grotto.best?formatTime(d.grotto.best):'尚未完成'}　·　连续两次交付未得月蚀晶，下一趟必出。`);
    for(const t of JEWELS)add(parent,'p',`${t.name} · ${t.pay} 贝　${d.grotto.items.includes(t.id)?t.note:'尚未入藏'}`);
    add(parent,'h3','远洋航海图 · 选站出发','equipment-heading');
    STATIONS.forEach((s,i)=>{
      const row=button(parent,'',()=>this.start(null,i));row.dataset.station=i;
      const t=add(row,'span',s.name);add(t,'small',d.chart.includes(i)?s.note:'靠近测绘浮标，读取这处海域的记录。');
      add(row,'b',d.chart.includes(i)?'已测绘':'未发现');
    });
  }
  drive(dt,input){
    const g=this.g,r=this.ui.run,player=g.player,p=g.position;
    const state={x:p.x,z:p.z,yaw:g.yaw};
    const event=this.book.drive(r,state,dt,input,heightAt);
    g.totalDistance+=range(state,p);
    player.vx=(state.x-p.x)/dt;player.vz=(state.z-p.z)/dt;
    p.x=state.x;p.z=state.z;g.yaw=state.yaw;player.speed=Math.abs(r.speed);
    if(event==='loose')g.toast('绞索脱开 · 减速后重新接近');
    if(event==='aboard'){g.chime(1080);g.toast('乘员已上船 · 返回月牙港');}
  }
  interact(){
    if(this.dive.active){this.dive.interact();return;}
    const g=this.g,b=this.book,r=this.ui.run,point=target(r),paid=r.paid;
    const event=b.act(r,{x:g.position.x,z:g.position.z,yaw:g.yaw});
    if(!event)return;
    g.chime(880);
    if(event==='dive'){this.dive.enter();this.ui.hud();return;}
    this.ui.hud();
    if(event==='haul'){g.toast('绞索已连接 · 保持停稳');return;}
    if(event==='charted'){
      g.toast(`${point.name}已记录${r.paid>paid?' · +8 贝':''} · ${r.phase==='rescue'?'收到求救信号':target(r).name}`);
      return;
    }
    g.player.stop();
    const choices=this.ui.show(r.cave?`${JEWELS[r.cargo[0]].name}已入藏`:r.call==='salvage'?'白鲸号遗物已入藏':r.call===null?'测绘船已返港':'乘员已安全送达',
      `${title(r)} · 用时 ${formatTime(r.elapsed)} · 本趟共得 ${r.paid} 贝`);
    if(r.call==='salvage')add($('voyage-body'),'p',r.cargo.map(i=>RELICS[i].name).join(' · ')+(r.cargo.length===3?'　全收集 +15 贝':''));
    if(r.cave)add($('voyage-body'),'p',`${TIDES[r.cave.tide].name} · 转动 ${r.cave.steps} 次${r.cave.tide===2&&!r.cave.assisted?' · 独立解谜 +10 贝':''}`);
    const progress=r.cave?`星砂宝藏 ${b.data.grotto.items.length} / 3 件`:r.call==='salvage'?`图鉴 ${b.data.relics.length} / 3 件`:`已测绘 ${b.data.chart.length} / 3 站`;
    add($('voyage-body'),'p',b.island.warning?'存档不可用，本趟记录可能无法保留。':
      `${progress}　·　现有 ${b.wallet.coins} 贝`);
    button(choices,'前往船坞改装',()=>{this.ui.close();g.openJournal('launch');},'primary').id='launch-refit';
    button(choices,'再出航一次',()=>this.start(r.call,r.found[0]));
    button(choices,'返回海滩',()=>this.ui.returnHome(),'text-button');
  }
  instruction(){
    if(this.dive.active)return this.dive.instruction();
    const r=this.ui.run,p=target(r),b=this.book,d=range(this.g.position,p);
    const courseError=wrap(course(this.g.position,p)-this.g.yaw);
    const turn=Math.abs(courseError)<.14?'航向正确':`向${courseError>0?'左':'右'}转 ${Math.round(Math.abs(courseError)*180/Math.PI)}°`;
    const name=r.phase==='anchor'||r.phase==='survey'?`前往${p.name}`:r.phase==='return'?'返航 · 月牙港':'救援 · 靠近救生筏';
    const hint=r.phase==='haul'?`保持停稳 · 绞收 ${Math.min(100,Math.floor(100*r.haul/b.duration))}%`:
      this.action?'按 E 或点下方按钮':r.blocked?'浅滩或障碍 · 按 S 倒车转向':
      d<=b.radius(r)?'按 S 减速到 7 km/h 以下':
      d<b.radius(r)+r.speed*r.speed/12+5?'准备靠近 · 松油门，轻按 S 刹车':
      `${turn} · ${r.steer?'自行控制油门':'H 辅助掌舵'}`;
    return [{...p,y:3},name,hint];
  }
  hud(){
    const r=this.ui.run;
    $('objective-stage').textContent=`${r.cave?TIDES[r.cave.tide].name:'海燕号'} · ${title(r)}`;
    $('map-status').textContent=`${r.speed<0?'倒车':'航速'} ${Math.round(Math.abs(r.speed)*3.6)} km/h`;
    $('best-time').textContent=formatTime(r.elapsed);
    $('launch-steer').textContent=r.steer?'辅助中':this.dive.active?'对准 H':'航向辅助';
    $('launch-steer').setAttribute('aria-pressed',String(r.steer));
    if(this.dive.active){this.dive.hud();return;}
    $('movement-state').textContent=r.speed<0?'倒车':'快艇';
    $('location-label').textContent='外海';
    $('speed-bar').style.width=`${Math.abs(r.speed)/this.book.maxSpeed*100}%`;
  }
  draw(ctx,mx,mz){
    const p=this.g.position,t=target(this.ui.run);
    ctx.save();
    ctx.strokeStyle='#ffda88';ctx.lineWidth=2.8;ctx.setLineDash([5,5]);
    ctx.beginPath();ctx.moveTo(mx(p.x),mz(p.z));ctx.lineTo(mx(t.x),mz(t.z));ctx.stroke();
    ctx.setLineDash([]);
    const r=this.ui.run;
    const points=this.dive.active?(r.cave?[r.anchor,ENTRY,GATE,VAULT,t]:[r.anchor,...RELICS.filter((_,i)=>!r.cargo.includes(i))]):
      [DOCK,...STATIONS,...rocks,...(r.cave?[BUOY]:r.call==='salvage'?[MOORING]:[]),t];
    for(const q of points){
      ctx.fillStyle=q===t?'#ff7e35':q===r.anchor?'#fff':q.radius?'#46595c':'#9cedd8';
      ctx.beginPath();ctx.arc(mx(q.x),mz(q.z),q===t?8:4,0,Math.PI*2);ctx.fill();
      if(q===t){ctx.strokeStyle='#fff';ctx.stroke();}
    }
    ctx.restore();
  }
}
