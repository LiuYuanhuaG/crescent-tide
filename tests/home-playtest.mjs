import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ISLAND_KEY} from '../src/crescent/Island.js';
import {HOUR} from '../src/crescent/Home.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/home-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(9000);
const k=page.keyboard;
const ready=()=>page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
async function shot(name){
  await page.waitForTimeout(360);await page.screenshot({path:resolve(out,name+'.png')});
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await k.press('l');await click('[data-journal-tab=home]');
  assert.ok(await page.isDisabled('#home-build'));
  for(const width of [761,821]){
    await page.setViewportSize({width,height:650});
    assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  }
  await page.setViewportSize({width:1280,height:800});
  // A returning player with three completed island trips, two sea collections and no house.
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({
    version:1,trips:3,wood:9,gems:[0,1,2],fishery:{coins:100},
    launch:{relics:['bell'],grotto:{items:['moon'],runs:1}},
  })),ISLAND_KEY);
  await page.reload();await ready();
  // Start the full eight-hour interval with the final layout, independent of click speed.
  await page.evaluate(()=>{
    const builtAt=Date.now();
    game.voyage.island.home.book.clock=()=>builtAt;
  });
  await k.press('l');await click('[data-journal-tab=island]');await click('#home-link');
  await click('#home-build');assert.ok(await page.isDisabled('[data-home-slot="2"]'));
  assert.match(await page.textContent('#home-income'),/20 分钟/);
  await click('[data-home-slot="1"]');await click('[data-furniture=palm]');
  await click('[data-exhibit=gem0]');await click('#home-build');await click('#home-build');
  await click('[data-home-slot="2"]');await click('[data-furniture=sofa]');await click('#home-rotate');
  await click('[data-home-slot="3"]');await click('[data-furniture=lamp]');
  await click('[data-exhibit=bell]');
  await shot('plan');
  await page.setViewportSize({width:320,height:640});
  await page.locator('#journal').evaluate(el=>el.scrollTop=0);
  await shot('mobile-top');
  await tap('[data-home-slot="0"]');await tap('[data-furniture=palm]');
  await tap('#home-store');await tap('[data-furniture=palm]');
  await tap('[data-exhibit=moon]');
  assert.ok(await page.isDisabled('[data-exhibit=star]'));
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('mobile');
  await page.setViewportSize({width:1280,height:800});
  await click('#home-visit');await shot('house');
  await k.down('w');await page.waitForFunction(()=>game.position.z>184.55);await k.up('w');
  await shot('inside');await k.press('e');await page.waitForSelector('#home-visit');
  assert.equal(await page.evaluate(()=>game.journal.tab),'home');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  // Simulate ten hours away, leaving all earned amounts and placed objects unchanged.
  await page.evaluate(({key,hour})=>{
    const save=JSON.parse(localStorage.getItem(key));save.home.since-=10*hour;
    localStorage.setItem(key,JSON.stringify(save));
  },{key:ISLAND_KEY,hour:HOUR});
  await page.reload();await ready();await k.press('l');await click('[data-journal-tab=home]');
  await shot('income');assert.equal(await page.textContent('#home-claim'),'领取 96 贝');
  assert.match(await page.textContent('#home-income'),/已累计 8 小时/);
  await click('#home-claim');assert.ok(await page.isDisabled('#home-claim'));
  await page.evaluate(()=>{game.voyage.island.home.book.clock=()=>Date.now()+300000;});
  await page.waitForFunction(()=>document.getElementById('home-claim').textContent==='领取 1 贝');
  assert.ok(await page.isEnabled('#home-claim'));
  await page.reload();await ready();
  const data=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(data.fishery.coins,122);assert.equal(data.wood,0);
  assert.equal(data.home.level,3);assert.equal(data.home.display,'moon');
  assert.deepEqual(data.home.layout.map(p=>p.id),['palm','chair','sofa','lamp']);
  assert.equal(data.home.layout[2].turn,1);
  await page.waitForFunction(()=>game.world.island.home.festival.visible&&game.world.island.home.display.visible);
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);assert.deepEqual(errors,[]);
  console.log('PASS: three levels, swap, store, rotation, display, walk indoors, touch, income cap, reload.');
}catch(error){
  console.error(await page.evaluate(()=>({pos:window.game?.position,home:window.game?.voyage?.island?.book.data.home,
    errors:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw error;
}finally{await browser.close();}
