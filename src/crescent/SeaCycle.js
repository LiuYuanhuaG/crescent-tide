// Real simulation seconds: hold the view, then ease into the next sea state.
export const SEAS = [
  {name:'午后晴湾',weather:0,time:15.5,wind:7,chop:.9,swell:.68},
  {name:'起风',weather:2,time:16.4,wind:9,chop:1.1,swell:1.05},
  {name:'阴云涌浪',weather:3,time:16.9,wind:11.5,chop:1.32,swell:1.48},
  {name:'晚霞',weather:1,time:17.7,wind:5,chop:.68,swell:.46},
];
const HOLD=60, CHANGE=20;
export class SeaCycle {
  constructor(){
    this.index=0;this.age=0;this.from=null;this.blend=0;
  }
  get next(){return SEAS[(this.index+1)%SEAS.length];}
  get title(){return this.from?`转向${this.next.name}`:SEAS[this.index].name;}
  advance(settings){
    if(this.from)return;
    this.from={...settings};this.age=HOLD;
  }
  update(dt,settings){
    if(dt<=0)return null;
    if(!this.from&&this.age+dt<HOLD){this.age+=dt;return null;}
    if(!this.from){
      dt-=HOLD-this.age;
      this.advance(settings);
    }
    this.age+=dt;
    const u=Math.min(1,(this.age-HOLD)/CHANGE),blend=u*u*(3-2*u);
    this.blend=blend;
    const a=this.from,b=this.next;
    for(const k of ['wind','chop','swell','time'])settings[k]=a[k]+(b[k]-a[k])*blend;
    settings.weather=blend<.5?a.weather:b.weather;
    if(u===1){
      this.age=0;this.from=null;this.index=(this.index+1)%SEAS.length;
    }
    return {from:a.weather,to:b.weather,blend};
  }
}
