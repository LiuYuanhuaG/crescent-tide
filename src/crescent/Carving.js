import { COURSE } from './Race.js';

export const TURN_GOAL=35;
export const ENTRY_WIDTH=5;
export const ZONE_WIDTH=12;
export const ZONE_LENGTH=14;
const DEG=180/Math.PI;

// Coordinates along the incoming leg: start turning at the flag, finish before the buoy.
export function bend(start,gate,side){
  const end=COURSE[gate-1],yaw=Math.atan2(end.x-start.x,end.z-start.z);
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  return {gate,side,yaw,dx,dz,x:end.x-27*dx,z:end.z-27*dz};
}

export function bendPosition(zone,p){
  const x=p.x-zone.x,z=p.z-zone.z;
  return {along:x*zone.dx+z*zone.dz,across:x*zone.dz-z*zone.dx};
}

export function newTurn(){
  return {angle:0,best:0,entered:false,passed:false,speed:0};
}

// Only the steering applied by locomotion counts. Looking around adds no angle.
export function steer(zone,turn,prev,pos,surf,speed,steering){
  if(turn.passed)return;
  const a=bendPosition(zone,prev),b=bendPosition(zone,pos);
  if(!surf||speed<3||b.along<=a.along||Math.abs(b.across)>ZONE_WIDTH||b.along<0){
    turn.entered=false;turn.angle=0;return;
  }
  const travel=b.along-a.along;
  if(a.along<=0&&b.along>0){
    const across=a.across-a.along*(b.across-a.across)/travel;
    turn.entered=Math.abs(across)<=ENTRY_WIDTH;
  }
  if(!turn.entered)return;
  const inside=Math.min(b.along,ZONE_LENGTH)-Math.max(a.along,0);
  const delta=steering*zone.side*DEG*inside/travel;
  // Countersteering to align with the gate is safe once the requested arc is complete.
  if(delta<0&&turn.angle<TURN_GOAL)turn.angle=0;
  else if(delta>0)turn.angle+=delta;
  turn.best=Math.max(turn.best,turn.angle);
  if(b.along>=ZONE_LENGTH){
    turn.entered=false;
    turn.speed=speed;
    turn.passed=turn.angle>=TURN_GOAL;
  }
}
