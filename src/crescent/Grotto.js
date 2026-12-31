export const BUOY={x:137,z:170,name:'月轮潜标'};
export const ENTRY={x:137,y:-10.3,z:179,name:'潮纹碑'};
export const GATE={x:137,y:-10.6,z:186,name:'月轮石门'};
export const VAULT={x:137,y:-11,z:193,name:'星砂宝匣'};
export const EXIT={...ENTRY,name:'石窟出口'};
export const TIDES=[
  {name:'气泡泉',detail:'读碑时气瓶补满'},
  {name:'海底暖流',detail:'潜泳速度提高 30%'},
  {name:'星砂潮',detail:'不用提示或重置，交付多得 10 贝'},
];
export const JEWELS=[
  {id:'jade',name:'潮生玉',pay:32,color:0x44ffd5,note:'通透的玉心里藏着一道退潮线。'},
  {id:'amber',name:'日轮珀',pay:42,color:0xffad39,note:'对着阳光，三道金环会连成一轮日晕。'},
  {id:'moon',name:'月蚀晶',pay:65,color:0xdf89ff,note:'石门中央缺失的紫色晶核，入夜仍会发光。'},
];
export const SIGNS=['日','月','星'];
export function readGrotto(raw){
  const runs=Number.isSafeInteger(raw?.runs)&&raw.runs>0?raw.runs:0;
  return {
    runs,misses:Number.isInteger(raw?.misses)?Math.max(0,Math.min(raw.misses,runs,2)):0,
    items:JEWELS.filter(j=>Array.isArray(raw?.items)&&raw.items.includes(j.id)).map(j=>j.id).slice(0,runs),
    best:runs&&Number.isFinite(raw?.best)&&raw.best>0?raw.best:null,
  };
}
export function expedition(rand=Math.random){
  const roll=()=>Math.floor(rand()*3);
  const goal=[roll(),roll(),roll()];
  const moves=[roll(),roll(),roll()];
  if(moves[0]+moves[1]+moves[2]<2)moves[0]=2;
  const start=goal.map((v,i)=>(v+6-moves[i]-moves[(i+2)%3])%3);
  return {tide:roll(),goal,start,dials:[...start],assisted:false,steps:0,opened:false,read:false,inside:false};
}
export function turnDial(c,i){
  if(!c.read||c.opened||![0,1,2].includes(i))return;
  for(const j of [i,(i+1)%3])c.dials[j]=(c.dials[j]+1)%3;
  c.steps++;
}
export const matches=c=>c.dials.every((v,i)=>v===c.goal[i]);
export function nextDial(c){
  // A wheel advances itself and its clockwise neighbour. Three turns cancel.
  const [a,b,d]=c.goal.map((v,i)=>v-c.dials[i]);
  return [a+b-d,b+d-a,d+a-b].findIndex(n=>n%3!==0);
}
export function openGate(c){
  if(!c.read||c.opened||!matches(c))return false;
  c.opened=true;return true;
}
export function grottoPay(r){
  if(!r.cargo.length)return 0;
  return JEWELS[r.cargo[0]].pay+(r.cave.tide===2&&!r.cave.assisted?10:0);
}
export function deposit(r,d){
  const prize=JEWELS[r.cargo[0]];
  if(!d.items.includes(prize.id))d.items.push(prize.id);
  d.runs++;d.misses=prize.id==='moon'?0:d.misses+1;
  d.best=Math.min(d.best??Infinity,r.elapsed);
}
export function caveTarget(r){
  if(r.home||r.cargo.length)return r.cave.inside?EXIT:r.anchor;
  return !r.cave.read?ENTRY:!r.cave.opened||!r.cave.inside?GATE:VAULT;
}
export function caveAction(r,p){
  const c=r.cave;
  const near=t=>Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z)<3;
  if(!c.read&&near(ENTRY))return '读取潮纹';
  if(c.read&&!c.opened&&near(GATE))return '转动月轮';
  if(c.opened&&!r.cargo.length&&c.inside&&near(VAULT))return '开启宝匣';
  return null;
}
export function explore(r,p,record,random=Math.random){
  if(r.phase!=='diving')return;
  const c=r.cave;
  switch(caveAction(r,p)){
    case '读取潮纹':
      c.read=true;
      r.oxygen=c.tide===0?r.maxAir:Math.min(r.maxAir,r.oxygen+12);
      r.warned=false;r.home=false;
      return 'inscription';
    case '转动月轮':return 'puzzle';
    case '开启宝匣':{
      const roll=random();
      const i=record.misses>=2||roll<.2?2:roll<.6?0:1;
      r.cargo.push(i);r.home=true;
      return JEWELS[i];
    }
  }
}

// The chamber has one entrance. The swim camera, not the feet, must clear the lintel.
export function constrainCave(c,p,prev,eyeHeight){
  const mouth=ENTRY.z+2,half=3.65,roof=-8.1;
  if(c.inside){
    p.x=Math.max(ENTRY.x-half,Math.min(ENTRY.x+half,p.x));
    p.y=Math.min(p.y,roof-eyeHeight);
    p.z=Math.min(p.z,c.opened?VAULT.z+1.6:GATE.z-.85);
    if(p.z<mouth)c.inside=false;
  }else if(p.z>=mouth&&p.z<VAULT.z+4&&Math.abs(p.x-ENTRY.x)<6.5){
    if(prev.z<mouth&&Math.abs(p.x-ENTRY.x)<=half&&p.y+eyeHeight<=roof){
      c.inside=true;
    }else if(p.y+eyeHeight< -4.6){
      if(prev.z<mouth||prev.z>=VAULT.z+4||Math.abs(prev.x-ENTRY.x)>=6.5){
        p.x=prev.x;p.z=prev.z;
      }else p.y=-4.6-eyeHeight;
    }
  }
}
