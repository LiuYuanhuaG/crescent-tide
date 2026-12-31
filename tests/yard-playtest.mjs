import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ISLAND_KEY} from '../src/crescent/Island.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/yard-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(11000);
const k=page.keyboard;
const ready=()=>page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
const advance=ms=>page.evaluate(ms=>{window.yardNow+=ms;},ms);
const state=()=>page.evaluate(()=>game.voyage.island.book.data);
async function shot(name){
  await page.waitForTimeout(650);await page.screenshot({path:resolve(out,name+'.png')});
}
try{
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,trips:3,wood:9,fishery:{coins:36}}));
  },ISLAND_KEY);
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await page.evaluate(()=>{
    const y=game.voyage.island.book.yard;
    window.yardNow=new Date().setHours(12,0,0,0);
    y.clock=()=>window.yardNow;y.random=()=>.5;
  });
  await k.press('l');await click('[data-journal-tab=home]');await click('#home-build');await click('#home-yard');
  assert.equal(await page.locator('[data-plant]').count(),1);
  await click('[data-plant="0"]');await click('[data-water="0"]');
  await click('#home-build');await click('#home-build');
  for(const i of [1,2]){
    await click(`[data-seed="${i}"]`);await click(`[data-plant="${i}"]`);await click(`[data-water="${i}"]`);
  }
  await advance(30000);await page.waitForSelector('[data-pick="0"]');
  await page.locator('.garden').evaluate(el=>el.scrollIntoView());await shot('garden');
  await advance(1800000);await page.waitForSelector('[data-pick="2"]');
  await click('#home-visit');await shot('yard');
  await k.down('w');await page.waitForFunction(()=>game.position.z>176.7);await k.up('w');
  await page.waitForFunction(()=>game.voyage.action==='打理庭院');await shot('porch');
  await k.press('e');await page.waitForSelector('.garden');
  await page.setViewportSize({width:320,height:640});
  for(const i of [0,1,2])await tap(`[data-pick="${i}"]`);
  await tap('#garden-pet');await tap('[data-feed="1"]');
  await tap('[data-serve="1"]');await tap('[data-task=pick]');
  assert.ok(await page.isDisabled('[data-task=pick]'));
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('mobile');await tap('#garden-pack');
  const first=await state();assert.equal(first.fishery.coins,19);
  assert.deepEqual(first.yard.stock,[1,0,4]);assert.equal(first.yard.bond,3);
  await page.setViewportSize({width:1280,height:800});await k.press('l');
  await page.waitForFunction(()=>game.world.island.yard.scarf.visible&&!game.world.island.yard.envelope.visible);
  await shot('friend');assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  assert.deepEqual((await state()).yard,first.yard);
  await k.press('l');await click('[data-journal-tab=home]');await click('#home-yard');
  await page.evaluate(()=>{const y=game.voyage.island.book.yard;y.clock=()=>new Date().setHours(36,0,0,0);});
  await page.waitForFunction(()=>!document.getElementById('garden-pet').disabled);
  const next=(await state()).yard;
  assert.notEqual(next.today.guest,first.yard.today.guest);assert.deepEqual(next.today.claimed,[]);
  assert.equal(next.bond,3);assert.deepEqual(next.stamps,[false,true,false]);
  // Complete both sea activities through the commission links, without editing progress.
  await click('[data-task=fish]');await click('[data-spot="0"]');
  await page.evaluate(()=>{game.voyage.fishing.book.rand=()=>.5;});
  await k.press('e');await page.waitForFunction(()=>game.harbor.run.line?.phase==='bite');await k.press('e');
  for(let i=0;i<16;i++){
    await page.waitForFunction(()=>!game.harbor.run.line||game.harbor.run.line.tension<48);
    if(!await page.evaluate(()=>!!game.harbor.run.line))break;
    await k.press('e');
  }
  await click('#yard-reward');await click('[data-task=fish]');
  assert.equal((await state()).fishery.coins,25);
  await page.evaluate(()=>{game.voyage.island.book.rand=()=>.01;});
  await click('[data-task=trip]');await k.down('w');
  await page.waitForFunction(()=>game.voyage.island.book.data.trip.landed,null,{timeout:30000});
  await k.up('w');await click('#island-land');
  await page.evaluate(()=>game.look(game.yaw-Math.atan2(10-game.position.x,171-game.position.z),game.pitch,1));
  await k.down('w');await page.waitForFunction(()=>game.position.z>=170.6);await k.up('w');
  await page.evaluate(()=>{
    const site=game.voyage.island.book.site;
    game.look(game.yaw-Math.atan2(site.x-game.position.x,site.z-game.position.z),game.pitch,1);
  });
  await k.down('Shift');await k.down('w');
  await page.waitForFunction(()=>game.voyage.action==='挖出宝箱');
  await k.up('w');await k.up('Shift');await k.press('e');
  await click('#yard-reward');await click('[data-task=trip]');
  assert.equal((await state()).fishery.coins,33);
  await shot('commissions');
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  console.log('PASS: grow, walk, harvest, feed, guest, commission, market, touch, reload and rollover.');
}catch(e){await shot('error');console.error(await state());throw e;}finally{await browser.close();}
