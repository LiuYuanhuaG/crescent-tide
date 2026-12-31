import {RECIPES,RESTAURANT_LEVELS,DINERS,TIP,BONUS} from './Restaurant.js';
import {ANGLING,SPOTS} from './Fishing.js';
import {DIVE_SITES,METHODS} from './DiveCatch.js';
import {CROPS} from './Yard.js';
import {ROUND_SIZE,SIGN_ROUNDS} from './NightMarket.js';
import {points,prize} from './TideWeek.js';
const make=(parent,tag,text='',cls='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
};
const button=(parent,text,fn,disabled=false)=>{
  const el=make(parent,'button',text);el.disabled=disabled;
  el.onclick=()=>{if(el.isConnected)fn();};return el;
};
const dishArt={tart:'🥧',skewer:'🍢',grill:'🐟',chowder:'🍲',bass:'🎃',moonpot:'🌙',jelly:'🍮',prawn:'🍤',crab:'🦀',octopus:'🐙',urchin:'🥣'};
function catchHint(fish){
  const spots=SPOTS.filter(s=>s.common.includes(fish)||s.rare===fish);
  if(!spots.length)return `潜捕限定 · ${METHODS[DIVE_SITES[fish].method]}`;
  const bait=ANGLING[fish].rare?'稀有鱼':spots[0].common.indexOf(fish)===0?'虾饵':'亮片';
  return `${spots.length>1?'两个钓点':spots[0].name} · ${bait}`;
}
export class RestaurantUI{
  constructor(home){this.home=home;this.restaurant=home.island.book.restaurant;this.note='';}
  refresh(note=''){
    this.note=note;this.home.g.journal.render();
  }
  heat(panel,recipe,dock=null){
    const r=this.restaurant,dialog=this.home.g.journal.dialog;
    panel.replaceChildren();
    const pan=make(panel,'section','','cook-pan');
    make(pan,'small','潮汐小馆　/　掌勺');make(pan,'h3',recipe.name);
    make(pan,'p',`指针进入金色区域时出锅，小费 +${TIP} 贝。错过也能正常上菜。`);
    const track=make(pan,'div','','cook-track');
    const mark=make(track,'i');
    let hit=false;
    const start=performance.now();
    const frame=now=>{
      if(!dialog.open||!track.isConnected)return;
      const x=1-Math.abs(1-((now-start)/1500)%2);
      hit=x>=.58&&x<=.86;
      mark.style.left=`${100*x}%`;track.classList.toggle('perfect',hit);
      requestAnimationFrame(frame);
    };
    const finish=button(pan,'出锅',()=>{
      if(dock){dock(hit);return;}
      if(!r.cook(recipe.id,hit)){this.refresh('食材不足，请重新选择。');return;}
      this.refresh(`${recipe.name}已出锅${hit?'，完美火候！上菜时多收 '+TIP+' 贝。':'。'}`);
      document.querySelector(`[data-sell-dish="${recipe.id}"]`)?.scrollIntoView({block:'nearest'});
    });finish.id='cook-finish';
    button(pan,'取消 · 保留食材',()=>dock?dock(null):this.refresh('已取消，食材已保留。')).id='cook-cancel';
    pan.scrollIntoView({block:'center'});finish.focus({preventScroll:true});requestAnimationFrame(frame);
  }
  render(parent){
    const r=this.restaurant,g=this.home.g,d=r.data,c=r.camp;
    r.sync();
    const panel=make(parent,'div','','restaurant-panel');
    const head=make(panel,'div','','diner-head');
    const title=make(head,'div');make(title,'small','风铃岛　/　潮汐小馆');
    make(title,'h3',d.level?RESTAURANT_LEVELS[d.level].name:'筹备开张');
    make(title,'span',`木料 ${c.wood}　·　${r.wallet.coins} 贝　·　已售 ${d.sales} 份（预约 ${r.total}）`);
    if(d.level&&(!c.trip||c.trip.landed))button(head,'去餐台',()=>this.home.visit(true)).id='restaurant-visit';
    const next=RESTAURANT_LEVELS[d.level+1];
    if(next){
      const upgrade=make(panel,'div','','cook-upgrade');
      make(upgrade,'span',`${next.name} · ${next.detail}`);
      const btn=button(upgrade,`${d.level?'升级':'开张'} · ${next.wood} 木料 / ${next.price} 贝`,()=>{
        if(r.build())this.refresh(d.level===1?'小馆开张！第一桌想吃海莓派。':'新灶台已就绪。');
      },!r.canBuild());
      btn.id=d.level?'restaurant-upgrade':'restaurant-build';
    }
    if(!d.level){
      make(panel,'p',c.home.level<2?'先把木屋升到二级海景客舍。':'先种一田海莓，收获两份就够做第一桌。');
      if(c.wood<next.wood)button(panel,'远航找木料',()=>this.home.island.start());
      if(r.wallet.coins<next.price)button(panel,'海钓赚贝',()=>g.openJournal('fishing'));
      return;
    }
    const t=d.today;
    const status=make(panel,'p',this.note||`每日可换菜一次。预约加 ${BONUS} 贝，其他菜可卖给散客。成品可留到明天。`,'cook-note');
    status.setAttribute('role','status');
    const f=d.festival;
    button(panel,f.last===t.day?`今日已开席 · 连续 ${f.streak} 天 ›`:'完成预约点亮节庆星 ›',()=>{
      document.getElementById('home-festival').click();
      document.querySelector('.festival').scrollIntoView({block:'start'});
    }).id='diner-festival';
    if(r.stage>=2){
      const sold=d.night.sold;
      const label=!d.night.claimed&&sold>=ROUND_SIZE*SIGN_ROUNDS?'领取夜市灯牌':
        sold>=ROUND_SIZE?'翻灯配对':`再卖 ${ROUND_SIZE-sold} 份开翻灯`;
      button(panel,`夜市 · ${label} ›`,()=>{
        document.getElementById('home-festival').click();
        document.querySelector('.fest-night').scrollIntoView({block:'center'});
      }).id='diner-night';
      button(panel,prize(d.week)?'周榜 · 领奖 ›':`周榜 · ${points(d.week)} 分 ›`,()=>{
        document.getElementById('home-festival').click();
        document.querySelector('.tide-week').scrollIntoView({block:'center'});
      }).id='diner-week';
    }
    const sell=(id,order)=>{
      const stage=r.stage,letters=f.visits.filter(n=>n===2).length;
      const pay=r.serve(t.day,id,order);
      let note=pay?`${order?'预约已完成':'散客已结账'}，收入 ${pay} 贝。`:'预约或库存已变化，请重新选择。';
      if(r.stage>stage)note+=['','彩旗已挂起！','解锁海莓风铃冻！','可以去放祈愿灯了！'][r.stage];
      if(pay&&!order&&r.stage>=2)note+=d.night.sold%ROUND_SIZE===0?
        `夜市第 ${d.night.sold/ROUND_SIZE} 轮完成！`:`夜市散客 ${d.night.sold%ROUND_SIZE}/${ROUND_SIZE}。`;
      if(f.visits.filter(n=>n===2).length>letters)note+='节庆有新来信。';
      this.refresh(note);
      document.querySelector('.cook-note').scrollIntoView({block:'nearest'});
    };
    const tickets=make(panel,'div','','restaurant-orders');
    for(const row of t.tickets){
      const recipe=RECIPES.find(v=>v.id===row.id),ready=d.prepared[row.id]>0;
      const card=make(tickets,'section','','restaurant-ticket');
      make(card,'small',`今日预约　/　${DINERS[row.guest]}`);
      make(card,'h3',`${recipe.name}　${row.done?'已上菜':r.price(recipe)+BONUS+(d.perfect[row.id]?TIP:0)+' 贝'}`);
      if(row.done)continue;
      if(!ready){
        const state=r.ingredientState(recipe),{fish,crop,count}=recipe;
        const needs=[];
        if(fish!==undefined)needs.push(`${ANGLING[fish].name} ${state.fish}/1`);
        if(crop!==undefined)needs.push(`${CROPS[crop].name} ${state.crop}/${count}`);
        make(card,'p',`备料 · ${needs.join('　')}`);
      }
      button(card,ready?'上菜结账':'查看食谱',()=>{
        if(ready)sell(row.id,true);
        else document.getElementById('dish-'+row.id).scrollIntoView({block:'center'});
      }).dataset.order=row.id;
      button(card,t.swapped?'今日已换菜':'换一道菜',()=>{
        if(r.swap(t.day,row.id))this.refresh('已更换预约菜品。');
      },t.swapped).dataset.swap=row.id;
    }
    const bar=make(panel,'div','','menu-head');make(bar,'h3',`料理台　${r.menu.length} / ${RECIPES.length}`);
    button(bar,'去菜圃',()=>document.getElementById('home-yard').click());
    button(bar,'去海钓',()=>g.openJournal('fishing'));
    const grid=make(panel,'div','','recipe-grid');
    for(const recipe of RECIPES){
      const {id,level,name,crop,count,fish,gem}=recipe,locked=!r.available(id),state=r.ingredientState(recipe);
      const order=t.tickets.some(v=>v.id===id&&!v.done),stock=d.prepared[id];
      const card=make(grid,'section','',`recipe-card${locked?' locked':order?' requested':''}`);card.id='dish-'+id;
      const hint=recipe.festival?'节庆二星 · 连续开席 2 天和 1 枚邮戳':level>d.level?`灶台 ${level} 级开放`:'收集月蚀晶解锁';
      make(card,'small',locked?hint:`${order?'预约':'散客'} · ${r.price(recipe)+(order?BONUS:0)} 贝`);
      const heading=make(card,'h3',name);
      const icon=make(heading,'i',dishArt[id]);icon.setAttribute('aria-hidden','true');heading.prepend(icon);
      const needs=[];
      if(crop!==undefined)needs.push(`${CROPS[crop].name} ${state.crop}/${count}`);
      if(fish!==undefined)needs.push(`${ANGLING[fish].name} ${state.fish}/1`);
      make(card,'span',needs.join(' · '));
      if(!locked&&fish!==undefined&&!state.fish){
        const site=DIVE_SITES[fish];
        make(card,'small',catchHint(fish),'recipe-source');
        button(card,`潜水 · ${site.name}`,()=>g.voyage.fishing.startDive(site.id)).dataset.supplyFish=fish;
      }
      if(!locked&&crop!==undefined&&state.crop<count){
        button(card,`去种${CROPS[crop].name}`,()=>{
          this.home.garden.seed=crop;document.getElementById('home-yard').click();
          document.querySelector('.plots').scrollIntoView({block:'center'});
        }).dataset.supplyCrop=crop;
      }
      if(gem)make(card,'small','月轮石窟 · 月蚀晶不消耗');
      button(card,locked?'未解锁':state.ok?'开始料理':'食材不足',()=>this.heat(panel,recipe),locked||!state.ok).dataset.cook=id;
      if(!stock)continue;
      const pay=r.price(recipe)+(order?BONUS:0)+(d.perfect[id]?TIP:0);
      button(card,`${order?'上菜':'售出'} ${pay} 贝 · 存 ${stock}`,()=>sell(id,order)).dataset.sellDish=id;
    }
  }
}
