import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/creatures-playtest');await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:850},hasTouch:true});
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(12000);
const k=page.keyboard,click=s=>page.locator(s).click();
const shot=name=>page.screenshot({path:resolve(out,name+'.png')});
const ready=()=>page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
const state=()=>page.evaluate(()=>game.voyage.island.book.data);
const action=()=>page.locator('#dive-action').tap();
const available=()=>page.waitForFunction(()=>!document.querySelector('#dive-action').disabled);
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await k.press('l');await click('[data-journal-tab=fishing]');
  assert.equal(await page.locator('[data-dive-site]').count(),9);
  await shot('sites');await click('#dock-box');
  for(const [name,i] of [['coral',5],['rockpool',6],['ink',7],['urchin',8]]){
    await click(`[data-dive-site=${name}]`);
    await k.down('c');await available();await k.up('c');
    await page.waitForTimeout(220);await shot(name);
    if(i===5)await k.press('e');else await action();
    if(i===6){
      await page.waitForSelector('#net-target.cage');await shot('cage');
      await available();await action();
    }
    if(i===7){await action();await shot('line');await action();await action();}
    await page.waitForFunction(()=>game.voyage.fishing.dive.run.count>0);
    const d=await state();assert.ok(d.fishery.log[i].stock>0);
    console.log(name,d.fishery.log[i]);
    await click('#dive-leave');
  }
  await page.getByRole('button',{name:/海莓.*收获/}).click({timeout:23000});
  await page.locator('.dock-grill select').selectOption('8');
  await click('#dock-cook');await click('#cook-finish');
  const sold=await state();
  assert.equal(sold.fishery.log[8].stock,0);assert.ok(sold.fishery.coins>=24);
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();await k.press('l');await click('[data-journal-tab=fishing]');
  assert.deepEqual((await state()).fishery,sold.fishery);
  assert.deepEqual((await state()).dive,sold.dive);
  await page.setViewportSize({width:320,height:640});
  await page.locator('[data-dive-site=ink]').scrollIntoViewIfNeeded();
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('mobile');
  await page.locator('[data-dive-site=rockpool]').tap();await k.down('c');await available();await k.up('c');
  await action();await page.waitForSelector('#net-target.cage');await shot('mobile-cage');
  await available();await action();
  await page.waitForFunction(()=>game.voyage.fishing.dive.run.count===1);
  await click('#dive-leave');
  assert.equal((await state()).fishery.log[6].stock,2);
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);assert.deepEqual(errors,[]);
  console.log('PASS: four new catches, grill, reload and touch cage.');
}catch(e){
  console.error(await page.evaluate(()=>({tip:document.querySelector('#dive-tip')?.textContent,
    depth:window.game?.player?.diveDepth,errors:window.game?.gpuErrors})));
  await shot('error');throw e;
}finally{await browser.close();}
