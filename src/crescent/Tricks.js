// The board spins under a stable view. Steering the view alone never earns a trick.
export class Tricks {
  constructor(){this.reset();}
  reset(){
    this.air=0;this.duration=0;this.lift=0;this.rotation=0;this.recover=0;
    this.combo=0;this.streakTime=0;this.score=0;this.peak=0;this.count=0;
    this.arc=0;this.lastSide=0;this.stance=0;this.held=false;this.hint='';
  }
  get airborne(){return this.air>0;}
  award(name,base){
    this.combo=Math.min(4,this.combo+1);this.peak=Math.max(this.peak,this.combo);
    this.count++;this.streakTime=5;
    const points=base*this.combo;
    this.score+=points;this.hint=`${name} +${points}`;
    return {name,points};
  }
  update(dt,p,turn,jump){
    if(dt<=0)return;
    this.recover=Math.max(0,this.recover-dt);
    this.streakTime=Math.max(0,this.streakTime-dt);
    if(!this.streakTime){this.combo=0;this.hint='';}
    const launch=jump&&!this.held;
    this.held=jump;
    if(p.mode!=='surf'||!p.boardEquipped){
      this.air=this.lift=this.rotation=this.stance=this.arc=this.combo=this.lastSide=this.streakTime=0;
      this.hint='';return;
    }
    if(launch&&!this.airborne&&!this.recover&&p.speed>=5&&p.depth>1.6){
      this.duration=.95+Math.min(.22,p.flow*.6);
      this.air=this.duration;this.arc=0;this.lastSide=0;
    }
    if(this.airborne){
      const flight=Math.min(this.air,dt);
      this.air=Math.max(0,this.air-dt);
      const progress=1-this.air/this.duration;
      this.lift=4*progress*(1-progress)*this.duration*this.duration*1.55;
      this.rotation=Math.max(-360,Math.min(360,this.rotation+turn*410*flight));
      if(this.airborne)return;
      const angle=Math.abs(this.rotation),halves=Math.round(angle/180);
      this.recover=.8;this.rotation=0;
      if(Math.abs(angle-halves*180)>35){
        this.combo=0;this.streakTime=1.4;this.hint='落水失衡 · 对齐 180° 或 360°';
        p.speed*=.55;p.vx*=.55;p.vz*=.55;
        return {name:this.hint,points:0,landed:true};
      }
      if(halves===1)this.stance=180-this.stance;
      return {...this.award(['腾空','半转 180°','整转 360°'][halves],[80,180,320][halves]),landed:true};
    }
    if(p.speed<4||!turn){this.arc=0;return;}
    if(Math.sign(this.arc)!==turn)this.arc=0;
    this.arc+=turn*dt*(.7+Math.min(10,p.speed)*.055);
    if(Math.abs(this.arc)>=Math.PI/4&&turn!==this.lastSide){
      this.lastSide=turn;this.arc=0;
      return this.award(turn>0?'左刻浪':'右刻浪',65);
    }
  }
}
