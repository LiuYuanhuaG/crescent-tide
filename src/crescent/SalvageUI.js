import {course,range,wrap,target} from './Launch.js';
import {RELICS,breathe,diveAction,recover,salvagePay} from './Salvage.js';
import {EYE_HEIGHT} from './Player.js';
import {TIDES,constrainCave,explore} from './Grotto.js';
import {operateGate,grottoInstruction,grottoHud} from './GrottoUI.js';

const $=id=>document.getElementById(id);
export class SalvageUI{
  constructor(launch){
    this.launch=launch;
    this.g=launch.g;
    $('dive-home').onclick=()=>this.toggle();
  }
  get run(){return this.g.harbor.run;}
  get active(){return this.run?.phase==='diving'&&this.launch.active;}
  get eye(){
    const p=this.g.position;
    return {x:p.x,y:p.y+EYE_HEIGHT,z:p.z,surfaceDepth:this.g.player.waterHeight-p.y-EYE_HEIGHT};
  }
  get action(){
    const key=diveAction(this.run,this.eye);
    return key===null?'':key==='board'?(this.run.cargo.length?'带宝登船':'登船补气'):this.run.cave?key:`拾取${RELICS[key].name}`;
  }
  toggle(){
    const r=this.run;
    if(!this.active||this.g.paused||this.full)return;
    r.home=!r.home;
    this.g.toast(r.home?(r.cave?.inside?'沿灯带返回洞口':'跟随标记回船 · 空格上浮'):'继续探索');
  }
  get full(){return this.run.cargo.length===(this.run.cave?1:RELICS.length);}
  enter(){
    const g=this.g,a=this.run.anchor;
    g.player.stop();g.player.mode='swim';g.player.diveDepth=0;g.player.waterHeight=g.height;
    g.position.set(a.x-2.2*Math.cos(a.yaw),g.height-1.41,a.z+2.2*Math.sin(a.yaw));
    g.yaw=course(g.position,target(this.run));g.pitch=this.run.cave?-.48:-.66;
    g.eventSound('splash');this.sync();
    const tide=TIDES[this.run.cave?.tide];
    g.toast(tide?`${tide.name} · ${tide.detail}`:'按住 C 或 ↓ 下潜 · W 游向光环');
  }
  board(message){
    const g=this.g,r=this.run,a=r.anchor;
    g.player.stop();g.player.mode='boat';g.player.diveDepth=0;
    g.position.set(a.x,g.height,a.z);g.yaw=a.yaw;g.pitch=-.23;
    r.steer=false;
    this.sync();g.toast(message);
  }
  sync(){
    const g=this.g;
    g.keys.clear();g.touch.clear();g.syncMode();g.syncEquipment();
    g.engine.canvas.focus({preventScroll:true});
  }
  interact(){
    const g=this.g,r=this.run;
    const event=recover(r,this.eye)??(r.cave&&explore(r,this.eye,this.launch.book.data.grotto));
    if(!event)return;
    g.chime(920);
    if(event==='puzzle'){operateGate(this.launch.ui,r);return;}
    if(event==='inscription')g.toast(`潮纹已记录 · ${r.cave.tide===0?'补满氧气':'补充 12 氧气'}`);
    else if(event==='board')this.board(r.cargo.length?`已装船 · 回港可得 ${salvagePay(r)} 贝`:'气瓶已补满 · 按 E 再潜一次');
    else if(r.cave)g.toast(`${event.name}已入袋 · 先游出洞口`);
    else g.toast(`${event.name}已入袋 · ${r.cargo.length===3?'集齐！上浮回船':'可按 T 回船'}`);
    this.launch.ui.hud();
  }
  swim(dt,input,water){
    const r=this.run,g=this.g,p=g.position,player=g.player;
    const prev={x:p.x,z:p.z};
    if(input.turn)r.steer=false;
    if(r.steer){
      const t=target(r);
      input.turn=range(p,t)<.8?0:Math.max(-1,Math.min(1,wrap(course(p,t)-g.yaw)*2));
    }
    const swimScale=(this.launch.book.has('fins')?1.35:1)*(r.cave?.tide===1?1.3:1);
    player.update(dt,{...input,swimScale},water);
    if(r.cave){
      constrainCave(r.cave,p,prev,EYE_HEIGHT);
      if(r.cave.inside)player.diveDepth=Math.max(player.diveDepth,water.height-p.y-1.41);
    }
    const tether=range(p,r.anchor);
    if(tether>45){
      p.x=r.anchor.x+(p.x-r.anchor.x)*45/tether;
      p.z=r.anchor.z+(p.z-r.anchor.z)*45/tether;
      if(!r.home){r.home=true;g.toast('已到潜区边缘 · 已标记海燕号');}
    }
    g.totalDistance+=range(prev,p);r.elapsed+=dt;
    const eye=this.eye;
    const event=breathe(r,{...eye,y:eye.y-water.height},dt,input.fast);
    if(event==='low'){g.chime(320);g.toast(r.cave?.inside?'氧气不足 · 先游出石窟':'氧气不足 · 已标记快艇，请上浮');}
    if(event==='empty')this.board('氧气耗尽 · 遗物遗失，按 E 重潜');
  }
  instruction(){
    const r=this.run,p=target(r),home=p===r.anchor,eye=this.eye;
    if(r.cave)return grottoInstruction(r,p,eye,this.action);
    const name=home?'上浮 · 返回海燕号':`寻找${p.name} · ${Math.round(-p.y)} 米`;
    const vertical=home?(eye.surfaceDepth>.65?'空格 / ↑ 上浮':'游向海燕号'):eye.y>p.y+2?'C / ↓ 下潜':'靠近遗物光环';
    return [p,name,this.action?'按 E 或点下方按钮':`${vertical} · ${r.steer?'W 前游':'H 对准目标'}`];
  }
  hud(){
    const r=this.run,air=r.maxAir;
    $('dive-air').textContent=`氧气 ${Math.ceil(r.oxygen)} / ${air}`;
    $('dive-depth').textContent=`深度 ${Math.max(0,this.g.height-this.eye.y).toFixed(1)} m`;
    $('dive-fill').style.width=`${100*r.oxygen/air}%`;
    $('dive-gauge').classList.toggle('low',r.warned);
    $('dive-home').textContent=r.home?'继续搜索':'回船 T';
    $('dive-home').hidden=this.full;
    $('movement-state').textContent='潜泳';
    $('location-label').textContent='白鲸号';
    $('map-status').textContent=`遗物 ${r.cargo.length} / 3`;
    $('best-time').textContent=`可交付 ${salvagePay(r)} 贝`;
    if(r.cave){grottoHud(r);return;}
    $('objective-stage').textContent=`白鲸号 · 遗物 ${r.cargo.length}/3`;
    document.querySelectorAll('.objective-progress span').forEach((el,i)=>el.classList.toggle('done',r.cargo.includes(i)));
  }
}
