import test from 'node:test';import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {hostState} from '../src/spirits.js';
import {encounterAssessment as assess} from '../src/encounter-assessment.js';
import {encounterAssessmentView as view} from '../src/encounter-assessment-view.js';
import {registeredEvents} from '../src/event-registry.js';
import {nextLifeOptions} from '../src/character-potential.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
const choose=id=>'raid:route:choose:'+id,P='raid:route:prepare:';
const fresh=(tag,ids=[],opts={})=>{const s=newGame('专项隔离','普通职员',opts.seed??4,'phase35-'+tag);s.spirits=ids.map(id=>({...makeSpirit(id),development:opts.dev??0}));if(ids.length===2)s.relations.push(relationship(...s.spirits));if(opts.combo)s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:'player-echo'});if(opts.life!==undefined)s.life=opts.life;if(opts.bags!==undefined)s.bags=opts.bags;if(opts.film!==undefined)s.systems.items.barrier=opts.film;if(opts.revival)s.spirits[0].revivalProgress=opts.revival;return [s,{phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId,routeVersion:2,runPreparation:true}];};
const step=(s,c,a)=>{assert.ok(validate(s,c));assert.ok(available(s,c).includes(a),a+' '+available(s,c));const n=act(s,a,c);assert.notEqual(n,s);assert.ok(validate(n,c));return n;};
const go=(s,c,...as)=>as.reduce((x,a)=>step(x,c,a),s);
const read=(s,c,id)=>assess(s,available(s,c),id);
const enter=(s,c,id)=>go(s,c,'raid:route:start',choose(id));
const seal=(s,c)=>go(s,c,'combat:avoid','combat:avoid','raid:contain');
test('Phase35 actual registry: two encounter handlers, rush is an existing variant; read-only preview and no hidden rule disclosure',()=>{
 let [s,c]=fresh('preview');s=step(s,c,'raid:route:start');const raw=JSON.stringify(s),legal=available(s,c);
 const x=read(s,c,'a1'),y=read(s,c,'b1');assert.match(x.category,/高危/);assert.match(y.category,/普通/);assert.equal(x.actions,null);assert.equal(x.canEnter,true);
 assert.match(view(s,legal,'a1'),/快照/);assert.doesNotMatch(JSON.stringify(x),/ruleWeight|damage|audio|visual|trigger/);assert.equal(JSON.stringify(s),raw);assert.deepEqual(available(s,c),legal);
 assert.deepEqual(registeredEvents({kind:'encounter'}).map(x=>x.id),['echo','echo-rush','shadow']);assert.equal(new Set(registeredEvents({kind:'encounter'}).map(x=>x.event)).size,2);
 assert.equal(assess({...s,raid:{...s.raid,route:{...s.raid.route,graph:{version:1}}}},legal,'a1'),null);
});
test('Phase35 existing rush and safe entry risk follows actual committed window and seal, no invented outcome',()=>{
 let [s,c]=fresh('rush');s=enter(s,c,'a1');assert.match(read(s,c).stage,/暴露/);assert.equal(read(s,c).riskOutcome,null);s=step(s,c,'combat:item');assert.equal(read(s,c).riskOutcome,s.raid.audit.risk?.outcome??null);
 if(!s.raid.audit.risk)s=step(s,c,'combat:risk');assert.ok(s.raid.audit.risk);assert.equal(read(s,c).riskOutcome,s.raid.audit.risk.outcome);
 s=seal(s,c);assert.equal(s.bags,1);assert.match(read(s,c).stage,/已封锁/);assert.equal(s.raid.audit.seals.length,1);
 let [v,d]=fresh('safe');v=enter(v,d,'b1');assert.match(read(v,d).category,/普通/);assert.match(read(v,d).stage,/避开/);assert.equal(read(v,d).riskOutcome,null);
});
test('Phase35 no container, no film: honest observed shortage, no seal; legal withdrawal and actual world consequences',()=>{
 let [s,c]=fresh('short',[],{bags:0,film:0});s=enter(s,c,'b1');s=go(s,c,'combat:avoid','combat:avoid');const x=read(s,c);assert.equal(x.resources.shortfall,2);assert.equal(x.actions.seal,false);assert.equal(x.actions.film,false);assert.equal(x.actions.withdraw,true);assert.equal(act(s,'raid:contain',c),s);s=step(s,c,'raid:leave');assert.equal(s.raid.result.reward,0);assert.match(s.raid.result.world,/未封锁/);assert.equal(read(s,c,'b1').actions,null);
});
test('Phase35 same echo/shadow encounter actual skill qualification, independent revival/resources and host state',()=>{
 for(const lane of ['a1','b1'])for(const [tag,ids,opts,a] of [['ordinary',[],{},'combat:avoid'],['single',['watch'],{},'combat:ability:player-watch'],['multi',['watch','shadow'],{},'combat:ability:player-watch'],['focus',['watch','shadow'],{dev:50},'combat:focus:player-watch'],['combo',['watch','echo'],{dev:25,combo:true},'combat:combo']]){
  let [s,c]=fresh(lane+tag,ids,opts);s=enter(s,c,lane);const before=s,n=step(s,c,a),x=read(n,c);assert.equal(x.host.burden,hostState(n).effectiveBurden);assert.equal(x.resources.energy,n.energy);assert.equal(x.actions.seal,available(n,c).includes('raid:contain'));if(ids.length){assert.ok(n.spirits.some((g,i)=>g.revivalProgress>before.spirits[i].revivalProgress));assert.ok(n.energy<before.energy);}
 }
});
test('Phase35 D and F remain real one-use choices; same existing risk on next encounter, no free resource or self-harm gain',()=>{
 let [s,c]=fresh('D',['watch']);s=seal(enter(s,c,'b1'),c);const base=s;assert.ok(available(s,c).includes(P+'D'));const d=go(s,c,P+'D',choose('b3'),'combat:ability:player-watch'),x=go(base,c,P+'decline',choose('b3'),'combat:ability:player-watch');assert.equal(d.energy,x.energy+1);assert.deepEqual(d.spirits,x.spirits);assert.equal(d.raid.route.runEffects.preparation.choice.remaining,0);
 let [f,e]=fresh('F');f=seal(enter(f,e,'b1'),e);f=go(f,e,P+'F',choose('b3'));const safe=go(f,e,'combat:avoid','combat:avoid'),hurt=go(f,e,'combat:risk','combat:risk');assert.ok(hurt.life<safe.life);assert.equal(hurt.raid.route.runEffects.preparation.choice.remaining,0);assert.equal(hurt.v1.cash,safe.v1.cash);assert.equal(hurt.life,63);
});
test('Phase35 original crisis and death take priority, terminal risk projection cannot advertise actions; legitimate next life',()=>{
 let [s,c]=fresh('crisis',['watch'],{revival:94});s=enter(s,c,'b1');s=step(s,c,'combat:ability:player-watch');assert.equal(s.crisis,true);assert.equal(s.raid.route.ending,'crisis');assert.equal(read(s,c,'b1').actions,null);
 let [d,e]=fresh('death',[],{life:45,film:0});d=enter(d,e,'b1');d=go(d,e,'combat:risk','combat:risk');assert.equal(d.systems.death,'pending');assert.equal(d.raid.route.ending,'death');assert.equal(read(d,e,'b1').actions,null);d=step(d,e,'death:commit');const n=newGame('下一世隔离','普通职员',6,'phase35-next',nextLifeOptions(d,{heightCm:168,weightKg:65,age:20}));assert.ok(validate(n));assert.equal(n.lineage.generation,2);
});
test('Phase35 preview does not persist; storage failure and stale request protected by existing store',()=>{
 let [s,c]=fresh('store');s=step(s,c,'raid:route:start');let raw=JSON.stringify(s),fail=false;const store=createGameStore({getItem:k=>k===SAVE_KEY?raw:null,setItem(k,v){if(fail)throw Error('isolated');raw=v;}},{context:c});store.read();const token=store.snapshot().token;read(store.snapshot().state,c,'a1');assert.equal(raw,token);fail=true;assert.equal(store.dispatch(choose('a1'),token).committed,false);assert.equal(raw,token);fail=false;assert.equal(store.dispatch(choose('a1'),token).committed,true);assert.equal(store.dispatch(choose('b1'),token).reason,'STALE');assert.match(read(store.snapshot().state,c).stage,/暴露/);
});
