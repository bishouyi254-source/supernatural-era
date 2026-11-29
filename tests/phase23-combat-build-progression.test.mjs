import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {activeIds} from '../src/v1.js';
import {hostState} from '../src/spirits.js';
import {developmentPotential} from '../src/character-potential.js';
import {buildRealCombatData} from '../src/combat-stage4-adapter.js';
import {workshopView} from '../src/rpg-workshop.js';
import {phase15RaidView} from '../src/phase15-ui.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {projectResonance} from '../src/resonance-model.js';
import {events} from '../src/content.js';
const fresh=tag=>newGame('隔离成长','普通职员',101,'phase23-'+tag,{heightCm:182,weightKg:70,age:22});
const step=(s,a)=>{assert.ok(validate(s),'before '+a);assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s,a);assert.ok(validate(n),'after '+a);return n;};
const path=(s,as)=>as.reduce(step,s);
const intro=['raid:start','raid:rush'],finish=['combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const fixture=(tag,ids,dev=0,revivals=[20,22],relation=false,combo=false)=>{let s=fresh(tag);s.spirits=ids.map((id,i)=>({...makeSpirit(id),development:dev,revivalProgress:revivals[i]}));if(relation)s.relations.push(relationship(...s.spirits));if(combo)s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id});assert.ok(validate(s));return s;};
const skill=(s,id)=>buildRealCombatData(s).skills.find(k=>k.id===id);
const receipt=s=>s.actionReceipt.changes.join('；');
test('ordinary silent and protected rush retain exact rewards and do not create any ghost growth',()=>{
 const quiet=path(fresh('quiet'),['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);
 assert.equal(quiet.raid.result.reward,80);assert.equal(quiet.spirits.length,0);
 const rush=path(fresh('rush'),[...intro,'combat:item','combat:risk',...finish]);assert.equal(rush.raid.result.reward,120);assert.equal(rush.life,100);assert.deepEqual(rush.raid.history[0].growth.calls,{});
});
test('real single cast advances existing development, cooldown, revival and energy; preview is pure',()=>{
 let s=path(fixture('single',['watch']),intro);const old=JSON.stringify(s),card=skill(s,'combat:ability:player-watch');
 assert.equal(card.status,'available');assert.equal(card.energy,1);assert.match(card.description,/声音/);const view=phase15RaidView(s,available(s),String,card.id);assert.match(view,/基础能量消耗 1/);assert.equal(JSON.stringify(s),old);
 s=step(s,card.id);assert.equal(s.spirits[0].development,3);assert.equal(s.spirits[0].revivalProgress,32);assert.equal(s.energy,2);assert.equal(s.combat.cooldowns['player-watch'],1);assert.equal(s.raid.mastery['player-watch'],1);assert.match(receipt(s),/实际开发：0% → 3%/);assert.match(receipt(s),/实际调用/);assert.match(receipt(s),/冷却：0 → 1/);
 assert.equal(skill(s,card.id).status,'cooldown');assert.equal(act(s,card.id),s);assert.match(phase15RaidView(s,available(s),String),/data-raid-actual/);
 s=step(s,'combat:risk');assert.equal(s.raid.audit.risk.outcome,'partial');assert.equal(s.life,77);
 assert.match(phase15RaidView(s,available(s),String),/规则对抗：同权重部分阻断/);
});
test('actual developed call crosses 25 only via existing growth, cover needs 50, cap never claims a gain',()=>{
 let s=path(fixture('threshold',['watch'],24),intro);assert.ok(!available(s).includes('combat:focus:player-watch'));assert.equal(act(s,'combat:focus:player-watch'),s);
 s=path(s,['combat:ability:player-watch','combat:avoid']);assert.equal(s.spirits[0].development,27);assert.ok(available(s).includes('combat:focus:player-watch'));assert.ok(!available(s).includes('combat:cover:player-watch'));
 let capped=path(fixture('cap',['watch'],60),intro);assert.equal(developmentPotential(capped),60);capped=step(capped,'combat:ability:player-watch');assert.equal(capped.spirits[0].development,60);assert.doesNotMatch(receipt(capped),/实际开发/);assert.match(capped.actionReceipt.facts.join('；'),/精神潜质限制/);
 let d=path(fixture('developed',['watch'],50),[...intro,'combat:focus:player-watch','combat:risk']);assert.equal(d.raid.audit.risk.outcome,'blocked');assert.equal(d.life,100);assert.equal(d.spirits[0].development,53);
});
test('mismatched media never falsely blocks the actual source or grants source certification',()=>{
 let s=path(fixture('wrong-medium',['shadow']),[...intro,'combat:ability:player-shadow','combat:risk']);assert.equal(s.raid.audit.risk.outcome,'failed');assert.equal(s.life,55);
 assert.equal(s.knowledge.echo?.hypotheses.true,undefined);assert.ok(!s.v1.certified.includes('echo'));assert.equal(s.spirits[0].development,3); // existing call development is not evidence of successful suppression
 assert.ok(!available(s).includes('combat:ability:player-ghost-fire'));assert.equal(act(s,'combat:ability:player-ghost-fire'),s);
});
test('combination uses both owned participants, actual shared cooldown and blocked secondary independent skill',()=>{
 let s=fixture('combo',['watch','echo'],25,[20,22],true,true);
 s=path(s,intro);const c=skill(s,'combat:combo');assert.deepEqual(c.participating,['player-watch','player-echo']);assert.equal(c.energy,2);assert.ok(!available(s).includes('combat:ability:player-echo'));
 s=step(s,'combat:combo');assert.deepEqual(s.spirits.map(g=>g.development),[27,27]);assert.deepEqual(s.raid.mastery,{'player-watch':1,'player-echo':1});assert.equal(s.energy,1);assert.equal(skill(s,'combat:combo').status,'cooldown');assert.equal(skill(s,'combat:combo').cooldownRemaining,2);
 assert.ok(s.spirits[0].revivalProgress>20&&s.spirits[1].revivalProgress>22);assert.match(receipt(s),/组合冷却/);assert.match(receipt(s),/实际开发/);
 s=step(s,'combat:risk');assert.equal(s.raid.audit.risk.outcome,'blocked');assert.equal(s.life,100);assert.equal(s.raid.cargo,1);
});
test('loadout change only outside commission, maintains ownership; observed relation is evidence not a new power',()=>{
 let s=fixture('config',['watch','echo'],25,[20,22],true,true);const ids=s.spirits.map(g=>g.id),key='evo:graph:observe:player-echo|player-watch';
 assert.ok(available(s).includes(key));const before=s.spirits.map(g=>g.development);s=step(s,key);assert.deepEqual(s.spirits.map(g=>g.development),before);assert.ok(projectResonance(s).links.some(x=>x.id.startsWith('relation:')&&x.known));assert.ok(!available(s).includes(key));
 s=step(s,'v1:active:remove:player-echo');assert.deepEqual(s.spirits.map(g=>g.id),ids);assert.deepEqual(activeIds(s),['player-watch']);
 const p=path(s,intro);assert.ok(!available(p).includes('combat:combo'));assert.equal(skill(p,'combat:combo').status,'locked');assert.match(skill(p,'combat:combo').reason,/未全部启用/);assert.ok(!available(p).includes('v1:active:add:player-echo'));
 s=step(p,'raid:leave');s=step(s,'v1:active:add:player-echo');s=path(s,intro);assert.ok(available(s).includes('combat:combo'));assert.deepEqual(s.spirits.map(g=>g.id),ids);
});
test('certified research requires genuine preexisting evidence and is one-use, no research gained by viewing',()=>{
 let s=fixture('research',['echo']);const a='study:player-echo';assert.ok(!available(s).includes(a));assert.equal(act(s,a),s);
 // Validator-approved isolated archive fixture with existing confirmed knowledge, not player acquisition.
 s.knowledge.echo={clues:events.echo.clues.map(x=>x.id),hypotheses:{true:'confirmed'}};assert.ok(validate(s));const before=s.spirits[0].development;
 s=step(s,a);assert.equal(s.spirits[0].development,before+5);assert.ok(s.systems.research.includes('player-echo'));assert.ok(!available(s).includes(a));assert.equal(act(s,a),s);
});
test('actual relation suppression and bias change, carried inactive ghost does not become new ownership',()=>{
 let un=path(fixture('unrelated',['watch','echo']),[...intro,'combat:ability:player-watch']);
 let rel=path(fixture('related',['watch','echo'],0,[20,22],true),[...intro,'combat:ability:player-watch']);
 assert.ok(rel.spirits[0].revivalProgress<un.spirits[0].revivalProgress);assert.equal(rel.spirits[1].development,0);assert.ok(hostState(rel).balanceBias>0);assert.match(receipt(rel),/宿主平衡/);
});
test('archive actual terminal maintenance, archive survives next commission, legacy format2 without growth remains valid',()=>{
 let s=path(fixture('archive',['watch']),[...intro,'combat:ability:player-watch','combat:risk',...finish]);
 assert.equal(s.raid.result.reward,120);const h=s.raid.history[0].growth;assert.equal(h.after.spirits[0].revival,s.spirits[0].revivalProgress);assert.equal(h.after.spirits[0].development,s.spirits[0].development);assert.deepEqual(h.calls,s.raid.mastery);assert.equal(h.after.burden,hostState(s).effectiveBurden);
 const old=structuredClone(s);delete old.raid.history[0].growth;assert.ok(validate(old));const bad=structuredClone(s);bad.raid.history[0].growth.after.spirits[0].development=99;assert.equal(validate(bad),false);
 assert.match(workshopView(s,available(s),String,false,'player-watch'),/最近有证据委托 1 · 实际调用 1 次 · 开发 0% → 3%/);
 const proof=structuredClone(h);s=step(s,'raid:start');assert.deepEqual(s.raid.history[0].growth,proof);assert.deepEqual(s.raid.mastery,{});
});
test('critical revival and real death retain failure, no duplicate reward or free revival',()=>{
 let s=path(fixture('critical',['watch','echo'],0,[94,20]),['raid:start','raid:silent','combat:ability:player-watch']);assert.ok(s.crisis);assert.equal(s.raid.result.reward,0);assert.equal(s.raid.history[0].growth.after.spirits[0].revival,100);assert.ok(!available(s).includes('raid:leave'));
 let d=path(fresh('death'),[...intro,'combat:risk','combat:risk','combat:risk','combat:risk']);assert.equal(d.raid.result.reward,0);assert.equal(d.systems.death,'pending');d=step(d,'death:commit');assert.equal(d.systems.death,'committed');assert.equal(d.v1.cash,500);
});
test('store transaction prevents stale cast replay and keeps active battle after reload',()=>{
 let s=path(fixture('store',['watch']),intro),bytes=JSON.stringify(s);const storage={getItem:k=>k===SAVE_KEY?bytes:null,setItem:(k,v)=>{if(k===SAVE_KEY)bytes=v;}};
 const store=createGameStore(storage);const token=store.read().token;const n=store.dispatch('combat:ability:player-watch',token);assert.ok(n.committed);const stored=bytes;assert.equal(store.dispatch('combat:ability:player-watch',token).committed,false);assert.equal(bytes,stored);const loaded=createGameStore(storage).read().state;assert.equal(loaded.raid.mastery['player-watch'],1);assert.equal(loaded.spirits[0].development,3);
});
test('high real burden and conflict preserve host risk and independent revival',()=>{
 let s=fixture('high-load',['blood','headless'],0,[25,30],true);
 assert.equal(hostState(s).effectiveBurden,76);assert.equal(hostState(s).balanceState,'失衡');
 s=path(s,['raid:start','raid:silent','combat:avoid']);assert.equal(hostState(s).effectiveBurden,76);assert.ok(s.spirits[0].revivalProgress>25&&s.spirits[1].revivalProgress>30);assert.equal(s.spirits[0].development,0);
 assert.ok(!available(s).some(a=>/^g1[bcd]p:/.test(a)));
});
