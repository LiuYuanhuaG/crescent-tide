import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const output=resolve('work/sea-playtest');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const click=s=>page.locator(s).click();
const shot=name=>page.screenshot({path:resolve(output,`${name}.png`)});
const wait=fn=>page.waitForFunction(fn,{}, {timeout:30000});
const ready=()=>page.waitForFunction(()=>window.game?.ready,{}, {timeout:120000});
const freestyle=()=>page.getByRole('button',{name:/自由式 · 90 秒特技/}).click();
async function photograph(id){
  await click('#journal-open');
  await click(`[data-visitor=${id}]`);
  await wait(()=>game.visitor?.visible);
  await page.keyboard.press('q');
  // Skip the crossing, then use the moving animal, actual lens and shutter.
  await page.evaluate(()=>{
    const a=game.visitor;
    game.player.reset({x:a.x,z:a.z+6,yaw:Math.PI},false);
    game.player.mode='swim';game.player.diveDepth=-a.y+.24;
    game.position.y=a.y-1.65;game.pitch=0;
    function aim(){
      if(!game.visitor||!game.photoMode)return;
      const dx=a.x-game.position.x,dz=a.z-game.position.z;
      game.yaw=Math.atan2(dx,dz);
      game.pitch=Math.atan2(a.y-game.camera.position.y,Math.hypot(dx,dz));
      requestAnimationFrame(aim);
    }
    aim();
  });
  await wait(()=>game.photoMode&&!game.viewfinder.raising&&game.subjectInView().species===game.tracked);
  await shot(id);
  await page.keyboard.press('Enter');
  await wait(()=>game.tracked===null);
  const best=await page.evaluate(id=>game.observations.data.best[id],id);
  console.log(id,best);assert.ok(best.score>=50);
  await page.keyboard.press('q');
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');
  await ready();
  await click('#settings-open');await click('#next-sea');
  await wait(()=>game.settings.wind>7.01);
  await shot('weather');
  await click('#settings-close');await click('#start-race');
  const before=await page.evaluate(()=>[game.settings.wind,game.cycle.age]);
  await freestyle();
  assert.deepEqual(await page.evaluate(()=>[game.settings.wind,game.cycle.age]),[9,before[1]]);
  await page.keyboard.down('w');
  await wait(()=>game.speed>5.5);
  await page.keyboard.down('a');await page.keyboard.press('j');
  await wait(()=>game.tricks.lift>.5);
  await shot('air');
  await wait(()=>game.tricks.score>=320);
  await page.keyboard.up('a');
  for(const key of ['d','a']){
    await wait(()=>game.tricks.recover===0);
    await page.keyboard.down(key);await page.keyboard.press('j');
    await wait(()=>game.tricks.airborne);
    await wait(()=>!game.tricks.airborne);
    await page.keyboard.up(key);
  }
  await page.keyboard.up('w');
  assert.ok(await page.evaluate(()=>game.tricks.score>=1920&&game.tricks.peak>=3));
  await shot('combo');
  await click('#pause');
  const elapsed=await page.evaluate(()=>game.race.elapsed);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>game.race.elapsed),elapsed);
  await click('#resume');
  // Fast-forward the idle remainder; final scoring and record storage are live.
  await page.evaluate(()=>game.race.elapsed=89.85);
  await wait(()=>game.race.state==='finished');
  assert.match(await page.locator('#result-record').textContent(),/暮紫旋风/);
  await shot('result');await click('#result-close');
  await page.waitForFunction(age=>game.cycle.age>age,before[1]);
  await click('#settings-open');await click('#dynamic-sea');
  const wind=await page.evaluate(()=>game.settings.wind);
  assert.ok(wind>=before[0]&&wind<9);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>game.settings.wind),wind);
  await click('#settings-close');
  await page.evaluate(()=>game.player.reset({x:88,z:-34,yaw:0},false));
  await page.keyboard.press('e');
  await wait(()=>game.observations.data.started);
  await photograph('turtle');await photograph('manta');
  await click('#journal-open');await click('[data-journal-tab=equipment]');
  await shot('rewards');
  await page.getByRole('button',{name:/深湾来客/}).click();
  await page.getByRole('button',{name:/暮紫旋风/}).click();
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  assert.ok(await page.evaluate(()=>{
    const d=game.observations.data;
    return !d.dynamic&&d.freestyle>=1920&&d.skin==='spin'&&d.best.turtle&&d.best.manta&&d.photos.length===2&&!d.completed;
  }));
  await page.setViewportSize({width:320,height:640});
  await page.locator('#journal-open').tap();
  await page.locator('[data-visitor=manta]').scrollIntoViewIfNeeded();
  await shot('mobile-log');
  assert.ok(await page.locator('#journal').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await page.locator('[data-journal-tab=equipment]').tap();await freestyle();
  await page.keyboard.down('w');await wait(()=>game.speed>5.5);
  await page.locator('#ascend').tap();await wait(()=>game.tricks.airborne);
  await shot('mobile-air');
  await wait(()=>game.tricks.score===80);
  await page.keyboard.up('w');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: sea transition, fixed conditions and restore, 360, pause, records, both visitors, touch jump.');
}catch(error){
  console.error(await page.evaluate(()=>({mode:game.player?.mode,position:game.position,phase:game.race?.state,
    tricks:game.tricks,subject:game.ready&&game.subjectInView(),tracked:game.tracked,gpu:game.gpuErrors.slice(0,3)})));
  await shot('error');throw error;
}finally{await browser.close();}
