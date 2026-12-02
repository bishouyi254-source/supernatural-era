import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, available, act, upgrade, validate} from '../src/engine.js';
import {createGameStore, SAVE_KEY} from '../src/game-store.js';
import {projectResourcesR} from '../src/resource-r2.js';
import {resourceFixtureContext, resourceClaimAccepted, resourceStorageSuffix, SOURCE_R2, HISTORICAL_POLICY_CANDIDATES} from '../src/resource-r2-policy.js';
import {resourceStatusView} from '../src/resource-r2-view.js';

function setup(scenario='standard') {
 const player=resourceFixtureContext(scenario), officer=resourceFixtureContext(scenario,'officer');
 const fresh=newGame('资源隔离','普通职员',19,player.ownerId);
 return {fresh, player, officer};
}
function step(state, action, context) {
 assert.ok(available(state,context).includes('r2:'+action), action);
 const next=act(state,'r2:'+action,context);
 assert.notEqual(next,state);
 assert.ok(validate(next,context), action);
 return next;
}
function deny(state, action, context) {
 assert.ok(!available(state,context).includes('r2:'+action));
 assert.equal(act(state,'r2:'+action,context),state);
}
const projection=(s,c)=>projectResourcesR(s,c).books;

test('59 source records and exact approval/evidence admit isolated policies only',()=>{
 assert.deepEqual(SOURCE_R2,{records:59,chapters:17});
 const entry={domain:'fiat',id:'resource.fiat',tag:'G1',refs:['W64','W80'],approval:'R1-B',scope:'isolated'};
 assert.equal(resourceClaimAccepted(entry),true);
 for(const patch of [{tag:'U'},{tag:'S1'},{refs:['W64']},{refs:['W118','W80']},{scope:'official'},
  {id:'spirit.echo'},{approval:'R1-E'},{domain:'constructor'}]){
  assert.equal(resourceClaimAccepted({...entry,...patch}),false);
 }
 assert.deepEqual(HISTORICAL_POLICY_CANDIDATES,{eventEarlier:20_000_000,eventLater:100_000_000,confinement:1_000_000_000});
});

test('no official source and no forged context open R.2, including occupied/legacy activity',()=>{
 const empty=setup('empty'),{fresh,player,officer}=setup();
 deny(empty.fresh,'open',empty.player);
 deny(fresh,'open',null);
 deny(fresh,'open',{...player});
 deny(fresh,'open',officer);
 deny(fresh,'open',empty.player);
 const inRaid=act(fresh,'raid:start');
 assert.ok(inRaid.raid);
 deny(inRaid,'open',player);
 assert.match(resourceStatusView(empty.fresh),/暂无可用新资源/);
 assert.equal(projectResourcesR(empty.fresh,empty.player).supply,'closed');
});

test('all exact fiat fixture budgets keep the old asset fields and balance against the seller',()=>{
 for (const [scenario,budget] of [['zero',0],['standard',500000],['expanded',2000000]]) {
  const {fresh,player}=setup(scenario);
  let state=step(fresh,'open',player);
  assert.equal(projection(state,player).fiat.balanceFen,budget);
  if(!budget) {
   deny(state,'fiat:tool-100',player);
   deny(state,'fiat:tool-500',player);
  } else {
   state=step(state,'fiat:tool-100',player);
   state=step(state,'fiat:tool-500',player);
   const book=projection(state,player).fiat;
   assert.equal(book.balanceFen,budget-60000);
   assert.equal(book.sellerFen,60000);
   assert.deepEqual(book.tools,['tool-100','tool-500']);
   assert.equal(state.resourcesR.receipts.at(-1).detail.payer,player.ownerId);
   deny(state,'fiat:tool-100',player);
  }
  assert.deepEqual(state.v1,fresh.v1);
  assert.deepEqual(state.systems,fresh.systems);
  assert.equal(state.tick,fresh.tick);
  assert.deepEqual(state.settlement,fresh.settlement);
 }
});

test('gold authority, 1000g/5000g and 0%/10%, material and occupied asset conservation',()=>{
 for(const [scenario,grams] of [['standard',1000],['expanded',5000]]) for(const loss of [0,10]) {
  const {fresh,player,officer}=setup(scenario);
  let state=step(fresh,'open',player);
  deny(state,'gold:authorize',player);
  deny(state,'gold:redeem',player);
  state=step(state,'gold:authorize',officer);
  assert.equal(projection(state,player).gold.rights[0].remainingGrams,grams);
  assert.equal(projection(state,player).gold.lots.filter(l=>l.holder===player.ownerId).length,0);
  state=step(state,'gold:redeem',player);
  deny(state,'gold:redeem',player);
  state=step(state,'gold:fabricate-'+loss,player);
  deny(state,'gold:fabricate-'+(loss===0?10:0),player);
  state=step(state,'gold:occupy',player);
  assert.equal(projection(state,player).gold.vessels[0].state,'occupied');
  state=step(state,'gold:transfer',player);
  assert.notEqual(projection(state,player).gold.vessels[0].holder,player.ownerId);
  state=step(state,'gold:recover',player);
  deny(state,'gold:recover',player);
  const book=projection(state,player).gold;
  assert.equal(book.vessels[0].state,'recovered');
  assert.equal(book.vessels[0].grams,200);
  assert.equal(book.lossGrams,loss===10?20:0);
  assert.equal(book.lots.reduce((sum,x)=>sum+x.grams,0)+book.lossGrams+200,grams);
 }
});

function prepareAllocation(scenario='standard', end='delivered') {
 const {fresh,player,officer}=setup(scenario);
 let state=step(fresh,'open',player);
 deny(state,'allocation:deliver',officer);
 state=step(state,'allocation:request',player);
 deny(state,'allocation:approve',player);
 state=step(state,'allocation:approve',officer);
 if(end==='approved')return {state,player,officer};
 state=step(state,'allocation:reserve',officer);
 if(end==='reserved')return {state,player,officer};
 state=step(state,'allocation:deliver',officer);
 return {state,player,officer};
}
test('headquarters checks reported contribution, distinct approval, real reservation and closed inventory',()=>{
 const invalid=setup('invalidReport');
 deny(step(invalid.fresh,'open',invalid.player),'allocation:request',invalid.player);
 const empty=prepareAllocation('noStock','approved');
 deny(empty.state,'allocation:reserve',empty.officer);
 assert.equal(projection(empty.state,empty.player).allocation.grant.quantity,0);
 const {state,player,officer}=prepareAllocation();
 assert.equal(projection(state,player).allocation.grant.quantity,1);
 assert.equal(projection(state,player).allocation.stock,0);
 deny(state,'allocation:deliver',officer);
 const consumed=step(state,'allocation:consume',player);
 assert.equal(projection(consumed,player).allocation.grant.consumed,1);
 deny(consumed,'allocation:return',player);
 deny(consumed,'allocation:request',player);
});
test('return and cancellation put one unspent item back once and never reissue the same grant',()=>{
 const f=prepareAllocation(), c=prepareAllocation('standard','reserved');
 for(const [before,action,who] of [[f.state,'allocation:return',f.player],[c.state,'allocation:cancel',c.officer]]) {
  const after=step(before,action,who);
  assert.equal(projection(after,who).allocation.stock,1);
  deny(after,action,who);
  deny(after,'allocation:request',f.player);
 }
});

test('T-A and exactly two T-B purchase a single item with receipt, refusal/no match leaves both ledgers intact',()=>{
 for(const [scenario,option,count] of [['standard','pay-a',1],['expanded','pay-b',2]]) {
  const {fresh,player}=setup(scenario);
  const state=step(fresh,'open',player);
  const after=step(state,'occultNotes:'+option,player);
  const books=projection(after,player);
  assert.equal(books.occultNotes.delivery.notes.length,count);
  assert.equal(books.occultNotes.notes.filter(n=>n.acceptedBy).length,count);
  assert.equal(books.fiat.balanceFen,projection(state,player).fiat.balanceFen);
  deny(after,'occultNotes:pay-a',player);
  deny(after,'occultNotes:pay-b',player);
 }
 for(const scenario of ['oneB','refusedNotes']){
  const {fresh,player}=setup(scenario);
  const state=step(fresh,'open',player);
  const bytes=JSON.stringify(state);
  deny(state,'occultNotes:pay-b',player);
  if(scenario==='refusedNotes')deny(state,'occultNotes:pay-a',player);
  assert.equal(JSON.stringify(state),bytes);
 }
});

test('protected marker, chapter archive safety, receipt tampering and owner binding',()=>{
 const {fresh,player,officer}=setup(), other=setup('expanded').player;
 const next=step(step(fresh,'open',player),'gold:authorize',officer);
 assert.equal(next.version,2);
 assert.equal(next.contentVersion,2);
 assert.equal(validate(next),false);
 assert.equal(validate(next,other),false);
 assert.deepEqual(available(next),[]);
 assert.equal(validate(upgrade(next),player),true);
 const snapshot=structuredClone(next);
 snapshot.resourcesR.receipts[1].detail.limitGrams=999000;
 assert.equal(validate(snapshot,player),false);
 assert.equal(validate({...next,contentVersion:1},player),false);
 assert.equal(validate({...fresh,contentVersion:2},player),false);
});

function durable(scenario='standard'){
 const {fresh,player,officer}=setup(scenario);
 const key=SAVE_KEY+resourceStorageSuffix(player);
 const map=new Map([[key,JSON.stringify(fresh)],[SAVE_KEY,JSON.stringify(fresh)]]);
 let failure=false, writes=0;
 const storage={getItem:k=>map.get(k)??null,setItem(k,value){if(failure)throw Error('Quota');writes++;map.set(k,value);}};
 return {player,officer,key,map,storage,writes:()=>writes,block:value=>{failure=value;}};
}
test('store reads old isolated and public saves without writing resources or changing any old bytes',async()=>{
 const d=durable(), store=createGameStore(d.storage,{context:d.player});
 const a=d.map.get(d.key);
 await store.initialize();
 assert.equal(store.project().resources.opened,false);
 assert.equal(d.writes(),0);
 assert.equal(d.map.get(d.key),a);
 const plain=createGameStore(d.storage);
 plain.read();
 assert.equal((await plain.dispatchResource('r2:open',plain.snapshot().token)).reason,'NO_ACTION');
 assert.equal(d.map.get(SAVE_KEY),a);
});

test('one committed store snapshot, duplicate/stale rollback, grant cannot bypass the dispatch path',async()=>{
 const d=durable(), first=createGameStore(d.storage,{context:d.player}), second=createGameStore(d.storage,{context:d.player});
 const a=first.read(), b=second.read();
 assert.equal(first.dispatch('r2:open',a.token).reason,'RESOURCE_ACTION_REQUIRED');
 assert.equal(first.commit(act(a.state,'r2:open',d.player)).reason,'RESOURCE_ACTION_REQUIRED');
 assert.equal((await first.dispatchResource('r2:open',a.token)).committed,true);
 assert.equal((await second.dispatchResource('r2:open',b.token)).reason,'STALE');
 const bytes=d.map.get(d.key), token=first.read().token;
 assert.equal((await first.dispatchResource('r2:open',token)).reason,'NO_ACTION');
 d.block(true);
 const outcome=await first.dispatchResource('r2:fiat:tool-100',token);
 assert.equal(outcome.reason,'STORAGE_FAILED');
 assert.equal(d.map.get(d.key),bytes);
 assert.equal(first.project().resources.books.fiat.balanceFen,500000);
 d.block(false);
 assert.equal((await first.dispatchResource('r2:fiat:tool-100',token)).committed,true);
 const restored=createGameStore(d.storage,{context:d.player});
 restored.read();
 assert.equal(restored.project().resources.books.fiat.balanceFen,490000);
 assert.equal(restored.project().resources.receipts.length,2);
 assert.equal(d.map.get(SAVE_KEY),a.token);
 assert.equal(restored.commit(a.state,{replace:true}).reason,'RESOURCE_ACTION_REQUIRED');
});
