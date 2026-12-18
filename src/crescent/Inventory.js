export const INVENTORY_KEY = 'crescent-tide-inventory-v1';
export const QUICK_SLOTS = 5;
export const BACKPACK_CAPACITY = 12;
export const ITEMS = Object.freeze([
  Object.freeze({ id: 'board', name: '冲浪板', icon: 'waves', type: '海上装备',
    description: '轻型长板，防滑蜡面、尾垫与三尾鳍。', detail: '深水冲浪 · 浅滩携行' }),
  Object.freeze({ id: 'camera', name: '防水相机', icon: 'camera', type: '观察装备',
    description: '密封防水机身，配备广角观察镜头。', detail: '鱼群摄影 · 海岸留影' }),
]);
export const getItem = id => ITEMS.find(item => item.id === id) || null;
const validSlot = index => Number.isInteger(index) && index >= 0 && index < QUICK_SLOTS;

export class Inventory {
  constructor(storage = null, cameraOwned = false) {
    this.storage = storage;
    this.cameraOwned = cameraOwned;
    this.slots = ['board', 'camera', null, null, null];
    this.activeItem = null;
    this.selectedSlot = -1;
    this.storageWarning = false;
    this.newerSave = false;
    try {
      const text = storage?.getItem(INVENTORY_KEY);
      if (text) {
        const raw = JSON.parse(text);
        if (raw?.version > 1) { this.newerSave = true; this.storageWarning = true; }
        else if (raw?.version === 1 && Array.isArray(raw.slots) && raw.slots.length === QUICK_SLOTS) {
          const used = new Set();
          this.slots = raw.slots.map(id => {
            if (id === null) return null;
            if (!getItem(id) || used.has(id)) { this.storageWarning = true; return null; }
            used.add(id); return id;
          });
        } else this.storageWarning = true;
      }
    } catch { this.storageWarning = true; }
  }
  get items() { return ITEMS.filter(item => this.owns(item.id)); }
  owns(id) { return id === 'board' || (id === 'camera' && this.cameraOwned); }
  select(index) {
    if (!validSlot(index)) return false;
    const id = this.slots[index];
    if (id && !this.owns(id)) return false;
    this.selectedSlot = index; this.activeItem = id;
    return true;
  }
  equip(id) {
    if (!this.owns(id)) return false;
    this.activeItem = id; this.selectedSlot = this.slots.indexOf(id);
    return true;
  }
  stow() { this.activeItem = null; this.selectedSlot = -1; }
  assign(id, index) {
    if (!validSlot(index) || !this.owns(id)) return false;
    const old = this.slots.indexOf(id);
    if (old === index) return true;
    // Swap occupied slots; replacing an unassigned item keeps the displaced item in the backpack.
    if (old >= 0) this.slots[old] = this.slots[index];
    this.slots[index] = id;
    this.selectedSlot = this.activeItem ? this.slots.indexOf(this.activeItem) : -1;
    this.save(); return true;
  }
  unassign(id) {
    const index = this.slots.indexOf(id);
    if (index < 0 || !this.owns(id)) return false;
    this.slots[index] = null;
    this.selectedSlot = this.activeItem ? this.slots.indexOf(this.activeItem) : -1;
    this.save(); return true;
  }
  save() {
    if (this.newerSave) return false;
    try {
      if (!this.storage) throw new Error('Storage unavailable');
      this.storage.setItem(INVENTORY_KEY, JSON.stringify({ version: 1, slots: this.slots }));
      this.storageWarning = false; return true;
    } catch { this.storageWarning = true; return false; }
  }
}
