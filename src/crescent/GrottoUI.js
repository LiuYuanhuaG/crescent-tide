import {TIDES,SIGNS,ENTRY,GATE,EXIT,VAULT,turnDial,matches,nextDial,openGate} from './Grotto.js';
const $=id=>document.getElementById(id);
const sequence=a=>a.map(i=>SIGNS[i]).join(' · ');

export function operateGate(ui,r){
  const c=r.cave,g=ui.game;
  const choices=ui.show('月轮石门',`碑文　${sequence(c.goal)}`);
  const body=$('voyage-body');
  function add(parent,tag,text,cls){
    const node=document.createElement(tag);
    node.className=cls;node.textContent=text;parent.append(node);return node;
  }
  add(body,'p','点一轮，它和右边一轮同时前进。最右轮会带动最左轮。','');
  add(body,'small','日 → 月 → 星 → 日','');
  const row=add(body,'div','','moon-wheels');
  const wheels=SIGNS.map((_,i)=>{
    const wheel=add(row,'button','','');
    wheel.onclick=()=>{turnDial(c,i);g.chime(440+i*130);render();};
    return wheel;
  });
  const status=add(body,'div','','moon-status');
  const tools=add(body,'div','','moon-tools');
  const hint=add(tools,'button','提示一步','text-button');
  const reset=add(tools,'button','重置转轮','text-button');
  const submit=add(choices,'button','开启石门','primary');
  submit.id='moon-open';
  const render=()=>{
    wheels.forEach((w,i)=>{
      w.textContent=SIGNS[c.dials[i]];w.dataset.sign=c.dials[i];
      w.setAttribute('aria-label',`第 ${i+1} 轮：${w.textContent}`);
      w.classList.toggle('matched',c.dials[i]===c.goal[i]);
      w.classList.remove('suggested');
    });
    hint.disabled=matches(c);
    status.textContent=matches(c)?'三轮吻合，石门可以开启':`已转 ${c.steps} 次 · 金圈表示吻合`;
  };
  if(c.tide===2)add(body,'small','提示或重置会失去星砂潮额外的 10 贝。','');
  hint.id='moon-hint';reset.id='moon-reset';
  hint.onclick=()=>{
    c.assisted=true;render();
    const n=nextDial(c);
    if(n>=0){wheels[n].classList.add('suggested');status.textContent=`下一步：转第 ${n+1} 轮`;}
  };
  reset.onclick=()=>{c.assisted=true;c.dials=[...c.start];render();};
  submit.onclick=()=>{
    if(!openGate(c)){status.textContent='图案还没对齐，请对照碑文。';return;}
    ui.dismiss();g.chime(1050);g.toast('石门已打开 · 游向星砂宝匣');ui.hud();
  };
  add(choices,'button','暂时离开，保留进度','text-button').onclick=()=>ui.close();
  render();
}
export function grottoInstruction(r,p,eye,action){
  const name=p===ENTRY?'读碑 · 潜至 10 米':p===GATE?(r.cave.opened?'穿过石门':'解开月轮石门'):
    p===VAULT?'游入宝库 · 开匣':p===EXIT?'沿灯带游出石窟':'上浮 · 返回海燕号';
  const hint=p===r.anchor?'空格 / ↑ 上浮':eye.y>-8.1?'C / ↓ 下潜到洞口':p===EXIT?'先游出洞口再上浮':'沿光环前游';
  return [p,name,action?'按 E 或点下方按钮':`${hint} · ${r.steer?'W 前游':'H 对准目标'}`];
}
export function grottoHud(r){
  const c=r.cave;
  $('location-label').textContent='月轮石窟';
  $('map-status').textContent=c.read?sequence(c.goal):'等待解读';
  $('objective-stage').textContent=`${TIDES[c.tide].name} · ${r.cargo.length?'宝物已入袋':c.opened?'石门已开':c.read?sequence(c.goal):'月轮石窟'}`;
  document.querySelectorAll('.objective-progress span').forEach((el,i)=>el.classList.toggle('done',!![c.read,c.opened,r.cargo.length][i]));
}
