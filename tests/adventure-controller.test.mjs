import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {activityProjection,schoolArchived,citySetupArchived,shouldShowRaid} from '../src/adventure-lifecycle.js';
import {createAdventureController} from '../src/adventure-controller.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {events} from '../src/content.js';
import {resumeTab} from '../src/game-shell.js';

const fresh=id=>newGame('隔离测试','普通职员',102,'phase13-'+id,{heightCm:182,weightKg:70,age:22});
const go=(s,a)=>{assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s);assert.ok(validate(n),a);return n;};
const path=(s,actions)=>actions.reduce(go,s);
const allowed=s=>available(s).includes('raid:start');
const outside=s=>{s=go(s,'school:outside');let ticks=0;while(!s.school.canonResolved&&ticks++<150)s=go(s,'rest');assert.ok(s.school.canonResolved);return s;};
const city=s=>path(s,['dc:start','dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);
const full=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const storage=s=>{const m=new Map([[SAVE_KEY,JSON.stringify(s)]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}};

test('historical school and completed city setup no longer block raid; in-progress setup and unresolved trace still block',()=>{
 let s=fresh('history');s=go(s,'school:outside');assert.equal(s.school.active,false);assert.equal(allowed(s),false);
 for(let i=0;i<150&&!s.school.canonResolved;i++)s=go(s,'rest');
 assert.ok(schoolArchived(s));assert.ok(s.school.started);assert.ok(s.chapter.completed);assert.equal(s.school.result,'OUTSIDE');assert.ok(allowed(s));
 s=go(s,'dc:start');assert.equal(allowed(s),false);
 s=path(s,['dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);
 assert.ok(citySetupArchived(s));assert.ok(s.dachang.started);assert.ok(allowed(s));
 const blocked=structuredClone(s);blocked.dachang.residuals.push({id:'test-trace',source:'隔离测试',attached:'player',state:'ACTIVE',known:true});assert.equal(allowed(blocked),false);blocked.dachang.residuals[0].state='REFERRED';assert.equal(allowed(blocked),false);
 const home=go(s,'dc:move:home');assert.equal(allowed(home),false);
 const prior=structuredClone(s.chapter.worldHistory),n=path(s,['raid:start','raid:leave']);
 assert.ok(n.school.started&&n.dachang.started);assert.deepEqual(n.chapter.worldHistory,prior);assert.equal(n.raid.result.reward,0);assert.ok(n.raid.result.world.includes('危险'));
});
test('old chapter real entry, legal withdrawal, actual archival, no historical raid masks later activities',()=>{
 let s=path(fresh('chapter'),['raid:start','raid:leave']);s=go(s,'chapter:inside');
 assert.equal(activityProjection(s).id,'chapter');assert.equal(resumeTab(s),'剧情');assert.equal(allowed(s),false);assert.equal(shouldShowRaid(s,'首页'),false);
 s=go(s,'chapter:advance');s=go(s,'chapter:withdraw');assert.equal(activityProjection(s).phase,'awaiting-archive');assert.equal(allowed(s),false);
 s=go(s,'chapter:finish');assert.ok(s.chapter.completed&&s.chapter.failed);assert.ok(allowed(s));
 const separate=go(fresh('door'),'door:enter');assert.equal(resumeTab(separate),'公寓现场');assert.equal(allowed(separate),false);
 assert.equal(act(separate,'raid:start'),separate);const exited=go(separate,'door:leave');assert.ok(exited.doorCase.started&&!exited.doorCase.active);assert.ok(exited.doorCase.records.length);assert.ok(allowed(exited));
});
test('full 2-zone raid, reload, inspect and resume, settlement stale duplicates and source consequences',async()=>{
 const initial=city(outside(fresh('complete'))),mem=storage(initial),store=createGameStore(mem);await store.initialize();const nav=[];
 let controller=createAdventureController({store,navigate:t=>nav.push(t)}),n=0;controller.subscribe(()=>n++);
 for(const a of full.slice(0,-1)){
   const token=store.read().token;assert.ok((await controller.dispatch(a,token)).committed,a);
   const raw=mem.getItem(SAVE_KEY);controller.inspect('shell:build');controller.inspect('拼图背包');controller.inspect('地图');controller.inspect('厉鬼图鉴');controller.inspect('shell:settlement');controller.resume();assert.equal(mem.getItem(SAVE_KEY),raw);
 }
 assert.equal(controller.read().phase,'awaiting-settlement');assert.ok(n===full.length-1);
 const reload=createGameStore(mem);await reload.initialize();assert.equal(activityProjection(reload.state).phase,'awaiting-settlement');
 const t=store.read().token,c2=createAdventureController({store:reload,navigate:()=>{}});const both=await Promise.all([controller.dispatch('raid:finish',t),c2.dispatch('raid:finish',t)]);
 assert.equal(both.filter(r=>r.committed).length,1);assert.equal(both.find(r=>!r.committed).reason,'STALE');const done=store.read().state;
 assert.equal(done.raid.status,'done');assert.equal(done.raid.result.reward,80);assert.equal(done.v1.cash-initial.v1.cash,80+200);assert.equal(done.raid.history.length,1);assert.ok(done.raid.result.world.includes('源头仍存在'));assert.equal(nav.at(-1),'shell:resume');assert.ok(validate(done));
});
test('actual unresolved prior raid retains world consequence and increases next encounter window',()=>{
 let s=path(fresh('unresolved'),['raid:start','raid:leave']);const old=structuredClone(s.raid.history);
 s=path(s,['raid:start','raid:silent']);assert.equal(s.combat.sourceGauge,40);assert.deepEqual(s.raid.history,old);
});
test('multi-ghost, pending death, crisis and committed death remain authority of existing engine',async()=>{
 const s=fresh('multi');for(const [id,revival] of [['watch',34],['echo',22]]){const e=events[id];s.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:revival,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}assert.ok(validate(s));const ongoing=go(s,'raid:start'),mem=storage(ongoing),store=createGameStore(mem);await store.initialize();const controller=createAdventureController({store,navigate:()=>true}),b=mem.getItem(SAVE_KEY);
 controller.inspect('shell:build');controller.resume();assert.equal(mem.getItem(SAVE_KEY),b);assert.equal(store.state.spirits.length,2);
 const pending=structuredClone(ongoing);pending.life=0;pending.systems.death='pending';assert.ok(validate(pending));assert.equal(activityProjection(pending).phase,'death-reaction');assert.equal(allowed(pending),false);assert.equal(resumeTab(pending),'现场');
 const dead=go(pending,'death:commit');assert.equal(activityProjection(dead).phase,'dead');assert.equal(allowed(dead),false);assert.equal(dead.raid.result.reward,0);
 const crisis=structuredClone(ongoing);crisis.spirits[0].revivalProgress=100;crisis.crisis=true;assert.ok(validate(crisis));assert.equal(activityProjection(crisis).phase,'crisis');assert.equal(allowed(crisis),false);assert.equal(available(crisis).includes('raid:leave'),false);
});
