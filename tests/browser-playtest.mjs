import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.GAME_URL || 'http://localhost:5175/';
const output = resolve('work/browser-playtest');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist'],
});
const errors = [];
async function open(viewport, mobile = false) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1,
    isMobile: mobile, hasTouch: mobile });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(url);
  await page.waitForFunction(() => window.game?.ready || !document.getElementById('load-error').hidden,
    {}, { timeout: 120000 });
  assert.equal(await page.evaluate(() => game.ready), true);
  return { context, page };
}
async function pixels(page) {
  return page.evaluate(() => {
    // Read in the submission task, before the browser discards the WebGPU canvas.
    game.frame(1 / 60, false);
    const source = game.engine.canvas, canvas = document.createElement('canvas');
    canvas.width = source.width; canvas.height = source.height;
    const ctx = canvas.getContext('2d'); ctx.drawImage(source, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0, hash = 0;
    const colors = new Set();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] || data[i + 1] || data[i + 2]) lit++;
      colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      hash = (Math.imul(hash, 31) + data[i] + data[i + 1] * 3 + data[i + 2] * 7) | 0;
    }
    return { pixels: canvas.width * canvas.height, lit, colors: colors.size, hash };
  });
}
async function station(page) {
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyA');
  await page.keyboard.press('KeyE');
  assert.equal(await page.evaluate(() => game.observations.stage), 'bream');
}
async function checkViewfinder(page) {
  await page.waitForFunction(()=>game.photoMode&&!game.viewfinder.raising&&!game.firstPerson.root.visible);
  assert.deepEqual(await page.locator('#viewfinder').boundingBox(),await page.locator('#app>canvas').boundingBox());
  for(const selector of ['#quickbar','header','#observation-hud','#reticle','.minimap']){
    assert.equal(await page.locator(selector).isVisible(),false,selector);
  }
  const wide=await page.evaluate(()=>game.camera.fov);
  await page.locator('[data-zoom="2"]').click();
  const zoom=await page.evaluate(()=>game.camera.fov);
  assert.ok(Math.abs(Math.tan(wide*Math.PI/360)/Math.tan(zoom*Math.PI/360)-2)<.001);
  await page.locator('#camera-grid').click();
  assert.equal(await page.locator('#camera-grid').getAttribute('aria-pressed'),'true');
}
async function checkPhoto(page) {
  const photo=await page.evaluate(async()=>{
    const image=new Image();image.src=game.observations.data.photos[0].image;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
    const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,64,64);
    return {ratio:image.width/image.height,expected:game.engine.canvas.width/game.engine.canvas.height,
      edge:Math.max(image.width,image.height),colors:new Set(new Uint32Array(ctx.getImageData(0,0,64,64).data.buffer)).size};
  });
  assert.ok(Math.abs(photo.ratio-photo.expected)<.005&&photo.colors>100&&photo.edge>480,JSON.stringify(photo));
  console.log('Full-frame JPEG:',photo);
}
async function aim(page, schoolIndex) {
  // Isolated photographic setup, not a claim of traversing the bay with real controls.
  await page.evaluate(index => {
    const s = game.marineLife.simulation.schools[index];
    game.player.reset({ x: s.cx, z: s.cz + (index === 6 ? 9 : 7), yaw: Math.PI }, false);
    game.position.y = game.player.groundAt(game.position.x, game.position.z, Infinity);
    game.player.mode = 'swim'; game.player.diveDepth = index === 6 ? 5 : 4;
    game.pitch = -.17; game.paused = false;
  }, schoolIndex);
  await page.waitForTimeout(1000);
}
async function checkInventory(page) {
  assert.equal(await page.locator('#quickbar>button').count(), 5);
  assert.equal(await page.locator('#quickbar .equipment-picture').count(), 2);
  await page.locator('#quickbar img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())));
  assert.equal(await page.locator('#quickbar svg').count(),0);
  await page.keyboard.press('Digit1'); await page.keyboard.press('Digit1');
  assert.equal(await page.evaluate(() => game.player.boardEquipped), true);
  await page.keyboard.press('Digit2'); await page.keyboard.press('Digit2');
  assert.ok(await page.evaluate(() => game.photoMode && !game.player.boardEquipped));
  for (const slot of [3, 4, 5]) {
    await page.keyboard.press(`Digit${slot}`);
    assert.deepEqual(await page.evaluate(() => [game.inventory.selectedSlot,
      game.inventory.activeItem, game.photoMode, game.player.boardEquipped]), [slot - 1, null, false, false]);
  }
  await page.keyboard.press('KeyB');
  assert.equal(await page.locator('#backpack').evaluate(e => e.open), true);
  const time = await page.evaluate(() => game.marineLife.simulation.time);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => game.marineLife.simulation.time), time);
  await page.locator('[data-item=camera]').click();
  assert.equal(await page.locator('.bag-item-preview img').count(),1);
  await page.locator('[data-assign="4"]').click();
  assert.equal(await page.evaluate(() => game.inventory.slots[4]), 'camera');
  await page.locator('#backpack-unassign').click();
  assert.ok(await page.evaluate(() => game.inventory.owns('camera') && !game.inventory.slots.includes('camera')));
  await page.locator('[data-assign="4"]').click();
  await page.screenshot({ path: resolve(output, 'desktop-backpack.png') });
  await page.keyboard.press('Escape'); await page.keyboard.press('Digit5');
  assert.equal(await page.evaluate(() => game.photoMode), true);
  await page.keyboard.press('KeyB'); await page.locator('[data-item=board]').click();
  await page.locator('#backpack-use').click();
  assert.ok(await page.evaluate(() => game.player.boardEquipped && !document.getElementById('backpack').open));
  await page.reload(); await page.waitForFunction(() => game?.ready, {}, { timeout: 120000 });
  assert.equal(await page.evaluate(() => game.inventory.slots[4]), 'camera');
  assert.equal(await page.evaluate(() => game.inventory.activeItem), null);
  await page.keyboard.press('Numpad5');
  assert.equal(await page.evaluate(() => game.photoMode), true);
  await page.keyboard.press('Digit3');
  await aim(page, 8);
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(300);
  await page.waitForFunction(() => game.player.mode === 'surf');
  await page.keyboard.press('Digit5');
  await page.waitForFunction(() => game.player.mode === 'swim');
  assert.ok(await page.evaluate(() => game.photoMode && !game.player.boardEquipped));
  await page.keyboard.press('Digit3');
}
try {
  const desktop = await open({ width: 1440, height: 900 });
  const page = desktop.page;
  await page.keyboard.press('Digit2');
  assert.equal(await page.evaluate(() => game.photoMode), false, 'Unclaimed camera must stay locked');
  await station(page);
  await page.keyboard.press('Digit2');
  await checkViewfinder(page);
  await page.screenshot({path:resolve(output,'desktop-viewfinder.png')});
  await page.mouse.wheel(0,-80);
  await page.waitForFunction(()=>game.viewfinder.zoom===3);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#quickbar').isVisible(),true);
  await page.keyboard.press('Digit1');
  await page.waitForFunction(()=>game.firstPerson.heldBoard.visible);
  await page.screenshot({path:resolve(output,'desktop-board-model.png')});
  await page.keyboard.press('Digit3');
  await page.evaluate(()=>{game.pitch=-1.25;});await page.waitForTimeout(200);
  await page.screenshot({path:resolve(output,'desktop-body-model.png')});
  await page.evaluate(()=>{game.pitch=0;});
  await checkInventory(page);
  await page.evaluate(()=>{
    const original=game.capturePhoto;
    game.capturePhoto=function(){
      this.captureModelsHidden=!this.firstPerson.root.visible&&!this.firstPerson.body.root.visible;
      return original.call(this);
    };
  });
  await aim(page, 8); await page.keyboard.press('KeyQ'); await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.observations.stage === 'mackerel');
  assert.equal(await page.evaluate(()=>game.captureModelsHidden),true);
  await checkPhoto(page);
  await page.waitForFunction(()=>document.querySelector('#viewfinder').classList.contains('tracking'));
  await page.screenshot({path:resolve(output,'desktop-fish-focus.png')});
  await aim(page, 7); await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.observations.stage === 'vortex');
  await aim(page, 6);
  await page.waitForFunction(() => game.evaluatePhoto().vortex === true, {}, { timeout: 60000 });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => game.observations.stage === 'return');
  await page.screenshot({ path: resolve(output, 'desktop-vortex.png') });
  await page.keyboard.press('KeyQ');
  await page.evaluate(() => game.player.reset({ x: 88, z: -34, yaw: 0 }, false));
  await page.waitForTimeout(250); await page.keyboard.press('KeyE');
  assert.equal(await page.evaluate(() => game.observations.data.completed), true);
  await page.locator('#journal-close').click();
  await page.reload(); await page.waitForFunction(() => game?.ready, {}, { timeout: 120000 });
  assert.deepEqual(await page.evaluate(() => [game.observations.stage,
    game.observations.data.skin, game.observations.data.photos.length]), ['complete', 'silver', 3]);
  const silver=await page.locator('#board-toggle img').getAttribute('src');
  await page.evaluate(()=>{game.observations.setSkin('coral');game.applyBoardSkin();});
  assert.notEqual(await page.locator('#board-toggle img').getAttribute('src'),silver);
  await page.evaluate(()=>{game.observations.setSkin('silver');game.applyBoardSkin();});
  assert.equal(await page.locator('#board-toggle img').getAttribute('src'),silver);
  await page.locator('#journal-open').click();
  const stopped = await page.evaluate(() => game.marineLife.simulation.time);
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => game.marineLife.simulation.time), stopped);
  await page.locator('[data-journal-tab=album]').click();
  await page.locator('.photo-item img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
  assert.equal(await page.locator('.photo-item').count(), 3);
  await page.screenshot({ path: resolve(output, 'desktop-album.png') });
  await page.locator('.photo-enlarge').first().click();
  await page.locator('#photo-preview img').evaluate(image=>image.decode());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#photo-preview').isVisible(),false);
  assert.equal(await page.locator('#journal').isVisible(),true);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载照片' }).first().click();
  assert.match((await downloadEvent).suggestedFilename(), /^crescent-tide-.+\.jpg$/);
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: '删除照片' }).first().click();
  assert.equal(await page.locator('.photo-item').count(), 2);
  assert.equal(await page.evaluate(() => game.observations.stage), 'complete');
  await page.locator('[data-journal-tab=equipment]').click();
  await page.getByRole('button', { name: '月牙环线 · 自由练习' }).click();
  await page.locator('#app>canvas').focus();
  await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
  await page.waitForFunction(() => game.race.index > 0, {}, { timeout: 20000 });
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  assert.ok(await page.evaluate(() => game.race.practice && game.race.score > 0));
  await page.keyboard.press('Digit3'); await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => game.player.mode), 'swim');
  await page.keyboard.press('Digit5');
  assert.equal(await page.evaluate(() => game.photoMode), false, 'Race blocks camera without remounting board');
  await page.keyboard.press('Digit1'); await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => game.player.mode), 'surf');
  await page.keyboard.press('KeyB');
  const raceTime = await page.evaluate(() => game.race.elapsed);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => game.race.elapsed), raceTime);
  await page.keyboard.press('KeyB');
  await page.evaluate(() => { game.freeMode(); game.resetPosition(); });
  const a = await pixels(page), b = await pixels(page);
  assert.ok(a.lit > a.pixels * .95 && a.colors > 1000); assert.notEqual(a.hash, b.hash);
  console.log('Desktop canvas:', a, b);
  await desktop.context.close();
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 640 },
    { width: 844, height: 390 }]) {
    // Fresh contexts avoid mobile-emulation zoom retained by setViewportSize across rotations.
    const mobile = await open(viewport, true), p = mobile.page;
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const before = await p.evaluate(() => ({ x: game.position.x, z: game.position.z }));
    const button = await p.locator('[data-control=forward]').boundingBox();
    await p.mouse.move(button.x + button.width / 2, button.y + button.height / 2);
    await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.up();
    assert.ok(await p.evaluate(b => Math.hypot(game.position.x - b.x, game.position.z - b.z) > .4, before));
    assert.equal(await p.evaluate(() => game.touch.size), 0);
    assert.equal(await p.evaluate(() => {
      const primary = document.getElementById('start-race').getBoundingClientRect();
      return [...document.querySelectorAll('[data-control]')].some(node => {
        const r = node.getBoundingClientRect();
        return r.left < primary.right && r.right > primary.left && r.top < primary.bottom && r.bottom > primary.top;
      });
    }), false, 'Touch movement must not cover the race button');
    await p.screenshot({ path: resolve(output, `mobile-${viewport.width}.png`) });
    const sample = await pixels(p);
    assert.ok(sample.lit > sample.pixels * .95 && sample.colors > 1000);
    console.log(`Mobile ${viewport.width}:`, sample);
    await p.locator('#backpack-open').tap();
    await p.screenshot({ path: resolve(output, `mobile-backpack-${viewport.width}.png`) });
    assert.equal(await p.locator('#backpack').evaluate(e => e.scrollWidth > e.clientWidth), false);
    await p.locator('[data-item=board]').tap();
    await p.locator('[data-assign="4"]').tap();
    await p.locator('#backpack-use').tap();
    assert.equal(await p.evaluate(() => game.inventory.activeItem), 'board');
    await p.locator('[data-slot="2"]').tap();
    assert.equal(await p.evaluate(() => game.player.boardEquipped), false);
    await p.evaluate(() => game.player.reset({ x: 88, z: -34, yaw: 0 }, false));
    await p.locator('#station-interact').tap();
    await p.locator('#camera-toggle').tap();
    await checkViewfinder(p);
    await p.screenshot({ path: resolve(output, `mobile-camera-${viewport.width}.png`) });
    await p.locator('#shutter').tap();
    await p.waitForFunction(() => game.observations.data.photos.length === 1);
    await checkPhoto(p);
    await p.locator('#camera-album').tap();
    await p.locator('.photo-item img').evaluate(image => image.decode());
    await p.screenshot({ path: resolve(output, `mobile-album-${viewport.width}.png`) });
    await p.locator('.photo-enlarge').first().tap();
    await p.locator('#photo-preview img').evaluate(image=>image.decode());
    await p.screenshot({path:resolve(output,`mobile-photo-${viewport.width}.png`)});
    await p.locator('#photo-preview .dialog-close').tap();
    await p.locator('#journal-close').tap();
    await p.locator('#camera-close').tap();
    assert.equal(await p.locator('#quickbar').isVisible(),true);
    await mobile.context.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS: 1-5/numpad selection, backpack/equipment/assignment/reload, station, real-fish photos/event, submission, album, pause, first gate, swim, three touch layouts.');
} finally {
  await browser.close();
}
