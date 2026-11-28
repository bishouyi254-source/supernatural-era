import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVITY_REGISTRY,describeActivities,activityById,resolveActivityEntry,createActivityCatalog} from '../src/activity-catalog.js';
import {newGame,available,act,validate} from '../src/engine.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {liveRecords,openTarget} from '../src/world-map/live-adapter.js';
import {events} from '../src/content.js';

const fresh=id=>newGame('隔离目录','普通职员',102,'phase14-'+id,{heightCm:182,weightKg:70,age:22});
const go=(s,a)=>{assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s);assert.ok(validate(n),a);return n;};
const route=(s,as)=>as.reduce(go,s);
const row=(s,id)=>activityById(s,id);
function audit(s){
 const legal=available(s),rows=describeActivities(s),map=liveRecords(s);
 for(const r of rows){assert.deepEqual(r.legalEntryActions,r.entryActions.filter(a=>legal.includes(a)),r.id);
  assert.equal(r.canStart,r.legalEntryActions.length>0&&s.systems.death==='alive'&&!s.crisis,r.id);
  assert.equal(map.find(x=>x.id===r.id).canOpen,r.canOpen,r.id);assert.equal(openTarget(s,r.id),resolveActivityEntry(s,r.id));
  if(r.coverage==='registered-only'||r.coverage==='location-only')assert.equal(r.canOpen,false,r.id);
 }
 return rows;
}
test('stable registry IDs and unique entry actions; no candidates or illustration-only entry',()=>{
 const ids=ACTIVITY_REGISTRY.map(r=>r.id),actions=ACTIVITY_REGISTRY.flatMap(r=>r.entryActions);
 assert.equal(ids.length,new Set(ids).size);assert.equal(actions.length,new Set(actions).size);
 assert.ok(Object.isFrozen(ACTIVITY_REGISTRY));assert.ok(ACTIVITY_REGISTRY.every(r=>Object.isFrozen(r)&&Object.isFrozen(r.entryActions)));
 const s=fresh('new');audit(s);
 for(const id of ['raid','school','watch','door','chapter-legacy']){assert.equal(row(s,id).status,'available');assert.ok(resolveActivityEntry(s,id));}
 for(const id of ['ghost-fire','ghost-wind','ghost-press','g1d-hand','g1d-paper','014','g1a-rope-candidate','tablet','caller','smoke']){
  assert.equal(row(s,id),null);assert.ok(!actions.includes('enter:'+id));assert.equal(resolveActivityEntry(s,id),null);
 }
 for(const [id,e] of Object.entries(events))if(e.acquisitionLocked)assert.ok(!actions.includes('enter:'+id));
 assert.equal(row(s,'estate').status,'unimplemented');assert.equal(row(s,'estate').canOpen,false);
 assert.ok(describeActivities(null).every(r=>!r.canOpen&&!r.canStart));
});
test('real full raid path, nodes, history and next source danger are projections only',()=>{
 const s=fresh('raid'),before=JSON.stringify(s);assert.equal(row(s,'raid').nodes.length,5);assert.equal(JSON.stringify(s),before);
 let a=go(s,'raid:start');assert.equal(row(a,'raid').status,'active');assert.equal(row(a,'raid').canResume,true);assert.ok(row(a,'raid').nodes[0].current);
 a=go(a,'raid:silent');assert.equal(row(a,'raid').nodeIndex,1);assert.equal(row(a,'echo').active,false);assert.equal(row(a,'door').canStart,false);audit(a);
 a=route(a,['combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain']);
 assert.equal(row(a,'raid').phase,'awaiting-settlement');assert.equal(row(a,'raid').nodeIndex,4);
 a=go(a,'raid:finish');assert.equal(a.raid.result.reward,80);assert.ok(a.raid.result.world.includes('源头仍存在'));
 assert.equal(row(a,'raid').history,true);assert.equal(row(a,'raid').status,'available');audit(a);
 a=route(a,['raid:start','raid:leave','raid:start','raid:leave']);assert.equal(row(a,'raid').status,'archived');assert.equal(row(a,'raid').canStart,false);assert.equal(row(a,'raid').mode,'history');
});
test('old chapter archive and historical school/DC never masquerade as current raid occupation',()=>{
 let a=go(fresh('legacy'),'chapter:inside');assert.equal(row(a,'chapter-legacy').status,'active');assert.equal(resolveActivityEntry(a,'chapter-legacy'),'剧情');assert.equal(row(a,'raid').canStart,false);
 a=route(a,['chapter:advance','chapter:withdraw']);assert.equal(row(a,'chapter-legacy').phase,'awaiting-archive');assert.equal(row(a,'raid').canOpen,false);
 a=go(a,'chapter:finish');assert.equal(row(a,'chapter-legacy').history,true);assert.ok(row(a,'raid').canStart);
 let s=go(fresh('school'),'school:outside');assert.equal(row(s,'school').status,'resumable');assert.equal(row(s,'raid').canStart,false);
 for(let i=0;i<150&&!s.school.canonResolved;i++)s=go(s,'rest');
 assert.equal(row(s,'school').status,'archived');assert.equal(row(s,'raid').canStart,true);assert.equal(row(s,'chapter-legacy').history,false);
 s=go(s,'dc:start');assert.equal(row(s,'dachang').status,'resumable');assert.equal(row(s,'raid').canStart,false);
 s=route(s,['dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);assert.ok(row(s,'dachang').history);assert.ok(row(s,'raid').canStart);audit(s);
});
test('door active, legal withdrawal and history are distinct; restricted legacy and generic enter keep gates',()=>{
 let s=go(fresh('door'),'door:enter');assert.equal(row(s,'door').status,'active');assert.equal(resolveActivityEntry(s,'door'),'公寓现场');assert.equal(resolveActivityEntry(s,'raid'),null);
 s=go(s,'door:leave');assert.ok(row(s,'door').history);assert.equal(row(s,'door').canStart,available(s).includes('door:enter'));assert.ok(row(s,'raid').canStart);
 let a=route(fresh('generic'),['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish']);
 assert.equal(resolveActivityEntry(a,'echo'),'活动详情:echo');a=go(a,'enter:echo');assert.equal(row(a,'echo').active,true);assert.equal(resolveActivityEntry(a,'echo'),'现场');assert.equal(row(a,'raid').canStart,false);audit(a);
});
test('catalog read/subscription and revalidated open use same store version, zero writes and stale entry blocked',async()=>{
 const m=new Map(),mem={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)},store=createGameStore(mem);await store.initialize();assert.ok(store.commit(fresh('store'),{replace:true}).committed);
 const nav=[];const c=createActivityCatalog({store,navigate:t=>{nav.push(t);return true;}});let n=0;c.subscribe(()=>n++);let bytes=mem.getItem(SAVE_KEY);
 assert.ok(c.open('raid'));assert.ok(c.open('watch'));assert.equal(nav[0],'灵异挑战');assert.equal(mem.getItem(SAVE_KEY),bytes);assert.equal(n,0);
 assert.equal(c.read()[0].version,store.snapshot().version);assert.equal(c.read()[0].revision,store.snapshot().revision);
 assert.ok(store.dispatch('door:enter',store.snapshot().token).committed);bytes=mem.getItem(SAVE_KEY);assert.equal(c.open('raid'),false);assert.ok(c.open('door'));assert.equal(mem.getItem(SAVE_KEY),bytes);assert.equal(n,1);
});
test('crisis/death never cleared and old format2 projection does not migrate bytes',()=>{
 let s=go(fresh('pending'),'raid:start');s.life=0;s.systems.death='pending';assert.ok(validate(s));const bytes=JSON.stringify(s);
 assert.ok(describeActivities(s).filter(r=>r.coverage!=='location-only').every(r=>r.status==='restricted'&&!r.canOpen));audit(s);assert.equal(JSON.stringify(s),bytes);
 const old=fresh('old');delete old.traits;delete old.lineage;assert.ok(validate(old));const b=JSON.stringify(old);assert.ok(row(old,'raid').canStart);assert.equal(JSON.stringify(old),b);
});
