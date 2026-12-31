import {CROPS,GUESTS,TASKS,TIERS} from './Yard.js';

const make=(parent,tag,text,cls='')=>{
  const el=document.createElement(tag);el.className=cls;el.textContent=text;parent.append(el);return el;
};
const duration=ms=>ms<60000?`${Math.ceil(ms/1000)} 秒`:`${Math.ceil(ms/60000)} 分钟`;
const cropName=i=>CROPS[i].name;
function fruit(parent,i){
  const shape=make(parent,'i','','produce crop-'+i);
  shape.setAttribute('aria-hidden','true');
}
export class YardUI{
  constructor(home){
    this.home=home;this.yard=home.island.book.yard;this.seed=0;this.note='';
  }
  tick(){
    const y=this.yard,today=y.data.today;
    if(this.day!==today.day){this.note='新的一天，海鸟捎来了新的委托。';this.home.g.journal.render();return;}
    const now=y.clock();
    y.data.plots.forEach((p,i)=>{
      if(!p)return;
      const label=document.getElementById('garden-time-'+i);
      if(!label)return;
      if(now>=p.end){this.home.g.journal.render();return;}
      const text=duration(p.end-now)+' 后成熟';
      if(label.textContent!==text)label.textContent=text;
    });
  }
  render(parent){
    const home=this.home,g=home.g,y=this.yard,d=y.data,t=d.today,guest=GUESTS[t.guest];
    const panel=make(parent,'div','','garden');
    this.day=t.day;
    const action=(parent,text,fn,disabled=false,note='')=>{
      const btn=make(parent,'button',text);btn.disabled=disabled;
      btn.onclick=()=>{
        if(!btn.isConnected)return;
        if(y.sync()){this.note='今天的委托已更新，请重新选择。';g.journal.render();return;}
        if(fn()){this.note=note;g.journal.render();}
      };
      return btn;
    };
    const heading=make(panel,'div','','garden-head');
    make(heading,'h3','海风菜圃');
    const stock=make(heading,'span','');
    d.stock.forEach((n,i)=>{fruit(stock,i);make(stock,'b',String(n)).title=cropName(i);});
    const status=make(panel,'p',this.note||'先选种子，再点空地。种子免费，离线也会生长，成熟后不会枯萎。');
    status.setAttribute('role','status');
    const seeds=make(panel,'div','','garden-grid seeds');
    CROPS.forEach((crop,i)=>{
      const btn=action(seeds,'',()=>{this.seed=i;return true;},false,`已选${crop.name}，点空地播种。`);
      btn.dataset.seed=i;btn.setAttribute('aria-pressed',String(i===this.seed));
      fruit(btn,i);make(btn,'b',crop.name);make(btn,'small',`${duration(crop.ms)} · 收 ${crop.count+Number(y.tier===3)} 份`);
    });
    const plots=make(panel,'div','','garden-grid plots');
    const now=y.clock();
    d.plots.forEach((p,i)=>{
      const open=i<y.level,ready=p&&p.end<=now;
      const plot=make(plots,'div','',ready?'ripe':'');
      make(plot,'small',`田 ${i+1}　${open?p?cropName(p.crop):'空地':'未开放'}`);
      if(!open){make(plot,'span',`${i+1} 级房屋开放`);return;}
      if(!p){action(plot,'播种',()=>y.plant(i,this.seed),false,'播下种子了。每块田可以浇水一次。').dataset.plant=i;return;}
      if(ready){action(plot,'收获',()=>y.pick(i),false,`${cropName(p.crop)}已收入篮子，可喂团子、招待海鸟或装箱。`).dataset.pick=i;return;}
      make(plot,'span',duration(p.end-now)+' 后成熟').id='garden-time-'+i;
      action(plot,p.watered?'已浇水':'浇水',()=>y.water(i),p.watered,y.tier>=2?'剩余生长时间缩至三分之一。':'剩余生长时间减半。').dataset.water=i;
    });
    action(panel,'三种作物各装 1 份 · 售 5 贝',()=>y.pack(),d.stock.some(n=>!n),'果蔬箱售出，收入 5 贝。').id='garden-pack';
    const pair=make(panel,'div','','garden-pair');
    const pet=make(pair,'section','','bunny');
    const tier=y.tier,goal=TIERS[tier+1];
    make(pet,'small',`岛兔　/　${TIERS[tier].name}`);
    make(pet,'h3',`团子　${d.bond} / 18`);
    const bar=make(pet,'progress','');bar.max=18;bar.value=d.bond;bar.setAttribute('aria-label','亲密度');
    make(pet,'p',goal?`亲密度 ${goal.at}：${goal.gift}`:'挚友 · 浇水加速，每块田多收 1 份。');
    if(goal){
      action(pet,t.pet?'今天摸过啦':'摸摸 +1',()=>y.pet(),t.pet).id='garden-pet';
      make(pet,'p',`喂食　${t.feeds} / 3 次 · 每次消耗 1 份`);
      const food=make(pet,'div','','feed-list');
      CROPS.forEach((c,i)=>{
        const btn=action(food,`+${Math.min(18-d.bond,i+1)}`,()=>y.pet(i),!d.stock[i]||t.feeds>=3);
        btn.dataset.feed=i;btn.setAttribute('aria-label',`喂团子${c.name}`);fruit(btn,i);btn.prepend(btn.lastChild);
      });
    }
    const bird=make(pair,'section','','postcard');
    make(bird,'small',`今日来客　/　邮戳 ${d.stamps.filter(Boolean).length} / 3`);
    make(bird,'h3',guest.name);make(bird,'p',t.served?guest.reply:guest.quote);
    if(t.served)make(bird,'b','今日已招待 · 邮戳已收藏');
    else for(const i of new Set([t.guest,0])){
      const pay=i===t.guest?10:5;
      action(bird,`送 1 份${cropName(i)} · 得 ${pay} 贝`,()=>y.serve(t.day,i),!d.stock[i],`海鸟送来 ${pay} 贝。`).dataset.serve=i;
    }
    const stamps=make(bird,'div','','stamps');
    GUESTS.forEach((v,i)=>make(stamps,'span',v.name.split(' · ')[0],d.stamps[i]?'inked':''));
    make(panel,'h3','今日委托');make(panel,'p','自动记录进度，本地午夜换新。领取后贝币可在渔市、船坞和家园使用。');
    for(const task of TASKS){
      const {id,pay,goal}=task,done=t.claimed.includes(id),n=t.progress[id];
      const row=make(panel,'div','','garden-task');
      make(row,'b',task.name);make(row,'small',`${n}/${goal} · ${pay} 贝`);
      const btn=action(row,done?'已领':n===goal?'领取':id==='fish'?'去海钓':id==='trip'?'去远航':'待收获',()=>{
        if(n===goal)return y.claim(t.day,id);
        if(id==='fish')g.openJournal('fishing');
        if(id==='trip')home.island.start();
      },done||id==='pick'&&n<goal,`委托已完成，收入 ${pay} 贝。`);
      btn.dataset.task=id;
    }
  }
}
