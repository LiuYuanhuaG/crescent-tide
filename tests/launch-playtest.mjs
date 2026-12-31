import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/launch-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(10000);
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
const shot=async name=>{await page.waitForTimeout(200);await page.screenshot({path:resolve(out,name+'.png')});};
async function ready(){
  await page.waitForFunction(()=>window.game?.ready||!document.getElementById('load-error').hidden,{}, {timeout:120000});
  assert.ok(await page.evaluate(()=>game.ready),await page.locator('#load-error').textContent());
}
const key=page.keyboard;
async function sail(){
  await page.waitForFunction(()=>game.voyage.mapPoint&&Math.hypot(game.voyage.mapPoint.x-game.position.x,game.voyage.mapPoint.z-game.position.z)>40);
  if(!await page.evaluate(()=>game.harbor.run.steer))await key.press('h');
  await page.waitForFunction(()=>{
    const p=game.voyage.mapPoint,a=Math.atan2(p.x-game.position.x,p.z-game.position.z)-game.yaw;
    return Math.cos(a)>.999;
  });
  await key.down('w');
  await page.waitForFunction(()=>{
    const p=game.voyage.mapPoint;
    return Math.hypot(p.x-game.position.x,p.z-game.position.z)<28.8;
  },{}, {timeout:60000});
  await key.up('w');
  await page.waitForFunction(()=>game.voyage.action&&game.speed===0);
  console.log(await page.textContent('#objective-title'),await page.evaluate(()=>game.voyage.action));
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#launch-link');await shot('log');
  await click('[data-rescue="0"]');await shot('helm');
  await key.down('a');await page.waitForTimeout(410);await key.up('a');
  await key.press('f');await key.press('q');
  assert.ok(await page.evaluate(()=>game.player.mode==='boat'&&!game.player.boardEquipped&&!game.photoMode));
  await sail();await shot('buoy');await key.press('e');
  await sail();await shot('raft');await key.press('e');
  await key.down('w');await page.waitForFunction(()=>game.harbor.run.phase==='rescue');await key.up('w');
  await page.waitForFunction(()=>game.voyage.action==='放下绞索');
  await key.press('e');await shot('cable');
  await key.press('l');
  const frozen=await page.evaluate(()=>game.harbor.run.elapsed);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>game.harbor.run.elapsed),frozen);
  await click('#journal-close');
  await page.waitForFunction(()=>game.harbor.run.phase==='return');
  await sail();await shot('port');await key.press('e');await shot('result');
  await click('#launch-refit');
  assert.equal(await page.evaluate(()=>game.voyage.launch.book.wallet.coins),28);
  await click('[data-refit=motor]');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  const state=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(state.fishery.coins,8);assert.equal(state.launch.rescues[0],1);
  assert.ok(state.launch.best[0]>0);assert.deepEqual(state.launch.owned,['motor']);
  await page.setViewportSize({width:320,height:640});
  await tap('#journal-open');await tap('[data-journal-tab=launch]');await shot('mobile-log');
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await tap('[data-rescue="1"]');await tap('#launch-steer');
  await key.down('w');await page.waitForFunction(()=>game.speed>17);await key.up('w');
  await shot('mobile');
  await tap('#launch-log');await tap('#journal-close');await tap('#mode-free');
  assert.ok(await page.evaluate(()=>game.player.mode==='walk'&&game.freeSea));
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);assert.deepEqual(errors,[]);
  console.log('PASS: real sailing, rescue, loose cable, pause, docking, refit, persistence and touch.');
}catch(e){
  console.error(await page.evaluate(()=>({pos:window.game?.position,run:window.game?.harbor?.run,
    action:window.game?.harbor?.run&&game.voyage.action,errors:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw e;
}finally{await browser.close();}
