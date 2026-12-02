import test from 'node:test';
import assert from 'node:assert/strict';
import {available,act,validate,upgrade} from '../src/engine.js';
import {events} from '../src/content.js';
import {liveItems} from '../src/backpack/live-model.js';
import {gameRecords,publicRecords,savePreference,loadPreferences} from '../src/codex/live-adapter.js';
import {ACTIVITY_REGISTRY,describeActivities} from '../src/activity-catalog.js';
import {EVENT_REGISTRY,routeEventProvenance} from '../src/event-registry.js';
import {canonAdmission,canonFixtureContext} from '../src/canon-domain.js';
import {sourceRegistry,sourceForActivity,sourceRecord,spiritSource} from '../src/canon-provenance.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {projectResourcesR} from '../src/resource-r2.js';
import {resourceStorageSuffix} from '../src/resource-r2-policy.js';
import {makeSpirit} from '../src/progression.js';
import r1 from '../src/resource-source-register.js';
import {legacyRole,retainedRole,futureCopy} from './phase-r4-fixtures.mjs';

const go=(s,a,c=null)=>{
 assert.ok(validate(s,c),'before '+a);
 assert.ok(available(s,c).includes(a),a+' / '+available(s,c).join(' '));
 const n=act(s,a,c);assert.notEqual(n,s,a);assert.ok(validate(n,c),'after '+a);return n;
};
const route=(s,actions,c=null)=>actions.reduce((n,a)=>go(n,a,c),s);
const deny=(s,a,c=null)=>{assert.ok(!available(s,c).includes(a),a);assert.equal(act(s,a,c),s);};
const seal=['combat:avoid','combat:avoid','raid:contain'];
const start=['raid:start','raid:silent'];
const awaiting=s=>route(s,[...start,...seal,'raid:recover',...seal]);

test('explicit source claims cover inherited records, every runtime spirit, route and catalog entry',()=>{
 assert.equal(r1.records.length,59);
 for(const x of r1.records)assert.ok(sourceRecord(x.id));
 for(const id of [...Object.keys(events),'g1a-shroud','g1d-child']){
  const p=spiritSource(id).record;
  assert.equal(Object.keys(p.claims).length,5,id);
  assert.equal(p.formalApproval,'closed',id);
 }
 for(const id of ['watch','door','shadow','echo'])assert.equal(spiritSource(id).record.claims.identity.tag,'G2');
 assert.equal(spiritSource('eye').record.claims.identity.tag,'S1');
 assert.equal(spiritSource('eye').record.claims.rule.tag,'G1');
 assert.equal(spiritSource('officer').label,'原著依据');
 assert.equal(spiritSource('ghost-wind').label,'来源待核实');
 assert.equal(spiritSource('unknown').label,'来源待核实');
 for(const a of ACTIVITY_REGISTRY)assert.ok(sourceForActivity(a.id),a.id);
 for(const id of [...Object.keys(EVENT_REGISTRY),'shadow-exposed'])assert.ok(routeEventProvenance(id),id);
 assert.equal(routeEventProvenance('shadow-exposed').id,'legacy.H1');
 assert.ok(Object.isFrozen(sourceRegistry));
});

test('future domain enforces explicit closed admission against actual legacy actions and ownership',()=>{
 const c=canonFixtureContext(),s=retainedRole(c.ownerId);
 s.systems.items.barrier=1;s.v1.items.film=1;
 const n=futureCopy(s);
 assert.ok(validate(n,c));assert.ok(!validate(n));assert.ok(!validate(n,{...c}));
 assert.equal(upgrade(n).contentVersion,4);
 assert.deepEqual(available(n,c),[]);
 assert.deepEqual(available(n),[]);
 for(const a of ['v1:buy:film','v1:item:film','v1:facility:isolation','inv:enter','door:enter','raid:start','balance:medium']){
  assert.ok(available(s).includes(a),a);
  deny(n,a,c);deny(n,a);deny(s,a,c);
 }
 assert.equal(canonAdmission('inv:enter',n,available(s)).reason,'legacy-only');
 assert.equal(canonAdmission('enter:eye',n,['enter:eye']).reason,'approval-required');
 assert.equal(canonAdmission('arbitrary-action',n,[]).reason,'unregistered');
 for(const a of ['raid:route:start','raid:salvage','raid:kit','raid:buy:gold','raid:finish','r2:open','r3:start','run:grant:film-ward'])deny(n,a,c);
 assert.deepEqual(projectResourcesR(n,c).books,null);
 assert.equal(n.v1.cash,500);assert.equal(n.bags,2);
 assert.deepEqual(n.spirits,s.spirits);assert.deepEqual(n.relations,s.relations);
 assert.ok(describeActivities(n,{context:c}).every(row=>!row.canStart));
});

test('original owned instances preserve IDs, relationships, archive notes and original release actions',()=>{
 const s=retainedRole('phase-r4-owned'), bytes=JSON.stringify(s);
 assert.ok(validate(s));
 const rows=liveItems(s);
 assert.deepEqual(rows.map(x=>x.id),['player-watch','player-echo']);
 assert.ok(rows.every(x=>x.origin==='原创'&&x.owned));
 assert.equal(rows[0].development,50);assert.equal(rows[1].combinationBlocked,true);
 const files=gameRecords(s);
 assert.match(files.find(row=>row.id==='FILE-002').source,/原创/);
 assert.equal(publicRecords(s).find(row=>row.id==='FILE-004').source,'来源待核实');
 const cache=new Map();const storage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)};
 savePreference(storage,s,'FILE-002','note','此前的观察');
 assert.equal(loadPreferences(storage,JSON.parse(bytes)).notes['FILE-002'],'此前的观察');
 assert.equal(JSON.stringify(s),bytes);
 const released=go(s,'release:shadow');
 assert.equal(released.scene,'shadow');assert.equal(released.phase,'限制');
 assert.deepEqual(released.spirits.map(x=>x.id),s.spirits.map(x=>x.id));
 assert.deepEqual(released.systems.combinations,s.systems.combinations);
});

test('legacy film purchase, deployment, facility and stock remain authoritative',()=>{
 const s=legacyRole('phase-r4-store');s.systems.items.barrier=0;
 const bought=go(s,'v1:buy:film');
 assert.equal(bought.v1.cash,s.v1.cash-150);assert.equal(bought.v1.stock.film,s.v1.stock.film-1);
 const deployed=go(bought,'v1:item:film');
 assert.equal(deployed.v1.items.film,0);assert.equal(deployed.systems.items.barrier,1);
 const facility=go(s,'v1:facility:isolation');
 assert.equal(facility.v1.items.film,1);
 deny(s,'v1:item:film');
 const noStock=structuredClone(s);noStock.v1.stock.film=0;deny(noStock,'v1:buy:film');
});

test('legacy shelter route with or without film retains legal termination, salvage and exact reward/kit',()=>{
 for(const film of [0,1]){
  const s=legacyRole('phase-r4-route-'+film);s.systems.items.barrier=film;
  let n=route(s,start);
  if(film){
   n=go(n,'combat:item');
   assert.equal(n.combat.wardWeight,5);assert.equal(n.systems.items.barrier,0);
  }else deny(n,'combat:item');
  const after=route(n,seal);
  const supplied=go(after,'raid:salvage');
  assert.equal(supplied.systems.items.barrier,1);
  const complete=route(JSON.parse(JSON.stringify(supplied)),seal);
  const settled=go(complete,'raid:finish'), exchanged=go(complete,'raid:kit');
  assert.equal(settled.v1.cash-s.v1.cash,280);
  assert.equal(exchanged.v1.cash-s.v1.cash,240);
  assert.equal(exchanged.v1.items.film,1);
  assert.equal(settled.raid.history.at(-1).contained,2);
 }
});

test('death reaction with film spends one and without film uses existing death commit',()=>{
 for(const film of [0,1]){
  const s=legacyRole('phase-r4-death-'+film);s.systems.items.barrier=film;
  const n=route(s,['inv:enter','inv:wait','inv:respond','inv:wait','inv:wait','inv:wait']);
  assert.equal(n.systems.death,'pending');
  if(film) {
   const rescued=go(n,'reaction:item');assert.equal(rescued.life,1);assert.equal(rescued.systems.items.barrier,0);
   assert.equal(rescued.investigation.playerMark.remaining,0);
  }else{
   deny(n,'reaction:item');assert.equal(go(n,'death:commit').systems.death,'committed');
  }
 }
});

test('local support and two-spirit matching retain paths and exact spending conditions',()=>{
 for(const film of [0,1]){
  const s=retainedRole('phase-r4-balance-'+film);s.systems.items.barrier=film;
  if(film){const n=go(s,'balance:medium');assert.equal(n.systems.items.barrier,0);assert.ok(n.relations.every(r=>r.bias===0));}
  else deny(s,'balance:medium');
  const i=legacyRole('phase-r4-protect-'+film);i.systems.items.barrier=film;
  const inv=route(i,['inv:enter','inv:wait','inv:wait','inv:wait']);
  assert.equal(inv.investigation.npcs[0].state,'MARKED');
  if(film){const n=go(inv,'inv:protect');assert.ok(n.investigation.protected);assert.equal(n.systems.items.barrier,0);}
  else {deny(inv,'inv:protect');go(inv,'inv:leave');}
  const seed=legacyRole('phase-r4-match-'+film);
  seed.systems.items.barrier=film;seed.spirits=[makeSpirit('watch')];
  seed.systems.sealed=['echo'];seed.restricted.echo=true;seed.outcomes.echo='已封存';
  const j=route(seed,['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish',
   'journey:mall','journey:advance','journey:avoid','journey:advance','journey:advance','journey:finish',
   'journey:club','journey:advance','journey:advance','journey:finish']);
  const restricted=go(j,'release:echo');
  if(film){
   const n=route(restricted,['second:match:medium','second:implant']);
   assert.equal(n.systems.items.barrier,0);assert.equal(n.spirits.length,2);
  }else{
   deny(restricted,'second:match:medium');
   const n=route(restricted,['second:match:partition','second:implant']);
   assert.equal(n.systems.items.barrier,0);assert.equal(n.spirits.length,2);
  }
 }
});

test('new snapshots require scope; failed seeds, stale writes, and read-only old and future data',async()=>{
 const c=canonFixtureContext();
 const old=legacyRole('phase-r4-legacy'), oldRaw=JSON.stringify(old);
 const future=futureCopy(retainedRole(c.ownerId));
 const key=SAVE_KEY+resourceStorageSuffix(c);
 const values=new Map([[SAVE_KEY,oldRaw]]);let fail=true,writes=0;
 const storage={getItem:k=>values.get(k)??null,setItem(k,v){if(fail)throw Error('simulated');writes++;values.set(k,v);}};
 const store=createGameStore(storage,{context:c});
 assert.equal((await store.readResource()).token,null);
 assert.equal((await store.seedResourceFixture(future,null)).committed,false);
 assert.equal(values.has(key),false);
 fail=false;
 assert.equal((await store.seedResourceFixture(future,null)).committed,true);
 const bytes=values.get(key);
 assert.equal((await store.seedResourceFixture(future,null)).reason,'STALE');
 const other=createGameStore(storage,{context:canonFixtureContext()});
 assert.equal((await other.readResource()).token,bytes);
 const token=other.snapshot().token;
 assert.equal((await other.dispatchResource('v1:buy:film',token)).reason,'NO_ACTION');
 assert.equal(values.get(SAVE_KEY),oldRaw);
 assert.equal(values.get(key),bytes);
 assert.equal(writes,1);
 assert.equal(createGameStore(storage).read().token,oldRaw);
});

test('future review cannot replay an actually available legacy reward or paid supply',()=>{
 const c=canonFixtureContext(),s=awaiting(legacyRole(c.ownerId));
 const legacyWin=go(s,'raid:finish'), future=futureCopy(s);
 assert.ok(available(s).includes('raid:kit'));
 assert.ok(validate(future,c));
 for(const action of ['raid:finish','raid:kit','r2:open','r3:start'])deny(future,action,c);
 assert.equal(future.v1.cash,500);
 assert.equal(legacyWin.v1.cash,780);
 assert.ok(available(legacyWin).includes('raid:buy:gold'));
 const legacyPurchased=go(legacyWin,'raid:buy:gold');
 assert.equal(legacyPurchased.v1.cash,660);
 const futureArchived=futureCopy(legacyWin);
 deny(futureArchived,'raid:buy:gold',c);
 assert.deepEqual(futureArchived.raid.history,legacyWin.raid.history);
 for(const id of ['ghost-fire','ghost-wind','ghost-press','g1d-hand','g1d-paper','g1d-child']){
  deny(s,'enter:'+id);deny(future,'enter:'+id,c);
 }
 assert.equal(Object.hasOwn(events,'g1d-child'),false);
 assert.equal(projectResourcesR(futureArchived,c).books,null);
});

test('original chapter supply refills one old bag independently of both film balances',()=>{
 for(const film of [0,1]){
  const s=legacyRole('phase-r4-chapter-'+film);s.bags=1;s.systems.items.barrier=film;s.v1.items.film=film;
  const chapter=route(s,['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish']);
  const n=go(chapter,'chapter:supply');
  assert.equal(n.bags,2);assert.equal(n.v1.items.film,film);assert.equal(n.systems.items.barrier,film);
  assert.equal(n.chapter.supplyCredits,chapter.chapter.supplyCredits-1);
 }
});

test('old isolated A expenditure and no-film avoidance stay on their original graph version',()=>{
 for(const film of [0,1]){
  const s=legacyRole('phase-r4-A-'+film);s.systems.items.barrier=film;
  const c={phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId,routeVersion:2};
  const n=route(s,['raid:route:start','raid:route:choose:a1'],c);
  const after=film?go(n,'combat:item',c):go(n,'combat:avoid',c);
  assert.equal(after.raid.route.runEffects.records.length,film);
  assert.equal(after.systems.items.barrier,0);
  assert.equal(after.raid.route.graph.version,2);
  assert.equal(go(JSON.parse(JSON.stringify(after)),'raid:leave',c).raid.result.reward,0);
 }
});

test('C-017 survey and the existing portable source investigation retain paid and no-film paths',()=>{
 for(const film of [0,1]){
  const door=legacyRole('phase-r4-door-'+film);door.systems.items.barrier=film;
  const d=route(door,['door:enter','door:move:stairs']);
  if(film){
   const n=go(d,'door:survey');
   assert.ok(n.doorCase.evidence.some(e=>e.id==='E10'));assert.equal(n.systems.items.barrier,0);
  }else {deny(d,'door:survey');go(d,'door:leave');}
  const s=legacyRole('phase-r4-watch-capture-'+film);s.spirits=[makeSpirit('echo')];s.systems.items.barrier=film;
  const r=route(s,['inv:enter','inv:move:office','inv:search','inv:cut','inv:contain','inv:pair']);
  if(film){
   const n=go(r,'inv:capture');assert.equal(n.systems.items.barrier,0);
   assert.deepEqual(n.spirits.map(g=>g.id),['player-echo','player-watch']);
  }else {deny(r,'inv:capture');assert.equal(go(r,'inv:seal').outcomes.watch,'已封存');}
 }
});

test('old mastery integration consumes film or can legally withdraw without it',()=>{
 for(const film of [0,1]){
  const s=legacyRole('phase-r4-mastery-'+film);s.spirits=[makeSpirit('echo')];
  s.spirits[0].development=50;s.v1.certified=['echo'];s.city.resources.fragments=2;
  s.systems.items.barrier=film;
  const n=route(s,['evo:mastery:begin:player-echo','evo:mastery:prepare','evo:mastery:control']);
  if(film){
   const x=go(n,'evo:mastery:integrate');assert.equal(x.systems.items.barrier,0);
   assert.equal(x.evolution.mastery.step,3);
  }else {deny(n,'evo:mastery:integrate');go(n,'evo:mastery:withdraw');}
 }
});
