import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Inventory, INVENTORY_KEY, QUICK_SLOTS, BACKPACK_CAPACITY } from '../src/crescent/Inventory.js';

const store = () => {
  const values = new Map();
  return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
};
test('five quick slots, twelve backpack cells, and camera ownership follows mission progress', () => {
  const inventory = new Inventory(store());
  assert.equal(inventory.slots.length, QUICK_SLOTS);
  assert.equal(BACKPACK_CAPACITY, 12);
  assert.deepEqual(inventory.items.map(item => item.id), ['board']);
  assert.equal(inventory.select(0), true);
  assert.equal(inventory.select(1), false);
  assert.equal(inventory.activeItem, 'board');
  inventory.cameraOwned = true;
  assert.equal(inventory.items.length, 2);
  assert.equal(inventory.select(1), true);
  assert.equal(inventory.activeItem, 'camera');
});
test('number selection is idempotent and each empty slot stows the held item', () => {
  const inventory = new Inventory(store(), true);
  inventory.select(0); inventory.select(0);
  assert.equal(inventory.activeItem, 'board');
  for (const slot of [2, 3, 4]) {
    inventory.equip('camera');
    assert.equal(inventory.select(slot), true);
    assert.equal(inventory.activeItem, null);
    assert.equal(inventory.selectedSlot, slot);
  }
});
test('invalid slots or unowned items cannot change the selected equipment', () => {
  const inventory = new Inventory(store());
  inventory.select(0);
  for (const slot of [-1, 5, 2.5, '1', NaN]) assert.equal(inventory.select(slot), false);
  for (const id of ['camera', 'unknown', '__proto__', null]) {
    assert.equal(inventory.equip(id), false);
    assert.equal(inventory.assign(id, 2), false);
  }
  assert.equal(inventory.activeItem, 'board');
});
test('assigning swaps occupied slots, never duplicates items, and follows the active item', () => {
  const inventory = new Inventory(store(), true);
  inventory.equip('board');
  inventory.assign('board', 1);
  assert.deepEqual(inventory.slots, ['camera', 'board', null, null, null]);
  assert.equal(inventory.activeItem, 'board'); assert.equal(inventory.selectedSlot, 1);
  inventory.assign('board', 4);
  assert.deepEqual(inventory.slots, ['camera', null, null, null, 'board']);
  assert.equal(inventory.selectedSlot, 4);
});
test('removing a shortcut keeps the item in the backpack and it can be equipped or reassigned', () => {
  const inventory = new Inventory(store(), true);
  inventory.equip('camera');
  assert.equal(inventory.unassign('camera'), true);
  assert.equal(inventory.owns('camera'), true);
  assert.equal(inventory.activeItem, 'camera');
  assert.equal(inventory.selectedSlot, -1);
  inventory.unassign('board');
  inventory.assign('board', 4);
  inventory.assign('camera', 4);
  assert.equal(inventory.slots[4], 'camera');
  assert.equal(inventory.owns('board'), true);
  assert.equal(inventory.slots.includes('board'), false);
  assert.equal(inventory.equip('board'), true);
  assert.equal(inventory.selectedSlot, -1);
});
test('reload preserves the hotbar but starts empty handed without granting camera ownership', () => {
  const storage = store(), inventory = new Inventory(storage, true);
  inventory.assign('camera', 4); inventory.select(4);
  const restored = new Inventory(storage, false);
  assert.equal(restored.slots[4], 'camera');
  assert.equal(restored.activeItem, null);
  assert.equal(restored.selectedSlot, -1);
  assert.equal(restored.owns('camera'), false);
  assert.equal(restored.select(4), false);
});
test('malformed saves, duplicate items, and storage errors do not block play', () => {
  const storage = store();
  storage.setItem(INVENTORY_KEY, JSON.stringify({ version: 1, slots: ['board', 'board', '__proto__', 3, 'camera'] }));
  const restored = new Inventory(storage);
  assert.deepEqual(restored.slots, ['board', null, null, null, 'camera']);
  assert.equal(restored.storageWarning, true);
  storage.setItem(INVENTORY_KEY, '{broken');
  assert.equal(new Inventory(storage).slots[0], 'board');
  storage.setItem(INVENTORY_KEY, JSON.stringify({ version: 1, slots: [] }));
  assert.equal(new Inventory(storage).slots.length, 5);
  const blocked = new Inventory({ getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('blocked'); } });
  assert.equal(blocked.assign('board', 4), true);
  assert.equal(blocked.storageWarning, true);
  assert.equal(blocked.select(4), true);
});
test('future inventory saves are not overwritten', () => {
  const storage = store(), future = JSON.stringify({ version: 99, precious: 'future-layout' });
  storage.setItem(INVENTORY_KEY, future);
  const inventory = new Inventory(storage);
  assert.equal(inventory.newerSave, true);
  inventory.assign('board', 4);
  assert.equal(storage.getItem(INVENTORY_KEY), future);
});
