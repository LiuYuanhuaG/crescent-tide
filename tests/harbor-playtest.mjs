import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output=resolve('work/harbor-playtest');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const page=await browser.newPage({viewport:{width:1280,height:800},hasTouch:true});
const errors=[];
page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
const click=s=>page.locator(s).click();
const tap=s=>page.locator(s).tap();
const shot=async name=>{
  await page.waitForTimeout(350);
  await page.screenshot({path:resolve(output,`${name}.png`)});
};
const wait=fn=>page.waitForFunction(fn,{}, {timeout:45000});
const ready=()=>page.waitForFunction(()=>window.game?.ready,{}, {timeout:120000});
// Position fixtures skip long traversals. All triggers run through the live simulation.
async function cross(x,z){
  await page.evaluate(({x,z})=>game.player.reset({x,z,yaw:0},true),{x,z});
  await page.waitForTimeout(350);
}
async function driveSprint(){
  // Steer using the normal look control every frame. No position or score changes.
  await page.evaluate(()=>{
    function steer(){
      const r=game.harbor.run;
      if(!r||r.phase==='finished')return;
      const target=game.harbor.target;
      const turn=Math.atan2(target.x-game.position.x,target.z-game.position.z)-game.yaw;
      const diff=Math.atan2(Math.sin(turn),Math.cos(turn));
      game.look(-Math.sign(diff)*Math.min(.15,Math.abs(diff)),0,1);
      requestAnimationFrame(steer);
    }
    steer();
  });
  await page.keyboard.down('w');
  await wait(()=>game.harbor.run.phase==='finished');
  await page.keyboard.up('w');
  const stats=await page.evaluate(()=>game.harbor.data.records[game.harbor.run.route]);
  assert.ok(stats.splits[2]>5 && stats.score>=300,JSON.stringify(stats));
  console.log('Continuous sprint:',stats);
}
try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');
  await ready();
  await click('#mode-harbor');await shot('log');
  await click('.watch-log button');
  await page.keyboard.down('a');
  await wait(()=>game.voyage.action==='领取相机并出发');
  await page.keyboard.up('a');await page.keyboard.press('e');
  await wait(()=>game.harbor.run.phase==='listen');
  await page.keyboard.down('w');await page.keyboard.down('Shift');
  await wait(()=>game.position.z>=9);
  await page.keyboard.up('w');await page.keyboard.up('Shift');
  await page.evaluate(()=>game.look(-game.voyage.aimError*Math.PI/180,0,1));
  await wait(()=>game.voyage.action==='锁定信号');
  await click('#station-interact');
  await wait(()=>game.harbor.run.phase==='search');
  await page.keyboard.press('f');await cross(43,86);
  await page.keyboard.press('f');
  await page.keyboard.down('c');await wait(()=>game.voyage.action==='打开锚箱');
  await page.keyboard.up('c');await page.keyboard.press('e');
  await click('#voyage-choices button');
  assert.match(await page.locator('#voyage-detail').textContent(),/第 1 格/);
  await page.locator('.signal-switch').nth(0).click();await page.locator('.signal-switch').nth(1).click();
  await click('#voyage-choices button');
  await page.keyboard.down('Space');await wait(()=>game.voyage.action==='选择回港线');
  await page.keyboard.up('Space');await page.keyboard.press('e');
  await page.locator('#voyage-choices button').first().click();
  await cross(28,74);await cross(67,30);await cross(81,16);
  await wait(()=>game.harbor.data.delivered);
  await click('#voyage-choices .primary');
  await driveSprint();
  await shot('sprint');
  await click('#voyage-choices .voyage-choice');
  await cross(28,74);
  await wait(()=>game.harbor.run.phase==='photo');
  await page.keyboard.press('q');
  await page.evaluate(()=>{
    const s=game.marineLife.simulation.schools[6];
    game.player.reset({x:s.cx,z:s.cz+9,yaw:Math.PI},false);
    game.position.y=game.player.groundAt(game.position.x,game.position.z,Infinity);
    game.player.mode='swim';game.player.diveDepth=5;game.pitch=-.17;
  });
  await wait(()=>game.evaluatePhoto(6).vortex===true);
  await shot('silver');await page.keyboard.press('Enter');
  await wait(()=>game.harbor.run.photoScore>=50);
  await page.keyboard.press('f');await cross(67,30);await cross(81,16);
  await wait(()=>game.harbor.data.silver>0);
  await shot('silver-return');
  await click('#voyage-choices .primary');
  await shot('station');
  assert.ok(await page.evaluate(()=>game.observations.exhibit?.vortex));
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await ready();
  assert.ok(await page.evaluate(()=>game.harbor.data.records.near&&game.observations.exhibit?.vortex));
  await page.setViewportSize({width:320,height:640});
  await tap('#journal-open');await tap('[data-journal-tab=harbor]');
  await shot('mobile-log');
  assert.ok(await page.locator('#journal').evaluate(d=>d.scrollWidth<=d.clientWidth));
  await tap('[data-journal-tab=album]');await tap('.mount-photo');
  assert.equal(await page.evaluate(()=>game.observations.exhibit),undefined);
  await tap('[data-journal-tab=harbor]');await tap('[data-sprint=outer]');
  await wait(()=>game.harbor.run.phase==='ready');
  await shot('mobile-sprint');
  await driveSprint();
  await tap('#voyage-close');
  assert.ok(await page.evaluate(()=>!game.harbor.run && game.settings.time===15.5));
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  assert.deepEqual(errors,[]);
  console.log('PASS: beacon, underwater repair, route selection, timed first gate, vortex photograph, port, exhibit, reload and 320px touch controls.');
}catch(error){
  console.error(await page.evaluate(()=>({phase:game.harbor?.run?.phase,mode:game.player?.mode,position:game.position,action:game.voyage?.action,gpu:game.gpuErrors})));
  await shot('error');throw error;
}finally{await browser.close();}
