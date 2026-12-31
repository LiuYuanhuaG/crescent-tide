import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ISLAND_KEY} from '../src/crescent/Island.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/fishing-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(12000);
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
const shot=async name=>{await page.waitForTimeout(140);await page.screenshot({path:resolve(out,name+'.png')});};
async function ready(){
  await page.waitForFunction(()=>window.game?.ready||!document.getElementById('load-error').hidden,{}, {timeout:120000});
  assert.ok(await page.evaluate(()=>game.ready),await page.locator('#load-error').textContent());
}
const press=()=>page.keyboard.press('e');
const bite=()=>page.waitForFunction(()=>game.harbor.run?.line?.phase==='bite');
async function reel(activate){
  for(let i=0;i<16;i++){
    await page.waitForFunction(()=>!game.harbor.run.line||game.harbor.run.line.tension<48);
    if(!await page.evaluate(()=>!!game.harbor.run.line))break;
    await activate();
  }
  await page.waitForSelector('#voyage[open]');
  assert.match(await page.textContent('#voyage-title'),/厘米/);
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#fishing-link');await shot('market');
  assert.ok(await page.isDisabled('[data-spot="1"]'));
  await click('[data-spot="0"]');
  await page.evaluate(()=>{game.voyage.fishing.book.rand=()=>.5;});
  await press();await shot('wait');await press();
  assert.match(await page.textContent('#voyage-title'),/太早/);
  await click('#fish-again');await bite();await press();
  for(let j=0;j<3;j++)await press();
  assert.match(await page.textContent('#voyage-title'),/断了/);
  await click('#fish-again');await bite();await press();
  await page.keyboard.press('l');
  const paused=await page.evaluate(()=>game.harbor.run.line.elapsed);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(()=>game.harbor.run.line.elapsed),paused);
  await click('#fish-resume');await press();await shot('reel');
  await reel(press);await shot('catch');
  await click('#fish-basket');await click('#fish-order');
  assert.equal(await page.evaluate(()=>game.voyage.fishing.book.data.coins),12);
  assert.ok(await page.isDisabled('#fish-order'));
  // Simulate one completed island trip from a previous session, keep the actual trading ledger.
  await page.evaluate(key=>{
    const d=JSON.parse(localStorage.getItem(key));d.trips=1;d.wood=3;
    localStorage.setItem(key,JSON.stringify(d));
  },ISLAND_KEY);
  await page.reload();await ready();
  await page.setViewportSize({width:320,height:640});
  await tap('#journal-open');await tap('[data-journal-tab=fishing]');
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await tap('[data-bait="1"]');await shot('mobile');
  await tap('[data-spot="1"]');
  await page.evaluate(()=>{game.voyage.fishing.book.rand=()=>.02;});
  const touch=()=>tap('#fish-action');
  await touch();await bite();await touch();await shot('touch');
  await reel(touch);await shot('rare');
  await tap('#fish-basket');await tap('[data-sell="4"]');await tap('[data-project=stand]');
  await tap('[data-project=reel]');await tap('#journal-close');await tap('#fish-leave');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.setViewportSize({width:1280,height:800});await page.reload();await ready();
  const data=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(data.wood,2);assert.equal(data.fishery.coins,11);
  assert.equal(data.fishery.log[4].stock,0);assert.equal(data.fishery.log[4].total,1);
  assert.equal(data.fishery.orders,1);assert.equal(data.fishery.owned.length,2);
  assert.ok(await page.evaluate(()=>game.world.fishing.stand.visible&&!game.world.fishing.gear.visible));
  await page.evaluate(()=>{game.player.reset({x:17,z:166,yaw:.3});game.pitch=-.12;});
  await shot('stand');
  await page.keyboard.down('w');
  await page.waitForFunction(()=>game.voyage.fishing.shop?.id==='stand');
  await page.keyboard.up('w');await press();
  await page.waitForSelector('#journal[open] #fish-order');
  assert.equal(await page.textContent('#journal-stage'),'渔市　11 贝　·　木料 2 份　·　交付 1 单');
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  console.log('PASS: cast, early, snap, pause, reel, order, touch, rare fish, sale, projects, reload.');
}catch(e){
  console.error(await page.evaluate(()=>({line:window.game?.harbor?.run?.line,err:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw e;
}finally{await browser.close();}
