import { BACKPACK_CAPACITY, QUICK_SLOTS, getItem } from './Inventory.js';
import { setIcon } from './icons.js';
import { makeBoard, makeCamera, setBoardSkin } from './Equipment.js';
import { equipmentPortrait } from './EquipmentPortrait.js';

const make = (tag, className = '', text = '') => {
  const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
};
const glyph = (name, className = '') => {
  const node = make('span', className); setIcon(node, name); return node;
};

export class InventoryUI {
  constructor(inventory, actions) {
    this.inventory = inventory; this.actions = actions; this.selected = 'board';
    this.boardModel=makeBoard();
    this.portraits={board:equipmentPortrait(this.boardModel,'board'),camera:equipmentPortrait(makeCamera(),'camera')};
    this.boardColor=0xcb6346;this.boardPortraits=new Map([[this.boardColor,this.portraits.board]]);
    this.dialog = document.getElementById('backpack');
    document.getElementById('backpack-close').onclick = () => actions.close();
    this.dialog.addEventListener('cancel', event => { event.preventDefault(); actions.close(); });
    this.buttons = Array.from({ length: QUICK_SLOTS }, (_, index) => {
      const button = make('button', 'quick-slot'); button.dataset.slot = index;
      button.onclick = () => actions.slot(index);
      document.getElementById('quickbar').append(button); return button;
    });
  }
  picture(item,className='') {
    const image=make('img',`equipment-picture ${className}`);
    image.src=this.portraits[item.id];image.alt='';image.draggable=false;
    image.width=192;image.height=192;return image;
  }
  setBoardColor(color) {
    if(this.boardColor===color)return;
    this.boardColor=color;setBoardSkin(this.boardModel,color);
    if(!this.boardPortraits.has(color))this.boardPortraits.set(color,equipmentPortrait(this.boardModel,'board'));
    this.portraits.board=this.boardPortraits.get(color);
    this.buttons.forEach((button,index)=>{
      if(this.inventory.slots[index]==='board'){
        const image=button.querySelector('img');if(image)image.src=this.portraits.board;
      }
    });
    if(this.dialog.open)this.render();
  }
  sync(canUseCamera, mode) {
    this.buttons.forEach((button, index) => {
      const id = this.inventory.slots[index], item = getItem(id);
      const owned = !id || this.inventory.owns(id);
      const active = this.inventory.selectedSlot === index;
      button.id = id ? `${id}-toggle` : `quick-slot-${index}`;
      button.disabled = !owned || (id === 'camera' && !canUseCamera);
      button.classList.toggle('selected', active);
      button.classList.toggle('empty', !item);
      button.setAttribute('aria-pressed', String(active));
      const status = !owned ? '待领取' : id === 'camera' && !canUseCamera ? '挑战中不可用'
        : active ? id === 'board' ? (mode === 'surf' ? '冲浪中' : '已准备') : id === 'camera' ? '取景中' : '空手' : '';
      const title = `${index + 1} · ${item?.name || '空手'}${status ? ' · ' + status : ''}`;
      button.title = title; button.setAttribute('aria-label', title);
      button.replaceChildren(make('span', 'slot-number', String(index + 1)));
      if (item) button.append(this.picture(item, 'slot-glyph'));
      else button.append(make('span', 'empty-slot-mark'));
      button.append(make('span', 'slot-name', item?.name || '空'));
    });
    if (this.dialog.open) this.render();
  }
  render() {
    const inventory = this.inventory, items = inventory.items;
    if (!inventory.owns(this.selected)) this.selected = items[0]?.id || null;
    document.getElementById('backpack-count').textContent = `${items.length} / ${BACKPACK_CAPACITY}`;
    const warning = document.getElementById('backpack-storage');
    warning.hidden = !inventory.storageWarning;
    warning.textContent = inventory.newerSave ? '快捷栏存档来自更新版本，本次调整不会覆盖原存档。'
      : '本地存储不可用，快捷栏调整可能无法在关闭后保留。';
    const grid = document.getElementById('backpack-grid'); grid.replaceChildren();
    for (let index = 0; index < BACKPACK_CAPACITY; index++) {
      const item = items[index];
      if (!item) {
        const cell = make('div', 'bag-cell bag-empty'); cell.setAttribute('aria-hidden', 'true');
        cell.append(make('span', 'empty-slot-mark')); grid.append(cell); continue;
      }
      const cell = make('button', 'bag-cell'); cell.dataset.item = item.id;
      cell.setAttribute('aria-label', item.name);
      cell.setAttribute('aria-pressed', String(this.selected === item.id));
      cell.append(this.picture(item), make('span', '', item.name));
      const slot = inventory.slots.indexOf(item.id);
      if (slot >= 0) cell.append(make('small', 'bag-slot-number', String(slot + 1)));
      if (inventory.activeItem === item.id) cell.append(make('span', 'bag-equipped-dot'));
      cell.onclick = () => { this.selected = item.id; this.render(); grid.querySelector(`[data-item="${item.id}"]`)?.focus(); };
      grid.append(cell);
    }
    const item = getItem(this.selected), detail = document.getElementById('backpack-detail');
    detail.replaceChildren();
    if (!item) { detail.append(make('p', '', '背包为空')); return; }
    const hero = make('div', 'bag-item-preview'); hero.append(this.picture(item));
    detail.append(hero, make('span', 'eyebrow', item.type), make('h3', '', item.name),
      make('p', 'bag-description', item.description), make('p', 'bag-properties', item.detail));
    const equipped = inventory.activeItem === item.id;
    const use = make('button', 'bag-use');
    use.id = 'backpack-use'; use.append(glyph(equipped ? 'x' : 'play'), make('span', '', equipped ? '收起' : '使用'));
    use.disabled = item.id === 'camera' && !this.actions.canUseCamera();
    if (use.disabled) use.title = '挑战中不可使用相机';
    use.onclick = () => this.actions.use(item.id);
    detail.append(use);
    const heading = make('div', 'bag-assignment-heading');
    heading.append(make('span', '', '快捷栏'));
    const remove = make('button', 'icon-button');
    remove.id = 'backpack-unassign'; remove.title = '移出快捷栏'; remove.setAttribute('aria-label', '移出快捷栏');
    remove.disabled = !inventory.slots.includes(item.id); remove.append(glyph('x'));
    remove.onclick = () => {
      inventory.unassign(item.id); this.actions.sync(); document.getElementById('backpack-unassign')?.focus();
    };
    heading.append(remove); detail.append(heading);
    const slots = make('div', 'bag-assignments');
    for (let index = 0; index < QUICK_SLOTS; index++) {
      const button = make('button', 'bag-assignment');
      button.dataset.assign = index;
      button.title = `放入快捷栏 ${index + 1}`;
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(inventory.slots[index] === item.id));
      button.append(make('small', '', String(index + 1)));
      const assigned = getItem(inventory.slots[index]);
      if (assigned) button.append(this.picture(assigned));
      else button.append(make('span', 'empty-slot-mark'));
      button.onclick = () => {
        inventory.assign(item.id, index); this.actions.sync();
        document.querySelector(`[data-assign="${index}"]`)?.focus();
      };
      slots.append(button);
    }
    detail.append(slots);
  }
}
