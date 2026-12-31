import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/treasure-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
const shot=async name=>{await page.waitForTimeout(220);await page.screenshot({path:resolve(out,name+'.png')});};
const wait=fn=>page.waitForFunction(fn,{}, {timeout:22000});
async function ready(){
  await page.waitForFunction(()=>window.game?.ready||!document.getElementById('load-error').hidden,{}, {timeout:120000});
  assert.ok(await page.evaluate(()=>game.ready),await page.locator('#load-error').textContent());
}
async function walk(x,z){
  await page.evaluate(({x,z})=>game.look(game.yaw-Math.atan2(x-game.position.x,z-game.position.z),game.pitch,1),{x,z});
  await page.keyboard.down('Shift');await page.keyboard.down('w');
  await page.waitForFunction(({x,z})=>Math.hypot(x-game.position.x,z-game.position.z)<.65,{x,z},{timeout:15000});
  await page.keyboard.up('w');await page.keyboard.up('Shift');
  await page.waitForTimeout(300);
}
async function diveAt(x,z,depth){
  await page.evaluate(({x,z,depth})=>{
    game.player.reset({x,z,yaw:0});game.player.mode='swim';
    game.player.diveDepth=depth;game.position.y=-depth-1.41;game.pitch=-.26;
  },{x,z,depth});
  await wait(()=>game.photoView().underwater);
  await page.waitForTimeout(250);
}
const closeNote=()=>click('#voyage-choices .primary');
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#treasure-link');await shot('log');
  await click('#treasure-start');
  await walk(87,-37);await walk(93.4,-35);
  await wait(()=>game.voyage.action==='拾起漂流瓶');
  await page.keyboard.press('e');await shot('letter');await closeNote();
  await walk(96,-35);await walk(96,13);
  await wait(()=>game.voyage.action==='拼合海图');
  await click('#station-interact');await shot('fragments');await closeNote();
  assert.match(await page.locator('#voyage-detail').textContent(),/2 片/);
  await click('[data-strip="0"]');await click('[data-strip="2"]');await closeNote();
  await shot('chart');await closeNote();
  await page.keyboard.down('w');await wait(()=>game.player.mode==='swim');
  await page.keyboard.press('f');
  await page.evaluate(()=>game.look(game.yaw-Math.atan2(78-game.position.x,61-game.position.z),0,1));
  await wait(()=>game.position.z>58);
  await page.keyboard.up('w');await page.keyboard.press('f');
  await page.keyboard.down('c');await wait(()=>game.player.diveDepth>3.3);await page.keyboard.up('c');
  await page.evaluate(()=>game.look(game.yaw,game.pitch+.2,1));
  await shot('wreck');
  await wait(()=>game.voyage.action==='探测遗物');
  await page.keyboard.press('e');await wait(()=>game.voyage.hunt.pulse>0);await shot('pulse');
  for(const [id,x,z] of [['bell',70,67],['lamp',84,66],['compass',77,63]]){
    await diveAt(x,z-2,4.6);
    await wait(()=>game.voyage.hunt.reachable);
    await page.keyboard.press('e');await shot(id);await closeNote();
  }
  await diveAt(88,68,4.7);await wait(()=>game.voyage.action==='检查邮箱');
  await page.keyboard.press('e');await closeNote();
  assert.match(await page.locator('#voyage-detail').textContent(),/0 枚/);
  await click('[data-dial="0"]');await shot('lock');
  await page.reload();await ready();
  await click('#journal-open');await click('[data-journal-tab=treasure]');await click('#treasure-start');
  await diveAt(88,68,4.7);await click('#station-interact');
  assert.match(await page.locator('[data-dial="0"]').textContent(),/1/);
  for(const i of [1,1,2,2,2,2])await click(`[data-dial="${i}"]`);
  await closeNote();await shot('opened');await closeNote();
  assert.ok(await page.evaluate(()=>game.voyage.hunt.book.data.opened));
  await page.setViewportSize({width:320,height:640});
  await shot('mobile-log');
  for(const [id,x,z,depth] of [['pearl',-45,104,7.3],['shell',117,38,2.5],['anchor',13,56,4.3]]){
    await tap(`[data-seek=${id}]`);
    await diveAt(x,z-1.8,depth);
    await wait(()=>game.voyage.hunt.reachable);
    await tap('#station-interact');await tap('#voyage-choices .primary');
    if(id!=='anchor'){await tap('#journal-open');await tap('[data-journal-tab=treasure]');}
  }
  await tap('[data-display=pearl]');
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('collection');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.setViewportSize({width:1280,height:800});
  await page.reload();await ready();
  await page.evaluate(()=>{game.player.reset({x:88,z:-38,yaw:0});game.pitch=-.07;});
  await shot('exhibit');
  assert.ok(await page.evaluate(()=>game.voyage.hunt.book.stage==='complete'&&game.world.wreck.items[5].exhibit.visible));
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  assert.deepEqual(errors,[]);console.log('PASS: bottle, pier, surf, dive, scan, lock, reload, six relics, touch and exhibit.');
}catch(e){
  console.error(await page.evaluate(()=>({pos:game.position,mode:game.player?.mode,stage:game.voyage?.hunt.book.stage,
    action:game.harbor?.run&&game.voyage.action,errors:game.gpuErrors.slice(0,2)})));
  await shot('error');throw e;
}finally{await browser.close();}
