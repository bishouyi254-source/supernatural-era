import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {act,available,validate,upgrade,newGame} from '../src/engine.js';
import {resourceBooks,projectResourcesR} from '../src/resource-r2.js';
import {resourceFixtureContext,itemFixtureContext,resourceStorageSuffix} from '../src/resource-r2-policy.js';
import {canonFixtureContext} from '../src/canon-domain.js';
import {setup,redAuthority,officerActions as r3Officer} from './phase-r3-fixtures.mjs';
import {fixture,toStreet,escortReady,loanActions,officerActions} from './phase-r5-fixtures.mjs';
import {hostState} from '../src/spirits.js';
import {sourceRegistry,sourceChapters} from '../src/canon-provenance.js';
import {canonRescueActionIds} from '../src/canon-rescue.js';

const out=process.argv[2]||'phase-r6-artifacts';
await mkdir(out,{recursive:true});
const tags=new Set(['S1','S2','G1','G2','U']);
const refs=new Set(sourceChapters.map(s=>s.id));
const entries=Object.entries(sourceRegistry);
assert.equal(entries.length,104);
assert.equal(refs.size,25);
for(const [id,row] of entries){
 assert.equal(row.id,id);
 assert.equal(row.formalApproval,'closed');
 assert.deepEqual(Object.keys(row.claims),['identity','rule','values','acquisition','ownership']);
 for(const claim of Object.values(row.claims)){
  assert.ok(tags.has(claim.tag)&&claim.refs.every(ref=>refs.has(ref)),id);
  if(claim.tag==='S1')assert.ok(claim.refs.length,id);
 }
}
const r2=resourceFixtureContext('standard');
const r3=setup('red4');
const r4=canonFixtureContext();
const r5=fixture();
const states=[newGame('普通隔离档'),act(newGame('R.2隔离档','普通职员',19,r2.ownerId),'r2:open',r2),
 redAuthority.reduce((s,a)=>act(s,a,r3Officer.has(a)?r3.officer:r3.ctx),r3.s),
 {...newGame('R.4隔离档','普通职员',19,r4.ownerId),contentVersion:4},r5.state];
const contexts=[null,r2,r3.ctx,r4,r5.player];
const scopeMatrix=states.map((s,i)=>{
 assert.equal(s.contentVersion,i+1);
 assert.equal(upgrade(s).contentVersion,s.contentVersion);
 const readable=contexts.map(c=>validate(s,c));
 // R.2/R.3 contexts can validate an ordinary snapshot, but may not issue it resources.
 assert.deepEqual(readable,i===0?[true,true,true,false,false]:states.map((_,j)=>i===j));
 if(i===0)for(const context of contexts)assert.ok(!available(s,context).includes('r2:open'));
 return {contentVersion:s.contentVersion,storageSuffix:resourceStorageSuffix(contexts[i]),readable};
});
const licensed=loanActions.reduce((s,a)=>act(s,a,officerActions.has(a)?r5.officer:r5.player),r5.state);
assert.ok(available(licensed,r5.player).includes('reg:refuse'));
const refused=act(licensed,'reg:refuse',r5.player);
assert.ok(validate(refused,r5.player));
assert.equal(refused.regional.outcome.operation,'REFUSED');
assert.equal(refused.regional.outcome.knocking,'ACTIVE');
assert.equal(act(refused,'reg:start',r5.player),refused);
const returned=act(refused,'r3:red:return',r5.player);
assert.equal(projectResourcesR(returned,r5.player).books.allocation.stock,1);
assert.equal(act(returned,'r3:red:return',r5.player),returned);
const identityCounts=Object.fromEntries([...tags].map(tag=>[tag,entries.filter(([,r])=>r.claims.identity.tag===tag).length]));
assert.equal(canonRescueActionIds.length,62);
await writeFile(out+'/integration.json',JSON.stringify({sources:entries.length,chapters:refs.size,identityCounts,scopeMatrix,
 refusal:{outcome:refused.regional.outcome,returnStage:returned.resourcesR.r3.stage,stock:1},signedActionIds:canonRescueActionIds.length},null,2));
const proof=[];
for(const [scenario,profile,mode] of [['noStock','ordinary','避险'],['red6','ordinary','红烛与避险'],['red6','eye','鬼眼与避险']]){
 const f=fixture(scenario,profile),actions=[];
 function go(s,a){
  const c=officerActions.has(a)?f.officer:f.player;
  assert.ok(available(s,c).includes(a),a);
  const n=act(s,a,c);assert.ok(validate(n,f.player));
  actions.push({action:a,revision:n.revision,chapter:n.regional.world.chapter,zone:n.regional.zone,life:n.life,
   energy:n.energy,hostBurden:hostState(n).totalBurden,revival:n.spirits[0]?.revivalProgress??null,candle:n.resourcesR?.r3?.fuel??null,rope:n.regional.world.rope});
  return n;
 }
 let s=(scenario==='noStock'?loanActions.slice(0,3):loanActions).reduce(go,f.state);
 s=toStreet(s,go);
 if(mode==='红烛与避险'){
  s=['r3:red:light','reg:discover','r3:red:extinguish'].reduce(go,s);
 }
 s=escortReady(s,(current,a)=>a==='reg:discover'&&current.regional.groups.find(g=>g.id==='shop').known?current:go(current,a));
 if(mode==='鬼眼与避险')s=['reg:plan:shop:SPIRIT','reg:execute'].reduce(go,s);
 if(s.regional.world.rope==='ACTIVE'){
  while(s.regional.world.chapter<180)s=go(s,'reg:wait');
  s=go(s,'reg:route');
 }
 s=go(s,'reg:plan:shop:AVOIDANCE');
 s=go(s,'reg:execute');
 if(s.regional.plan.step===1)s=go(s,'reg:execute');
 s=['reg:withdraw','reg:report'].reduce(go,s);
 if(available(s,f.player).includes('r3:red:return'))s=go(s,'r3:red:return');
 assert.equal(s.regional.outcome.saved,3);
 const view=projectResourcesR(s,f.player);
 proof.push({scenario,profile,mode,actions,outcome:s.regional.outcome,nativeSettlement:s.settlement.records.at(-1).eventId,
  loan:view.books.allocation,isolatedReceipts:s.resourcesR.receipts.map(r=>r.id),burns:s.resourcesR.r3?.burns??[],legacyCash:s.v1.cash});
}
console.log(JSON.stringify(proof.map(x=>({mode:x.mode,actions:x.actions.length,outcome:x.outcome,loan:x.loan.grant?.status}))));
await writeFile(out+'/strategy-proof.json',JSON.stringify(proof,null,2));
