import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ISLAND_KEY} from '../src/crescent/Island.js';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const out=resolve('work/festival-playtest');await mkdir(out,{recursive:true});
const browser=await chromium.launch({
  ...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'chrome'}),
  args:['--enable-unsafe-webgpu','--ignore-gpu-blocklist'],
});
const desktop={width:1280,height:800};
const page=await browser.newPage({viewport:desktop,hasTouch:true});
const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
page.setDefaultTimeout(12000);
const click=s=>page.locator(s).click();
const shot=async name=>{await page.waitForTimeout(450);await page.screenshot({path:resolve(out,name+'.png')});};
const state=()=>page.evaluate(()=>game.voyage.island.book.data);
const open=async()=>{
  await page.waitForFunction(()=>window.game?.ready,null,{timeout:120000});
  await page.evaluate(()=>{game.voyage.island.book.restaurant.random=()=>0;});
  await page.keyboard.press('l');await click('[data-journal-tab=home]');await click('#home-festival');
};
const advance=async n=>{
  await page.evaluate(n=>{
    const y=game.voyage.island.book.yard,now=new Date(y.clock());
    now.setDate(now.getDate()+n);y.clock=()=>now.getTime();
  },n);
  await page.waitForFunction(()=>document.querySelector('.fest-banner h3')?.textContent.includes('完成一桌'));
};
const cook=async id=>{await click(`[data-cook=${id}]`);await click('#cook-finish');};
const serve=async id=>{
  await click('#fest-diner');await cook(id);await click(`[data-order=${id}]`);await click('#diner-festival');
};
try{
  // The weekly targets below refer to the week of December 28, 2026.
  await page.clock.setFixedTime(new Date(2026,11,31,12));
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version:1,trips:4,best:3,home:{level:2},restaurant:{level:1},
      yard:{stock:[40,1,1],stamps:[true,true,true]},fishery:{log:[{stock:2,total:2,best:20}]}}));
  },ISLAND_KEY);
  await page.goto(process.env.GAME_URL||'http://localhost:3366/');await open();
  // Open the first kitchen with a fixed guest and use the normal kitchen controls each day.
  await click('#fest-yard');await page.waitForSelector('.postcard');await click('#home-festival');
  await click('#fest-diner');assert.ok(await page.isDisabled('[data-cook=jelly]'));
  await click('#home-festival');await serve('tart');assert.equal(await page.locator('.fest-goals .lit').count(),1);
  await advance(1);await serve('skewer');
  await page.setViewportSize({width:320,height:640});
  const coins=(await state()).fishery.coins;
  await page.locator('[data-letter="0"]').tap();
  assert.equal((await state()).fishery.coins,coins+6);
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));await shot('mobile');
  await click('#fest-jelly');await cook('jelly');await click('[data-sell-dish=jelly]');
  assert.equal((await state()).restaurant.festival.best,2);
  await click('#diner-festival');await advance(1);await serve('tart');
  await page.locator('[data-wish="1"]').tap();
  await click('#fest-night-go');
  for(let i=0;i<8;i++){
    await cook('jelly');await click('[data-sell-dish=jelly]');
  }
  await click('#diner-night');
  const before=await state();
  assert.equal(before.restaurant.night.sold,9);
  await page.locator('#fest-night-claim').tap();
  assert.equal((await state()).fishery.coins,before.fishery.coins+10);
  await page.locator('#fest-pairs').tap();
  const cards=await page.evaluate(()=>game.voyage.island.book.restaurant.pairs.cards);
  const flip=i=>page.locator(`[data-tile="${i}"]`).tap();
  const mismatch=cards.findIndex((v,i)=>v!==cards[0]&&i>0);
  await flip(0);await flip(mismatch);
  assert.equal(await page.locator('.night-board .turned').count(),2);
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await shot('night-mobile');
  await page.setViewportSize(desktop);
  await page.locator('.fest-night').evaluate(el=>el.scrollIntoView({block:'center'}));
  for(const face of new Set(cards)){
    await flip(cards.indexOf(face));await flip(cards.lastIndexOf(face));
    if(await page.locator('.night-board .matched').count()===4)await shot('night');
  }
  assert.deepEqual((await state()).restaurant.night.records,[0,5,0]);
  await click('#night-week');
  const weekCoins=(await state()).fishery.coins;
  assert.equal((await state()).restaurant.week.tables,2);
  assert.equal((await state()).restaurant.week.walkins,9);
  await shot('week');
  await page.setViewportSize({width:320,height:640});
  await page.locator('.tide-week').evaluate(el=>el.scrollIntoView({block:'center'}));
  await shot('week-mobile');
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.locator('#week-claim').tap();
  assert.equal((await state()).fishery.coins,weekCoins+24);
  assert.equal((await state()).restaurant.week.claimed,true);
  await click('#night-exit');
  await page.setViewportSize({width:320,height:640});
  assert.ok(await page.locator('#journal').evaluate(el=>el.scrollWidth<=el.clientWidth));
  await page.setViewportSize(desktop);
  await page.locator('.home-switch').evaluate(el=>el.scrollIntoView());await shot('festival');
  const saved=(await state()).restaurant.festival;
  assert.equal(saved.wish,1);assert.equal(saved.best,3);
  await click('#fest-visit');
  await page.waitForFunction(()=>{
    const f=game.world.island.festival;
    return f.sky.visible&&f.root.visible&&f.night.visible&&f.charms[1].visible;
  });
  await shot('lanterns');assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);
  await page.reload();await open();
  assert.deepEqual((await state()).restaurant.festival,saved);
  assert.deepEqual((await state()).restaurant.night,{sold:9,claimed:true,records:[0,5,0]});
  assert.equal((await state()).restaurant.week.claimed,true);
  assert.equal(await page.locator('#week-claim').count(),0);
  assert.equal(await page.locator('#fest-night-claim').count(),0);
  assert.equal(await page.locator('[data-letter]').count(),0);
  assert.equal(await page.getAttribute('[data-wish="1"]','aria-pressed'),'true');
  await page.evaluate(()=>{game.voyage.island.book.yard.clock=()=>new Date(2027,0,4,12).getTime();});
  await page.waitForFunction(()=>document.querySelector('.tide-week h3')?.textContent==='熟客相聚');
  assert.equal((await state()).restaurant.week.history[0].score,40);
  await click('[data-week-task="tables"]');await click('#diner-week');
  assert.match(await page.innerText('.week-rank'),/40 分/);
  assert.deepEqual(await page.evaluate(()=>game.gpuErrors),[]);assert.deepEqual(errors,[]);
  console.log('PASS: three festival days, letter, seasonal cooking, touch, night market, pairs, lanterns, weekly prize, reload and Monday rollover.');
}catch(e){await shot('error');throw e;}finally{await browser.close();}
