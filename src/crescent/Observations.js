import { MARINE_SPECIES as SPECIES, VISITORS } from './FishSimulation.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const STATION = Object.freeze({ x: 88, z: -34 });
export const SAVE_KEY = 'crescent-tide-observations-v1';
export const MAX_PHOTOS = 12;
export const PHOTO_LIMIT = 180000;
export const BOARD_SKINS = [
  { id: 'coral', name: '珊瑚线', color: 0xcb6346 },
  { id: 'silver', name: '银潮纪念', color: 0x3f9691 },
  { id: 'signal', name: '灯塔信号', color: 0xe2b643 },
  { id: 'lagoon', name: '深湾来客', color: 0x356dbb, goal: '两位访客各拍到 50 分' },
  { id: 'spin', name: '暮紫旋风', color: 0x9655bf, goal: '自由式达到 1000 分' },
];
export const OBJECTIVES = {
  station: { title: '前往栈桥观察站', detail: '领取防水相机', x: 88, z: -34 },
  bream: { title: '记录浅湾的鲷鱼', detail: '栈桥外侧 · 清晰度 50+', x: 110, z: 17 },
  mackerel: { title: '寻找鲭鱼的背纹', detail: '浅湾东侧 · 清晰度 50+', x: 87, z: 37 },
  vortex: { title: '拍下银色旋涡', detail: '中湾沙丁鱼群 · 安静潜泳，等待聚拢', x: 45, z: 66 },
  return: { title: '返回观察站', detail: '提交三项记录，领取银潮板面', x: 88, z: -34 },
  complete: { title: '海湾观察已完成', detail: '自由拍摄，或挑战返航路线', x: 88, z: -34 },
};

export function isOccluded(a, b, world = {}) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
  const distance = Math.hypot(dx, dy, dz);
  const steps = Math.min(96, Math.max(8, Math.ceil(distance / .65)));
  if (world.heightAt) {
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (a.y + dy * t < world.heightAt(a.x + dx * t, a.z + dz * t) + .06) return true;
    }
  }
  const horizontal = dx * dx + dz * dz;
  for (const c of world.colliders || []) {
    const t = clamp(((c.x - a.x) * dx + (c.z - a.z) * dz) / Math.max(.001, horizontal), 0, 1);
    if (t <= .001 || t >= .999) continue;
    if (Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.radius
      && a.y + dy * t < c.top && a.y + dy * t > (c.bottom ?? -Infinity)) return true;
  }
  if (world.pier && Math.abs(dy) > .0001) {
    const t = (1.725 - a.y) / dy;
    const x = a.x + dx * t, z = a.z + dz * t;
    if (t > 0 && t < 1 && Math.abs(x - 96) < 1.7 && z >= -23 && z <= 14.6) return true;
  }
  return false;
}

// Evaluate the same world-space subjects that the instanced renderer draws.
export function evaluatePhoto(fish, view, world = {}, schoolIndex = null) {
  if (!view.underwater) return { species: null, score: 0, count: 0, reason: '水面风景' };
  const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
  const sp = Math.sin(view.pitch), cp = Math.cos(view.pitch);
  const tan = Math.tan(view.fov * Math.PI / 360), aspect = view.aspect;
  const crop = view.crop || { left: -1, right: 1, bottom: -1, top: 1 };
  const groups = new Map();
  for (const f of fish) {
    if (!f.visible || (schoolIndex !== null && f.school.index !== schoolIndex)) continue;
    const dx = f.x - view.x, dy = f.y - view.y, dz = f.z - view.z;
    const depth = dx * sy * cp + dy * sp + dz * cy * cp;
    const distance = Math.hypot(dx, dy, dz);
    if (depth < .35 || distance > 18) continue;
    const px = (-dx * cy + dz * sy) / (depth * tan * aspect);
    const py = (-dx * sy * sp + dy * cp - dz * cy * sp) / (depth * tan);
    const radius = SPECIES[f.species].length * f.size * .6;
    const rx = radius / (depth * tan * aspect), ry = radius / (depth * tan);
    if (px - rx < crop.left + .02 || px + rx > crop.right - .02
      || py - ry < crop.bottom + .02 || py + ry > crop.top - .02) continue;
    if (isOccluded(view, f, world)) continue;
    const fx = (px - (crop.left + crop.right) / 2) * 2 / (crop.right - crop.left);
    const fy = (py - (crop.bottom + crop.top) / 2) * 2 / (crop.top - crop.bottom);
    const fit = clamp(1 - Math.max(Math.abs(fx), Math.abs(fy)) * .35, 0, 1);
    const range = clamp((18 - distance) / 14, 0, 1);
    const calm = 1 - (f.school.alert || 0);
    const score = 30 + range * 30 + fit * 20 + calm * 10;
    const group = groups.get(f.species) || { species: f.species, score: 0, count: 0, vortex: false, distance };
    group.count++;
    if (score > group.score) {
      group.score = score; group.distance = distance;
      group.focus = { x: (1 + fx) / 2, y: (1 - fy) / 2 };
    }
    if (f.species === 0 && f.school.vortex > .7 && calm > .65) group.vortex = true;
    groups.set(f.species, group);
  }
  const subjects = [...groups.values()].map(g => ({
    ...g, score: Math.round(clamp(g.score + Math.min(10, Math.log2(g.count + 1) * 2.5), 0, 100)),
  }));
  // An active observation event wins over an incidental, slightly closer fish.
  subjects.sort((a, b) => Number(b.vortex) - Number(a.vortex) || b.score - a.score);
  return subjects[0] || { species: null, score: 0, count: 0, reason: '未记录到清晰海鱼' };
}

export class Observations {
  constructor(storage = null) {
    this.storage = storage;
    this.sequence = 0;
    this.data = { version: 1, started: false, completed: false, best: {}, vortex: null,
      photos: [], exhibit: null, skin: 'coral', comfort: true, droplets: true, dynamic:true, freestyle:0 };
    this.storageWarning = false;
    this.newerSave = false;
    try {
      let raw = null;
      for (const key of [SAVE_KEY, SAVE_KEY + '-backup']) {
        try {
          const text = storage?.getItem(key);
          if (!text) continue;
          const candidate = JSON.parse(text);
          if (candidate?.version > 1) {
            this.newerSave = true; this.storageWarning = true; break;
          }
          if (candidate?.version === 1) { raw = candidate; break; }
          this.storageWarning = true;
        } catch { this.storageWarning = true; }
      }
      if (raw?.version === 1) {
        this.data.started = raw.started === true;
        for (const species of SPECIES) {
          const r = raw.best?.[species.id];
          if (r && Number.isFinite(r.score) && r.score >= 0 && r.score <= 100)
            this.data.best[species.id] = { score: Math.round(r.score), count: clamp(Number(r.count) || 1, 1, 303) };
        }
        if (raw.vortex && Number.isFinite(raw.vortex.score) && raw.vortex.score >= 50 && raw.vortex.score <= 100)
          this.data.vortex = { score: raw.vortex.score };
        this.data.completed = this.data.started && this.hasAllRecords && raw.completed === true;
        if(Number.isSafeInteger(raw.freestyle)&&raw.freestyle>0)this.data.freestyle=raw.freestyle;
        if (this.hasSkin(raw.skin))
          this.data.skin = raw.skin;
        this.data.comfort = raw.comfort !== false;
        this.data.droplets = raw.droplets !== false;
        this.data.dynamic = raw.dynamic !== false;
        this.data.photos = (Array.isArray(raw.photos) ? raw.photos : []).filter(p =>
          typeof p.id === 'string' && p.id.length < 80 && typeof p.image === 'string'
          && /^data:image\/jpeg;base64,/.test(p.image) && p.image.length < PHOTO_LIMIT
          && (p.species === null || SPECIES[p.species]) && Number.isFinite(p.score)
        ).slice(0, MAX_PHOTOS).map(p => ({
          id: p.id, image: p.image, species: p.species, score: clamp(p.score, 0, 100),
          vortex: p.vortex === true, date: typeof p.date === 'string' ? p.date.slice(0, 40) : '',
        }));
        if (this.data.photos.some(p => p.id === raw.exhibit)) this.data.exhibit = raw.exhibit;
      }
    } catch { this.storageWarning = true; }
  }
  get hasAllRecords() {
    return (this.data.best.bream?.score || 0) >= 50
      && (this.data.best.mackerel?.score || 0) >= 50 && (this.data.vortex?.score || 0) >= 50;
  }
  get stage() {
    if (!this.data.started) return 'station';
    if (this.data.completed) return 'complete';
    if ((this.data.best.bream?.score || 0) < 50) return 'bream';
    if ((this.data.best.mackerel?.score || 0) < 50) return 'mackerel';
    return this.data.vortex ? 'return' : 'vortex';
  }
  get objective() { return OBJECTIVES[this.stage]; }
  nearStation(position, mode) {
    return mode === 'walk' && Math.hypot(position.x - STATION.x, position.z - STATION.z) < 5.5;
  }
  interact(position, mode) {
    if (!this.nearStation(position, mode)) return null;
    if (!this.data.started) {
      this.data.started = true; this.save(); return 'started';
    }
    if (this.hasAllRecords && !this.data.completed) {
      this.data.completed = true; this.data.skin = 'silver'; this.save(); return 'completed';
    }
    return this.data.completed ? 'complete' : 'in-progress';
  }
  record(result, image = '', now = Date.now()) {
    if (!this.data.started) return null;
    const oldStage = this.stage;
    if (result.species !== null && SPECIES[result.species]) {
      const id = SPECIES[result.species].id;
      if (result.score > (this.data.best[id]?.score || 0))
        this.data.best[id] = { score: result.score, count: result.count };
      if (result.vortex && result.score >= 50 && result.score > (this.data.vortex?.score || 0))
        this.data.vortex = { score: result.score };
    }
    if (/^data:image\/jpeg;base64,/.test(image) && image.length < PHOTO_LIMIT) {
      this.data.photos.unshift({ id: `${now}-${++this.sequence}`,
        image, species: result.species, score: result.score, vortex: !!result.vortex,
        date: new Date(now).toISOString() });
      this.data.photos.length = Math.min(MAX_PHOTOS, this.data.photos.length);
    }
    this.save();
    return this.stage !== oldStage ? 'progress' : 'photo';
  }
  hasSkin(id) {
    if(id==='lagoon')return VISITORS.every(a=>this.data.best[a.id]?.score>=50);
    if(id==='spin')return this.data.freestyle>=1000;
    return id==='coral'||((id==='signal'||id==='silver')&&this.data.completed);
  }
  setSkin(id) {
    if (!this.hasSkin(id)) return false;
    this.data.skin = id; this.save(); return true;
  }
  setPreference(key, value) {
    if (!['comfort', 'droplets','dynamic'].includes(key)) return;
    this.data[key] = !!value; this.save();
  }
  removePhoto(id) {
    this.data.photos = this.data.photos.filter(p => p.id !== id); this.save();
  }
  get exhibit() { return this.data.photos.find(p => p.id === this.data.exhibit); }
  mountPhoto(id) {
    if (id !== null && !this.data.photos.some(p => p.id === id)) return false;
    this.data.exhibit = id;
    this.save();
    return true;
  }
  save() {
    if (!this.exhibit) this.data.exhibit = null;
    if (this.newerSave) { this.storageWarning = true; return false; }
    try {
      if (!this.storage) { this.storageWarning = true; return false; }
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
      try { this.storage.setItem(SAVE_KEY + '-backup', JSON.stringify({ ...this.data, photos: [] })); } catch {}
      this.storageWarning = false;
      return true;
    } catch {
      this.storageWarning = true;
      // If the browser quota is full, keep the mission and records without thumbnails.
      try { this.storage?.setItem(SAVE_KEY, JSON.stringify({ ...this.data, photos: [] })); } catch {}
      return false;
    }
  }
}
