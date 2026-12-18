import createElement from '../../vendor/lucide/createElement.js';
import Waves from '../../vendor/lucide/icons/waves.js';
import Wind from '../../vendor/lucide/icons/wind.js';
import Sun from '../../vendor/lucide/icons/sun.js';
import CloudSun from '../../vendor/lucide/icons/cloud-sun.js';
import Cloud from '../../vendor/lucide/icons/cloud.js';
import CloudRain from '../../vendor/lucide/icons/cloud-rain.js';
import Settings from '../../vendor/lucide/icons/settings-2.js';
import Maximize from '../../vendor/lucide/icons/maximize.js';
import Volume from '../../vendor/lucide/icons/volume-2.js';
import Muted from '../../vendor/lucide/icons/volume-x.js';
import Pause from '../../vendor/lucide/icons/pause.js';
import Play from '../../vendor/lucide/icons/play.js';
import Reset from '../../vendor/lucide/icons/rotate-ccw.js';
import X from '../../vendor/lucide/icons/x.js';
import Flag from '../../vendor/lucide/icons/flag.js';
import ArrowUpRight from '../../vendor/lucide/icons/arrow-up-right.js';
import Camera from '../../vendor/lucide/icons/camera.js';
import Compass from '../../vendor/lucide/icons/compass.js';
import Eye from '../../vendor/lucide/icons/eye.js';
import Left from '../../vendor/lucide/icons/chevron-left.js';
import Right from '../../vendor/lucide/icons/chevron-right.js';
import Up from '../../vendor/lucide/icons/arrow-up.js';
import Down from '../../vendor/lucide/icons/arrow-down.js';
import Trophy from '../../vendor/lucide/icons/trophy.js';
import Backpack from '../../vendor/lucide/icons/backpack.js';
const icons={'backpack':Backpack,'waves':Waves,'wind':Wind,'sun':Sun,'cloud-sun':CloudSun,'cloud':Cloud,'cloud-rain':CloudRain,'settings-2':Settings,'maximize':Maximize,'volume-2':Volume,'volume-x':Muted,'pause':Pause,'play':Play,'rotate-ccw':Reset,'x':X,'flag':Flag,'arrow-up-right':ArrowUpRight,'camera':Camera,'compass':Compass,'eye':Eye,'chevron-left':Left,'chevron-right':Right,'arrow-up':Up,'arrow-down':Down,'trophy':Trophy};
export function setIcon(element,name) {
  const icon=createElement(icons[name] || Waves,{'aria-hidden':'true'});
  element.replaceChildren(icon);
}
export function hydrateIcons() { document.querySelectorAll('[data-icon]').forEach(el=>setIcon(el,el.dataset.icon)); }
