import test from 'node:test';
import assert from 'node:assert/strict';
import {Island} from '../src/crescent/Island.js';
import {currentStreak} from '../src/crescent/Festival.js';
import {theme,weekOf,weekLabel,points,ranking} from '../src/crescent/TideWeek.js';

function setup(restaurant={level:1},stamps=[true,true,true]){
  let now=new Date(2026,11,31,12);
  let save=JSON.stringify({version:1,trips:6,best:3,home:{level:3},restaurant,
    yard:{today:{day:20261231,guest:0},stamps,stock:[30,5,5]},
    fishery:{log:[{total:8,stock:8,best:22}]}});
  const storage={getItem:()=>save,setItem:(_,s)=>{save=s;}};
  const load=()=>{
    const b=new Island(storage);b.yard.clock=()=>now.getTime();b.restaurant.random=()=>0;
    b.restaurant.sync();return b.restaurant;
  };
  const r=load();
  function advance(n){now.setDate(now.getDate()+n);r.sync();}
  function serve(){
    const row=r.data.today.tickets.find(t=>!t.done);
    assert.ok(r.cook(row.id));assert.ok(r.serve(r.data.today.day,row.id,true));
  }
  return {r,advance,serve,load};
}
test('two tables credit both guests but only one day, walk-ins and stale orders do not count',()=>{
  const {r,serve,advance,load}=setup({level:3});
  serve();serve();
  assert.deepEqual(r.data.festival.visits,[1,1,0,0]);
  assert.equal(r.data.festival.streak,1);
  assert.ok(r.cook('tart'));assert.ok(r.serve(20261231,'tart',false));
  assert.equal(r.claimLetter(0),false);
  advance(1);assert.ok(r.cook('tart'));assert.equal(r.serve(20261231,'tart',true),0);
  advance(-1);assert.equal(r.data.today.day,20270101);
  assert.deepEqual(load().data.festival.visits,[1,1,0,0]);
});
test('new year, missed days, unclaimed letters and festival stock persist independently',()=>{
  const {r,serve,advance,load}=setup();
  assert.equal(r.wish(1),false);assert.equal(r.cook('jelly'),false);
  serve();advance(1);serve();
  assert.equal(r.stage,2);assert.ok(r.cook('jelly',true));
  advance(1);serve();assert.equal(r.stage,3);assert.ok(r.wish(2));
  advance(2);assert.equal(currentStreak(r.data.festival,r.data.today.day),0);
  serve();assert.equal(r.data.festival.streak,1);
  const restored=load(),coins=r.wallet.coins;
  assert.equal(restored.stage,3);assert.equal(restored.data.festival.wish,2);
  assert.equal(restored.data.perfect.jelly,1);
  assert.ok(restored.claimLetter(0));assert.equal(restored.claimLetter(0),false);
  assert.equal(load().claimLetter(0),false);assert.equal(load().wallet.coins,coins+6);
});
test('postmarks can unlock the recipe after the streak, without spending an extra reservation',()=>{
  const {r,advance,serve,load}=setup({level:1},[]);
  serve();advance(1);serve();assert.equal(r.stage,1);
  assert.ok(r.island.yard.serve(20270101,0));
  assert.equal(load().stage,2);assert.ok(r.cook('jelly'));
});
test('migration uses only the completed ticket on file; impossible dates cannot grant letters',()=>{
  const old={level:1,sales:20,orders:{tart:20},today:{day:20261231,tickets:[{id:'tart',guest:2,done:true}]}};
  const {r,advance,load}=setup(old);
  assert.equal(r.stage,1);advance(1);assert.deepEqual(load().data.festival.visits,[0,0,1,0]);
  const bad=setup({...old,festival:{last:20260230,best:90,streak:10,visits:[2],wish:2}}).r;
  assert.equal(bad.stage,0);assert.equal(bad.claimLetter(0),false);
});
test('only post-unlock walk-ins advance the night sign, even across midnight and reload',()=>{
  const {r,serve,advance,load}=setup();
  const sell=()=>{
    assert.ok(r.cook('jelly'));assert.equal(r.serve(r.data.today.day,'jelly',false),7);
  };
  serve();assert.ok(r.cook('tart'));assert.equal(r.serve(20261231,'tart',false),3);
  advance(1);serve();assert.equal(r.data.night.sold,0);
  sell();sell();assert.equal(r.startPairs(),false);
  advance(1);assert.equal(r.serve(20270101,'jelly',false),0);
  assert.equal(load().data.night.sold,2);
  r.camp.yard.stock[0]+=8;
  for(let i=0;i<6;i++)sell();
  assert.equal(r.claimNightMarket(),false);sell();
  const before=r.wallet.coins;
  assert.ok(r.claimNightMarket());assert.equal(r.claimNightMarket(),false);
  const restored=load();assert.equal(restored.claimNightMarket(),false);
  assert.equal(restored.wallet.coins,before+10);
  assert.equal(restored.total,2);assert.equal(restored.data.night.sold,9);
});
test('misses remain visible until the next turn; losing, retrying and matching do not spend inventory',()=>{
  const {r,serve,advance,load}=setup();
  serve();advance(1);serve();advance(1);serve();
  for(let i=0;i<3;i++){r.cook('jelly');r.serve(20270102,'jelly',false);}
  const before=r.wallet.coins;
  assert.ok(r.wish(1));assert.ok(r.startPairs());
  const p=r.pairs,a=0,b=p.cards.findIndex(v=>v!==p.cards[a]);
  assert.equal(r.flipCard(-1),false);
  for(let i=0;i<7;i++){
    assert.ok(r.flipCard(a));assert.equal(r.flipCard(a),false);assert.ok(r.flipCard(b));
    assert.deepEqual(p.open,[a,b]);
  }
  assert.ok(p.over&&!p.won);assert.equal(r.flipCard(a),false);
  assert.ok(r.startPairs());assert.ok(r.wish(2));
  const play=()=>{
    for(const face of new Set(r.pairs.cards)){
      const left=r.pairs.cards.indexOf(face),right=r.pairs.cards.lastIndexOf(face);
      assert.ok(r.flipCard(left));assert.ok(r.flipCard(right));assert.equal(r.flipCard(left),false);
    }
  };
  play();assert.ok(r.pairs.won);assert.equal(r.wallet.coins,before);
  assert.deepEqual(load().data.night.records,[0,4,0]);
  r.wish(1);r.startPairs();r.flipCard(a);r.flipCard(b);play();
  assert.deepEqual(load().data.night.records,[0,4,0]);
});
test('a damaged market cannot grant a sign from reservation sales or records before unlocking',()=>{
  const raw={level:1,sales:5,orders:{tart:3},festival:{last:20261231,streak:2,best:2},
    night:{sold:999,records:[4,4,4],claimed:true}};
  const {r}=setup(raw);
  assert.deepEqual(r.data.night,{sold:2,records:[0,0,0],claimed:false});
  assert.equal(r.claimNightMarket(),false);
  assert.equal(setup(raw,[]).r.data.night.sold,0);
});
function finishWeek(){
  const game=setup(),{r,serve,advance}=game;
  const goal=theme(r.data.week.id);
  assert.equal(goal.walkins,6);assert.equal(r.data.week.id,weekOf(20261231));
  serve();assert.equal(r.data.week.tables,0);
  advance(1);serve();advance(1);serve();
  for(let i=0;i<goal.walkins;i++){assert.ok(r.cook('jelly'));assert.ok(r.serve(r.data.today.day,'jelly',false));}
  assert.equal(r.data.week.walkins,6);assert.equal(r.data.week.tables,2);
  assert.equal(r.claimWeek(r.data.week.id),0);
  winPairs(r);
  return game;
}
function winPairs(r){
  assert.ok(r.startPairs());
  for(const face of new Set(r.pairs.cards)){
    const a=r.pairs.cards.indexOf(face),b=r.pairs.cards.lastIndexOf(face);
    r.flipCard(a);r.flipCard(b);
  }
}
test('a week crossing New Year counts repeat wins, pays once and archives scores only on Monday',()=>{
  const {r,advance,load}=finishWeek();
  const first=r.data.week.id,before=r.wallet.coins;
  assert.equal(weekLabel(first),'2026.12.28 – 2027.01.03');
  assert.equal(r.data.week.wins,1);assert.equal(r.claimWeek(first),24);
  assert.equal(r.claimWeek(first),0);assert.equal(load().wallet.coins,before+24);
  advance(1);winPairs(r);
  assert.equal(load().data.week.wins,2);assert.equal(points(r.data.week),41);
  advance(1);
  assert.equal(r.data.week.id,first+1);assert.equal(r.data.week.pending,0);
  assert.notEqual(theme(first).name,theme(first+1).name);
  advance(-1);assert.equal(load().data.week.id,first+1);
  assert.deepEqual(ranking(load().data.week),[{id:first,score:41}]);
});
test('unclaimed completed week becomes a pending reward and corrupted history is bounded',()=>{
  const {r,advance,load}=finishWeek();
  const old=r.data.week.id;advance(2);
  assert.equal(r.data.week.id,old+1);assert.equal(r.data.week.pending,1);
  assert.equal(r.claimWeek(old),0);assert.equal(load().data.week.pending,1);
  advance(21);assert.equal(r.claimWeek(r.data.week.id),24);assert.equal(r.data.week.pending,0);
  const fresh=load();assert.equal(fresh.data.week.claimed,false);
  assert.equal(fresh.claimWeek(fresh.data.week.id),0);
  const bad=setup({level:1,sales:4,orders:{tart:4},festival:{last:20261231,best:2,streak:2},
    week:{id:999999,walkins:999999,tables:999999,wins:999999,fastest:1,history:[{id:1,score:9999999}]}}).r;
  assert.equal(bad.data.week.walkins,0);assert.deepEqual(bad.data.week.history,[]);
});
