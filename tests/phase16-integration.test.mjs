import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {ACTIVITY_REGISTRY,describeActivities,resolveActivityEntry} from '../src/activity-catalog.js';
import {newGame,act,available,validate} from '../src/engine.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {liveRecords} from '../src/world-map/live-adapter.js';
import {events} from '../src/content.js';
import {activityProjection} from '../src/adventure-lifecycle.js';
const fresh=id=>newGame('隔离角色','普通职员',101,'phase16-'+id,{heightCm:182,weightKg:70,age:22});
const step=(s,a)=>{assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s,a);assert.ok(validate(n),a);return n;};
const path=(s,as)=>as.reduce(step,s);
const complete=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const chapter=s=>path(s,['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish']);
const mem=s=>{const m=new Map([[SAVE_KEY,typeof s==='string'?s:JSON.stringify(s)]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('42-record compatibility matrix: actual eligibility, map projection, archive and actual lifecycle paths',()=>{
 const counts={};for(const row of ACTIVITY_REGISTRY)counts[row.coverage]=(counts[row.coverage]||0)+1;
 assert.deepEqual(counts,{'integrated':10,'existing-entry':2,'location-only':12,'registered-only':18});
 const origin=fresh('catalog'),snapshots={fresh:origin,raidActive:path(origin,complete.slice(0,2)),raidDone:path(origin,complete),chapterStarted:step(origin,'chapter:inside'),chapterArchived:chapter(origin),watchActive:step(origin,'inv:enter'),watchWithdrawn:path(origin,['inv:enter','inv:leave']),doorActive:step(origin,'door:enter'),doorWithdrawn:path(origin,['door:enter','door:leave'])};
 let school=step(origin,'school:outside');snapshots.schoolOutside=school;
 for(let i=0;i<150&&!school.school.canonResolved;i++)school=step(school,'rest');assert.ok(school.school.canonResolved);snapshots.schoolArchived=school;
 snapshots.cityStarted=step(school,'dc:start');snapshots.cityArchived=path(snapshots.cityStarted,['dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);
 let mall=snapshots.cityArchived;
 for(let i=0;i<100&&!mall.dachang.signal.known;i++)mall=step(mall,'dc:wait');
 assert.ok(mall.dachang.signal.known);mall=step(mall,'dc:signal:APPROACH');snapshots.mallQualified=mall;
 snapshots.mallEntered=step(mall,'mall:enter');assert.equal(resolveActivityEntry(snapshots.mallEntered,'mall'),'商场现场');
 snapshots.mallWithdrawn=step(snapshots.mallEntered,'mall:withdraw');assert.ok(snapshots.mallWithdrawn.mall.records.length);assert.ok(snapshots.mallWithdrawn.settlement.records.length>mall.settlement.records.length);
 // Isolated validator-approved preparation fixture only: does not attest ordinary social progression.
 const village=fresh('village-isolated-prep');village.social.villageKnown=true;village.social.villageSignal=true;for(const k of ['contact','resources','risk','retreat'])village.social.preparation[k]=true;assert.ok(validate(village));
 snapshots.villageFixturePrepared=path(village,['hg:prep:participants','hg:prep:intel']);
 snapshots.villageFixtureEntered=step(snapshots.villageFixturePrepared,'hg:enter');assert.equal(resolveActivityEntry(snapshots.villageFixtureEntered,'village'),'黄岗村现场');
 snapshots.villageFixtureWithdrawn=step(snapshots.villageFixtureEntered,'hg:withdraw');assert.ok(snapshots.villageFixtureWithdrawn.village.participated);
 let j=snapshots.chapterArchived;
 for(const id of ['mall','club','village']){
  j=step(j,'journey:'+id);snapshots['journey-'+id+'-active']=j;
  for(let i=0;i<15&&j.journey.active;i++){const a=available(j).find(a=>['journey:advance','journey:avoid','journey:finish'].includes(a));assert.ok(a,id);j=step(j,a);}
  assert.ok(j.journey.chapters[id].completed,id);snapshots['journey-'+id+'-done']=j;
 }
 for(const id of ['echo','shadow','blood','headless']){
  const s=step(j,'enter:'+id);snapshots[id+'Entered']=s;assert.equal(s.scene,id);assert.equal(activityProjection(s).phase,'active');assert.equal(resolveActivityEntry(s,id),'现场');const exited=step(s,'retreat');snapshots[id+'Retreated']=exited;
 }
 const matrix=ACTIVITY_REGISTRY.map(row=>({id:row.id,name:row.name,coverage:row.coverage,target:row.target,entryActions:row.entryActions,checks:{}}));
 for(const [name,s] of Object.entries(snapshots)){
  const bytes=JSON.stringify(s),legal=available(s),rows=describeActivities(s),map=liveRecords(s);
  for(const d of rows){const actual=matrix.find(x=>x.id===d.id);assert.deepEqual(d.legalEntryActions,d.entryActions.filter(a=>legal.includes(a)),d.id);assert.equal(map.find(x=>x.id===d.id).canOpen,d.canOpen);assert.equal(resolveActivityEntry(s,d.id),d.viewTarget);if(['registered-only','location-only'].includes(d.coverage))assert.equal(d.canOpen,false);actual.checks[name]={status:d.status,canOpen:d.canOpen,entry:d.legalEntryActions,target:d.viewTarget};}
  assert.equal(JSON.stringify(s),bytes);
 }
 if(process.env.PHASE16_EVIDENCE){mkdirSync(process.env.PHASE16_EVIDENCE,{recursive:true});writeFileSync(process.env.PHASE16_EVIDENCE+'/activity-matrix.json',JSON.stringify({counts,snapshots:Object.keys(snapshots),matrix},null,2));}
});
test('two complete real challenges with paid resupply, exact cash, history and repeat limit',()=>{
 const storage=mem(fresh('repeat')),a=createGameStore(storage);a.read();
 function dispatch(action){const t=a.read().token,old=a.read().state;assert.ok(available(old).includes(action),action);const r=a.dispatch(action,t);assert.ok(r.committed,action+' '+r.reason);assert.equal(a.dispatch(action,t).reason,'STALE');return r.state;}
 for(const action of complete)dispatch(action);assert.equal(a.state.raid.result.reward,80);assert.equal(a.state.v1.cash,580+200);assert.equal(a.state.bags,0);
 for(const action of ['v1:buy:gold','v1:item:gold','v1:buy:gold','v1:item:gold','rest'])dispatch(action);
 assert.equal(a.state.bags,2);assert.equal(a.state.v1.cash,340+200);
 for(const action of complete)dispatch(action);assert.equal(a.state.v1.cash,420+400);assert.equal(a.state.raid.history.length,2);assert.equal(a.state.raid.result.reward,80);assert.equal(a.state.bags,0);
 const reloaded=createGameStore(storage).read().state;assert.ok(validate(reloaded));assert.deepEqual(reloaded.raid.history,a.state.raid.history);
 dispatch('raid:start');dispatch('raid:leave');assert.equal(a.state.raid.serial,3);assert.ok(!available(a.state).includes('raid:start'));assert.equal(a.state.v1.cash,420+400);assert.equal(a.state.raid.history.length,3);
});
test('damaged format2 and invalid data remain untouched; old owned instance upgrades without losing identity',async()=>{
 for(const raw of ['{broken',JSON.stringify({...fresh('bad'),energy:999})]){
  const s=mem(raw),store=createGameStore(s),snap=await store.initialize();assert.equal(snap.state,null);assert.equal(snap.error,'INVALID');assert.equal(s.getItem(SAVE_KEY),raw);assert.equal(store.dispatch('raid:start',snap.token).committed,false);assert.equal(s.getItem(SAVE_KEY),raw);
 }
 let old=fresh('owned');for(const [id,revival] of [['watch',34],['echo',22]]){const e=events[id];old.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:revival,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}
 delete old.traits;delete old.lineage;assert.ok(validate(old));const storage=mem(old),before=storage.getItem(SAVE_KEY),store=createGameStore(storage);const s=await store.initialize();assert.ok(validate(s.state));assert.deepEqual(s.state.spirits.map(g=>[g.id,g.sourceId,g.revivalProgress]),[['player-watch','watch',34],['player-echo','echo',22]]);assert.equal(storage.getItem(SAVE_KEY+'.before-character-v1'),before);
});
test('runtime optimized files are independently registered and original approved PNGs preserved',()=>{
 const base=new URL('../assets/phase15/',import.meta.url),reg=JSON.parse(readFileSync(new URL('optimization-register.json',base)));
 assert.equal(reg.length,11);assert.equal(reg.filter(r=>r.pixelExact).length,8);
 for(const row of reg){const original=readFileSync(new URL(row.source,base)),runtime=readFileSync(new URL(row.runtime,base));assert.equal(original.length,row.sourceBytes);assert.equal(runtime.length,row.runtimeBytes);assert.equal(createHash('sha256').update(runtime).digest('hex'),row.sha256);assert.equal(runtime.toString('ascii',0,4),'RIFF');assert.equal(runtime.toString('ascii',8,12),'WEBP');assert.ok(row.runtimeBytes<row.sourceBytes);}
});
test('full lossless WOFF2 encoding preserves approved original font identity and all logical glyphs',()=>{
 const root=new URL('../assets/fonts/',import.meta.url),report=JSON.parse(readFileSync(new URL('phase16-font-verification.json',root)));
 assert.equal(report.glyphs,7017);assert.equal(report.cmapExact,true);assert.equal(report.metricsExact,true);assert.equal(report.outlineCoordinatesExact,true);
 for(const [file,key,bytes] of [['MaShanZheng-Regular.ttf','originalSha256','originalBytes'],['MaShanZheng-Regular.woff2','runtimeSha256','woff2Bytes']]){const b=readFileSync(new URL(file,root));assert.equal(b.length,report[bytes]);assert.equal(createHash('sha256').update(b).digest('hex'),report[key]);}
 assert.ok(report.woff2Bytes<report.originalBytes);
});
