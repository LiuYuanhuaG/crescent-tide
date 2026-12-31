import { MAX_PHOTOS, PHOTO_LIMIT } from './Observations.js';
import { MARINE_SPECIES as SPECIES } from './FishSimulation.js';

const $ = id => document.getElementById(id);

export function lensFov(aspect, zoom) {
  const wide = aspect < 1 ? 78 : 58;
  return 360 / Math.PI * Math.atan(Math.tan(wide * Math.PI / 360) / zoom);
}

// Read the complete WebGPU frame during submission. Keep its aspect ratio and
// only reduce resolution if the JPEG would exceed the existing album budget.
export function encodePhoto(source) {
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { alpha: false });
  let scale = Math.min(1, 1920 / Math.max(source.width, source.height));
  while (scale > 0) {
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL('image/jpeg', .88);
    if (!jpeg.startsWith('data:image/jpeg;base64,')) throw new Error('JPEG encoding failed');
    if (jpeg.length < PHOTO_LIMIT) return jpeg;
    if (Math.max(canvas.width, canvas.height) <= 320) break;
    scale *= Math.min(.85, Math.sqrt(PHOTO_LIMIT / jpeg.length) * .92);
  }
  throw new Error('Photo exceeds album capacity');
}

export class Viewfinder {
  constructor(game) {
    this.game = game;
    this.zoom = 1;
    this.root = $('viewfinder');
    this.buttons = [...this.root.querySelectorAll('[data-zoom]')];
    this.buttons.forEach(button => button.onclick = () => this.setZoom(Number(button.dataset.zoom)));
    $('camera-close').onclick = () => game.toggleCamera();
    $('camera-album').onclick = () => game.openJournal('album');
    $('camera-grid').onclick = () => {
      const grid = this.root.classList.toggle('grid-on');
      $('camera-grid').setAttribute('aria-pressed', String(grid));
      game.engine.canvas.focus({preventScroll:true});
    };
    $('shutter').onclick = () => game.requestPhoto();
    window.addEventListener('wheel', event => {
      if (!game.photoMode || game.paused || !event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      this.setZoom(this.zoom - Math.sign(event.deltaY));
    }, { passive:false });
  }
  setZoom(value) {
    if (this.game.photoPending || !this.game.photoMode) return;
    this.zoom = Math.max(1, Math.min(3, value));
    this.buttons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.zoom) === this.zoom)));
    this.game.updateFov();
    this.game.engine.canvas.focus({preventScroll:true});
  }
  sync(active) {
    if (this.root.hidden === !active) return;
    this.root.hidden = !active;
    $('interface').dataset.camera = String(active);
    if (active) {
      this.setZoom(1);
      this.started = performance.now();
      this.raising = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.root.classList.toggle('raising', this.raising);
      $('toast').classList.remove('show');
      this.update({});
      this.updateAlbum();
    } else {
      this.raising = false;
      this.game.engine.canvas.focus({preventScroll:true});
    }
  }
  // Only the brief lift shows the prop. Once at eye level the scene is the lens view.
  lift(rig) {
    if (!this.raising) return false;
    const t = Math.min(1, (performance.now() - this.started) / 340);
    if (t >= 1 || this.game.photoPending) {
      this.raising = false;
      this.root.classList.remove('raising');
      return false;
    }
    const ease = t * t * (3 - 2 * t);
    const size = this.game.camera.aspect < 1 ? .68 : 1;
    rig.cameraProp.scale.setScalar(size);
    rig.cameraProp.position.set((.22 - .19 * ease) * size, -.59 * (1 - ease), -.8 + .54 * ease);
    return true;
  }
  update(shot) {
    const focus = $('focus-point');
    focus.style.left = `${(shot.focus?.x ?? .5) * 100}%`;
    focus.style.top = `${(shot.focus?.y ?? .5) * 100}%`;
    this.root.classList.toggle('tracking', !!shot.focus);
    const name = shot.vortex ? '银色旋涡' : SPECIES[shot.species]?.name;
    $('camera-subject').textContent = name ? `${name} · ${shot.distance.toFixed(1)} m` : '';
  }
  updateAlbum() {
    const photos = this.game.observations.data.photos, thumb = $('camera-album').querySelector('img');
    $('camera-count').textContent = `${photos.length} / ${MAX_PHOTOS}`;
    thumb.hidden = !photos.length;
    if (photos.length) thumb.src = photos[0].image;
    else thumb.removeAttribute('src');
  }
}
