import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/island-playtest');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const click=s=>page.locator(s).click({timeout:7000});
const shot=async name=>{await page.waitForTimeout(280);await page.screenshot({path:resolve(out,name+'.png')});};
const wait=fn=>page.waitForFunction(fn,{}, {timeout:24000});
async function ready(){
  await page.waitForFunction(()=>window.game?.ready||!document.getElementById('load-error').hidden,{}, {timeout:120000});
  assert.ok(await page.evaluate(()=>game.ready),await page.locator('#load-error').textContent());
}
const key=page.keyboard;
async function walk(x,z){
  await page.evaluate(({x,z})=>game.look(game.yaw-Math.atan2(x-game.position.x,z-game.position.z),game.pitch,1),{x,z});
  await key.down('Shift');await key.down('w');
  await page.waitForFunction(({x,z})=>Math.hypot(x-game.position.x,z-game.position.z)<1.25,{x,z},{timeout:15000});
  await key.up('w');await key.up('Shift');await page.waitForTimeout(260);
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#island-link');await shot('journal');
  for(const i of [0,1,2]){
    // Control only the random draw. Position, scoring and inventory come from gameplay.
    await page.evaluate(i=>{game.voyage.island.book.rand=()=>i===2?.99:.01;},i);
    await click('#island-start');
    assert.equal(await page.evaluate(()=>game.voyage.island.book.data.trip.event),i);
    await shot(`approach-${i}`);
    await key.down('w');
    if(i){
      await wait(()=>Math.abs(game.position.x-14)<54);
      await key.up('w');await key.press('f');
      if(i===1){
        await key.down('c');await wait(()=>game.voyage.island.canDive);await key.up('c');
        await shot('salvage');await key.press('e');
        await key.down('Space');await wait(()=>game.player.diveDepth<.1);await key.up('Space');
      }else await shot('float');
      await wait(()=>game.voyage.island.book.data.trip.bonus);
      await key.press('f');await key.down('w');
    }
    await wait(()=>game.voyage.island.book.data.trip.landed);
    await key.up('w');await shot(`land-${i}`);
    assert.ok(await page.evaluate(()=>game.voyage.island.book.data.trip.bonus));
    await click('#island-land');
    if(i===2)await walk(-4,181);
    const site=await page.evaluate(()=>game.voyage.island.book.site);
    await walk(site.x,site.z);await wait(()=>game.voyage.action==='挖出宝箱');
    await key.press('e');await shot(`loot-${i}`);await click('#island-bench');
    if(i===2)await walk(14,181);
    await walk(14,175);await key.press('e');
    const build=`[data-build="${['tent','mast','case'][i]}"]`;
    if(i===2){
      await page.setViewportSize({width:320,height:640});
      await page.locator(build).tap();
      await page.locator('[data-light="0"]').tap();
      assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await shot('mobile');await page.setViewportSize({width:1280,height:800});
    }else await click(build);
    assert.equal(await page.evaluate(()=>game.voyage.island.book.data.built.length),i+1);
    console.log(`Trip ${i+1}: event, landing, chest and construction passed`);
  }
  await shot('built');assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  await key.press('l');await click('[data-journal-tab=island]');await click('#island-return');
  await wait(()=>game.world.island.display.every(g=>g.visible));
  const d=await page.evaluate(()=>game.voyage.island.book.data);
  assert.equal(d.lit,0);assert.equal(d.trips,3);assert.equal(d.wood,1);
  assert.equal(d.built.length,3);assert.equal(d.gems.length,3);
  assert.equal(d.best,3);assert.ok(await page.evaluate(()=>game.world.island.lights.visible));
  await key.down('s');await page.waitForFunction(()=>game.position.z<165);await key.up('s');
  await shot('camp');assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  assert.deepEqual(errors,[]);console.log('PASS: return, persistence, touch and display.');
}catch(e){
  console.error(await page.evaluate(()=>({pos:window.game?.position,mode:window.game?.player?.mode,trip:window.game?.voyage?.island?.book.data,
    action:window.game?.harbor?.run&&game.voyage.action,errors:window.game?.gpuErrors?.slice(0,2)})));
  await shot('error');throw e;
}finally{await browser.close();}
