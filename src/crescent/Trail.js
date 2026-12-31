// Store metres and simulation seconds. Keep a bounded trace even on long detours.
const LIMIT=480;
const round=x=>Math.round(x*100)/100;
export function sampleTrail(run,pos,finish=false){
  const trail=run.trail,at=round(run.elapsed);
  const last=trail.at(-1);
  if(last&&at<=last[0])return;
  if(!finish&&last&&at-last[0]<run.interval)return;
  if(trail.length>=LIMIT){
    run.trail=trail.filter((_,i)=>i%2===0);
    run.interval*=2;
  }
  run.trail.push([at,round(pos.x),round(pos.z)]);
}
export function validTrail(points,total){
  return Array.isArray(points)&&points.length>=2&&points.length<=LIMIT&&points[0]?.[0]===0&&
    points.every((p,i)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&
      p[0]>(points[i-1]?.[0]??-1)&&Math.abs(p[1])<=350&&p[2]>=-250&&p[2]<=480)&&
    Math.abs(points.at(-1)[0]-total)<.011;
}
export function trailPoint(points,t){
  if(!points?.length||t<0||t>points.at(-1)[0])return null;
  let lo=0,hi=points.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(points[mid][0]<t)lo=mid;
    else hi=mid;
  }
  const [t0,x,z]=points[lo],[t1,x1,z1]=points[hi],u=(t-t0)/(t1-t0);
  return {x:x+(x1-x)*u,z:z+(z1-z)*u,yaw:Math.atan2(x1-x,z1-z)};
}
