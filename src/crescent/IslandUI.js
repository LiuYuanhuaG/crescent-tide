import {CAMP,EVENTS,GEMS,Island,PLANS,RADII,islandHeight} from './Island.js';
import {distance} from './Harbor.js';
import {HomeUI} from './HomeUI.js';
import {HOUSE} from './Home.js';
import {RESTAURANT} from './Restaurant.js';

const $=id=>document.getElementById(id);
function add(parent,tag,text,cls=''){
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
}
function button(parent,text,fn,cls='primary'){
  const b=add(parent,'button',text,cls);b.onclick=fn;return b;
}
export class IslandUI {
  constructor(ui){
    this.ui=ui;this.g=ui.game;this.book=new Island(ui.harbor.storage);
    this.home=new HomeUI(this);
  }
  get active(){return this.ui.run?.mode==='island';}
  get nearCamp(){return this.g.player.mode==='walk'&&distance(this.g.position,CAMP)<3.2;}
  get canDive(){
    const g=this.g;
    return this.book.canDive(g.position,g.player.mode,g.camera.position.y,g.photoView().underwater);
  }
  get action(){
    if(this.canDive)return '打捞货箱';
    if(this.book.canDig(this.g.position,this.g.player.mode))return '挖出宝箱';
    if(this.ui.fishing.shop)return '打开渔市';
    if(this.home.action)return this.home.action;
    return this.nearCamp?'查看营地':'';
  }
  start(camp=false){
    const g=this.g,b=this.book;
    if(camp&&!b.data.built.includes('tent'))return;
    if($('journal').open)g.closeJournal();
    if(this.ui.dialog.open)this.ui.dismiss();
    g.freeMode();g.tracked=null;
    if(!camp)b.depart();
    g.harbor.start('island');
    if(camp||b.data.trip.landed){
      g.resetPosition(false,{x:CAMP.x,z:CAMP.z-3,yaw:0});
    }else g.resetPosition(true,b.point(88));
    g.syncMode();g.updateGateColors();g.engine.canvas.focus({preventScroll:true});
    if(b.warning)g.toast('存储不可用，本次进度可能无法保留');
  }
  render(parent){
    const b=this.book,d=b.data,t=d.trip,g=this.g;
    $('journal-stage').textContent=`风铃岛  /  已开箱 ${d.trips} 次　·　木料 ${d.wood}　·　珍宝 ${d.gems.length} / 3`;
    const card=add(parent,'div','','watch-log island-log');
    add(card,'small',`风铃岛　/　第 ${d.trips+1} 航次`);
    add(card,'h3',t?.landed?`藏宝线索 · ${b.site.name}`:t?.bonus?'奇遇完成 · 靠岸寻宝':t?EVENTS[t.event].name:'乘风赴岛');
    add(card,'p',t?.landed?b.site.clue:t?.bonus?'沿标记登岛，打开宝箱领取额外木料。':
      `${t?EVENTS[t.event].tip:'每趟遇到一种海上奇遇。'}也可直航登岛，按地标挖宝。`);
    add(card,'p',`开箱得 2 份木料。完成奇遇多得 1 份${d.gems.length<3?'，并必得一件新珍宝。':'。'}`);
    add(card,'p',`连续完成奇遇并开箱 ${d.streak} 趟 · 最长 ${d.best} 趟${d.best>=3?' · 庆典灯串已点亮':' · 连续 3 趟点亮庆典灯串'}`);
    if(this.active&&t){
      button(card,'继续本趟',()=>g.closeJournal()).id='island-resume';
      button(card,'暂离远航',()=>{g.closeJournal();g.freeMode();});
    }else button(card,t?'继续远航':'出发去风铃岛',()=>this.start()).id='island-start';
    if(d.built.includes('tent')&&!this.nearCamp&&!b.pending){
      button(card,'回到帐篷',()=>this.start(true)).id='island-return';
    }
    if(b.warning)add(parent,'p','无法写入存档或存档版本较新，进度可能无法保留。');
    button(parent,d.home.level?`风铃小筑 · ${d.home.level} 级　可领取 ${this.home.book.ready} 贝`:'家园 · 2 份木料搭建海风木屋',()=>g.openJournal('home'),'voyage-choice').id='home-link';
    button(parent,`海钓与渔市 · 营地经营　${d.fishery.coins} 贝`,()=>{
      document.querySelector('[data-journal-tab=fishing]').click();
    },'voyage-choice');
    add(parent,'h3',`营地建设　${d.built.length} / 3`,'equipment-heading');
    if(!this.nearCamp)add(parent,'p','登岛后靠近三色旗下的工作台即可建造。');
    for(const plan of PLANS){
      const done=d.built.includes(plan.id),need=plan.cost-d.wood;
      const row=button(parent,'',()=>{
        if(!this.nearCamp||!b.build(plan.id))return;
        g.chime(830);g.journal.render();
      },'voyage-choice island-plan');
      row.dataset.build=plan.id;row.disabled=done||!this.nearCamp||need>0;
      const title=add(row,'span',plan.name);add(title,'small',plan.detail);
      add(row,'b',done?'已建成':need>0?`还差 ${need} 木料`:`${this.nearCamp?'建造 · ':''}${plan.cost} 木料`);
    }
    add(parent,'h3',`稀有珍宝　${d.gems.length} / 3`,'equipment-heading');
    if(d.gems.length<3)add(parent,'p',d.misses>=2?'本趟宝箱必有新珍宝。':'直接登岛有 25% 的机会找到新珍宝，连续两趟没找到，下趟必得。');
    const cabinet=add(parent,'div','','island-gems');
    GEMS.forEach((gem,i)=>{
      const found=d.gems.includes(i);
      const tile=add(cabinet,'div','',found?'owned':'');
      const stone=add(tile,'i','');
      if(found)stone.style.color='#'+gem.color.toString(16);
      add(tile,'h3',gem.name);add(tile,'p',found?gem.story:'尚未找到');
      if(found&&d.built.includes('mast')){
        const btn=button(tile,d.lit===i?'塔灯已点亮':'点亮塔灯',()=>{b.light(i);g.journal.render();},'voyage-choice');
        btn.dataset.light=i;btn.setAttribute('aria-pressed',String(d.lit===i));
      }
    });
  }
  update(dt,prev){
    const g=this.g,b=this.book,r=this.ui.run;
    if(!b.data.trip)return;
    const event=b.advance(r,dt,prev,g.position,g.player.mode,g.player.speed,g.photoView().underwater);
    if(event==='ring'){g.chime(630);g.toast('穿风双环 · 再过一环');}
    if(event==='bonus')this.bonus();
    if(b.arrive(g.position,g.player.mode)){
      g.player.stop();g.chime(710);
      const choices=this.ui.show(`风铃岛 · ${b.site.name}`,b.site.clue);
      add($('voyage-body'),'p',b.data.trip.bonus?'奇遇奖励已装进宝箱。':'已登岛，本趟海上奇遇结束。');
      button(choices,'去找宝箱',()=>this.ui.dismiss()).id='island-land';
    }
  }
  bonus(){
    this.g.chime(945);this.g.toast('奇遇完成 · 登岛开箱领取奖励');
  }
  interact(){
    const g=this.g,b=this.book;
    if(this.canDive){b.reward();this.bonus();return;}
    if(this.ui.fishing.shop){g.openJournal('fishing');return;}
    if(this.home.action&&!b.canDig(g.position,g.player.mode)){this.home.open();return;}
    if(this.nearCamp){g.openJournal('island');return;}
    const result=b.dig(g.position,g.player.mode);
    if(!result)return;
    const gem=GEMS[result.gem];
    g.player.stop();g.chime(1120);
    const choices=this.ui.show(gem?`发现珍宝 · ${gem.name}`:'打开岛上的宝箱',
      `${gem?gem.story:''} 木料 +${result.wood}，现有 ${b.data.wood} 份。`);
    if(result.firstLights)add($('voyage-body'),'p','连续三趟完成奇遇！三色旗旁的庆典灯串已永久点亮。');
    else if(b.data.streak)add($('voyage-body'),'p',`奇遇连胜 ${b.data.streak} 趟 · 个人最佳 ${b.data.best} 趟`);
    add($('voyage-body'),'p',b.warning?'存储失败，本次进度可能无法保留。':
      b.data.built.length===3?'营地已建成。可以在营地页更换塔灯颜色。':'去三色旗下的工作台，用木料搭建营地。');
    button(choices,'前往工作台',()=>this.ui.dismiss()).id='island-bench';
    this.home.rewardLink(choices,'trip');
    if(!b.data.home.level&&b.data.wood>=2)button(choices,'用木料建房',()=>{this.ui.dismiss();g.openJournal('home');},'voyage-choice');
    button(choices,'再航行一趟',()=>this.start(),'voyage-choice');
    button(choices,'返回海滩',()=>this.ui.returnHome(),'text-button');
  }
  instruction(){
    const g=this.g,b=this.book,t=b.data.trip,r=this.ui.run;
    r.index=!t?3:t.landed?2:t.bonus?1:0;
    const camp={...CAMP,y:4.2};
    if(!t&&b.data.restaurant.level&&distance(g.position,RESTAURANT)<6.5){
      return [{...RESTAURANT,hideMarker:true},RESTAURANT.name,this.home.atDiner?'按 E 经营小馆':'靠近条纹篷下的餐台'];
    }
    if(!t&&b.data.home.level&&distance(g.position,HOUSE)<12){
      return [{...HOUSE,y:4,hideMarker:true},'风铃小筑',this.home.action?'按 E '+this.home.action:'靠近菜圃，或从木廊走进屋内'];
    }
    if(!t)return [camp,'风铃岛 · 营地',this.nearCamp?'按 E 查看建设与珍宝':'走到三色旗下的工作台'];
    if(t.landed){
      const site=b.site,exact=b.data.built.includes('mast');
      const landmark=[{x:-1.6,z:173},{x:28,z:172},{x:12,z:187}][t.site];
      const p=exact?site:landmark;
      return [{...p,name:exact?'宝箱':site.name,y:islandHeight(p.x,p.z)+(exact?.65:2)},
        `寻找${site.name}`,this.action==='挖出宝箱'?'按 E 或点下方按钮挖宝':exact?'塔灯已标出宝箱位置':site.clue];
    }
    if(t.bonus||distance(g.position,CAMP)<32){
      return [camp,'登上风铃岛',g.photoView().underwater?'按住空格或 ↑ 上浮，再上板':'直行到沙滩，靠岸后自动步行'];
    }
    const p=b.point(t.event===0?r.rings?43:62:52);
    const event=EVENTS[t.event];
    const dive=t.event===1&&g.photoView().underwater;
    const tip=t.event===2&&r.drift>0?`保持静浮 · ${(3-r.drift).toFixed(1)} 秒`:
      t.event===0?`冲浪穿环 ${r.rings} / 2 · 也可直航登岛`:event.tip;
    return [{...p,y:dive?-3:1.6,name:dive?'货箱':event.name},`可选 · ${event.name}`,tip];
  }
  hud(){
    const d=this.book.data;
    $('map-status').textContent=d.streak?`连胜 ${d.streak} 趟`:'风铃岛';
    $('best-time').textContent=`木料 ${d.wood} · 珍宝 ${d.gems.length}/3`;
  }
  drawLand(ctx,mx,mz){
    ctx.save();ctx.fillStyle='#e3d39b';ctx.strokeStyle='#fff1be';ctx.lineWidth=1.5;
    ctx.beginPath();ctx.ellipse(mx(CAMP.x),mz(CAMP.z),Math.abs(mx(RADII.x)-mx(0)),Math.abs(mz(RADII.z)-mz(0)),0,0,Math.PI*2);
    ctx.fill();ctx.stroke();ctx.restore();
  }
  drawRoute(ctx,mx,mz){
    const b=this.book;
    if(!b.data.trip||b.data.trip.landed)return;
    const start=b.point(88);
    ctx.beginPath();ctx.moveTo(mx(start.x),mz(start.z));ctx.lineTo(mx(CAMP.x),mz(CAMP.z));ctx.stroke();
  }
}
