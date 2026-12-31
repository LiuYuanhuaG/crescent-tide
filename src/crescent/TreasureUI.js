import { Vector3 } from '../engine/index.js';
import { heightAt } from './World.js';
import { Treasure, BOTTLE, CHART, WRECK, CHEST, RELICS, LOCK_ORDER, byId } from './Treasure.js';
import { distance, bearing } from './Harbor.js';

const $=id=>document.getElementById(id);
const node=(tag,text='',cls='')=>{
  const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
};
function button(parent,text,action,cls='primary'){
  const b=node('button',text,cls);b.onclick=action;parent.append(b);return b;
}
const notes={
  bottle:['寄给捡到它的人','栈桥斜坡旁的沙地上，有一只系着红绳的绿瓶子。'],
  chart:['瓶中信','“脚下是木板。面朝外海，左手最后一根白柱下，藏着邮船的另一半海图。”'],
  wreck:['失踪的星槎号','从桥尾向右前方出海。断桅朝岸的一面有三处金光。下潜后发出脉冲，听回声、看方向，靠近拾取。'],
  chest:['最后一封海邮','船头外的木箱上有三枚转盘。对照遗物的刻印，按箱盖上的顺序打开它。'],
  coast:['海流带走的三件礼物','信末的三处坐标指向海湾各地。任选一处追踪，或继续寻找最近的藏品。'],
  complete:['星槎号的收藏家','六件藏品都已找回。选一件摆到观察站的展架上，给下一位旅人看看。'],
};
const ending='“灯塔的光照到哪儿，哪儿就是家。我们已乘小艇平安抵岸。若你捡到那些旧物，请替我在岸上留一盏灯。”';

// Small field sketches, also used as the symbols on the mail chest.
const drawings={
  bell:'M10 34h28l-5-7-1-10a8 8 0 0 0-16 0l-1 10z M21 38q3 6 6 0 M24 9V5 M15 28h18',
  lamp:'M12 37h24v4H12z M15 37V18h18v19 M11 18h26l-9-8h-8z M20 10a4 4 0 1 1 8 0 M24 22q-10 12 0 12 10-2 0-12z',
  compass:'M24 6a18 18 0 1 1 0 36 18 18 0 1 1 0-36 M31 12l-3 14-11 10 3-14z M20 22l8 4 M10 24h3 M35 24h3',
  shell:'M18 38Q1 24 7 16q0-6 7-5 3-7 10-4 7-3 10 4 7-1 7 5 6 8-11 22z M14 11l7 26 M24 7v30 M34 11l-7 26',
  anchor:'M24 14a5 5 0 1 1 0-10 5 5 0 1 1 0 10v28 M14 19h20 M7 26q3 12 17 16 14-4 17-16 M5 33l2-7 7 4 M34 30l7-4 2 7',
  pearl:'M24 8a12 12 0 1 1 0 24 12 12 0 1 1 0-24 M17 20q0-5 5-6 M6 29q18 11 36 0-18 24-36 0z',
};
function sketch(id){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 48 48');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',drawings[id]);svg.append(path);return svg;
}

// A single chart clipped to three independently rotatable paper strips.
function chartStrip(i){
  const canvas=node('canvas');canvas.width=240;canvas.height=336;
  const c=canvas.getContext('2d');c.scale(2.4,2.4);c.translate(-100*i,0);
  c.fillStyle='#f4ebd3';c.fillRect(0,0,300,140);
  c.strokeStyle='#dbd2b9';c.lineWidth=.6;c.beginPath();
  for(let x=10;x<300;x+=20){c.moveTo(x,0);c.lineTo(x,140);}
  for(let y=10;y<140;y+=20){c.moveTo(0,y);c.lineTo(300,y);}
  c.stroke();
  c.beginPath();c.moveTo(0,75);c.bezierCurveTo(60,85,57,112,140,111);
  c.bezierCurveTo(210,110,242,86,300,86);c.lineTo(300,140);c.lineTo(0,140);
  c.fillStyle='#bdc7a4';c.fill();c.strokeStyle='#557964';c.lineWidth=1.8;c.stroke();
  c.strokeStyle='#224f4e';c.lineWidth=5;c.beginPath();c.moveTo(235,100);c.lineTo(226,73);c.stroke();
  c.fillStyle='#295851';c.font='bold 10px sans-serif';
  c.fillText('栈桥',244,112);c.fillText('星槎号',25,54);c.fillText('北',146,18);
  c.lineWidth=1.6;c.beginPath();c.moveTo(150,45);c.lineTo(150,24);c.lineTo(146,32);
  c.moveTo(150,24);c.lineTo(154,32);c.stroke();
  c.strokeStyle='#bf5636';c.lineWidth=2.5;c.beginPath();c.moveTo(34,23);c.lineTo(50,39);
  c.moveTo(34,39);c.lineTo(50,23);c.stroke();
  c.beginPath();c.moveTo(42,31);c.bezierCurveTo(91,66,197,30,226,73);
  c.setLineDash([6,4]);c.stroke();
  return canvas;
}

export class TreasureUI {
  constructor(ui){
    this.ui=ui;this.g=ui.game;this.book=new Treasure(ui.harbor.storage);
    this.pulse=0;this.focus=null;
  }
  get active(){return this.ui.run?.mode==='treasure';}
  get bottleNearby(){
    const g=this.g;
    return !this.book.data.bottle&&g.player.mode==='walk'&&distance(g.position,BOTTLE)<2.3&&
      !g.observations.nearStation(g.position,g.player.mode);
  }
  resume(reset=false,focus=null){
    const g=this.g;
    if($('journal').open)g.closeJournal();
    if(this.ui.dialog.open)this.ui.dismiss();
    if(g.photoMode)g.toggleCamera();
    g.freeMode();g.tracked=null;
    if(this.book.stage==='complete')return;
    g.harbor.start('treasure');this.focus=focus;this.pulse=0;
    if(reset)g.resetPosition();
    g.syncMode();g.syncEquipment();g.updateGateColors();
    g.engine.canvas.focus({preventScroll:true});
  }
  render(parent){
    const b=this.book,d=b.data,[title,detail]=notes[b.stage];
    $('journal-stage').textContent=`海洋收藏图鉴 · 已找回 ${d.found.length} / ${RELICS.length} 件`;
    const card=node('div','','watch-log');
    card.append(node('small','月牙堤海邮　/　星槎号'),node('h3',title),node('p',detail));
    if(b.stage!=='complete'){
      button(card,this.active?'继续寻找':d.bottle?'继续寻宝':'寻找漂流瓶',()=>this.active?this.g.closeJournal():this.resume()).id='treasure-start';
      if(this.active)button(card,'暂离寻宝',()=>{this.g.closeJournal();this.g.freeMode();});
    }
    parent.append(card);
    if(b.warning)parent.append(node('p','存储不可用或版本较新，本次寻宝进度可能无法保留。'));
    if(!d.opened){
      const label=node('label','','trail-toggle'),input=node('input');input.type='checkbox';
      input.id='treasure-guide';input.checked=d.guide;
      input.onchange=()=>{d.guide=input.checked;b.save();};
      label.append(input,node('span','沉船区显示最近遗物的精确位置'));parent.append(label);
    }else parent.append(node('p',ending));
    parent.append(node('h3','海洋收藏图鉴','equipment-heading'));
    const grid=node('div','','relic-grid');
    for(const r of RELICS){
      const found=d.found.includes(r.id),known=found||(r.mark?d.chart:d.opened);
      const cell=node('div','',`relic-card${found?' found':''}`);
      cell.append(sketch(r.id),node('h3',known?r.name:'未发现'),
        node('p',found?r.story:known?r.clue:r.mark?'拼好海图后可查阅':'打开船长的邮箱后可追踪'));
      if(found&&r.mark)cell.append(node('small',`刻印 ${r.mark}`));
      if(found&&d.opened){
        const shown=d.display===r.id;
        const btn=button(cell,shown?'已展出 · 取下':'摆到观察站',()=>{
          b.exhibit(shown?null:r.id);this.g.journal.render();
        },'voyage-choice');
        btn.dataset.display=r.id;btn.setAttribute('aria-pressed',String(shown));
      }else if(!found&&d.opened){
        button(cell,'追踪藏品',()=>this.resume(false,r.id),'voyage-choice').dataset.seek=r.id;
      }
      grid.append(cell);
    }
    parent.append(grid);
  }
  get reachable(){
    const g=this.g;
    return this.book.reachable(g.position,g.player.mode,g.camera.position.y,g.photoView().underwater,heightAt);
  }
  get action(){
    const item=this.reachable;
    if(item===BOTTLE)return '拾起漂流瓶';
    if(item===CHART)return '拼合海图';
    if(item===CHEST)return '检查邮箱';
    if(item)return '拾取'+item.name;
    if(this.book.stage==='wreck'&&this.g.photoView().underwater&&distance(this.g.position,WRECK)<25)return '探测遗物';
    return '';
  }
  interact(){
    const b=this.book,item=this.reachable;
    if(!item){
      if(this.action){this.pulse=5;this.focus=b.target(this.g.position).id;this.g.chime(580);}
      return;
    }
    if(item===CHEST){this.lock();return;}
    if(item===CHART){this.puzzle();return;}
    this.take(item);
  }
  puzzle(){
    const b=this.book;
    const choices=this.ui.show('撕开的海图','点按纸片旋转半圈。让海岸在下、北箭头朝上，连通栈桥到沉船的红线。');
    const strips=node('div','','chart-strips');
    for(let i=0;i<3;i++){
      const strip=button(strips,'',()=>{b.flip(i);sync();},'');
      const drawing=chartStrip(i);strip.append(drawing);strip.dataset.strip=i;
      const sync=()=>{
        const reversed=!!(b.data.flips&(1<<i));
        drawing.style.transform=reversed?'rotate(180deg)':'';
        strip.setAttribute('aria-label',`第 ${i+1} 片 · 海岸在${reversed?'上':'下'}，旋转半圈`);
      };
      sync();
    }
    $('voyage-body').append(strips);
    button(choices,'核对航线',()=>{
      if(b.data.flips){
        const n=[0,1,2].filter(i=>b.data.flips&(1<<i)).length;
        $('voyage-detail').textContent=`还有 ${n} 片朝向不对。让每一片的绿色海岸都在下方。`;
      }else this.take(CHART);
    });
  }
  take(item){
    const b=this.book;
    if(!b.collect(item))return;
    this.g.chime(820);this.pulse=0;this.focus=null;
    const note=item===BOTTLE||item===CHART;
    const [title,detail]=note?notes[b.stage]:[item.name,item.story];
    const choices=this.ui.show(title,detail);
    if(item===CHART){
      const map=node('div','','chart-strips');
      map.append(...[0,1,2].map(chartStrip));$('voyage-body').append(map);
    }else if(!note){
      const stamp=node('div',item.mark?`刻印 ${item.mark}`:`收藏 ${b.data.found.length} / 6`,'relic-stamp');
      stamp.prepend(sketch(item.id));$('voyage-body').append(stamp);
    }
    if(b.warning)$('voyage-body').append(node('p','无法写入存档，本次进度仅在当前页面有效。'));
    if(b.stage==='complete'){
      this.g.harbor.run.phase='finished';
      $('voyage-body').append(node('p',notes.complete[1]));
      button(choices,'查看完整图鉴',()=>{this.ui.close();this.g.openJournal('treasure');});
    }else button(choices,({chart:'去桥尾找残图',wreck:note?'出海找沉船':'继续寻找',chest:'寻找船长的邮箱',coast:'继续寻宝'})[b.stage],()=>this.ui.dismiss());
    button(choices,'返回海滩',()=>this.ui.returnHome(),'text-button');
  }
  lock(){
    const b=this.book,choices=this.ui.show('船长的邮箱','信封背面写着：先点灯，再鸣钟，最后辨方向。点按转盘切换数字。');
    const panel=node('div','','relic-dials');
    for(const [i,id] of LOCK_ORDER.entries()){
      const btn=button(panel,'',()=>{b.dial(i);sync();},'');
      const value=node('strong');btn.append(sketch(id),node('span',byId(id).name),value);
      const sync=()=>{value.textContent=b.data.dials[i];};sync();btn.dataset.dial=i;
    }
    $('voyage-body').append(panel,node('p',RELICS.slice(0,3).map(r=>`${r.name} ${r.mark}`).join('　')));
    button(choices,'打开邮箱',()=>{
      if(!b.unlock()){
        const right=LOCK_ORDER.filter((id,i)=>byId(id).mark===b.data.dials[i]).length;
        $('voyage-detail').textContent=`已有 ${right} 枚转盘吻合。把下方的刻印数字对到对应物件。`;return;
      }
      this.g.chime(1060);
      const next=this.ui.show('从海底寄来的信',ending);
      $('voyage-body').append(node('p','琥珀舷灯已摆到观察站。信末另附三处坐标，在寻宝图鉴里选择下一件藏品。'));
      if(b.warning)$('voyage-body').append(node('p','记录仅在当前页面有效。'));
      button(next,'查看海洋收藏图鉴',()=>{this.ui.dismiss();this.g.openJournal('treasure');});
      button(next,'回观察站看舷灯',()=>this.ui.returnHome(),'voyage-choice');
    });
  }
  update(dt){
    if(this.pulse>0){
      this.pulse=Math.max(0,this.pulse-dt);
      if(!this.pulse)this.focus=null;
    }
  }
  hud(){
    const g=this.g,b=this.book,d=b.data,stage=b.stage,action=this.action;
    const item=b.target(g.position,this.focus);
    const search=stage==='wreck'&&!d.guide&&!this.pulse;
    const target=search||!item?WRECK:item;
    const shore=target===BOTTLE||target===CHART;
    const range=distance(g.position,target);
    const y=target===CHART?2:heightAt(target.x,target.z)+.68;
    const depth=Math.round(-y),dy=g.camera.position.y-y;
    const angle=bearing(g.position,target)-g.yaw;
    const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
    const direction=Math.abs(turn)<.24?'前方':turn>0?'←':'→';
    const nearWreck=distance(g.position,WRECK)<24;
    const title=search?'星槎号 · 断桅沉船':target.name;
    let hint=target===BOTTLE?'栈桥斜坡旁 · 找红绳绿瓶':'走到桥尾，寻找左手边的白柱';
    if(!shore){
      if(range>21&&(!nearWreck||stage==='coast'))hint=g.photoView().underwater?'按住空格或 ↑ 上浮，再沿标记出发':'沿地图标记出海 · 可按 F 上板';
      else if(g.player.boardEquipped)hint='靠近后按 F 收板，再潜入水下';
      else if(g.player.mode!=='swim')hint='从桥端下水';
      else if(!g.photoView().underwater||dy>2.6)hint=`按住 C 或点 ↓ 下潜 · 目标深约 ${depth} 米`;
      else hint=search?'找沙地上的金光 · 可用探测定位':`${direction} ${Math.round(range)} 米 · 靠近后拾取`;
      if(this.pulse>0)hint=`回声 ${this.pulse.toFixed(1)} 秒 · ${direction} ${Math.round(range)} 米 · ${dy>2?'再下潜':'靠近金光'}`;
    }
    if(this.reachable)hint='已靠近 · 按 E 或点下方按钮';
    $('objective-stage').textContent=`星槎号海邮 · 收藏 ${d.found.length} / 6`;
    $('objective-title').textContent=title||'六件藏品已集齐';
    $('objective-detail').textContent=hint;
    $('objective-distance').textContent=`${direction} ${Math.round(range)} m`;
    $('observation-hud').querySelectorAll('.objective-progress span').forEach((el,i)=>el.classList.toggle('done',d.found.length>i+(d.opened?3:0)));
    $('station-interact').hidden=!action;
    $('station-action').textContent=action+(matchMedia('(pointer:coarse)').matches?'':' · E');
    $('start-race').hidden=true;$('gate-marker').hidden=true;
    $('map-status').textContent='海底寻宝';
    $('best-time').textContent=d.opened?'海邮已开启':'星槎号';
    const marker=$('objective-marker');
    const v=new Vector3(target.x,y+(shore?.6:1),target.z).project(g.camera);
    marker.hidden=!!this.reachable||(search&&nearWreck&&g.photoView().underwater)||
      v.z<0||v.z>1||Math.abs(turn)>1.55;
    if(!marker.hidden){
      marker.style.left=`${Math.min(85,Math.max(15,v.x*50+50))}%`;
      marker.style.top=`${Math.min(65,Math.max(g.camera.aspect<1?44:35,-v.y*50+50))}%`;
      $('objective-marker-label').textContent=title;
      $('objective-marker-distance').textContent=`${Math.round(range)} m`;
    }
    this.mapPoint=target;
  }
  draw(ctx,mx,mz){
    const p=this.mapPoint;
    if(!p)return;
    ctx.save();
    ctx.strokeStyle='#ffe2a8';ctx.lineWidth=2;
    if(p===WRECK||this.pulse){
      ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),this.pulse?6+(5-this.pulse)%1*14:14,0,Math.PI*2);ctx.stroke();
    }
    ctx.beginPath();ctx.arc(mx(p.x),mz(p.z),5,0,Math.PI*2);
    ctx.fillStyle='#e97038';ctx.fill();ctx.stroke();ctx.restore();
  }
}
