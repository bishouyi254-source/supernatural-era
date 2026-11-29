import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {raidEconomy,RAID_GOLD_ACTION as BUY} from '../src/raid-economy.js';
import {itemTypes,activeIds} from '../src/v1.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {phase15RaidView} from '../src/phase15-ui.js';
const fresh=tag=>newGame('隔离经济','普通职员',101,'phase24-'+tag,{heightCm:182,weightKg:70,age:22});
const step=(s,a,ctx)=>{assert.ok(validate(s),'before '+a);assert.ok(available(s,ctx).includes(a),a);const n=act(s,a,ctx);assert.notEqual(n,s,a);assert.ok(validate(n),'after '+a);return n;};
const path=(s,as)=>as.reduce((s,a)=>step(s,a),s);
const quiet=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const rush=['raid:start','raid:rush','combat:item','combat:risk','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const one=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave'];
const e=s=>raidEconomy(s,available(s)), h=s=>s.raid.history.at(-1);
const refill=[BUY,'v1:item:gold',BUY,'v1:item:gold'];
test('true two-seal quiet and verified rush retain base reward, pay 200 exactly, no extra entitlement for rush',()=>{
 for(const [actions,base,total] of [[quiet,80,280],[rush,120,320]]){
  const s=path(fresh('reward-'+base),actions);assert.equal(s.raid.result.reward,base);assert.equal(h(s).economy.subsidy,200);assert.equal(e(s).total,total);assert.equal(s.v1.cash,500+total);assert.equal(s.bags,0);assert.equal(e(s).remaining,2);assert.deepEqual(h(s).economy.seals,s.raid.audit.seals.map(x=>x.id));
  const bytes=JSON.stringify(s);assert.equal(act(s,'raid:finish'),s);assert.equal(JSON.stringify(s),bytes);assert.match(phase15RaidView(s,available(s),String),new RegExp('实际到账 '+total));
 }
});
test('three quiet commissions, dedicated purchase and actual deployment maintain finite cash and original merchant stock',()=>{
 let s=fresh('three');for(let i=1;i<=3;i++){
  s=path(s,quiet);assert.equal(s.v1.cash,780+(i-1)*40);assert.equal(h(s).economy.subsidy,200);assert.equal(s.bags,0);assert.equal(s.v1.stock.gold,2);assert.equal(e(s).remaining,i===3?0:2);
  if(i<3){const start=s.v1.cash;s=step(s,BUY);assert.equal(s.v1.cash,start-120);assert.equal(s.v1.items.gold,1);assert.equal(s.bags,0);assert.equal(e(s).remaining,1);
  s=path(s,['v1:item:gold',BUY,'v1:item:gold']);assert.equal(s.v1.cash,start-240);assert.equal(s.v1.items.gold,0);assert.equal(s.bags,2);assert.equal(e(s).remaining,0);assert.equal(act(s,BUY),s);}
 }
 assert.equal(s.raid.serial,3);assert.ok(!available(s).includes('raid:start'));assert.ok(!available(s).includes(BUY));assert.equal(s.v1.cash,860);assert.deepEqual(s.raid.history.map(x=>x.economy.purchased.length),[2,2,0]);
});
test('early, partial, zero/one container and kit use only actual verified sealed receipts',()=>{
 let s=path(fresh('early'),['raid:start','raid:rush','raid:leave']);assert.equal(s.v1.cash,500);assert.equal(e(s).remaining,0);
 s=path(fresh('partial'),one);assert.equal(s.v1.cash,640);assert.equal(s.bags,1);assert.equal(e(s).remaining,1);s=step(s,BUY);assert.equal(s.v1.cash,520);assert.equal(s.v1.items.gold,1);assert.ok(!available(s).includes(BUY));
 s=step(s,'v1:item:gold');assert.equal(s.bags,2);
 const kit=path(fresh('kit'),[...quiet.slice(0,-1),'raid:kit']);assert.equal(kit.raid.result.reward,40);assert.equal(kit.v1.items.film,1);assert.equal(e(kit).total,240);assert.equal(kit.v1.cash,740);
 let no=fresh('no');no.bags=0;assert.ok(validate(no));no=path(no,['raid:start','raid:silent','combat:avoid','combat:avoid']);assert.ok(!available(no).includes('raid:contain'));no=step(no,'raid:leave');assert.equal(e(no).total,0);assert.equal(e(no).remaining,0);
});
test('unused entitlements expire on next commission start and cannot accumulate; no procurement during active challenge',()=>{
 let s=path(fresh('expiry'),one);assert.equal(e(s).remaining,1);
 s=step(s,'raid:start');assert.equal(e(s).remaining,0);assert.equal(act(s,BUY),s);
 s=step(s,'raid:leave');assert.equal(e(s).remaining,0);assert.equal(s.raid.history[0].economy.purchased.length,0);assert.equal(act(s,BUY),s);
});
test('insufficient cash and full combined inventory reject without writes; receipt-backed supply does not modify original prices',()=>{
 const s=path(fresh('gates'),quiet);assert.equal(itemTypes.gold.cash,120);assert.equal(itemTypes.film.cash,150);
 for(const patch of [x=>x.v1.cash=119,x=>{x.bags=1;x.v1.items.gold=1;},x=>{x.v1.items.gold=2;}]){let x=structuredClone(s);patch(x);assert.ok(validate(x));const old=JSON.stringify(x);assert.ok(!available(x).includes(BUY));assert.equal(act(x,BUY),x);assert.equal(JSON.stringify(x),old);}
 let x=structuredClone(s);x.v1.cash=120;assert.ok(validate(x));x=step(x,BUY);assert.equal(x.v1.cash,0);assert.equal(x.v1.items.gold,1);
});
test('real death or crisis after verified seal never pays grant or vests purchases',()=>{
 let s=fresh('crisis');s.spirits=[{...makeSpirit('watch'),revivalProgress:94}];assert.ok(validate(s));
 s=path(s,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:ability:player-watch']);assert.ok(s.crisis);assert.equal(h(s).contained,1);assert.equal(h(s).economy.subsidy,0);assert.equal(s.v1.cash,500);assert.deepEqual(h(s).economy.seals,[]);assert.ok(!available(s).includes(BUY));
 let d=path(fresh('death'),['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:risk','combat:risk','combat:risk','combat:risk']);assert.equal(d.systems.death,'pending');assert.equal(h(d).contained,1);assert.equal(h(d).economy.subsidy,0);assert.equal(d.v1.cash,500);d=step(d,'death:commit');assert.ok(!available(d).includes(BUY));
});
test('legacy historical records never backpay and active legacy preproof seals do not generate fake evidence',()=>{
 let old=path(fresh('old'),quiet);delete h(old).economy;old.v1.cash-=200;old.raid.result.after.cash-=200;h(old).growth.after.cash-=200;assert.ok(validate(old));const b=JSON.stringify(old);assert.equal(e(old).total,80);assert.ok(!available(old).includes(BUY));assert.equal(JSON.stringify(old),b);
 old=step(old,'rest');assert.equal(old.v1.cash,580);assert.equal(h(old).economy,undefined);
 let x=path(fresh('old-active'),quiet.slice(0,5));delete x.raid.audit;assert.ok(validate(x));x=path(x,quiet.slice(5));assert.equal(h(x).economy.subsidy,100);assert.equal(x.v1.cash,680);assert.equal(e(x).remaining,1);
});
test('purchase and grant atomic save failure and stale action, no double cash or duplicate items',()=>{
 let bytes=JSON.stringify(path(fresh('atomic'),quiet.slice(0,-1))),fail=false;
 const storage={getItem:k=>k===SAVE_KEY?bytes:null,setItem:(k,v)=>{if(fail)throw Error('simulated storage failure');if(k===SAVE_KEY)bytes=v;}};
 let store=createGameStore(storage),t=store.read().token,b=bytes;fail=true;assert.equal(store.dispatch('raid:finish',t).committed,false);assert.equal(bytes,b);fail=false;assert.ok(store.dispatch('raid:finish',t).committed);
 t=store.read().token;b=bytes;fail=true;assert.equal(store.dispatch(BUY,t).committed,false);assert.equal(bytes,b);fail=false;let p=store.dispatch(BUY,t);assert.ok(p.committed);assert.equal(p.state.v1.cash,660);assert.equal(p.state.v1.items.gold,1);assert.equal(e(p.state).remaining,1);
 b=bytes;assert.equal(store.dispatch(BUY,t).committed,false);assert.equal(bytes,b);store=createGameStore(storage);assert.equal(e(store.read().state).remaining,1);
 const n=step(store.read().state,BUY,{actionId:'isolated-purchase-once'});assert.equal(act(n,BUY,{actionId:'isolated-purchase-once'}),n);assert.equal(n.v1.cash,540);
});
test('dedicated supply does not expand original shop, chapters or city purchasing permissions',()=>{
 let s=path(fresh('legacy'),['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish']);s=path(s,quiet);
 assert.ok(available(s).includes('chapter:supply'));const b=s.bags;s=step(s,'chapter:supply');assert.equal(s.bags,b+1);assert.equal(s.v1.stock.gold,2);
 // Actual original merchant purchase does not touch the dedicated proof.
 let q=path(fresh('ordinary-shop'),quiet);q=step(q,'v1:buy:gold');assert.equal(q.v1.stock.gold,1);assert.equal(h(q).economy.purchased.length,0);assert.equal(q.v1.cash,660);
});
test('isolation fixtures preserve actual multi ownership, legal calls, revival and risk through resupply/re-entry',()=>{
 for(const [tag,ids,dev,action,combo] of [['basic',['watch','echo'],0,'combat:ability:player-watch',false],['developed',['watch','shadow'],50,'combat:focus:player-watch',false],['combo',['watch','echo'],25,'combat:combo',true]]){
  let s=fresh(tag);s.spirits=ids.map((id,i)=>({...makeSpirit(id),development:dev,revivalProgress:20+i*2}));s.relations.push(relationship(...s.spirits));if(combo)s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id});assert.ok(validate(s));
  s=path(s,['raid:start','raid:rush',action,'combat:risk',...rush.slice(4)]);assert.equal(s.v1.cash,820);const old=s.spirits.map(g=>({id:g.id,dev:g.development,revival:g.revivalProgress}));s=path(s,refill);s=step(s,'raid:start');assert.deepEqual(s.spirits.map(g=>g.id),old.map(g=>g.id));assert.deepEqual(s.spirits.map(g=>g.development),old.map(g=>g.dev));assert.ok(s.spirits.every((g,i)=>g.revivalProgress>=old[i].revival));assert.equal(s.raid.serial,2);
 }
});
test('tampered subsidy, missing receipts, duplicate entitlement and third-commission purchase reject without throwing',()=>{
 const s=path(fresh('bad'),quiet);
 for(const patch of [x=>h(x).economy.subsidy=300,x=>h(x).economy.seals.push('fake'),x=>h(x).economy.purchased=[h(x).economy.seals[0],h(x).economy.seals[0]],x=>h(x).audit.seals=[null],x=>h(x).economy.purchased=['fake']]){let x=structuredClone(s);patch(x);assert.equal(validate(x),false);}
});
test('finished city history preserves original city purchase ban even with real seal proof',()=>{
 let s=step(fresh('city'),'school:outside');for(let i=0;i<150&&!s.school.canonResolved;i++)s=step(s,'rest');assert.ok(s.school.canonResolved);
 s=path(s,['dc:start','dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);assert.ok(s.dachang.started);s=path(s,quiet);
 assert.equal(h(s).economy.subsidy,200);assert.equal(e(s).remaining,2);assert.match(e(s).reason,/大昌市/);assert.ok(!available(s).includes(BUY));assert.ok(!available(s).includes('v1:buy:gold'));assert.equal(act(s,BUY),s);
});
test('existing consumable replacement cost remains 150; legal rush consumes one film and does not claim net sustainability',()=>{
 let s=path(fresh('film'),rush);assert.equal(s.systems.items.barrier,1);assert.equal(s.raid.start.barrier,2);assert.equal(s.raid.result.after.barrier,1);s=path(s,refill);assert.equal(s.v1.cash,580);s=path(s,['v1:buy:film','v1:item:film']);assert.equal(s.v1.cash,430);assert.equal(s.systems.items.barrier,2);assert.equal(s.v1.stock.film,1);
});
