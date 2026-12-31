import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/dive-playtest');await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(12000);
const k=page.keyboard,click=s=>page.locator(s).click();
const shot=name=>page.screenshot({path:resolve(out,name+'.png')});
const ready=()=>page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
const state=()=>page.evaluate(()=>game.voyage.island.book.data);
async function catchFish(site,i,selector=`[data-dive-site=${site}]`){
  await click(selector);
  await k.down('c');
  await page.waitForFunction(()=>!document.querySelector('#dive-action').disabled);
  await k.up('c');
  await page.waitForTimeout(250);
  const press=()=>i===0?k.press('e'):page.locator('#dive-action').tap();
  await press();
  if(i===0)await shot('lock');
  await page.waitForSelector('#net-target.hit');
  await press();
  await page.waitForFunction(()=>game.voyage.fishing.dive.run.count===1);
  await shot(site);
  assert.equal((await state()).fishery.log[i].stock,1);
  await click('#dive-leave');
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#dive-link');
  await shot('harbor');await click('#dock-box');
  await catchFish('shallows',0);
  await catchFish('channel',1);
  await page.setViewportSize({width:320,height:640});
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('mobile');
  await page.getByRole('button',{name:/海莓.*收获/}).click({timeout:23000});
  await click('#dock-cook');await click('#cook-cancel');
  assert.equal((await state()).yard.stock[0],1);
  await click('#dock-cook');await click('#cook-finish');
  const saved=await state();
  assert.equal(saved.fishery.log[1].stock,0);assert.equal(saved.yard.stock[0],0);
  assert.ok([12,15].includes(saved.fishery.coins));
  await page.setViewportSize({width:1280,height:800});await shot('sale');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  assert.deepEqual((await state()).dive,saved.dive);
  assert.deepEqual((await state()).fishery,saved.fishery);
  await k.press('l');await click('[data-journal-tab=fishing]');
  await catchFish('sunset',3);
  await catchFish('deep',4);
  // Start the second leg with an established inn, without granting ingredients.
  await page.evaluate(()=>{
    const b=game.voyage.island.book;
    Object.assign(b.data,{trips:5,wood:4});
    b.data.home.level=2;b.data.restaurant.level=2;b.save();
  });
  await page.reload();await ready();
  await k.press('l');await click('[data-journal-tab=home]');await click('#home-diner');
  await click('#dish-chowder [data-supply-crop="1"]');await click('[data-plant="0"]');
  await click('[data-water="0"]');
  await page.evaluate(()=>{game.voyage.island.book.yard.clock=()=>Date.now()+310000;});
  await click('[data-pick="0"]');await click('#home-diner');
  await catchFish('reef',2,'[data-supply-fish="2"]');
  await click('[data-cook=chowder]');await click('#cook-finish');await click('[data-sell-dish=chowder]');
  const sold=await state();
  assert.equal(sold.restaurant.sales,1);assert.equal(sold.yard.stock[1],2);
  assert.equal(sold.fishery.log[2].stock,0);assert.deepEqual(sold.dive.catches,[1,1,1,1,1,0,0,0,0]);
  await shot('chowder');
  await click('[data-journal-tab=fishing]');
  await click('#dive-net');await click('[data-net-gear=tank]');
  assert.equal((await state()).fishery.coins,sold.fishery.coins-32);
  await click('[data-sell="4"]');await click('[data-net-gear=fins]');
  await click('[data-dive-site=shallows]');
  await k.down('c');await page.waitForFunction(()=>game.player.diveDepth>=3.2);await k.up('c');
  assert.equal(await page.evaluate(()=>game.voyage.fishing.dive.run.maxAir),150);
  for(let i=1;i<=5;i++){
    await page.waitForFunction(()=>!document.querySelector('#dive-action').disabled);
    await k.press('e');await page.waitForSelector('#net-target.hit');await k.press('e');
    await page.waitForFunction(n=>game.voyage.fishing.dive.run.chain===n,i);
    if(i===3)await shot('silver');
  }
  await shot('gold');await click('#dive-leave');
  const medal=await state();
  assert.equal(medal.fishery.coins,sold.fishery.coins-32+32-24+20);
  await page.reload();await ready();await k.press('l');await click('[data-journal-tab=fishing]');
  assert.equal((await state()).dive.best[0],5);
  assert.match(await page.textContent('#dock-cook'),/14 贝/);
  await page.locator('.net-gear').evaluate(el=>el.scrollIntoView({block:'end'}));await shot('gear');
  await page.setViewportSize({width:320,height:640});
  await page.locator('#dive-net').tap();assert.equal((await state()).dive.useWide,false);
  assert.equal((await state()).fishery.coins,medal.fishery.coins);
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('gear-mobile');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: five sites, planting, grill, restaurant, gear, 5-catch streak, reload and mobile swaps.');
}catch(e){
  console.error(await page.evaluate(()=>({tip:document.querySelector('#dive-tip')?.textContent,depth:window.game?.player?.diveDepth,errors:window.game?.gpuErrors})));
  await shot('error');throw e;
}finally{await browser.close();}
