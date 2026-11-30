import test from 'node:test';
import assert from 'node:assert/strict';
import {EVENT_REGISTRY,registeredEvents,routeEvent,eventEntryReason} from '../src/event-registry.js';
import {generateRoute,inspectRoute,verifyGenerated} from '../src/procedural-route.js';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {hostState} from '../src/spirits.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {activityById} from '../src/activity-catalog.js';
const fresh=(seed=4,tag='ordinary')=>{const s=newGame('隔离事件','普通职员',seed,'p33-'+seed+'-'+tag);return [s,{phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId,routeVersion:2}];};
function step(s,c,a){assert.ok(validate(s,c),'before '+a);assert.ok(available(s,c).includes(a),a);const n=act(s,a,c);assert.notEqual(n,s);assert.ok(validate(n,c),'after '+a);return n;}
const go=(s,c,actions)=>actions.reduce((v,a)=>step(v,c,a),s),choose=id=>'raid:route:choose:'+id;
const seal=['combat:avoid','combat:avoid','raid:contain'];
const finishB=[choose('b1'),...seal,choose('b2'),choose('b3'),...seal,choose('finish')];
test('registry stable IDs/versions and only actual mapped sources and existing handlers',()=>{
 const entries=Object.values(EVENT_REGISTRY);assert.equal(entries.length,8);assert.equal(new Set(entries.map(x=>x.id+'@'+x.version)).size,8);
 for(const e of entries){assert.ok(Object.isFrozen(e)&&Object.isFrozen(e.layers));assert.ok(e.source&&e.entryAction&&e.outcome&&e.persistence&&e.world&&e.repeat&&e.resource);assert.ok(['entry','encounter','logistics','finish','withdraw'].includes(e.handler));}
 assert.deepEqual(new Set(entries.filter(x=>x.event).map(x=>x.event)),new Set(['echo','shadow']));
 assert.equal(registeredEvents({region:'school'}).length,0);assert.equal(registeredEvents({event:'ghost-fire'}).length,0);assert.equal(registeredEvents({kind:'encounter',layer:3,event:'echo'}).length,1);
 assert.equal(registeredEvents({routeVersion:1}).length,7);assert.throws(()=>generateRoute(4,'qa',{version:2,region:'school'}));assert.equal(routeEvent({template:'toString',layer:1},{version:2}),null);
});
test('registered deterministic V2 while exact V1 shape remains valid',()=>{
 let variants=new Set();for(let seed=0;seed<100;seed++){let g=generateRoute(seed,'qa',{version:2});assert.deepEqual(g,generateRoute(seed,'qa',{version:2}));assert.ok(verifyGenerated(g,'qa'));assert.ok(inspectRoute(g).ok);variants.add(g.nodes.find(n=>n.id==='a1').template);assert.ok(g.nodes.every(n=>routeEvent(n,g)));const v=generateRoute(seed,'qa');assert.ok(verifyGenerated(v,'qa'));assert.equal(v.registryVersion,undefined);}
 assert.deepEqual(variants,new Set(['echo','echo-rush']));
});
test('unregistered, wrong version, wrong region and illegal layer reject before state write',()=>{
 const g=generateRoute(4,'qa',{version:2});for(const mutate of [x=>x.nodes[1].template='ghost-fire',x=>x.nodes[1].eventVersion=2,x=>x.registryVersion=2,x=>x.region='school',x=>x.nodes[6].template='echo-rush',x=>x.edges.push({from:'a3',to:'a1'})]){const b=structuredClone(g);mutate(b);assert.equal(inspectRoute(b).ok,false);assert.equal(verifyGenerated(b,'qa'),false);}
 let [s,c]=fresh();s=step(s,c,'raid:route:start');assert.equal(act(s,choose('a3'),c),s);assert.equal(act(s,choose('ghost-fire'),c),s);assert.deepEqual(available(s),[]);assert.ok(!validate(s));assert.ok(!available(fresh()[0],{...fresh()[1],routeVersion:99}).includes('raid:route:start'));assert.ok(!available(fresh()[0]).includes('raid:route:start'));
});
test('existing rush risk actual exposure, blocked evidence and same-source logistics once, no official reward',()=>{
 let [s,c]=fresh();s=go(s,c,['raid:route:start',choose('a1')]);assert.equal(s.combat.position,'exposed');assert.equal(s.raid.audit.risk,null);
 s=go(s,c,['combat:item','combat:risk']);assert.equal(s.raid.audit.risk.outcome,'blocked');assert.equal(s.life,100);assert.equal(s.systems.items.barrier,1);assert.equal(s.raid.cargo,1);
 s=go(s,c,['combat:avoid','raid:contain']);assert.equal(s.raid.route.eventResults.at(-1).before.bags-s.raid.route.eventResults.at(-1).after.bags,1);
 s=step(s,c,choose('aextra'));const row=s.raid.route.eventResults.at(-1);assert.equal(row.before.barrier,1);assert.equal(row.after.barrier,2);assert.equal(act(s,choose('a2'),c),s);assert.equal(act(s,choose('aextra'),c),s);
 s=go(s,c,[choose('a3'),...seal,choose('finish')]);assert.equal(s.raid.route.eventResults.length,5);assert.equal(s.raid.audit.seals.length,2);assert.equal(s.raid.cargo,3);assert.equal(s.v1.cash,500);assert.equal(s.raid.result.reward,0);assert.deepEqual(available(s,c),[]);assert.equal(s.lineage.pointsEarned,0);
});
test('rush can be avoided or withdrawn without false evidence; safe branch and full film gate',()=>{
 let [s,c]=fresh();s=go(s,c,['raid:route:start',choose('a1'),...seal]);assert.equal(s.raid.audit.risk,null);assert.equal(s.raid.cargo,1);assert.ok(!available(s,c).includes(choose('aextra')));assert.match(eventEntryReason(s,EVENT_REGISTRY.salvage),/符膜已满/);assert.ok(available(s,c).includes(choose('a2')));
 let [q,d]=fresh();q=go(q,d,['raid:route:start',choose('a1'),'raid:leave']);assert.equal(q.raid.audit.risk,null);assert.equal(q.raid.result.reward,0);
 let [b,e]=fresh();b=go(b,e,['raid:route:start',...finishB]);assert.equal(b.raid.audit.risk,null);assert.equal(b.raid.cargo,2);assert.equal(b.raid.route.eventResults.length,5);assert.equal(b.v1.cash,500);
});
test('single and multi held fixtures execute original abilities and independent revival, no acquisition',()=>{
 for(const ids of [['watch'],['watch','echo']]){
  let [s,c]=fresh(4,ids.join('-'));s.spirits=ids.map(id=>makeSpirit(id));if(ids.length===2)s.relations.push(relationship(...s.spirits));
  const initial=s.spirits.map(x=>x.revivalProgress);s=go(s,c,['raid:route:start',choose('a1'),'combat:ability:player-watch',...seal,choose('a2'),choose('a3')]);if(ids.length===2)s=step(s,c,'combat:ability:player-echo');
  s=go(s,c,[...seal,choose('finish')]);assert.deepEqual(s.spirits.map(x=>x.sourceId),ids);assert.ok(s.spirits[0].revivalProgress>initial[0]);if(ids.length===2)assert.ok(s.spirits[1].revivalProgress>initial[1]);assert.equal(s.v1.cash,500);assert.equal(s.raid.contained,2);
 }
});
test('event results persist and fail closed for altered event ID/version or repeated receipts',()=>{
 let [s,c]=fresh();s=go(s,c,['raid:route:start',choose('b1'),...seal,choose('b2')]);const clone=JSON.parse(JSON.stringify(s));assert.ok(validate(clone,c));assert.deepEqual(clone.raid.route.eventResults,s.raid.route.eventResults);
 for(const mutate of [x=>x.raid.route.eventResults[1].eventVersion=2,x=>x.raid.route.eventResults[1].eventId='ghost-fire',x=>x.raid.route.eventResults[1].receiptId=x.raid.route.eventResults[0].receiptId,x=>x.raid.route.eventResults[1].after.cash+=100]){let q=structuredClone(s);mutate(q);assert.ok(!validate(q,c));}
 assert.equal(activityById(s,'raid',{context:c}).nodes.find(n=>n.id==='b2').result.eventId,'rest');
});
test('event execution uses same store with stale and storage failure protection; V1 reload accepts old record',()=>{
 let [s,c]=fresh();let raw=JSON.stringify(s),fail=false;const storage={getItem:k=>k===SAVE_KEY?raw:null,setItem(k,v){if(fail)throw Error('failed');raw=v;}};
 const store=createGameStore(storage,{context:c});let t=store.read().token;assert.ok(store.dispatch('raid:route:start',t).committed);assert.equal(store.dispatch('raid:route:start',t).reason,'STALE');t=store.snapshot().token;fail=true;assert.equal(store.dispatch(choose('a1'),t).committed,false);assert.equal(raw,t);fail=false;assert.ok(store.dispatch(choose('b1'),t).committed);assert.ok(validate(createGameStore(storage,{context:c}).read().state,c));assert.equal(createGameStore(storage).read().error,'INVALID');
 let [old,ctx]=fresh();ctx.routeVersion=1;old=step(old,ctx,'raid:route:start');assert.equal(old.raid.route.eventResults,undefined);assert.ok(validate(JSON.parse(JSON.stringify(old)),{...ctx,routeVersion:2}));
});
test('actual crisis, death, and high burden conflict preserve original state and no result payout',()=>{
 let [s,c]=fresh();s.spirits=[{...makeSpirit('watch'),revivalProgress:94}];s=go(s,c,['raid:route:start',choose('a1'),'combat:ability:player-watch']);assert.ok(s.crisis);assert.equal(s.raid.route.ending,'crisis');assert.ok(!available(s,c).includes('raid:leave'));assert.equal(s.v1.cash,500);
 let [q,d]=fresh();q=go(q,d,['raid:route:start',choose('a1')]);for(let i=0;i<6&&q.systems.death==='alive';i++)q=step(q,d,'combat:risk');assert.equal(q.systems.death,'pending');assert.equal(q.raid.route.ending,'death');assert.ok(!available(q,d).includes('raid:leave'));q=step(q,d,'reaction:item');assert.equal(q.life,1);assert.equal(q.raid.route.ending,'death');
 let [z,e]=fresh();z.spirits=['blood','headless'].map(id=>makeSpirit(id));z.relations.push(relationship(...z.spirits));z=go(z,e,['raid:route:start',choose('b1'),...seal,'raid:leave']);assert.equal(hostState(z).balanceState,'失衡');assert.equal(z.raid.route.ending,'withdraw');assert.equal(z.v1.cash,500);
});
