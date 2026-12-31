import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/grotto-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(8000);
const k=page.keyboard;
const wait=(fn,timeout=20000)=>page.waitForFunction(fn,null,{timeout});
const ready=()=>wait(()=>window.game?.ready,120000);
const shot=name=>page.screenshot({path:resolve(out,name+'.png')});
async function align(){
  if(!await page.evaluate(()=>game.harbor.run.steer))await k.press('h');
  await wait(()=>{
    const t=game.voyage.mapPoint,p=game.position;
    return t&&Math.cos(Math.atan2(t.x-p.x,t.z-p.z)-game.yaw)>.998;
  });
}
async function sail(){
  await align();await k.down('w');
  await wait(()=>Math.hypot(game.voyage.mapPoint.x-game.position.x,game.voyage.mapPoint.z-game.position.z)<28.6,48000);
  await k.up('w');await wait(()=>game.speed===0&&game.voyage.action);
  await k.press('e');
}
async function swim(action){
  await align();await k.down('w');
  await page.waitForFunction(text=>game.voyage.action===text,action,{timeout:16000});
  await k.up('w');
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await k.press('l');await page.click('[data-journal-tab=launch]');await page.click('#grotto-start');
  await sail();await wait(()=>game.player.mode==='swim');
  await k.down('Shift');await k.down('c');await wait(()=>game.player.diveDepth>10);
  await page.mouse.move(840,530);await page.mouse.down();await page.mouse.move(840,373,{steps:4});await page.mouse.up();
  await shot('entrance');
  await swim('读取潮纹');await page.waitForTimeout(240);await shot('tablet');await k.press('e');
  await swim('转动月轮');await shot('gate');await k.press('e');
  await k.up('Shift');await k.up('c');
  await page.waitForSelector('#moon-open');
  const air=await page.evaluate(()=>game.harbor.run.oxygen);
  await page.click('#moon-open');assert.match(await page.textContent('.moon-status'),/没对齐/);
  await page.setViewportSize({width:320,height:640});
  await page.tap('#moon-hint');await shot('mobile');
  assert.ok(await page.locator('#voyage').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await page.tap('.suggested');await page.tap('#moon-reset');
  await page.setViewportSize({width:1280,height:800});await shot('puzzle');
  for(let i=0;i<6&&await page.isEnabled('#moon-hint');i++){
    await page.click('#moon-hint');await page.click('.suggested');
  }
  assert.equal(await page.evaluate(()=>game.harbor.run.oxygen),air);
  await page.click('#moon-open');await wait(()=>game.harbor.run.cave.opened);
  await k.down('Shift');await k.down('c');await swim('开启宝匣');await shot('chest');await k.press('e');
  await k.up('c');await k.down('Space');await align();
  assert.ok(await page.evaluate(()=>game.harbor.run.cave.inside&&game.camera.position.y<=-8));
  await k.down('w');await wait(()=>!game.harbor.run.cave.inside);
  await wait(()=>game.voyage.action==='带宝登船');await k.up('w');await k.up('Space');await k.up('Shift');
  await k.press('e');await wait(()=>game.harbor.run.phase==='return');
  assert.equal(await page.evaluate(()=>game.voyage.launch.book.wallet.coins),0);
  await sail();await page.waitForSelector('#launch-refit');await shot('result');
  const trip=await page.evaluate(()=>game.harbor.run);
  assert.ok([32,42,65].includes(trip.paid));
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  const {launch,fishery}=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(fishery.coins,trip.paid);assert.equal(launch.grotto.items.length,1);
  assert.equal(launch.grotto.runs,1);assert.equal(launch.grotto.best,trip.elapsed);
  await page.click('#mode-harbor');await page.click('#grotto-link');await wait(()=>game.harbor.run?.call==='grotto');
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  console.log('PASS: grotto, wheels, touch, pause, cave roof, exit, delivery and reload.',trip.cave,launch.grotto,trip.paid);
}catch(error){
  console.error(await page.evaluate(()=>({pos:window.game?.position,run:window.game?.harbor?.run,
    action:window.game?.harbor?.run&&game.voyage.action,errors:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw error;
}finally{await browser.close();}
