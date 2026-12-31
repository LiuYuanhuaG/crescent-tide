import { COURSE, segmentDistance } from './Race.js';
import { bend, newTurn, steer } from './Carving.js';
import { sampleTrail, validTrail } from './Trail.js';

export const BEACON = { x:43, z:86 };
export const PORT = { x:81, z:16 };
export const PIER = { x:96, z:10 };
export const BEACH = { x:0, z:-33 };
export const BENDS=[bend(BEACON,4,1),bend(COURSE[3],5,-1)];
export const MID_SCHOOL = 6;
export const ROUTES = {
  near:{ name:'近线', gates:[3,6], radius:5 },
  outer:{ name:'外线', gates:[4,5], radius:8 },
};
export const HARBOR_KEY = 'crescent-tide-harbor-v1';
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
export const bearing = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
const validRoute = route => route === 'near' || route === 'outer';
const finiteScore = n => Number.isInteger(n) && n >= 50 && n <= 100;

// Only uninterrupted sprints compete. Story checkpoints never carry a clock.
export class Harbor {
  constructor(storage) {
    this.storage = storage;
    this.data = {version:1, repaired:false, delivered:false, bearings:0, storyRoute:null,
      storyErrors:[], records:{}, trails:{}, showTrail:true, twinWake:true, carve:null, silver:0, voyages:0};
    this.run = null;
    this.warning = false;
    try {
      const raw = JSON.parse(storage?.getItem(HARBOR_KEY) || 'null');
      if (raw?.version > 1) { this.warning = this.newer = true; return; }
      if (raw?.version !== 1) return;
      const d = this.data;
      d.bearings = [1,2,3].includes(raw.bearings) ? raw.bearings : 0;
      d.repaired = raw.repaired === true;
      d.delivered = d.repaired && raw.delivered === true;
      if (d.repaired && !d.delivered && validRoute(raw.storyRoute)) {
        d.storyRoute = raw.storyRoute;
        const errors = raw.storyErrors;
        if (Array.isArray(errors) && errors.length<=2 &&
            errors.every(n=>Number.isFinite(n)&&n>=0&&n<=ROUTES[d.storyRoute].radius)) d.storyErrors=errors;
      }
      if (finiteScore(raw.silver)) d.silver = raw.silver;
      d.showTrail=raw.showTrail!==false;
      d.twinWake=raw.twinWake!==false;
      if([0,1,2].includes(raw.carve))d.carve=raw.carve;
      if (Number.isSafeInteger(raw.voyages) && raw.voyages > 0) d.voyages = raw.voyages;
      for (const key of Object.keys(ROUTES)) {
        const rec = raw.records?.[key];
        if (Array.isArray(rec?.splits) && rec.splits.length === 3 &&
          rec.splits.every((n,i) => Number.isFinite(n) && n > (rec.splits[i-1] ?? 0)) &&
          [300,350,400].includes(rec.score)) d.records[key] = {splits:rec.splits, score:rec.score};
        if(d.records[key]&&validTrail(raw.trails?.[key],rec.splits[2]))d.trails[key]=raw.trails[key];
      }
    } catch { this.warning = true; }
  }
  save() {
    if (this.newer) return;
    try {
      this.storage.setItem(HARBOR_KEY,JSON.stringify(this.data));
      this.warning = false;
    } catch { this.warning = true; }
  }
  start(mode,route='near',practice=null) {
    if(mode==='fishing'){
      this.run={mode,phase:'fish',spot:0,line:null,practice:null,index:0};
      return true;
    }
    if(mode==='divecatch'){
      this.run={mode,phase:'swim',site:route||'shallows',index:0};
      return true;
    }
    if(mode==='treasure'||mode==='island'){
      this.run={mode,phase:'explore',index:0,practice:null,rings:0,drift:0};
      return true;
    }
    if (!['story','sprint','silver','carve'].includes(mode) || !validRoute(route)) return false;
    if(practice!==null&&(mode!=='carve'||![0,1].includes(practice)))return false;
    const d = this.data;
    if (mode === 'story' && d.delivered) return false;
    const story = mode === 'story';
    const path = story ? d.storyRoute : mode === 'silver' ? 'near' : mode==='carve'?'outer':route;
    const errors=story?[...d.storyErrors]:[];
    this.run = {mode, route:path, index:practice??errors.length,practice,
      phase:story && !d.repaired ? (d.bearings ? 'search' : 'listen') :
        !path ? 'choose' : mode === 'sprint' ? 'countdown' : 'sail',
      countdown:3, elapsed:0, splits:[], errors, photoId:null, photoScore:0,
      previous:mode === 'sprint' ? d.records[path] : null,
      score:errors.reduce((sum,n)=>sum+(n<=2?150:100),0)};
    if(mode==='carve')this.run.turns=BENDS.map(newTurn);
    if(mode==='sprint'){this.run.trail=[];this.run.interval=.2;}
    return true;
  }
  get gate() { return ROUTES[this.run?.route]?.gates[this.run?.index]; }
  get target() {
    const r = this.run;
    if (!r) return null;
    if (r.phase === 'listen') return PIER;
    if (r.phase === 'dive' || r.phase === 'choose' || r.phase === 'search') return BEACON;
    if (r.phase === 'photo') return null;
    return this.gate ? COURSE[this.gate-1] : PORT;
  }
  lock(which) {
    if (!['listen','search'].includes(this.run?.phase)) return;
    this.data.bearings |= which === PIER ? 1 : 2;
    this.run.phase = 'search';
    this.save();
  }
  repair(code) {
    if (this.run?.phase !== 'dive' || code !== '100') return false;
    this.data.repaired = true;
    this.run.phase = 'choose';
    this.save();
    return true;
  }
  choose(route) {
    if (this.run?.phase !== 'choose' || !validRoute(route)) return;
    this.data.storyRoute = this.run.route = route;
    this.run.phase = 'sail';
    this.save();
  }
  photograph(shot,id) {
    const r = this.run;
    if (r?.phase !== 'photo' || !shot.vortex || shot.species !== 0 || !finiteScore(shot.score)) return false;
    r.photoId = id; r.photoScore = shot.score;
    r.phase = 'sail';
    return true;
  }
  update(dt,prev,pos,surf,speed=0,steering=0) {
    const r = this.run;
    if (!r || dt <= 0 || r.phase === 'finished') return;
    if (r.phase === 'countdown') {
      r.countdown -= dt;
      if (r.countdown <= 0) r.phase = 'ready';
      return;
    }
    if (r.phase === 'ready') {
      if (distance(pos,BEACON) >= 5) {
        r.phase = 'sail';sampleTrail(r,pos);
      }
      return;
    }
    if (r.phase === 'search' && distance(pos,BEACON) <= 5) {
      r.phase = 'dive'; return 'found';
    }
    if (r.phase !== 'sail') return;
    r.elapsed += dt;
    if(r.mode==='sprint')sampleTrail(r,pos);
    if(r.mode==='carve'&&this.gate)steer(BENDS[r.index],r.turns[r.index],prev,pos,surf,speed,steering);
    if (!surf) { r.closest = undefined; return; }
    const p = this.target;
    let gap = segmentDistance(p.x,p.z,prev.x,prev.z,pos.x,pos.z);
    if (gap > (this.gate ? ROUTES[r.route].radius : 10)) return;
    // Don't score the outer edge while the rider is still approaching the middle.
    if (this.gate) {
      gap = Math.min(gap,r.closest ?? Infinity);
      if (gap > 2 && distance(pos,p) < distance(prev,p) && Math.abs(gap-distance(pos,p))<1e-6) {
        r.closest = gap;
        return;
      }
      r.closest = undefined;
    }
    r.splits.push(r.elapsed);
    if (this.gate) {
      r.errors.push(gap);
      r.score += gap <= 2 ? 150 : 100;
      r.index++;
      if(r.practice!==null){
        r.phase='finished';
        return 'finished';
      }
      if (r.mode === 'silver') {
        if (r.index === 1) r.phase = 'photo';
      } else if (r.mode === 'story') {
        this.data.storyErrors = [...r.errors]; this.save();
      }
      return 'gate';
    }
    r.score += 100;
    r.phase = 'finished';
    const d = this.data;
    d.voyages++;
    if (r.mode === 'sprint') {
      r.record = !r.previous || r.elapsed < r.previous.splits[2];
      if(r.record){
        sampleTrail(r,pos,true);
        d.trails[r.route]=r.trail;
      }
      d.records[r.route] = {splits:r.record ? r.splits : r.previous.splits,
        score:Math.max(r.score,r.previous?.score || 0)};
    } else if (r.mode==='carve'){
      d.carve=Math.max(d.carve??0,r.turns.filter(t=>t.passed).length);
    } else if (r.mode === 'story') {
      d.delivered = true; d.storyRoute = null; d.storyErrors = [];
    } else d.silver = Math.max(d.silver,r.photoScore);
    this.save();
    return 'finished';
  }
}
