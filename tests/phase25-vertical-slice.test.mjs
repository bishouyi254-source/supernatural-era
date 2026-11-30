import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,available,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {evaluateDeath,spendDeathPoint,nextLifeOptions} from '../src/character-potential.js';
import {hostState} from '../src/spirits.js';
const fresh=tag=>newGame('隔离完整验收','普通职员',101,'phase25-'+tag,{heightCm:182,weightKg:70,age:22});
const step=(s,a)=>{assert.ok(validate(s),'before '+a);assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s);assert.ok(validate(n),'after '+a);return n;};
const go=(s,as)=>as.reduce(step,s);
const quiet=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const rush=['raid:start','raid:rush','combat:item','combat:risk','combat:avoid','raid:contain','raid:salvage','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const refill=['raid:buy:gold','v1:item:gold','raid:buy:gold','v1:item:gold'];
test('mixed three ordinary commissions: no new ghost/potential, actual stock unchanged and no fourth',()=>{
 let s=go(fresh('mixed'),quiet);assert.equal(s.v1.cash,780);s=go(s,refill);assert.equal(s.v1.cash,540);
 s=go(s,rush);assert.equal(s.v1.cash,860);assert.equal(s.systems.items.barrier,2);assert.equal(s.raid.audit.risk.outcome,'blocked');s=go(s,refill);assert.equal(s.v1.cash,620);
 s=go(s,quiet);assert.equal(s.v1.cash,900);assert.equal(s.lineage.pointsEarned,0);assert.equal(s.spirits.length,0);assert.equal(s.bags,0);assert.equal(s.v1.stock.gold,2);assert.ok(!available(s).includes('raid:start'));assert.ok(!available(s).includes('raid:buy:gold'));
});
test('balance observation: protected rush plus actual salvage beats quiet on cash under the tested initial resources, not a new reward rule',()=>{
 const q=go(fresh('quiet'),quiet),r=go(fresh('rush'),rush);
 assert.equal(r.v1.cash-q.v1.cash,40);assert.equal(r.life,q.life);assert.equal(r.energy,q.energy);assert.equal(r.bags,q.bags);assert.equal(r.systems.items.barrier,q.systems.items.barrier);assert.equal(r.tick-q.tick,1);assert.equal(r.raid.audit.risk.outcome,'blocked');assert.equal(r.raid.history[0].economy.subsidy,q.raid.history[0].economy.subsidy);
});
test('true ordinary death after success does not create new raid achievement points, actual reaction cannot recover reward',()=>{
 const before=go(fresh('ordinary'),quiet);let p=go(before,['raid:start','raid:rush','combat:risk','combat:risk','combat:risk','combat:risk']);assert.equal(p.systems.death,'pending');assert.equal(p.raid.history.at(-1).economy.subsidy,0);
 const reacted=step(p,'reaction:item');assert.equal(reacted.life,1);assert.equal(reacted.systems.death,'alive');assert.equal(reacted.v1.cash,780);assert.equal(reacted.raid.history.at(-1).reward,0);
 p=step(p,'death:commit');assert.deepEqual(evaluateDeath(p),{score:0,grade:'D',points:0,ghosts:0,objectives:0});assert.equal(p.lineage.unspent,0);assert.equal(spendDeathPoint(p,'mentalBase'),p);
 const n=newGame('隔离轮回','普通职员',202,'phase25-next',nextLifeOptions(p,{heightCm:168,weightKg:65,age:20}));assert.ok(validate(n));assert.equal(n.lineage.generation,2);assert.equal(n.traits.mentalBase,50);assert.equal(n.raid,undefined);
});
test('real committed death in valid isolated owned fixture uses original potential and reincarnation, never carries ghost inventory',()=>{
 let s=fresh('owned');s.spirits=['watch','echo'].map(id=>makeSpirit(id));s.relations.push(relationship(...s.spirits));assert.ok(validate(s));s=go(s,quiet);s=go(s,['raid:start','raid:rush','combat:risk','combat:risk','combat:risk','combat:risk','death:commit']);assert.ok(s.lineage.unspent>=1);assert.equal(s.lineage.deaths.length,1);assert.equal(act(s,'death:commit'),s);
 const p=spendDeathPoint(s,'mentalBase');assert.equal(p.traits.mentalBase,60);assert.equal(p.lineage.unspent,s.lineage.unspent-1);
 const n=newGame('隔离下一世','普通职员',202,'phase25-owned-next',nextLifeOptions(p,{heightCm:168,weightKg:65,age:20}));assert.ok(validate(n));assert.equal(n.lineage.generation,2);assert.equal(n.traits.mentalBase,60);assert.equal(n.spirits.length,0);assert.equal(hostState(n).effectiveBurden,0);assert.equal(n.v1.cash,500);
});
test('high load and conflict remain actual risk, verified seal then crisis never subsidized',()=>{
 let s=fresh('high');s.spirits=['blood','headless'].map(id=>makeSpirit(id));s.relations.push(relationship(...s.spirits));assert.ok(validate(s));const before=s.spirits.map(g=>g.revivalProgress);
 s=go(s,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']);assert.equal(hostState(s).effectiveBurden,76);assert.equal(hostState(s).balanceState,'失衡');assert.ok(s.spirits.every((g,i)=>g.revivalProgress>before[i]));
 let d=fresh('critical');d.spirits=[{...makeSpirit('watch'),revivalProgress:94}];assert.ok(validate(d));d=go(d,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:ability:player-watch']);assert.ok(d.crisis);assert.equal(d.raid.history[0].economy.subsidy,0);assert.ok(!available(d).includes('raid:buy:gold'));
});
