import {REGULARS,LETTER_GIFT,WISHES,currentStreak} from './Festival.js';
import {ROUND_SIZE,SIGN_ROUNDS,SIGN_GIFT,MOVE_LIMIT,PAIRS} from './NightMarket.js';
import {GUESTS} from './Yard.js';
import {theme,weekLabel,ranking,points,prize,WEEK_GIFT} from './TideWeek.js';

const add=(parent,tag,text='',cls='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
};
function button(parent,text,fn){
  const b=add(parent,'button',text);
  b.onclick=()=>{if(b.isConnected)fn();};return b;
}
function renderWeek(board,home,jump,receipt=''){
  const r=home.island.book.restaurant,w=r.data.week,goal=theme(w.id),pay=prize(w);
  board.replaceChildren();
  const top=add(board,'div','','week-row');
  const title=add(top,'div');
  add(title,'small',`潮汐周榜　/　${weekLabel(w.id)}`);
  add(title,'h3',goal.name);
  add(top,'b',`${points(w)} 分`,'week-score');
  const targets=add(board,'div','','week-goals');
  for(const [key,label,target] of [['walkins','散客售出','.recipe-grid'],['tables','预约上菜','.restaurant-orders'],['wins','翻灯获胜','.fest-night']]){
    const done=w[key]>=goal[key],locked=key==='wins'&&r.data.night.sold<ROUND_SIZE;
    const tile=button(targets,'',()=>{
      if(locked)jump('diner','.recipe-grid');
      else if(key==='wins')document.querySelector(target).scrollIntoView({block:'center'});
      else jump('diner',target);
    });
    tile.dataset.weekTask=key;
    add(tile,'span',label);
    add(tile,'b',`${w[key]} / ${goal[key]}`);
    const bar=add(tile,'progress');bar.max=goal[key];bar.value=w[key];bar.setAttribute('aria-label',label);
    add(tile,'small',done?'✓ 已达标':locked?`再卖 ${ROUND_SIZE-r.data.night.sold} 份`:'去完成 ›');
  }
  const actions=add(board,'div','','week-row');
  add(actions,'span',receipt||(w.claimed?'本周奖励已领，还能继续冲榜。':`三项达标得 ${WEEK_GIFT} 贝 · 周一换题`)).setAttribute('role','status');
  if(pay){
    button(actions,`${w.pending?'含往期 · ':''}领取 ${pay} 贝`,()=>{
      const paid=r.claimWeek(w.id);
      if(paid)home.g.chime(940);
      home.g.journal.render();
      const updated=document.querySelector('.tide-week');
      renderWeek(updated,home,jump,paid?`已收下 ${paid} 贝，余额 ${r.wallet.coins} 贝。`:'已换周，请查看本周目标。');
      updated.scrollIntoView({block:'center'});
    }).id='week-claim';
  }
  const list=add(board,'div','','week-rank');
  add(list,'b','个人前三');
  const ranks=ranking(w);
  if(!ranks.length)add(list,'span','完成一次上菜、售卖或翻灯获胜即可上榜。');
  ranks.forEach(({id,score},i)=>{
    add(list,'span',`${i+1}　${id===w.id?'本周':weekLabel(id).split(' – ')[0]} · ${score} 分`,id===w.id?'current':'');
  });
  add(board,'small','散客每份 2 分，预约每桌 6 分，翻灯每胜 4 分。本周最快一局比 7 次每少一次加 3 分。');
}
function renderMarket(panel,home,jump){
  const {g,island}=home,r=island.book.restaurant,n=r.data.night,p=r.pairs;
  const rounds=Math.floor(n.sold/ROUND_SIZE),ready=rounds>=SIGN_ROUNDS&&!n.claimed;
  const market=add(panel,'section','','fest-night');
  const header=add(market,'div','','night-row');
  add(header,'small',`风铃岛夜市　/　散客 ${n.sold} 份 · ${rounds} 轮`);
  add(header,'small',n.claimed?'灯牌已挂起':ready?'灯牌待领取':`再卖 ${SIGN_ROUNDS*ROUND_SIZE-n.sold} 份得灯牌`);
  const refresh=()=>{
    g.journal.render();
    document.querySelector('.fest-night').scrollIntoView({block:'center'});
  };
  const wish=p?.wish??(r.stage===3?r.data.festival.wish:0);
  market.style.setProperty('--glow','#'+WISHES[wish].color.toString(16));
  if(p){
    const faces=[['海莓','🍓'],['萝卜','🥕'],['金瓜','🎃'],[WISHES[wish].name,'🏮']];
    const title=add(market,'div','','night-row');
    add(title,'h3',`翻灯配对 · ${WISHES[wish].name}`);
    const status=add(title,'span');status.setAttribute('role','status');
    const board=add(market,'div','','night-board');
    const tiles=p.cards.map((_,i)=>{
      const tile=button(board,'',()=>{
        const before=p.matched.size;
        if(!r.flipCard(i))return;
        if(p.matched.size>before)g.chime(p.won?980:740);
        paint();
        if(p.won)renderWeek(panel.querySelector('.tide-week'),home,jump);
      });
      tile.dataset.tile=i;return tile;
    });
    const tip=add(market,'span','','night-tip');tip.setAttribute('role','status');
    const controls=add(market,'div','','night-row');
    button(controls,'返回夜市',()=>{r.pairs=null;refresh();}).id='night-exit';
    const week=button(controls,'',()=>panel.querySelector('.tide-week').scrollIntoView({block:'center'}));
    week.id='night-week';
    const retry=button(controls,'再来一局',()=>{r.startPairs();refresh();});retry.id='night-retry';
    function paint(){
      status.textContent=`已配 ${p.matched.size/2}/${PAIRS}　剩 ${MOVE_LIMIT-p.moves} 次`;
      retry.hidden=!p.over;
      week.hidden=!p.won;
      if(p.won)week.textContent=prize(r.data.week)?'领周奖 ›':'查看周榜 ›';
      tip.textContent=p.won?`点亮${WISHES[wish].name}挂饰！本局 ${p.moves} 次 · 最佳 ${n.records[wish]} 次`:
        p.over?'灯会散场了。看看没配上的牌，再试一次吧。':
        p.open.length===2?'记住这两盏灯，点牌继续。':`每次翻两盏，${MOVE_LIMIT} 次内找齐 ${PAIRS} 对相同图案。`;
      tiles.forEach((tile,i)=>{
        const hit=p.matched.has(i),up=hit||p.open.includes(i)||p.over;
        const face=p.cards[i],[name,icon]=faces[face];
        const label=face<3&&r.camp.yard.stamps[face]?GUESTS[face].name.split(' · ')[0]:name;
        tile.className=hit?'matched':up?'turned':'';
        tile.disabled=p.over||hit||p.open.length===1&&p.open[0]===i;
        tile.setAttribute('aria-label',`${i+1} 号灯 · ${up?label:'未翻开'}${hit?' · 已配对':''}`);
        tile.replaceChildren();
        add(tile,'i',up?icon:'',up?'':'paper-lamp');
        add(tile,'small',up?label:String(i+1).padStart(2,'0'));
      });
    }
    paint();return;
  }
  add(market,'h3','翻灯配对');
  add(market,'span',rounds?'每种灯色赢一局，餐台就多一枚挂饰。三星后可在下方换灯色。':
    `卖给散客 ${ROUND_SIZE} 份成品开启翻灯，累计 ${SIGN_ROUNDS} 轮领灯牌和 ${SIGN_GIFT} 贝。进度跨日保留。`);
  const shelf=add(market,'div','','night-records');
  WISHES.forEach(({name,color},i)=>{
    const mark=add(shelf,'span',`${name} · ${n.records[i]?n.records[i]+' 次':i&&r.stage<3?'三星开放':'待点亮'}`);
    if(n.records[i])mark.style.color='#'+color.toString(16);
  });
  const actions=add(market,'div','','night-row');
  if(rounds)button(actions,'开始翻灯',()=>{if(r.startPairs())refresh();}).id='fest-pairs';
  if(ready)button(actions,`领灯牌 · ${SIGN_GIFT} 贝`,()=>{
    if(r.claimNightMarket()){g.chime(920);refresh();}
  }).id='fest-night-claim';
  button(actions,'去卖散客',()=>jump('diner','.recipe-grid')).id='fest-night-go';
}
export function renderFestival(parent,home){
  const {g,island}=home,r=island.book.restaurant,c=r.camp,f=r.data.festival;
  const today=c.yard.today.day,done=f.last===today,stage=r.stage;
  const panel=add(parent,'div','','festival');
  const header=add(panel,'div','','fest-banner');
  add(header,'small',`风 铃 岛 节 庆　 /　 ${stage} 颗星已点亮`);
  add(header,'h3',done?'今日已开席，明天再会':r.data.level?'完成一桌预约，为小馆添星':'第一站 · 开张迎客');
  add(header,'span',`连续开席 ${currentStreak(f,today)} 天　·　最佳 ${f.best} 天`);
  const stars=add(header,'div','','fest-stars');stars.setAttribute('aria-hidden','true');
  for(let i=0;i<3;i++)add(stars,'i',i<stage?'★':'☆');
  add(panel,'p','每天完成一桌预约就算开席，散客不计。漏一天只重算连续天数，点亮的星和奖励都会保留。');
  const goals=add(panel,'div','','fest-goals');
  [
    ['开席彩旗','首次完成预约，餐台挂起彩旗'],
    ['海莓风铃冻','连续 2 天开席，集 1 枚邮戳'],
    ['海上祈愿灯','连续 3 天开席，集齐邮戳，远航奇遇 3 连胜'],
  ].forEach(([name,tip],i)=>{
    const card=add(goals,'section','',i<stage?'lit':'');
    add(card,'small',i<stage?'★ 已解锁':`☆ 第 ${i+1} 星`);add(card,'h3',name);add(card,'span',tip);
  });
  const paths=add(panel,'div','','fest-paths');
  const jump=(key,target)=>{
    document.getElementById('home-'+key).click();
    document.querySelector(target)?.scrollIntoView({block:'center'});
  };
  button(paths,r.data.level?(done?'回小馆':'去接待预约'):'筹备小馆',()=>jump('diner','.restaurant-panel')).id='fest-diner';
  button(paths,`庭院邮戳 ${c.yard.stamps.filter(Boolean).length}/3`,()=>jump('yard','.postcard')).id='fest-yard';
  button(paths,`远航 · 最佳 ${c.best} 连胜`,()=>island.start()).id='fest-trip';
  if(stage>=2)button(paths,'制作风铃冻',()=>jump('diner','#dish-jelly')).id='fest-jelly';
  if(stage>=2)button(paths,'潮汐周榜',()=>panel.querySelector('.tide-week').scrollIntoView({block:'center'})).id='fest-week';
  if(stage>=2)renderMarket(panel,home,jump);
  if(stage){
    const show=add(panel,'div','','fest-show');
    if(stage===3){
      add(show,'b','选一盏祈愿灯');
      WISHES.forEach(({name,color},i)=>{
        const b=button(show,name,()=>{if(r.wish(i))g.journal.render();});
        b.dataset.wish=i;b.style.setProperty('--wish','#'+color.toString(16).padStart(6,'0'));
        b.setAttribute('aria-pressed',String(i===f.wish));
      });
    }
    if(c.trip&&!c.trip.landed)add(show,'span','远航靠岸后即可观赏。');
    else button(show,r.data.night.claimed?'去看夜市灯牌':stage===3?'去餐台放灯':'去看彩旗',()=>home.visit(true)).id='fest-visit';
  }
  if(stage>=2)renderWeek(add(panel,'section','','tide-week'),home,jump);
  add(panel,'h3',`熟客来信　${f.visits.filter(n=>n===2).length} / ${REGULARS.length}`,'equipment-heading');
  add(panel,'p',`为同一位客人完成两次预约，就能拆信收下 ${LETTER_GIFT} 贝。`);
  const mail=add(panel,'div','','fest-mail');
  REGULARS.forEach(({name,letter},i)=>{
    const ready=f.visits[i]===2,read=f.claimed.includes(i);
    const card=add(mail,'section','',ready?'delivered':'');
    add(card,'b',name);
    if(read){add(card,'small',`已收下 ${LETTER_GIFT} 贝`);add(card,'span',letter);}
    else if(ready)button(card,`拆信 · ${LETTER_GIFT} 贝`,()=>{
      if(r.claimLetter(i)){g.chime(860);g.journal.render();document.querySelectorAll('.fest-mail section')[i].scrollIntoView({block:'nearest'});}
    }).dataset.letter=i;
    else add(card,'small',`已招待 ${f.visits[i]} / 2 次`);
  });
}
