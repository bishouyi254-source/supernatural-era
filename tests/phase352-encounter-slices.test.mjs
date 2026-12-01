import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {encounterSlice} from '../src/chapter-encounter-slices.js';
import {doorView} from '../src/views-door.js';
import {schoolView} from '../src/views-school.js';
import {makeSpirit} from '../src/progression.js';
import {legacyOccupancy,raidEntryAllowed} from '../src/adventure-lifecycle.js';
import {encounterAssessment} from '../src/encounter-assessment.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';

const fresh = tag => newGame('专项隔离','普通职员',4,'phase352-'+tag);
const context = (s,routeVersion=3) => ({phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId,routeVersion,runPreparation:true,optional:false});
const go = (s,actions,c) => actions.reduce((before,action)=>{
 assert.ok(available(before,c).includes(action),action);
 const after=act(before,action,c);
 assert.notEqual(after,before);
 assert.ok(validate(after,c),action+' produces invalid state');
 return after;
},s);
const avoidSeal=['combat:avoid','combat:avoid','raid:contain'];
const enter=['raid:route:start','raid:route:choose:b1'];
const book=s=>({cash:s.v1.cash,trust:s.v1.trust.official,fragments:s.city.resources.fragments,owned:s.spirits,sealed:s.systems.sealed,history:s.settlement.history});

test('C-017 slice only shows native actions, preserves progress, and never submits formal settlement',()=>{
 const start=fresh('slice');
 assert.match(doorView(start,'门界追踪'),/data-action="door:enter"/);
 let s=go(start,['door:enter','door:move:r502','door:experiment:knock','door:move:open','door:remove']);
 const raw=JSON.stringify(s);
 const slice=encounterSlice(s,'door');
 assert.match(slice.status,/暂停/);
 assert.equal(JSON.stringify(s),raw);
 assert.ok(slice.actions.includes('door:leave'));
 assert.ok(!slice.actions.some(a=>/door:(partial|seal|drive)$/.test(a)));
 const age=s.doorCase.playerMark.age;
 s=go(s,['door:wait','door:move:hall','door:leave']);
 assert.ok(s.doorCase.playerMark.age>age);
 assert.match(encounterSlice(s,'door').status,/仍须应对/);
 assert.deepEqual(book(s),book(start));
});

test('H1 seal after two safe actions leaves exposure empty, blocks D/F, and retains ordinary logistics',()=>{
 const s=fresh('H1-safe'),c=context(s);
 const entered=go(s,enter,c);
 assert.equal(entered.combat.position,'exposed');
 assert.equal(entered.combat.eventId,'shadow');
 assert.ok(!validate(entered));
 assert.ok(!validate(entered,context(s,2)));
 let next=go(entered,avoidSeal,c);
 const legal=available(next,c);
 assert.equal(next.raid.route.exposure,null);
 assert.equal(next.raid.cargo,1);
 assert.ok(legal.includes('raid:route:choose:b2'));
 assert.ok(!legal.some(a=>a.startsWith('raid:route:prepare:')));
 next=go(next,['raid:route:choose:b2','raid:route:choose:b3',...avoidSeal,'raid:route:choose:finish'],c);
 assert.equal(next.raid.result.reward,0);
 assert.equal(next.raid.cargo,2);
 assert.equal(next.v1.cash,s.v1.cash);
});

test('H1 records one real exposure through the original defensive resolver, with matching revision and receipt',()=>{
 const s=fresh('H1-film'),c=context(s);
 let v=go(s,[...enter,'combat:item','combat:risk'],c);
 const {exposure}=v.raid.route;
 assert.equal(exposure.outcome,'blocked');
 assert.equal(exposure.revision,v.revision);
 assert.equal(exposure.receiptId,v.raid.receipts.at(-1));
 assert.equal(v.life,100);
 assert.equal(v.raid.cargo,0);
 assert.equal(v.systems.items.barrier,s.systems.items.barrier-1);
 assert.equal(encounterAssessment(v).riskOutcome,'blocked');
 const reload=JSON.parse(JSON.stringify(v));
 assert.ok(validate(reload,c));
 const tampered=structuredClone(reload);
 tampered.raid.route.exposure.receiptId='forged';
 assert.ok(!validate(tampered,c));
 v=go(reload,['combat:risk','combat:avoid','raid:contain'],c);
 assert.deepEqual(v.raid.route.exposure,exposure);
 assert.equal(v.raid.cargo,1);
});

test('H1 ordinary path retains D/F rules and zero containers preserve legal withdrawal',()=>{
 let s=fresh('H1-steady'),c=context(s);
 s=go(s,['raid:route:start','raid:route:choose:a1',...avoidSeal],c);
 assert.ok(available(s,c).includes('raid:route:prepare:F'));
 s=go(s,['raid:route:prepare:F','raid:route:choose:a3'],c);
 assert.equal(s.combat.eventId,'shadow');
 let x=fresh('H1-empty');x.bags=0; c=context(x);
 x=go(x,[...enter,'combat:avoid','combat:avoid'],c);
 assert.ok(!available(x,c).includes('raid:contain'));
 assert.equal(go(x,['raid:leave'],c).raid.route.ending,'withdraw');
});

function schoolAtWindow(s) {
 s=go(s,['school:start','school:move:stairs','school:search']);
 while(s.school.window<1)s=go(s,['school:wait']);
 return s;
}
test('school slice uses original audiovisual protections and actual stage-specific exit',()=>{
 let s=schoolAtWindow(fresh('school'));
 assert.ok(encounterSlice(s,'school').actions.includes('school:cover'));
 assert.ok(!encounterSlice(s,'school').actions.includes('school:engage-audio'));
 s=go(s,['school:stop-audio','school:cover','school:avoid']);
 assert.match(schoolView(s,'音频撤避'),/隔音棉与停止播放均已生效/);
 while(s.school.window<5)s=go(s,['school:wait']);
 assert.ok(!encounterSlice(s,'school').actions.includes('school:escape'));
 s=go(s,['school:move:yard','school:check-exit','school:move:exit','school:escape']);
 assert.ok(s.school.playerEscaped);
 assert.equal(s.life,100);
});

test('school native audio combat leaves the school activity and receipt intact',()=>{
 let s=fresh('school-eye');s.spirits=[makeSpirit('eye')];
 s=go(schoolAtWindow(s),['school:listen','school:engage-audio']);
 assert.ok(s.combat.nativeSchool);
 const out=go(s,['combat:retreat']);
 assert.equal(out.combat,null);
 assert.ok(out.school.active);
 assert.equal(encounterSlice(out,'school').receipt.action,'combat:retreat');
});

function doorStates() {
 const started=go(fresh('A4-start'),['door:enter']);
 const marked=go(started,['door:move:r502','door:experiment:knock','door:leave']);
 const clean=go(started,['door:leave']);
 let handoff=clean;
 while(!handoff.doorCase.official)handoff=go(handoff,['rest']);
 let death=marked;
 while(death.systems.death==='alive')death=go(death,['rest']);
 let sealed=fresh('A4-seal');sealed.spirits=[makeSpirit('shadow')];
 sealed=go(sealed,[
  'door:enter','door:move:r501','door:question:lin','door:move:r502','door:search','door:question:li',
  'door:move:r503','door:experiment:empty','door:move:hall','door:experiment:hall','door:theory:inside',
  'door:probe:player-shadow','door:window','door:restrict:player-shadow','door:seal'
 ]);
 return {started,marked,clean,handoff,death,sealed};
}

test('A4 isolated qualification, native entry and transport admission remain mutually exclusive where required',()=>{
 const states=doorStates();
 for(const [id,s] of Object.entries(states)) {
  const loaded=JSON.parse(JSON.stringify(s));
  assert.ok(validate(loaded),id);
  const c=context(loaded),transport=available(loaded,c).includes('raid:route:start');
  assert.equal(transport,['clean','handoff','sealed'].includes(id),id);
  assert.equal(raidEntryAllowed(loaded),transport,id);
  const native=encounterSlice(loaded,'door').actions;
  assert.ok(!native.includes('door:seal')&&!native.includes('door:partial')&&!native.includes('door:drive'),id);
  if(id==='marked')assert.equal(legacyOccupancy(loaded).id,'door-trace');
  if(id==='death')assert.deepEqual(native,[]);
  if(id==='sealed')assert.equal(loaded.doorCase.fragment,1);
  if(transport){
   const route=go(loaded,['raid:route:start'],c);
   assert.ok(!available(route,c).includes('door:enter'),id);
   const old=book(loaded),done=go(route,['raid:leave'],c);
   assert.deepEqual(book(done),old,id);
  }
 }
});

test('chapter store reload, stale replay and navigation preserve the original receipt',()=>{
 let data;const storage={getItem:key=>key===SAVE_KEY?data??null:null,setItem:(_k,v)=>{data=v;}};
 const store=createGameStore(storage);
 store.refresh();
 assert.ok(store.commit(fresh('store'),{replace:true}).committed);
 const first=store.snapshot().token;
 assert.ok(store.dispatch('door:enter',first).committed);
 const persisted=data;
 encounterSlice(store.state,'door');
 assert.equal(data,persisted);
 assert.ok(!store.dispatch('door:enter',first).committed);
 const reopened=createGameStore(storage);
 reopened.refresh();
 assert.equal(reopened.state.actionReceipt.action,'door:enter');
 assert.equal(reopened.state.doorCase.elapsed,store.state.doorCase.elapsed);
});


test('native audio isolation uses actual layer-three reaction and can pass at the same window',()=>{
 let s=fresh('school-layer3');
 const eye={...makeSpirit('eye'),development:50,awakeningProgress:10};
 s.spirits=[eye];
 s.ghostEyeV6.unlocks[eye.id]=[1,2,3].map(layer=>({layer,origin:'legacy-permission',evidence:'awakening:10'}));
 assert.ok(validate(s));
 s=go(schoolAtWindow(s),['school:listen','school:engage-audio','eye6:cast:1']);
 assert.equal(s.combat.eyeV6.pending.scope,'external-audio-medium');
 assert.ok(available(s).includes('eye6:react:3'));
 assert.ok(!available(s).includes('eye6:react:4'));
 const safe=go(s,['eye6:react:3']),pass=go(s,['eye6:pass']);
 assert.equal(safe.life,s.life);
 assert.equal(safe.energy,s.energy-1);
 assert.equal(pass.life,s.life-20);
 assert.equal(safe.ghostEyeV6.events.at(-1).success,true);
 assert.ok(safe.school.active);
});

test('H1 real crisis and death precede route completion and preserve only observed exposure',()=>{
 let s=fresh('H1-death');s.life=45;s.systems.items.barrier=0;
 const c=context(s);
 s=go(s,[...enter,'combat:risk','combat:risk'],c);
 assert.equal(s.raid.route.ending,'death');
 assert.equal(s.raid.route.exposure.outcome,'failed');
 assert.equal(s.raid.result.reward,0);
 assert.ok(!available(s,c).includes('raid:leave'));
 let v=fresh('H1-crisis');v.spirits=[{...makeSpirit('watch'),revivalProgress:94}];
 const d=context(v);
 v=go(v,[...enter,'combat:ability:player-watch'],d);
 assert.equal(v.raid.route.ending,'crisis');
 assert.equal(v.raid.route.exposure,null);
 assert.equal(v.raid.result.reward,0);
});
