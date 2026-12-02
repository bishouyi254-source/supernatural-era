import test from 'node:test';
import assert from 'node:assert/strict';
import {act, available, validate} from '../src/engine.js';
import {hostState} from '../src/spirits.js';
import {createGameStore} from '../src/game-store.js';
import {resourceBooks, projectResourcesR} from '../src/resource-r2.js';
import {itemFixtureContext, resourceClaimAccepted, resourceStorageSuffix} from '../src/resource-r2-policy.js';
import {goldAuthority, redAuthority, goldInvestigation, setup, officerActions, advanceRedToStreet} from './phase-r3-fixtures.mjs';

function runner(set){
 return (s,a)=>{
  const c=officerActions.has(a)?set.officer:set.ctx;
  assert.ok(available(s,c).includes(a),a+' legal '+available(s,c).join(','));
  const next=act(s,a,c);
  assert.notEqual(next,s,a);
  assert.equal(validate(next,set.ctx),true,a);
  return next;
 };
}
const item=s=>s.resourcesR.r3;

test('gold box uses material receipt, real exposure, real containment, custody and transfer',()=>{
 for(const [ids,loss] of [[[],0],[['echo'],10],[['echo','shadow'],10]]){
  const set=setup('gold',ids),go=runner(set);
  let s=goldAuthority(loss).reduce(go,set.s);
  const books=resourceBooks(s,set.ctx);
  assert.equal(books.gold.lossGrams,loss?20:0);
  assert.equal(books.gold.vessels[0].grams,200);
  assert.equal(validate(s),false);
  assert.equal(available(s,{...set.ctx}).length,0);
  assert.ok(!available(s,set.officer).includes('r3:gold:place'));
  assert.ok(!available(s,set.ctx).includes('r3:gold:place'));
  for(const a of ['inv:enter','inv:wait','inv:move:office','inv:search','inv:respond','inv:cut'])
   s=go(s,a);
  const bags=s.bags, life=s.life, mark=s.investigation.playerMark.remaining;
  assert.equal(mark,3);
  s=go(s,'r3:gold:place');
  assert.equal(item(s).stage,'placed');
  assert.equal(s.investigation.source,'LOCATED');
  assert.equal(s.investigation.playerMark.remaining,2);
  assert.equal(item(s).events.at(-1).action,'leak');
  s=go(JSON.parse(JSON.stringify(s)),'inv:wait');
  assert.equal(s.investigation.playerMark.remaining,1);
  s=go(s,'r3:gold:seal');
  assert.equal(s.investigation.playerMark.remaining,1);
  assert.equal(s.life,life);
  assert.equal(s.investigation.source,'CONTAINED');
  assert.ok(!available(s,set.ctx).includes('inv:capture'));
  s=go(s,'r3:gold:custody');
  assert.equal(s.investigation.resolution,'Contained');
  assert.equal(s.outcomes.watch,'已封存');
  s=go(s,'r3:gold:transfer');
  assert.equal(item(s).stage,'transferred');
  assert.equal(item(s).custodian,set.ctx.profile.issuer.supplier);
  assert.equal(s.bags,bags);
  assert.equal(projectResourcesR(s,set.ctx).books.gold.vessels[0].holder,set.ctx.profile.issuer.supplier);
  assert.equal(s.spirits.length,ids.length);
  assert.equal(act(s,'r3:gold:transfer',set.ctx),s);
  const forged=structuredClone(s);item(forged).target='other';
  assert.equal(validate(forged,set.ctx),false);
 }
});

test('opened gold box can fail on native fatal leakage, and a pending response cannot be sealed over',()=>{
 const set=setup('gold'),go=runner(set);
 let s=goldAuthority(10).reduce(go,set.s);
 s=['inv:enter','inv:wait','inv:move:office','inv:search','inv:respond','inv:cut','r3:gold:place','inv:wait','inv:wait'].reduce(go,s);
 assert.equal(s.systems.death,'pending');
 assert.equal(item(s).stage,'empty');
 assert.equal(s.investigation.source,'LOCATED');
 assert.equal(item(s).events.at(-1).action,'release');
 assert.equal(act(s,'r3:gold:seal',set.ctx),s);
 s=go(s,'death:commit');
 assert.equal(s.systems.death,'committed');
});

test('red candle uses an issued entity only and settles 1, 2 and 3 fuel through the original encounter',()=>{
 for(const [scenario,wait,remaining,damage] of [['red4',2,1,8],['red4',1,2,8],['red4',0,3,0],['red6',0,5,0]]){
  const set=setup(scenario),go=runner(set);
  const withoutCooperation=act(set.s,'r3:start',set.ctx);
  assert.equal(withoutCooperation,set.s);
  let s=advanceRedToStreet(redAuthority.reduce(go,set.s),go);
  const old=structuredClone(s.regional.candle), before=s.life;
  s=go(s,'r3:red:light');
  for(let i=0;i<wait;i++)s=go(s,'reg:wait');
  assert.equal(item(s).fuel,remaining);
  s=go(JSON.parse(JSON.stringify(s)),'reg:discover');
  const row=item(s).burns.at(-1);
  assert.deepEqual(row.contact,{source:'regional:knocking',subjects:['player'],applied:damage===0});
  assert.equal(row.extra,damage?0:2);
  assert.equal(s.life,before-damage);
  assert.equal(s.regional.groups.find(g=>g.id==='shop').known,true);
  assert.deepEqual(s.regional.candle,old);
  assert.equal(s.regional.world.knocking,'ACTIVE');
  if(item(s).stage==='spent')assert.ok(!available(s,set.ctx).includes('r3:red:light'));
 }
});

test('red coverage follows real zones, keeps old candle unused, and returns the original remainder',()=>{
 const set=setup('red6',['echo','shadow']),go=runner(set);
 let s=advanceRedToStreet(redAuthority.reduce(go,set.s),go);
 s=['reg:discover','r3:red:light','reg:move:road','reg:wait','r3:red:extinguish'].reduce(go,s);
 assert.deepEqual(item(s).burns[0].covered,['player','shop']);
 assert.deepEqual(item(s).burns.at(-1).covered,['player']);
 assert.equal(item(s).fuel,3);
 const forgedRelight=structuredClone(s);item(forgedRelight).stage='lit';
 assert.equal(validate(forgedRelight,set.ctx),false);
 assert.equal(s.regional.candle.initial,48);
 assert.equal(s.regional.official.issued,false);
 s=['reg:verify-rule','reg:route','reg:withdraw','r3:red:return'].reduce(go,s);
 assert.equal(item(s).stage,'returned');
 assert.equal(item(s).fuel,3);
 assert.equal(item(s).custodian,set.ctx.profile.issuer.supplier);
 assert.equal(s.spirits.length,2);
 assert.equal(projectResourcesR(s,set.ctx).books.allocation.grant.fuelRemaining,3);
 assert.equal(s.regional.outcome.knocking,'ACTIVE');
 assert.equal(act(s,'r3:red:return',set.ctx),s);
 const forged=structuredClone(s);item(forged).fuel++;
 assert.equal(validate(forged,set.ctx),false);
});

test('resource admission accepts exact item approvals and independent save namespace',()=>{
 for(const args of [
  {domain:'goldBox',id:'item.gold-box',tag:'G1',refs:['W64'],approval:'R1-C'},
  {domain:'redCandle',id:'item.candle-red',tag:'G1',refs:['W118'],approval:'R1-D'}
 ]){
  assert.equal(resourceClaimAccepted({...args,scope:'isolated'}),true);
  assert.equal(resourceClaimAccepted({...args,scope:'formal'}),false);
  assert.equal(resourceClaimAccepted({...args,scope:'isolated',approval:'R1-E'}),false);
 }
 assert.equal(resourceStorageSuffix(itemFixtureContext('gold')),'.phase-r3.gold');
});

test('failed storage leaves native damage and item burn uncommitted, stale retry cannot duplicate either',async()=>{
 const set=setup('red6'),go=runner(set);
 let s=advanceRedToStreet(redAuthority.reduce(go,set.s),go);
 s=go(s,'r3:red:light');
 const key='supernatural-era.prototype.v2'+resourceStorageSuffix(set.ctx);
 const memory=new Map([[key,JSON.stringify(s)]]);
 let fails=true;
 const store=createGameStore({getItem:k=>memory.get(k)??null,setItem(k,v){if(fails)throw Error('deliberate');memory.set(k,v);}}, {context:set.ctx});
 const {token}=await store.readResource();
 const before=memory.get(key);
 assert.equal((await store.dispatchResource('reg:discover',token)).committed,false);
 assert.equal(memory.get(key),before);
 fails=false;
 assert.equal((await store.dispatchResource('reg:discover',token)).committed,true);
 assert.equal((await store.dispatchResource('reg:discover',token)).reason,'STALE');
 assert.equal(item(store.snapshot().state).fuel,2);
 assert.equal(store.snapshot().state.life,s.life);
});

test('native group escort uses one same-source contact charge and preserves the separate rope threat',()=>{
 const set=setup('red6',['echo']),go=runner(set);
 let s=advanceRedToStreet(redAuthority.reduce(go,set.s),go);
 s=['reg:discover','reg:map','reg:next','reg:next','reg:move:road','reg:move:hotpot','reg:candle:observe'].reduce(go,s);
 while(s.regional.world.chapter<174)s=go(s,'reg:wait');
 s=go(s,'reg:next');
 s=['reg:move:road','reg:move:shops','reg:route'].reduce(go,s);
 alwaysRope();
 while(s.regional.world.chapter<180)s=go(s,'reg:wait');
 s=go(s,'reg:route');
 s=go(s,'r3:red:light');
 assert.ok(available(s,set.ctx).includes('reg:plan:shop:CANDLE'));
 s=go(s,'reg:plan:shop:CANDLE');
 s=go(s,'reg:execute');
 assert.deepEqual(item(s).burns.at(-1).contact,{source:'regional:knocking',subjects:['player','shop'],applied:true});
 assert.equal(item(s).burns.at(-1).extra,2);
 assert.equal(item(s).fuel,1);
 assert.equal(s.regional.groups.find(g=>g.id==='shop').zone,'junction');
 assert.equal(s.regional.world.knocking,'ACTIVE');
 assert.ok(!available(s,set.ctx).includes('reg:execute'));
 function alwaysRope(){
  while(s.regional.world.chapter<177)s=go(s,'reg:wait');
  assert.equal(s.regional.world.rope,'ACTIVE');
  let parallel=go(s,'r3:red:light');
  const life=parallel.life;
  parallel=go(parallel,'reg:discover');
  assert.equal(item(parallel).burns.at(-1).contact,null);
  assert.equal(parallel.life,life-8);
  assert.equal(parallel.regional.world.rope,'ACTIVE');
 }
});

test('real spirit use during the open-box path preserves existing energy and revival accounting',()=>{
 const set=setup('gold',['echo','shadow'],{revival:79}),go=runner(set);
 let s=goldAuthority(0).reduce(go,set.s);
 s=['inv:enter','inv:move:office','inv:search','inv:cut','r3:gold:place'].reduce(go,s);
 const before=s;
 s=go(s,'inv:probe:player-echo');
 assert.equal(s.energy,before.energy-1);
 assert.ok(s.spirits[0].revivalProgress>before.spirits[0].revivalProgress);
 assert.equal(s.spirits[1].revivalProgress,before.spirits[1].revivalProgress);
 assert.equal(item(s).stage,'placed');
});

test('high-burden actual ability crisis breaks the unsealed window and retains risk and ownership',()=>{
 const set=setup('gold',['blood','headless'],{revival:88}),go=runner(set);
 let s=goldAuthority(0).reduce(go,set.s);
 s=['inv:enter','inv:move:office','inv:search','inv:cut','r3:gold:place'].reduce(go,s);
 assert.ok(hostState(s).burdenRatio>0.75);
 s=go(s,'inv:probe:player-blood');
 assert.equal(s.crisis,true);
 assert.equal(s.spirits[0].revivalProgress,100);
 assert.equal(s.spirits.length,2);
 assert.ok(hostState(s).burdenRatio>0.75);
 assert.equal(item(s).stage,'empty');
 assert.equal(item(s).events.at(-1).action,'release');
 assert.ok(available(s,set.ctx).includes('suppress'));
 assert.ok(!available(s,set.ctx).includes('r3:gold:seal'));
});

test('unused authorized loan can be returned before entering a hazardous area',()=>{
 const set=setup('red4'),go=runner(set);
 let s=redAuthority.reduce(go,set.s);
 s=go(s,'r3:red:return');
 assert.equal(item(s).fuel,4);
 assert.equal(item(s).stage,'returned');
 assert.equal(projectResourcesR(s,set.ctx).books.allocation.stock,1);
 assert.ok(!available(s,set.ctx).includes('r3:red:light'));
});

test('closed R.3 item domains grant no white candle, doll, or ghost-paper bypass',()=>{
 for(const scenario of ['gold','red6']){
  const set=setup(scenario),go=runner(set);
  const s=go(set.s,'r2:open');
  for(const action of ['r3:white:light','r3:doll:react','r2:occultNotes:pay-a','r2:gold:occupy']){
   assert.ok(!available(s,set.ctx).includes(action));
   assert.equal(act(s,action,set.ctx),s);
  }
 }
});
