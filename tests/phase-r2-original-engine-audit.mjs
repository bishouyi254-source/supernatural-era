import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve,join} from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
const repo=resolve(process.argv[2]||'C:/Users/ziho/Documents/Codex/2026-11-20/referenced-chatgpt-conversation-this-is-an/work/source-audit');
const out=resolve(process.argv[3]||'outputs/phase-2.1/evidence');
const from=name=>import(pathToFileURL(join(repo,'src',name+'.js')).href);
const {newGame,available,act,validate}=await from('engine');
const {makeSpirit,relationship}=await from('progression');
const {hostState}=await from('spirits');const {activeIds,itemTypes}=await from('v1');
const {events}=await from('content');const {spiritSlotLimit,developmentPotential,evaluateDeath,nextLifeOptions}=await from('character-potential');
await mkdir(out,{recursive:true});
const fresh=(tag,seed=101)=>newGame('隔离分析','普通职员',seed,'phase21-'+tag,{heightCm:182,weightKg:70,age:22});
function projection(s){return {tick:s.tick,revision:s.revision,name:s.name,body:s.life,energy:s.energy,bag:s.bags,cash:s.v1.cash,goldStock:s.v1.stock.gold,goldItem:s.v1.items.gold,filmStock:s.v1.stock.film,filmItem:s.v1.items.film,barrier:s.systems.items.barrier,chapterCredits:s.chapter.supplyCredits,capacity:hostState(s).hostCapacity,burden:hostState(s).effectiveBurden,ghosts:s.spirits.map(g=>({id:g.id,sourceId:g.sourceId,revival:g.revivalProgress,development:g.development,burden:g.burden,active:activeIds(s).includes(g.id)})),death:s.systems.death,crisis:s.crisis,combat:s.combat?{turn:s.combat.turn,gauge:s.combat.sourceGauge,clock:s.combat.clock,position:s.combat.position,cooldowns:s.combat.cooldowns,event:s.combat.eventId}:null,raid:s.raid?{serial:s.raid.serial,status:s.raid.status,node:s.raid.node,cargo:s.raid.cargo,contained:s.raid.contained,choice:s.raid.choice,result:s.raid.result,history:s.raid.history,receipts:s.raid.receipts.length}:null,slots:spiritSlotLimit(s),devCap:developmentPotential(s),outcomes:s.outcomes};}
let actionCount=0;
function step(s,a){assert.ok(validate(s),'before '+a);assert.ok(available(s).includes(a),'not available '+a);let n=act(s,a);assert.notEqual(n,s,a);assert.ok(validate(n),'after '+a);actionCount++;return n;}
const run=(s,actions)=>{let trace=[];for(const a of actions){let prev=projection(s);s=step(s,a);trace.push({action:a,before:prev,after:projection(s),next:available(s)});}return {s,trace};};
const fixture=(tag,ghosts,rel=false,dev=0,revivals=[])=>{let s=fresh(tag);s.spirits=ghosts.map((id,i)=>({...makeSpirit(id),development:dev,...(revivals[i]===undefined?{}:{revivalProgress:revivals[i]})}));if(rel&&s.spirits.length===2)s.relations.push(relationship(...s.spirits));assert.ok(validate(s));return s;};
const full=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const buy=['v1:buy:gold','v1:item:gold','v1:buy:gold','v1:item:gold'];
const s0=fresh('ordinary');
const sampled={ordinary:projection(s0),initialLegal:available(s0),fixtures:{},traces:{},economy:[],coverage:{},scope:'All route topology choices in tested profiles; combat plans bounded representative, not exhaustive arbitrary action histories or all G1 states.'};
function caseRun(name,s,actions){const before=projection(s);const {s:n,trace}=run(s,actions);sampled.traces[name]={before,trace,after:projection(n)};return n;}
let done=caseRun('two-seal-silent',s0,full);let prep=caseRun('buy-deploy-two',done,buy);let d2=caseRun('second-two-seal-silent',prep,full);
sampled.economy.push({case:'fresh plus two purchases',initial:projection(s0),after1:projection(done),afterPurchase:projection(prep),after2:projection(d2),legalAfter2:available(d2).filter(a=>/gold|supply|raid:|mission|rest/.test(a))});
let thirdStart=caseRun('third-without-container',d2,['raid:start','raid:rush']);let thirdEnd=caseRun('third-immediate-withdraw',thirdStart,['raid:leave']);
sampled.economy.push({case:'third after paid stock exhausted',after:projection(thirdEnd),legal:available(thirdEnd).filter(a=>/gold|supply|raid:/.test(a))});
let repeatRush=fresh('rush-repeat');for(let i=1;i<=3;i++)repeatRush=caseRun('rush-leave-repeat-'+i,repeatRush,['raid:start','raid:rush','raid:leave']);sampled.economy.push({case:'three immediate cargo withdrawals',after:projection(repeatRush),legal:available(repeatRush).filter(x=>x.startsWith('raid:'))});
let legacy=caseRun('legacy-chapter-legal',fresh('legacy'),['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish']);
legacy=caseRun('legacy-first-raid',legacy,full);
let free=caseRun('legacy-two-free-credit',legacy,['chapter:supply','chapter:supply']);let free2=caseRun('legacy-second-raid',free,full);
let grant=caseRun('legacy-official-mission',free2,['v1:contact:official','v1:mission:school']);
let third=caseRun('legacy-paid-supply',grant,buy);let legacy3=caseRun('legacy-third-raid',third,full);
sampled.economy.push({case:'legal legacy supplies & finite official handoff',afterFirst:projection(legacy),afterCredit:projection(free),afterSecond:projection(free2),afterMission:projection(grant),afterThird:projection(legacy3)});
let film=caseRun('salvage-after-consumption',fresh('film'),['raid:start','raid:silent','combat:item','combat:avoid','raid:contain','raid:salvage','combat:avoid','combat:avoid','raid:contain','raid:kit']);
sampled.economy.push({case:'consume, salvage, then kit',after:projection(film),legal:available(film).filter(a=>/film|raid:/.test(a))});
let d=fresh('death');d=caseRun('risk-sequence',d,['raid:start','raid:rush','combat:risk','combat:risk','combat:risk','combat:risk']);if(d.systems.death==='pending'&&available(d).includes('death:commit')){d=caseRun('actual-death-commit',d,['death:commit']);sampled.death={state:projection(d),evaluation:evaluateDeath(d),lineage:d.lineage};}
const multi=fixture('multi',['watch','echo'],false,0,[34,22]);sampled.fixtures.multi=projection(multi);
let mg=caseRun('multi-cast',multi,['raid:start','raid:silent','combat:ability:player-watch','combat:avoid','raid:contain','raid:recover','combat:ability:player-echo','combat:avoid','raid:contain','raid:finish']);
sampled.economy.push({case:'owned two ghost isolated two casts',after:projection(mg)});
let high=fixture('high',['watch','shadow'],true,50,[34,22]);sampled.fixtures.high=projection(high);
caseRun('development-locked-vs-open',high,['raid:start','raid:rush','combat:focus:player-watch','combat:cover:player-shadow','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);
let danger=fixture('crisis',['watch'],false,0,[94]);caseRun('crisis-real-cast',danger,['raid:start','raid:silent','combat:ability:player-watch']);
const partial=caseRun('one-seal-legal-withdrawal',fresh('partial'),['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']);
const cityBase=caseRun('legacy-city-after-consumed-bags',legacy,['dc:start','dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']);
sampled.cityGates={state:projection(cityBase),available:available(cityBase).filter(a=>/gold|supply|raid:|mission|rest|dc:/.test(a))};
sampled.ordinaryDeathScoreAfterSuccessfulRaid=evaluateDeath(done);
sampled.multiDeathScoreAfterSuccessfulRaid=evaluateDeath(mg);
const next=newGame('隔离下一世','普通职员',202,'phase21-next-life',nextLifeOptions(d,{heightCm:180,weightKg:68,age:21}));assert.ok(validate(next));sampled.nextLife={state:projection(next),lineage:next.lineage,traits:next.traits};
const combo=fixture('combo',['watch','echo'],true,25,[20,22]);combo.systems.combinations.push({ids:combo.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:'player-echo'});assert.ok(validate(combo));sampled.fixtures.combo=projection(combo);
caseRun('isolated-actual-combo',combo,['raid:start','raid:silent','combat:combo','combat:avoid','raid:contain','raid:leave']);
sampled.seedChecks=[];for(const seed of [1,101,999]){const v=run(fresh('seed-'+seed,seed),full).s;sampled.seedChecks.push({seed,body:v.life,cash:v.v1.cash,bag:v.bags,reward:v.raid.result.reward,dev:v.spirits.length});}
const terminalRows=[],seen=new Set();
const plans=[['combat:avoid','combat:avoid'],['combat:item','combat:avoid'],['combat:risk','combat:avoid'],['combat:risk','combat:risk','combat:risk','combat:risk'],['combat:ability:player-watch','combat:avoid'],['combat:ability:player-echo','combat:avoid'],['combat:focus:player-watch','combat:avoid'],['combat:cover:player-shadow','combat:avoid'],['combat:ability:player-shadow','combat:avoid'],['combat:focus:player-shadow','combat:avoid'],['combat:cover:player-watch','combat:avoid'],['combat:combo','combat:avoid']];
function enumerate(profile,start){const startP=projection(start);let covered=new Set();function terminal(s,actions){const p=projection(s);const key=profile+'|'+actions.join(',');if(seen.has(key))return;seen.add(key);terminalRows.push({profile,actions,reward:p.raid?.result?.reward??null,cashDelta:p.cash-startP.cash,containersUsed:startP.bag-p.bag,barrierDelta:p.barrier-startP.barrier,filmDelta:p.filmItem-startP.filmItem,body:p.body,energy:p.energy,death:p.death,crisis:p.crisis,ending:p.raid?.result?.ending,node:p.raid?.node,contained:p.raid?.contained,choice:p.raid?.choice,cargo:p.raid?.cargo,ghosts:p.ghosts,burden:p.burden,world:p.raid?.result?.world});}
 function go(s,actions){if(s.raid?.status==='done'||s.crisis||s.systems.death!=='alive'){terminal(s,actions);return;}const legal=available(s);legal.forEach(x=>covered.add(x));
  if(s.combat){if(legal.includes('raid:leave'))terminal(step(s,'raid:leave'),[...actions,'raid:leave']);for(const plan of plans){let cur=s,used=[];for(const a of plan){if(!available(cur).includes(a))break;cur=step(cur,a);used.push(a);if(cur.raid.status==='done'||cur.crisis||cur.systems.death!=='alive')break;}
   if(used.length!==plan.length&&cur.raid.status!=='done')continue;const path=[...actions,...used];if(cur.raid.status==='done'||cur.crisis||cur.systems.death!=='alive'){terminal(cur,path);continue;}
   for(const a of available(cur).filter(a=>a==='raid:contain'||a==='raid:leave')){covered.add(a);const n=step(cur,a);if(a==='raid:leave')terminal(n,[...path,a]);else go(n,[...path,a]);}
  }return;}
  for(const a of legal.filter(a=>a.startsWith('raid:'))){if(a==='raid:start'&&s.raid?.status==='active')continue;go(step(s,a),[...actions,a]);}
 }go(step(start,'raid:start'),['raid:start']);sampled.coverage[profile]=[...covered].sort();}
enumerate('ordinary-fresh',fresh('enum'));enumerate('ordinary-no-container',d2);enumerate('ordinary-one-container-after-withdrawal',partial);enumerate('two-owned-basic-isolated',multi);enumerate('two-owned-developed-isolated',high);enumerate('two-owned-combo-isolated',combo);
sampled.actionCount=actionCount;sampled.terminalRows=terminalRows;sampled.eventData=Object.fromEntries(['watch','echo','shadow'].map(id=>[id,{source:events[id].source,medium:events[id].medium||null,load:events[id].load,initialRevival:events[id].initialRevival,natural:events[id].naturalRevivalRate,usage:events[id].usageRevivalRate,weight:events[id].ruleWeight||2}]));sampled.itemTypes=itemTypes;
await writeFile(join(out,'engine-audit.json'),JSON.stringify(sampled,null,2));
const csv=(v)=>'"'+String(v??'').replaceAll('"','""')+'"';
const keys=['profile','actions','reward','cashDelta','containersUsed','barrierDelta','filmDelta','body','energy','death','crisis','ending','node','contained','choice','cargo','burden','world'];
await writeFile(join(out,'route-samples.csv'),'\ufeff'+keys.join(',')+'\n'+terminalRows.map(x=>keys.map(k=>csv(k==='actions'?x[k].join(' > '):x[k])).join(',')).join('\n'));
console.log(JSON.stringify({actions:actionCount,terminalPaths:terminalRows.length,profiles:Object.keys(sampled.coverage),cases:Object.keys(sampled.traces),summary:sampled.economy.map(x=>x.case)}));
