import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const output=resolve('work/carve-playtest');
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
const wait=fn=>page.waitForFunction(fn,{}, {timeout:35000});
const ready=()=>page.waitForFunction(()=>window.game?.ready,{}, {timeout:120000});

// Follow the route using look, but leave the actual turns to A/D. No teleports.
async function drive(carving=false){
  await page.evaluate(async carving=>{
    const {BENDS}=await import('/src/crescent/Harbor.js');
    const {bendPosition}=await import('/src/crescent/Carving.js');
    const r=game.harbor.run;
    function steer(){
      if(r!==game.harbor.run||r.phase==='finished')return;
      const zone=carving&&BENDS[r.index];
      let target=game.harbor.target;
      if(zone){
        const along=bendPosition(zone,game.position).along;
        if(along<0)target=zone;
        else if(along<14)target=null;
      }
      if(target){
        const diff=Math.atan2(target.x-game.position.x,target.z-game.position.z)-game.yaw;
        const angle=Math.atan2(Math.sin(diff),Math.cos(diff));
        game.look(-Math.sign(angle)*Math.min(.14,Math.abs(angle)),0,1);
      }
      requestAnimationFrame(steer);
    }
    steer();
  },carving);
  await page.keyboard.down('w');
  if(carving)for(const [i,key] of ['a','d'].entries()){
    await page.waitForFunction(i=>game.harbor.run.turns[i].entered,i,{timeout:15000});
    await page.keyboard.down(key);
    await page.waitForFunction(i=>game.harbor.run.turns[i].angle>=35,i,{timeout:4000});
    await page.keyboard.up(key);
    await shot(`bend-${i}`);
    await page.waitForFunction(i=>game.harbor.run.turns[i].passed,i,{timeout:6000});
  }
  await wait(()=>game.harbor.run.phase==='finished');
  await page.keyboard.up('w');
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
}

try{
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await ready();
  await click('#mode-harbor');await click('#carve-start');
  await page.waitForTimeout(450);await shot('entry');
  await drive(true);
  console.log('Carves',await page.evaluate(()=>game.harbor.run.turns));
  assert.equal(await page.evaluate(()=>game.harbor.data.carve),2);
  assert.match(await page.locator('#voyage-body').textContent(),/已解锁双尾迹/);
  await shot('double');
  await click('#voyage-choices .voyage-choice');
  await drive();await click('#voyage-close');
  await click('#mode-harbor');await click('[data-sprint=near]');await drive();
  assert.ok(await page.evaluate(()=>game.world.harbor.pennants.visible));
  await page.reload();await ready();
  assert.ok(await page.evaluate(()=>game.world.harbor.pennants.visible&&game.harbor.data.carve===2));
  await click('#mode-harbor');await click('[data-sprint=near]');
  await page.keyboard.down('w');
  await wait(()=>game.harbor.run.elapsed>.2);
  await page.keyboard.up('w');
  await wait(()=>game.world.harbor.ghost.every(root=>root.visible));
  await page.waitForTimeout(900);
  await shot('trail');
  await click('#mode-harbor');await click('#show-trail');
  assert.ok(await page.locator('#twin-wake').isChecked());
  await click('#twin-wake');await click('#journal-close');
  await wait(()=>game.world.harbor.ghost.every(root=>!root.visible));
  await click('#mode-free');
  await page.reload();await ready();
  assert.ok(await page.evaluate(()=>!game.harbor.data.twinWake&&!game.harbor.data.showTrail));
  await page.setViewportSize({width:320,height:640});
  await page.locator('#mode-harbor').tap();
  await page.locator('[data-bend="1"]').scrollIntoViewIfNeeded();await shot('mobile-log');
  await page.locator('[data-bend="1"]').tap();
  await page.waitForTimeout(300);await shot('practice');
  const before=await page.evaluate(()=>game.harbor.data.voyages);
  await drive();
  assert.equal(await page.evaluate(()=>game.harbor.data.voyages),before);
  await shot('practice-result');
  await page.locator('#voyage-choices .primary').tap();
  assert.equal(await page.evaluate(()=>game.harbor.run.practice),1);
  await page.keyboard.press('r');
  assert.equal(await page.evaluate(()=>game.harbor.run.practice),1);
  assert.deepEqual(errors,[]);
  console.log('PASS: two carves, both sprints, pier flags, replay, touch practice, retry.');
}catch(error){
  console.error(await page.evaluate(()=>({position:game.position,yaw:game.yaw,speed:game.speed,
    phase:game.harbor.run?.phase,index:game.harbor.run?.index,turns:game.harbor.run?.turns,gpu:game.gpuErrors.slice(0,2)})));
  await shot('error');throw error;
}finally{await browser.close();}
