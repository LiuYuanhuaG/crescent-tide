import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ISLAND_KEY} from '../src/crescent/Island.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/restaurant-playtest');await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(12000);
const k=page.keyboard,click=s=>page.locator(s).click(),tap=s=>page.locator(s).tap();
const shot=async name=>{await page.waitForTimeout(600);await page.screenshot({path:resolve(out,name+'.png')});};
const ready=()=>page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
const state=()=>page.evaluate(()=>game.voyage.island.book.data);
const open=async()=>{await k.press('l');await click('[data-journal-tab=home]');await click('#home-diner');};
try{
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,trips:6,wood:16,home:{level:1},
      yard:{stock:[4,1,1]},fishery:{coins:100,log:[{stock:1,total:1,best:22},null,null,{stock:1,total:1,best:56}]},
      launch:{grotto:{items:['moon'],runs:1}}}));
  },ISLAND_KEY);
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();await open();
  await page.evaluate(()=>{game.voyage.island.book.restaurant.random=()=>0;});
  assert.ok(await page.isDisabled('#restaurant-build'));
  await click('#home-build');await click('#restaurant-build');
  await click('[data-cook=tart]');await click('#cook-cancel');assert.equal((await state()).yard.stock[0],4);
  await click('[data-cook=tart]');await shot('heat');
  await page.waitForSelector('.cook-track.perfect');await k.press('Enter');
  await page.waitForSelector('[data-sell-dish=tart]');assert.equal((await state()).restaurant.perfect.tart,1);
  await click('[data-order=tart]');assert.equal((await state()).fishery.coins,92);
  await click('#restaurant-upgrade');await click('#restaurant-upgrade');
  assert.equal((await state()).restaurant.today.tickets[1].id,'skewer');
  await page.locator('.restaurant-panel').evaluate(el=>el.scrollIntoView());await shot('menu');
  await page.setViewportSize({width:320,height:640});
  await tap('[data-cook=skewer]');await tap('#cook-finish');await tap('[data-order=skewer]');
  assert.equal((await state()).fishery.log[0].stock,0);
  await tap('[data-cook=moonpot]');await tap('#cook-finish');
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));await shot('mobile');
  await page.setViewportSize({width:1280,height:800});await click('#restaurant-visit');
  await page.waitForFunction(()=>game.world.island.restaurant.lanterns.visible&&game.world.island.restaurant.plate.visible);
  await shot('stall');await k.down('w');await page.waitForFunction(()=>game.voyage.action==='经营小馆');await k.up('w');
  await k.press('e');await page.waitForSelector('.restaurant-panel');
  const saved=await state();assert.equal(saved.restaurant.sales,2);assert.equal(saved.wood,4);
  assert.deepEqual(saved.launch.grotto.items,['moon']);assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();await open();assert.deepEqual((await state()).restaurant,saved.restaurant);
  await click('[data-sell-dish=moonpot]');assert.equal((await state()).fishery.coins,saved.fishery.coins+52+3*saved.restaurant.perfect.moonpot);
  await page.evaluate(()=>{game.voyage.island.book.yard.clock=()=>Date.now()+86400000;});
  await page.waitForFunction(()=>document.querySelectorAll('[data-swap]').length===2);
  await page.locator('[data-swap]').first().click();assert.ok(await page.locator('[data-swap]').last().isDisabled());
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);assert.deepEqual(errors,[]);
  console.log('PASS: open, cancel, perfect, upgrades, touch, walk, reload, walk-ins, next day and swap.');
}catch(e){console.error(await page.evaluate(()=>({pos:window.game?.position,restaurant:window.game?.voyage?.island?.book.data.restaurant,errors:window.game?.gpuErrors?.slice(0,2)})));await shot('error');throw e;}
finally{await browser.close();}
