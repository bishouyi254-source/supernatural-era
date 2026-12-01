import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {hostState} from '../src/spirits.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {RUN_EFFECT_REGISTRY,runEffectsProjection} from '../src/run-effects.js';
import {activityById} from '../src/activity-catalog.js';
const fresh=(tag='normal',ids=[],film=2)=>{const s=newGame('隔离局内防护','普通职员',4,'p34-'+tag);s.systems.items.barrier=film;s.spirits=ids.map(makeSpirit);if(ids.length===2)s.relations.push(relationship(...s.spirits));return [s,{phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId,routeVersion:2}];};
const choose=id=>'raid:route:choose:'+id;
function step(s,c,a,ctx=c){assert.ok(validate(s,c),'before '+a);assert.ok(available(s,c).includes(a),a);const n=act(s,a,ctx);assert.notEqual(n,s,a);assert.ok(validate(n,c),'after '+a);return n;}
const go=(s,c,aa)=>aa.reduce((s,a)=>step(s,c,a),s),records=s=>s.raid.route.runEffects.records,last=s=>records(s).at(-1);
const start=(s,c,lane='a')=>go(s,c,['raid:route:start',choose(lane+'1')]);
const seal=['combat:avoid','combat:avoid','raid:contain'];
test('registered existing film only; no grant action, legacy compatibility or invented enhancement',()=>{
 assert.deepEqual(Object.keys(RUN_EFFECT_REGISTRY),['film-ward']);const d=RUN_EFFECT_REGISTRY['film-ward'];assert.ok(Object.isFrozen(d));assert.equal(d.weight,5);assert.equal(d.carry,false);assert.equal(d.uses,1);
 let [s,c]=fresh();assert.equal(runEffectsProjection(s),null);assert.ok(!available(s).includes('raid:route:start'));s=start(s,c);assert.deepEqual(records(s),[]);assert.equal(runEffectsProjection(s).active,null);assert.equal(act(s,'run:grant:film-ward',c),s);assert.ok(!validate(s));assert.ok(!available(s).length);
 const old=structuredClone(s);delete old.raid.route.runEffects;assert.ok(validate(old,c));let q=step(old,c,'combat:item');assert.equal(q.raid.route.runEffects,undefined);assert.equal(runEffectsProjection(q).active.record,null);
 let [v,vc]=fresh('v1');vc.routeVersion=1;v=start(v,vc);v=step(v,vc,'combat:item');assert.equal(v.raid.route.runEffects,undefined);assert.equal(runEffectsProjection(v),null);
});
test('ordinary paid film activation, refresh, actual blocked trigger, salvage and use in later encounter',()=>{
 let [s,c]=fresh();s=start(s,c);let token=JSON.stringify(s);assert.equal(runEffectsProjection(s).active,null);assert.equal(JSON.stringify(s),token);
 s=step(s,c,'combat:item');assert.equal(s.systems.items.barrier,1);assert.equal(last(s).closed,null);assert.equal(last(s).eventId,'echo');assert.equal(last(s).nodeId,'a1');assert.ok(s.raid.receipts.includes(last(s).acquiredReceipt));assert.equal(runEffectsProjection(s).active.weight,5);s=JSON.parse(JSON.stringify(s));assert.ok(validate(s,c));
 s=step(s,c,'combat:risk');assert.equal(last(s).closed.reason,'consumed');assert.equal(last(s).closed.detail.outcome,'blocked');assert.equal(last(s).closed.detail.damage,0);assert.equal(s.life,100);assert.equal(s.raid.audit.risk.outcome,'blocked');assert.equal(runEffectsProjection(s).active,null);
 s=go(s,c,['combat:avoid','raid:contain',choose('aextra')]);assert.equal(s.systems.items.barrier,2);assert.equal(runEffectsProjection(s).logistics.eventId,'salvage');assert.equal(act(s,choose('aextra'),c),s);assert.equal(act(s,choose('a2'),c),s);
 s=go(s,c,[choose('a3'),'combat:item',...seal,choose('finish')]);assert.equal(records(s).length,2);assert.equal(last(s).closed.reason,'encounter-ended');assert.equal(runEffectsProjection(s).active,null);assert.equal(s.systems.items.barrier,1);assert.equal(s.v1.cash,500);assert.equal(s.raid.result.reward,0);assert.equal(s.lineage.pointsEarned,0);
});
test('one slot replacement, actual inventory eligibility, no stacking and no free refund',()=>{
 let [s,c]=fresh('replace');s=start(s,c,'b');s=step(s,c,'combat:item');assert.ok(available(s,c).includes('combat:item'));s=step(s,c,'combat:item');assert.equal(records(s).length,2);assert.equal(records(s)[0].closed.reason,'replaced');assert.equal(records(s)[0].closed.receipt,last(s).acquiredReceipt);assert.equal(s.combat.wardWeight,5);assert.equal(s.systems.items.barrier,0);assert.ok(!available(s,c).includes('combat:item'));assert.equal(act(s,'combat:item',c),s);
 // In safe position a source window does not consume the ward.
 s=step(s,c,'combat:avoid');assert.equal(last(s).closed,null);s=step(s,c,'raid:leave');assert.equal(last(s).closed.reason,'withdraw');assert.equal(runEffectsProjection(s).active,null);assert.equal(s.systems.items.barrier,0);
});
test('same action acquisition and consumption is recorded; missed windows do not fabricate triggers',()=>{
 let [s,c]=fresh('same-action');s=start(s,c);s=step(s,c,'combat:risk'); // safe first 4 clock steps, gauge 80
 s=step(s,c,'combat:item');assert.equal(last(s).closed.reason,'consumed');assert.equal(last(s).acquiredReceipt,last(s).closed.receipt);assert.equal(last(s).closed.detail.outcome,'blocked');assert.equal(s.systems.items.barrier,1);
});
test('single and multi existing ability replaces film without changing actual independent revival or host authority',()=>{
 for(const ids of [['watch'],['watch','echo']]){
 let [s,c]=fresh(ids.join('-'),ids);s=step(s,c,'raid:route:start');let without=structuredClone(s);delete without.raid.route.runEffects;assert.ok(validate(without,c));s=go(s,c,[choose('b1'),'combat:item']);without=go(without,c,[choose('b1'),'combat:item']);const pre=s.spirits.map(g=>g.revivalProgress);
 const a='combat:ability:player-watch';s=step(s,c,a);without=step(without,c,a);assert.equal(last(s).closed.reason,'replaced');assert.equal(runEffectsProjection(s).active.record,null);
 assert.deepEqual(s.spirits,without.spirits);assert.deepEqual(hostState(s),hostState(without));assert.ok(s.spirits[0].revivalProgress>pre[0]);assert.deepEqual(s.lineage,without.lineage);assert.deepEqual(s.traits,without.traits);
 if(ids.length===2){s=step(s,c,'combat:ability:player-echo');without=step(without,c,'combat:ability:player-echo');assert.deepEqual(s.spirits,without.spirits);assert.ok(s.spirits[1].revivalProgress>pre[1]);}
 }
});
test('actual crisis and death terminal preserve cost and persistent risk; no active effect or permanent grant',()=>{
 let [s,c]=fresh('critical',['watch']);s.spirits[0].revivalProgress=92;s=start(s,c,'b');s=step(s,c,'combat:item');if(s.crisis){assert.equal(last(s).closed.reason,'crisis');}else{s=step(s,c,'combat:ability:player-watch');assert.ok(s.crisis);assert.equal(last(s).closed.reason,'replaced');}assert.equal(s.raid.route.ending,'crisis');assert.equal(runEffectsProjection(s).active,null);assert.equal(s.systems.items.barrier,1);assert.equal(s.lineage.pointsEarned,0);
 let [q,d]=fresh('death');q=start(q,d);q=go(q,d,['combat:item','combat:risk']);while(q.systems.death==='alive')q=step(q,d,'combat:risk');assert.equal(q.raid.route.ending,'death');assert.equal(last(q).closed.reason,'consumed');assert.equal(runEffectsProjection(q).active,null);assert.equal(q.systems.items.barrier,1);assert.equal(q.life,0);assert.equal(q.raid.result.reward,0);
 const old=JSON.parse(JSON.stringify(q));assert.ok(validate(old,d));q=step(q,d,'reaction:item');assert.equal(q.raid.route.ending,'death');assert.deepEqual(records(q),records(old));
});
test('strict evidence binding rejects wrong route, duplicates, unknown effect/receipt and forged active state',()=>{
 let [s,c]=fresh('tamper');s=start(s,c);s=step(s,c,'combat:item');
 for(const change of [x=>x.raid.route.runEffects.activityId='fake',x=>last(x).effectId='new-buff',x=>last(x).version=9,x=>last(x).acquiredReceipt='fake',x=>last(x).nodeId='b1',x=>last(x).spent=0,x=>records(x).push(structuredClone(last(x))),x=>x.combat.wardWeight=4,x=>last(x).filmAfter=0]){
 const v=structuredClone(s);change(v);assert.ok(!validate(v,c));}
 s=step(s,c,'combat:risk');const v=structuredClone(s);last(v).closed.receipt='fake';assert.ok(!validate(v,c));
});
test('existing GameStore and catalog projection, stale/saving failure, actionId duplicate and read-only previews',()=>{
 let [s,c]=fresh('store');s=start(s,c);let raw=JSON.stringify(s),fail=false;const storage={getItem:k=>k===SAVE_KEY?raw:null,setItem(k,v){if(fail)throw Error('isolated failure');raw=v;}};
 const st=createGameStore(storage,{context:c});st.read();const current=st.snapshot().token;assert.equal(current,raw);assert.equal(activityById(s,'raid',{context:c}).nodes.length,s.raid.route.graph.nodes.length);assert.equal(raw,current);
 fail=true;assert.equal(st.dispatch('combat:item',current).committed,false);assert.equal(raw,current);fail=false;assert.ok(st.dispatch('combat:item',current).committed);assert.equal(st.dispatch('combat:item',current).reason,'STALE');assert.equal(records(st.snapshot().state).length,1);assert.equal(activityById(st.snapshot().state,'raid',{context:c}).effects.active.record.effectId,'film-ward');assert.equal(createGameStore(storage).read().error,'INVALID');assert.deepEqual(records(createGameStore(storage,{context:c}).read().state),records(st.snapshot().state));
 const once=step(s,c,'combat:item',{...c,actionId:'p34-unique-action'});assert.equal(act(once,'combat:item',{...c,actionId:'p34-unique-action'}),once);
});
