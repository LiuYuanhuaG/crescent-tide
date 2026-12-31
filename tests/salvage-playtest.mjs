import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/salvage-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const k=page.keyboard;
const wait=(fn,timeout=18000)=>page.waitForFunction(fn,null,{timeout});
const ready=()=>wait(()=>window.game?.ready,120000);
const shot=name=>page.screenshot({path:resolve(out,name+'.png')});
const click=s=>page.locator(s).click({timeout:10000});
const tap=s=>page.locator(s).tap({timeout:10000});
async function align(){
  if(!await page.evaluate(()=>game.harbor.run.steer))await k.press('h');
  await wait(()=>{
    const t=game.voyage.mapPoint,p=game.position;
    return t&&Math.cos(Math.atan2(t.x-p.x,t.z-p.z)-game.yaw)>.998;
  });
}
async function sail(){
  await align();
  await k.down('w');
  await wait(()=>Math.hypot(game.voyage.mapPoint.x-game.position.x,game.voyage.mapPoint.z-game.position.z)<28.6,55000);
  await k.up('w');await wait(()=>game.speed===0&&game.voyage.action);
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await k.press('l');await click('[data-journal-tab=launch]');await shot('dock');
  await click('#dive-start');await sail();await shot('buoy');await k.press('e');
  await wait(()=>game.player.mode==='swim');
  await page.setViewportSize({width:320,height:640});
  await tap('#dive-home');await tap('#launch-steer');await shot('mobile');
  await tap('#station-interact');await wait(()=>game.player.mode==='boat');
  await tap('#station-interact');await wait(()=>game.player.mode==='swim');
  const down=await page.locator('#descend').boundingBox();
  await page.mouse.move(down.x+12,down.y+12);await page.mouse.down();
  await wait(()=>game.player.diveDepth>3);await page.mouse.up();
  await shot('mobile-depth');
  await page.setViewportSize({width:1280,height:800});
  await k.press('l');
  const air=await page.evaluate(()=>game.harbor.run.oxygen);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>game.harbor.run.oxygen),air);
  await click('#journal-close');
  await k.down('Shift');await k.down('c');
  await wait(()=>game.player.diveDepth>12);
  await shot('ship');
  await page.mouse.move(760,500);await page.mouse.down();
  await page.mouse.move(760,330,{steps:4});await page.mouse.up();
  for(let i=0;i<3;i++){
    await align();await k.down('w');
    await wait(()=>game.voyage.action.startsWith('拾取'));
    await k.up('w');await shot(`relic-${i}`);await k.press('e');
    const state=await page.evaluate(()=>game.harbor.run);
    console.log('Cargo:',state.cargo,'Air:',state.oxygen);
    assert.equal(state.cargo.length,i+1);
  }
  await k.up('c');await k.down('Space');await align();await k.down('w');
  await wait(()=>game.voyage.action==='带宝登船');
  await k.up('w');await k.up('Space');await k.up('Shift');await shot('boat');
  await k.press('e');await wait(()=>game.harbor.run.phase==='return');
  assert.equal(await page.evaluate(()=>game.voyage.launch.book.wallet.coins),0);
  await sail();await k.press('e');await page.waitForSelector('#launch-refit');await shot('result');
  assert.equal(await page.evaluate(()=>game.voyage.launch.book.wallet.coins),60);
  await click('#launch-refit');await click('[data-refit=tank]');await click('[data-refit=fins]');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  const {launch,fishery}=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(fishery.coins,18);assert.equal(launch.relics.length,3);
  assert.ok(launch.fullBest>0);assert.deepEqual(launch.owned,['tank','fins']);
  assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  console.log('PASS: sailing, boarding, dive controls, pause, three relics, handoff and saved upgrades.',launch);
}catch(error){
  console.error(await page.evaluate(()=>({pos:window.game?.position,run:window.game?.harbor?.run,
    action:window.game?.harbor?.run&&game.voyage.action,errors:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw error;
}finally{await browser.close();}
