import test from 'node:test';
import assert from 'node:assert/strict';
import {act,available,validate,upgrade} from '../src/engine.js';
import {activityById} from '../src/activity-catalog.js';
import {createAdventureController} from '../src/adventure-controller.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {itemFixtureContext,resourceStorageSuffix} from '../src/resource-r2-policy.js';
import {canonFixtureContext} from '../src/canon-domain.js';
import {settlementCoreToken} from '../src/settlement-save.js';
import {resourceBooks,projectResourcesR} from '../src/resource-r2.js';
import {fixture,toStreet,escortReady,loanActions,officerActions} from './phase-r5-fixtures.mjs';

function runner(f){
 return (s,a)=>{
  const ctx=officerActions.has(a)?f.officer:f.player;
  assert.ok(available(s,ctx).includes(a),a+' unavailable at '+s.regional.world.chapter+' '+available(s,ctx));
  const n=act(s,a,ctx);
  assert.notEqual(s,n);
  assert.ok(validate(n,f.player),a+' invalid');
  return n;
 };
}
const deny=(s,a,c)=>{assert.ok(!available(s,c).includes(a),a);assert.equal(act(s,a,c),s);};
const item=s=>s.resourcesR.r3;

test('isolated scope covers native event while preserving foreign saves and formal gates',()=>{
 const f=fixture(), go=runner(f), s=f.state;
 assert.equal(upgrade(s).contentVersion,5);
 assert.equal(resourceStorageSuffix(f.player),'.phase-r5.regional.red6');
 for(const foreign of [null, {...f.player}, itemFixtureContext('red6'),canonFixtureContext(),fixture('red4').player]){
  assert.equal(validate(s,foreign),false);
  deny(s,'reg:start',foreign);
 }
 assert.equal(activityById(s,'regional',{context:f.player}).canOpen,true);
 for(const a of ['reg:start','r2:open'])deny(s,a,f.officer);
 for(const a of ['reg:allocate','r2:fiat:tool-100','r2:gold:authorize','r2:occultNotes:pay-a','raid:start','raid:finish','raid:buy:gold','raid:salvage','v1:buy:film','combat:item','reaction:item','door:enter','inv:enter','enter:echo','enter:shadow','enter:ghost-fire','enter:ghost-wind','enter:ghost-press','enter:g1d-hand','enter:g1d-paper','enter:g1d-child','raid:prep:d','raid:prep:f'])deny(s,a,f.player);
 const waiting=loanActions.slice(0,4).reduce(go,s);
 deny(waiting,'reg:start',f.player);
 deny(waiting,'reg:refuse',f.player);
 const funded=loanActions.slice(4).reduce(go,waiting);
 assert.equal(funded.contentVersion,5);
 assert.equal(funded.resourcesR.receipts.length,5);
 assert.equal(item(funded).authority.approval,'R1-D');
 const books=resourceBooks(funded,f.player);
 assert.deepEqual([books.fiat.balanceFen,books.gold.issuedGrams,books.occultNotes.notes.length,books.allocation.stock],[0,0,0,0]);
 const forged=structuredClone(funded);forged.resourcesR.receipts.at(-1).detail.holder='foreign';
 assert.equal(validate(forged,f.player),false);
});

test('one real no-loan loop completes rescue and archives exactly once after a stock denial',()=>{
 const f=fixture('noStock'),go=runner(f);
 let s=loanActions.slice(0,3).reduce(go,f.state);
 deny(s,'r2:allocation:reserve',f.officer);
 deny(s,'r3:start',f.player);
 const count=s.settlement.records.length,old=s.v1.cash;
 s=escortReady(toStreet(s,go),go);
 s=['reg:plan:shop:AVOIDANCE','reg:execute','reg:execute','reg:withdraw','reg:report'].reduce(go,s);
 assert.equal(s.regional.outcome.saved,3);
 assert.equal(s.regional.outcome.knocking,'ACTIVE');
 assert.ok(s.regional.official.reports.includes('RESULT'));
 assert.equal(s.settlement.records.length,count+1);
 assert.equal(s.settlement.records.at(-1).eventId,'regional');
 assert.equal(s.v1.cash,old);
 assert.equal(s.resourcesR.receipts.length,3);
 for(const a of ['reg:start','reg:report','reg:withdraw','r3:red:light','r2:open'])deny(s,a,f.player);
});

test('red candle settles exact one, two and three fuel and keeps the native threat',()=>{
 for(const [left,wait] of [[1,2],[2,1],[3,0]]){
  const f=fixture('red4'),go=runner(f);
  let s=toStreet(loanActions.reduce(go,f.state),go);
  s=go(s,'r3:red:light');
  for(let i=0;i<wait;i++)s=go(s,'reg:wait');
  assert.equal(item(s).fuel,left);
  const next=go(JSON.parse(JSON.stringify(s)),'reg:discover');
  assert.equal(s.life-next.life,left<3?8:0);
  assert.equal(item(next).burns.at(-1).extra,left<3?0:2);
  if(left===3)assert.equal(item(next).stage,'spent');
  assert.equal(next.regional.official.issued,false);
  assert.equal(next.regional.world.knocking,'ACTIVE');
 }
});

test('same-source candle covers player and survivor once, native eye route charges only its user',()=>{
 const f=fixture('red6','eye'),go=runner(f);
 let s=escortReady(toStreet(loanActions.reduce(go,f.state),go),go);
 const withEye=go(go(s,'reg:plan:shop:SPIRIT'),'reg:execute');
 assert.equal(withEye.energy,s.energy-1);
 assert.ok(withEye.spirits[0].revivalProgress>s.spirits[0].revivalProgress);
 assert.equal(withEye.spirits[0].burden,s.spirits[0].burden);
 const eyeDone=['reg:plan:shop:AVOIDANCE','reg:execute','reg:withdraw','r3:red:return'].reduce(go,withEye);
 assert.equal(eyeDone.regional.outcome.saved,3);
 assert.equal(item(eyeDone).stage,'returned');
 assert.equal(projectResourcesR(eyeDone,f.player).books.allocation.stock,1);
 // Use the already reviewed R.3 contact after the independent rope is contained.
 while(s.regional.world.chapter<180)s=go(s,'reg:wait');
 s=['reg:route','r3:red:light','reg:plan:shop:CANDLE','reg:execute'].reduce(go,s);
 assert.deepEqual(item(s).burns.at(-1).contact,{source:'regional:knocking',subjects:['player','shop'],applied:true});
 assert.equal(item(s).fuel,1);
 assert.ok(!available(s,f.player).includes('reg:execute'));
 assert.equal(s.regional.groups.find(g=>g.id==='shop').zone,'junction');
});

test('storage failure and stale retries leave native damage and burn in one atomic history',async()=>{
 const f=fixture('red4'),go=runner(f);
 let s=toStreet(loanActions.reduce(go,f.state),go);
 s=['r3:red:light','reg:wait','reg:wait'].reduce(go,s);
 const key=SAVE_KEY+resourceStorageSuffix(f.player), memory=new Map([[key,JSON.stringify(s)]]);
 let fails=true;
 const storage={getItem:k=>memory.get(k)??null,sync:async()=>{},compareAndSet:async(k,expected,bytes)=>{
  if(fails)throw Error('fixture failure');
  if(memory.get(k)!==expected)return false;
  memory.set(k,bytes);return true;
 }};
 const store=createGameStore(storage,{context:f.player});
 const nav=createAdventureController({store,context:f.player,navigate:()=>true});
 const {token}=await store.readResource();
 assert.equal((await nav.dispatch('reg:discover',token)).reason,'STORAGE_FAILED');
 assert.equal(memory.get(key),token);
 fails=false;
 assert.equal((await nav.dispatch('reg:discover',token)).committed,true);
 assert.equal((await nav.dispatch('reg:discover',token)).reason,'STALE');
 const saved=JSON.parse(memory.get(key));
 assert.equal(saved.life,s.life-8);assert.equal(item(saved).fuel,0);
 assert.equal(memory.has(SAVE_KEY),false);
});

test('native revival crisis blocks gear and closes through the actual death window',()=>{
 const f=fixture('red6','critical'),go=runner(f);
 const entered=toStreet(f.state,go);
 let s=go(entered,'reg:cast:player-eye');
 assert.equal(s.crisis,true);
 deny(s,'r3:red:light',f.player);
 deny(s,'reg:wait',f.player);
 assert.equal(s.regional.active,false);
 const stable=go(s,'suppress');
 assert.ok(available(stable,f.player).includes('reg:resume'));
 // The existing regional body budget is nonlethal. Check the native pending-death
 // lifecycle at a separately labelled, validator-approved isolated checkpoint.
 const pending=structuredClone(stable);
 pending.life=0;pending.systems.death='pending';
 const binding=settlementCoreToken(pending);
 for(const entry of [pending.settlement.active,...Object.values(pending.settlement.pending||{})])if(entry)entry.binding=binding;
 assert.ok(validate(pending,f.player));
 deny(pending,'reg:resume',f.player);
 s=go(pending,'death:commit');
 assert.equal(s.systems.death,'committed');
 assert.equal(s.regional.outcome.player,'DEAD');
});
