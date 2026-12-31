import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Treasure,TREASURE_KEY,BOTTLE,CHART,CHEST,RELICS} from '../src/crescent/Treasure.js';
import {heightAt} from '../src/crescent/World.js';
function memory(){
  const db=new Map();
  return {getItem:key=>db.get(key),setItem:(key,value)=>db.set(key,value)};
}
function chart(book){
  book.collect(BOTTLE);book.flip(0);book.flip(2);book.collect(CHART);
}

test('bridge requires the deck; the chart keeps partial orientation through a reload',()=>{
  const storage=memory(),b=new Treasure(storage);
  assert.equal(b.collect(CHART),false);
  assert.equal(b.reachable(BOTTLE,'walk'),BOTTLE);
  assert.ok(b.collect(BOTTLE));assert.equal(b.collect(BOTTLE),false);
  assert.equal(b.reachable({...CHART,y:0},'swim'),null);
  assert.equal(b.reachable({...CHART,y:1.725},'walk'),CHART);
  b.flip(0);assert.equal(b.collect(CHART),false);
  const next=new Treasure(storage);
  next.flip(2);assert.ok(next.collect(CHART));assert.equal(next.stage,'wreck');
});
test('all six sites are reachable below the surface, and cannot be looted from a board',()=>{
  const book=new Treasure(memory());chart(book);
  for(const r of [...RELICS.slice(0,3),CHEST,...RELICS.slice(3)]){
    const floor=heightAt(r.x,r.z);
    assert.equal(book.reachable(r,'surf',0,false,heightAt),null);
    assert.equal(book.reachable(r,'swim',.2,false,heightAt),null);
    assert.equal(book.reachable(r,'swim',floor+4,true,heightAt),null);
    assert.equal(book.reachable(r,'swim',floor+1.65,true,heightAt),r);
    if(r===CHEST){
      for(const i of [0,1,1,2,2,2,2])book.dial(i);
      assert.ok(book.unlock());
    }else assert.ok(book.collect(r));
  }
  assert.equal(book.stage,'complete');assert.equal(book.target(CHEST),undefined);
});
test('any relic order works, wrong dials and duplicate pickups never unlock missing entries',()=>{
  const storage=memory(),b=new Treasure(storage);chart(b);
  assert.equal(b.collect(RELICS[3]),false);
  for(const item of [RELICS[2],RELICS[0],RELICS[1]]){
    assert.ok(b.collect(item));assert.equal(b.collect(item),false);
  }
  b.dial(0);assert.equal(b.unlock(),false);
  const next=new Treasure(storage);
  assert.equal(next.stage,'chest');assert.equal(next.exhibit('lamp'),false);
  for(const i of [1,1,2,2,2,2])next.dial(i);
  assert.ok(next.unlock());assert.equal(next.unlock(),false);
  assert.equal(next.exhibit('pearl'),false);
  assert.equal(next.target(CHEST,'pearl'),RELICS[5]);
  next.collect(RELICS[5]);assert.ok(next.exhibit('pearl'));
  assert.equal(new Treasure(storage).data.display,'pearl');
  assert.ok(next.exhibit(null));assert.equal(new Treasure(storage).data.display,null);
});
test('invalid, full and newer storage never fabricate a collection or overwrite a future save',()=>{
  const storage=memory();
  storage.setItem(TREASURE_KEY,JSON.stringify({version:1,bottle:true,chart:true,opened:true,
    found:['bell','bell','fake','pearl'],display:'pearl',dials:[9,1,'4']}));
  const b=new Treasure(storage);
  assert.deepEqual(b.data.found,['bell']);assert.equal(b.stage,'wreck');
  assert.equal(b.data.display,null);assert.deepEqual(b.data.dials,[0,0,0]);
  storage.setItem(TREASURE_KEY,'{"version":99}');
  const newer=new Treasure(storage);chart(newer);
  assert.ok(newer.warning);assert.equal(storage.getItem(TREASURE_KEY),'{"version":99}');
  const full=new Treasure({getItem:()=>null,setItem:()=>{throw Error('full');}});
  chart(full);assert.ok(full.warning);assert.equal(full.stage,'wreck');
});
