export const ROUND_SIZE=3, SIGN_ROUNDS=3, SIGN_GIFT=10;
export const PAIRS=4, MOVE_LIMIT=7;

export function readNight(raw,walkins,stage){
  const d={sold:0,claimed:false,records:[0,0,0]};
  if(stage<2||!Number.isSafeInteger(raw?.sold)||raw.sold<0)return d;
  d.sold=Math.min(raw.sold,Math.max(0,walkins));
  d.claimed=d.sold>=ROUND_SIZE*SIGN_ROUNDS&&raw.claimed===true;
  if(d.sold>=ROUND_SIZE){
    d.records=d.records.map((_,i)=>{
      const moves=raw.records?.[i];
      return (i===0||stage===3)&&Number.isInteger(moves)&&moves>=PAIRS&&moves<=MOVE_LIMIT?moves:0;
    });
  }
  return d;
}

// Keep missed pairs face up until the next pick, so there is no timer or input lock.
export class LanternPairs{
  constructor(wish,random=Math.random){
    this.wish=wish;this.moves=0;this.open=[];this.matched=new Set();
    this.cards=Array.from({length:PAIRS*2},(_,i)=>i%PAIRS);
    for(let i=this.cards.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [this.cards[i],this.cards[j]]=[this.cards[j],this.cards[i]];
    }
  }
  get won(){return this.matched.size===PAIRS*2;}
  get over(){return this.won||this.moves>=MOVE_LIMIT;}
  flip(i){
    if(this.over||!Number.isInteger(i)||i<0||i>=this.cards.length||this.matched.has(i))return false;
    if(this.open.length===2)this.open=[];
    if(this.open.includes(i))return false;
    this.open.push(i);
    if(this.open.length===2){
      this.moves++;
      if(this.cards[this.open[0]]===this.cards[i]){
        this.open.forEach(k=>this.matched.add(k));this.open=[];
      }
    }
    return true;
  }
}
