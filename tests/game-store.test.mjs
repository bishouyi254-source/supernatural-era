import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameStore,gameStoreFor,SAVE_KEY,exportStoreBridge,importStoreBridge} from '../src/game-store.js';
import {newGame,available,act,validate} from '../src/engine.js';
import {events} from '../src/content.js';
import {eventUnlocked} from '../src/journey.js';
import {G1D_IDS,G1D_FORMAL_BINDINGS} from '../src/g1d.js';
import {newCombat} from '../src/combat.js';
import {relationship} from '../src/progression.js';
import {readLive,submitLive} from '../src/backpack/live-model.js';
import {readResonance,previewResonance,submitResonance} from '../src/resonance-model.js';
import {liveRecords} from '../src/world-map/live-adapter.js';
function memory(initial=null){
 const m=new Map(initial?[[SAVE_KEY,JSON.stringify(initial)]]:[]);let writes=0,blocked=false;
 return {getItem:k=>m.get(k)??null,setItem(k,v){if(blocked)throw Error('quota');m.set(k,v);writes++;},get writes(){return writes;},block(v){blocked=v;}};
}
const fresh=(id='phase12-test')=>newGame('隔离测试','普通职员',101,id,{heightCm:182,weightKg:70,age:22});
const fixture=()=>{const s=fresh('multi');for(const [id,v] of [['watch',34],['echo',22]]){const e=events[id];s.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:v,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}assert.ok(validate(s));return s;};
test('single cached read, immutable committed snapshot and read-only derived state',()=>{
 const storage=memory(),s=gameStoreFor(storage);assert.equal(gameStoreFor(storage),s);assert.equal(s.read().state,null);
 let n=0;const stop=s.subscribe(()=>n++);assert.ok(s.commit(fresh(),{replace:true}).committed);
 const snap=s.read(),before=storage.getItem(SAVE_KEY);assert.equal(snap.state,s.read().state);assert.ok(Object.isFrozen(snap.state.spirits));assert.ok(Object.isFrozen(snap.state.traits));
 assert.equal(s.project().character.name,'隔离测试');assert.equal(s.project().body,100);assert.deepEqual(s.project().legal,available(snap.state));assert.equal(readLive(storage).version,snap.version);assert.equal(readResonance(storage).version,snap.version);assert.equal(storage.getItem(SAVE_KEY),before);assert.equal(n,1);stop();
 s.dispatch('raid:start',snap.token);assert.equal(n,1);
});
test('draft remains unpublished until commit; stale token and duplicate no-op are rejected',()=>{
 const storage=memory(fresh()),a=createGameStore(storage),b=createGameStore(storage);
 const A=a.read(),B=b.read();a.stage(act(A.state,'raid:start'));assert.equal(a.snapshot().state,A.state);assert.equal(a.project().activity.raid,null);
 assert.equal(storage.writes,0);const r=a.persistDraft();assert.ok(r.committed);assert.equal(a.read().state.raid.status,'active');
 assert.equal(b.dispatch('raid:start',B.token).reason,'STALE');assert.equal(b.read().state.raid.status,'active');
 assert.equal(a.dispatch('raid:silent',A.token).reason,'STALE');assert.equal(storage.writes,1);
 assert.equal(a.commit(a.read().state).reason,'NO_ACTION');assert.equal(storage.writes,1);
});
test('save failure, invalid input, and stale prepared draft never override valid bytes',()=>{
 const storage=memory(fresh()),s=createGameStore(storage),start=s.read(),before=storage.getItem(SAVE_KEY);
 storage.block(true);assert.equal(s.dispatch('raid:start',start.token).reason,'STORAGE_FAILED');assert.equal(storage.getItem(SAVE_KEY),before);assert.equal(s.read().version,start.version);storage.block(false);
 const bad={...start.state,energy:99};assert.equal(s.commit(bad).reason,'INVALID');
 s.stage(act(start.state,'raid:start'));const other=createGameStore(storage);assert.ok(other.dispatch('rest',other.read().token).committed);
 assert.equal(s.persistDraft().reason,'STALE');assert.equal(s.read().state.tick,1);assert.equal(s.read().state.raid,undefined);
});
test('legacy format2 loads read-only then app migration preserves original backup and identity',()=>{
 const old=fresh('legacy');delete old.traits;delete old.lineage;assert.ok(validate(old));
 const storage=memory(old),raw=storage.getItem(SAVE_KEY);
 const reader=createGameStore(storage);assert.ok(reader.read().state.traits);assert.equal(storage.writes,0);
 const boot=createGameStore(storage);const upgraded=boot.refresh({migrate:true});assert.ok(validate(upgraded.state));assert.equal(upgraded.state.version,2);assert.equal(upgraded.state.settlement.ownerId,'legacy');assert.equal(storage.getItem(SAVE_KEY+'.before-character-v1'),raw);
});
test('actual multi-ghost projections agree with inventory/resonance and immutable navigation',()=>{
 const s=fixture(),storage=memory(s),store=gameStoreFor(storage);const before=store.read(),p=store.project();
 const pack=readLive(storage),res=readResonance(storage);
 assert.equal(pack.state,res.state);assert.equal(pack.state,before.state);assert.equal(pack.version,res.version);
 assert.deepEqual(p.spirits.map(g=>g.revival),[34,22]);assert.equal(p.host.effectiveBurden,56);
 const next=store.dispatch('rest',before.token);assert.ok(next.committed);assert.equal(readLive(storage).state,store.read().state);assert.equal(readResonance(storage).state,store.read().state);
 assert.notEqual(store.read().token,before.token);assert.equal(store.project().spirits.length,2);
});
test('bridge serializes the same authoritative version; map sees legal current role and target',()=>{
 const storage=memory(fresh()),s=gameStoreFor(storage);const bridge=importStoreBridge(exportStoreBridge(s),null);
 const a=bridge.read(),b=s.read();assert.equal(a.version,b.version);assert.deepEqual(a.state,b.state);assert.ok(validate(a.state));
 assert.equal(liveRecords(a.state).find(v=>v.id==='watch').canOpen,true);
 assert.ok(bridge.dispatch('raid:start',a.token).committed);assert.equal(bridge.read().version,s.read().version);
 assert.equal(bridge.dispatch('raid:start',a.token).reason,'STALE');
});
test('one true raid reward and one original battle settlement, stale duplicates rejected',()=>{
 const storage=memory(fresh()),s=createGameStore(storage);s.read();let count=0;
 for(const a of ['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']){const t=s.read().token;assert.ok(s.dispatch(a,t).committed);count++;assert.equal(s.dispatch(a,t).reason,'STALE');}
 assert.equal(storage.writes,count);assert.equal(s.read().state.raid.result.reward,40);assert.equal(s.read().state.v1.cash,540+100);
 const old=fresh('settle');old.scene='echo';old.phase='异常';old.combat=newCombat('echo',old);assert.ok(validate(old));
 const b=createGameStore(memory(old)),snap=b.read();assert.ok(b.dispatch('combat:retreat',snap.token).committed);assert.equal(b.read().state.settlement.records.length,1);assert.equal(b.dispatch('combat:retreat',snap.token).reason,'STALE');assert.equal(b.read().state.settlement.records.length,1);
});
test('009–014 all six candidate identities remain locked; 014 is independent G1D actor, no ordinary event',()=>{
 const s=fresh();const mappings=[['009','ghost-fire'],['010','ghost-wind'],['011','ghost-press'],['012',G1D_IDS.hand],['013',G1D_IDS.paper]];
 for(const [num,id] of mappings){assert.ok(events[id].title.startsWith(num));assert.equal(events[id].acquisitionLocked,true);assert.equal(eventUnlocked({...s,chapter:{...s.chapter,completed:true}},id),false);assert.ok(!available(s).includes('enter:'+id));assert.equal(act(s,'enter:'+id),s);}
 assert.equal(G1D_IDS.child,'g1d-child');assert.equal(events[G1D_IDS.child],undefined);assert.deepEqual(G1D_FORMAL_BINDINGS,[]);
 assert.ok(!s.g1d?.child?.owned);assert.ok(!available(s).some(a=>a.startsWith('g1dp:child:')));assert.equal(act(s,'enter:'+G1D_IDS.child),s);
 for(const verb of ['command','swallow','recall','research:1','research:2'])assert.equal(act(s,'g1dp:child:'+verb),s);
});
test('backpack and bridge resonance actions commit through one snapshot, stale previews rejected',()=>{
 const storage=memory(fixture()),store=gameStoreFor(storage),read=store.read();
 const a=submitLive(storage,read.token,'player-watch','practice');assert.ok(a.committed);assert.equal(store.read().state.spirits[0].revivalProgress,46);
 assert.equal(submitLive(storage,read.token,'player-watch','practice').reason,'STALE');
 // Use a separate validator-approved existing relation fixture to exercise
 // a real legal observation through the parent bridge.
 const linked=fixture();linked.relations.push(relationship(linked.spirits[0],linked.spirits[1]));assert.ok(validate(linked));
 const storage2=memory(linked),parent=gameStoreFor(storage2),bridge=importStoreBridge(exportStoreBridge(parent),null),current=parent.read();
 const action='evo:graph:observe:'+linked.spirits.map(v=>v.id).sort().join('|');assert.ok(available(current.state).includes(action));
 const preview=previewResonance(storage2,action,bridge);assert.ok(preview.ok);assert.ok(submitResonance(storage2,preview,bridge).committed);assert.equal(submitResonance(storage2,preview,bridge).reason,'STALE');assert.equal(parent.read().version,current.version+1);
 assert.equal(readLive(storage).token,readResonance(storage).token);
});
