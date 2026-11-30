import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,available,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {evaluateDeath} from '../src/character-potential.js';
import {activeIds} from '../src/v1.js';
import {hostState} from '../src/spirits.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE25_EVIDENCE||'phase25-artifacts',BUY='raid:buy:gold';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>{const s=JSON.parse(await raw(p));assert.ok(validate(s));return s;};
const projection=s=>({tick:s.tick,revision:s.revision,cash:s.v1.cash,bags:s.bags,gold:s.v1.items.gold,stock:s.v1.stock.gold,film:s.systems.items.barrier,life:s.life,energy:s.energy,burden:hostState(s).effectiveBurden,balance:hostState(s).balanceState,spirits:s.spirits.map(g=>({id:g.id,revival:g.revivalProgress,development:g.development})),active:activeIds(s),death:s.systems.death,crisis:s.crisis,lineage:s.lineage,serial:s.raid?.serial??0,node:s.raid?.node??null,history:s.raid?.history??[],risk:s.raid?.audit?.risk??null});
const cases=[];
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:30000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
async function shot(p,tag){await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await p.screenshot({path:OUT+'/'+tag+'.png',fullPage:true});}
async function touch(p,selectors){const rows=await p.locator(selectors).filter({visible:true}).evaluateAll(nodes=>nodes.map(b=>{const r=b.getBoundingClientRect();return {label:b.innerText,width:r.width,height:r.height};}));assert.ok(rows.length);assert.ok(rows.every(x=>x.height>=48&&x.width>=48),JSON.stringify(rows));return rows;}
const confirmable=a=>a===BUY||a==='v1:item:gold'||a==='raid:rush'||a==='combat:risk'||/^combat:(ability|focus|cover|combo)/.test(a);
async function action(p,trace,a,kind='raid'){const before=await state(p),bytes=await raw(p),t=performance.now();assert.ok(available(before).includes(a),a+' not legal');await click(p,'[data-'+(kind==='raid'?'raid-action':'action')+'="'+a+'"]');
 if(kind==='raid'&&confirmable(a)){assert.equal(await raw(p),bytes);await touch(p,'[data-raid-confirm],[data-raid-cancel]');await click(p,'[data-raid-confirm]');}
 const after=await state(p);assert.ok(after.revision>before.revision,a+' did not commit');trace.push({action:a,timingMs:Math.round(performance.now()-t),before:projection(before),after:projection(after)});return after;}
const run=async(p,t,as)=>{for(const a of as)await action(p,t,a);return state(p);};
const quiet=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const rush=['raid:start','raid:rush','combat:item','combat:risk','combat:avoid','raid:contain','raid:salvage','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const refill=[BUY,'v1:item:gold',BUY,'v1:item:gold'];
const viewportOf=tag=>tag==='mobile'?{width:390,height:844}:{width:1440,height:900};
function owned(tag,ids,dev=0,combo=false,revivals=[20,22]){const s=newGame('隔离样板 '+tag,'普通职员',101,'phase25-'+tag,{heightCm:182,weightKg:70,age:22});s.spirits=ids.map((id,i)=>({...makeSpirit(id),development:dev,revivalProgress:revivals[i]}));if(ids.length===2)s.relations.push(relationship(...s.spirits));if(combo)s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id});assert.ok(validate(s));return s;}
async function context(tag,fixture=null){const c=await browser.newContext({viewport:viewportOf(tag)}),p=await c.newPage(),errors=[],t=performance.now();p.on('pageerror',e=>errors.push(e.message));await p.goto(BASE);await p.locator('#create').waitFor();assert.equal(await raw(p),null);
 if(fixture){assert.ok(validate(fixture));await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[KEY,fixture]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();}
 else{await p.locator('#create [name=name]').fill('样板普通人 '+tag);await p.locator('#create [name=heightCm]').fill('182');await p.locator('#create [name=weightKg]').fill('70');await p.locator('#create [name=age]').fill('22');await click(p,'#create button');const s=await state(p);assert.deepEqual([s.traits.heightCm,s.traits.weightKg,s.traits.age,s.traits.constitution,s.traits.mentalBase],[182,70,22,2,50]);}
 return {c,p,errors,t};}
async function saveCase(kind,ctx,trace,extra={}){const s=await state(ctx.p);assert.deepEqual(ctx.errors,[]);cases.push({kind,viewport:ctx.p.viewportSize(),fixture:!!extra.fixture,automatedDurationMs:Math.round(performance.now()-ctx.t),trace,final:projection(s),...extra});await writeFile(OUT+'/partial-results.json',JSON.stringify({cases},null,2));console.log("Completed "+kind);await ctx.c.close();}
async function enterRoute(p){await nav(p,'route');await p.locator('.phase15-route').waitFor();}
async function deathPending(p,trace){for(let i=0;i<6&&(await state(p)).systems.death==='alive';i++)await action(p,trace,'combat:risk');const s=await state(p);assert.equal(s.systems.death,'pending');assert.equal(s.life,0);assert.equal(s.raid.result.reward,0);assert.equal(s.raid.history.at(-1).economy.subsidy,0);assert.ok(available(s).includes('death:commit'));}
async function deathCommit(p,trace){await action(p,trace,'death:commit','normal');await p.locator('.potential-death').waitFor();const n=await state(p);assert.equal(n.systems.death,'committed');assert.deepEqual(n.lineage.deaths.at(-1).points,evaluateDeath(n).points);return n;}
async function nextLife(p,trace,expectMental){const old=await state(p);await p.locator('#potential-next-life [name=name]').fill('隔离第二世');await p.locator('#potential-next-life [name=heightCm]').fill('168');p.once('dialog',async d=>{assert.equal(d.type(),'confirm');assert.match(d.message(),/重置当前角色/);await d.accept();});await click(p,'#potential-next-life button[type=submit]');await p.locator('.topbar .identity').waitFor();const n=await state(p);assert.equal(n.lineage.generation,old.lineage.generation+1);assert.equal(n.traits.mentalBase,expectMental);assert.equal(n.spirits.length,0);assert.equal(n.raid,undefined);trace.push({action:'合法轮回',before:projection(old),after:projection(n)});}
try{
 for(const tag of ['desktop','mobile']){
  const ctx=await context(tag),{p}=ctx,trace=[];await shot(p,tag+'-lobby');const b=await raw(p);
  await click(p,'.p15-lobby-right [data-shell-target="activity:raid"]');assert.equal(await raw(p),b);if(tag==='mobile'){const last=await p.locator('.p15-route-node').last().boundingBox(),controls=await p.locator('.p15-route-bottom').boundingBox();assert.ok(last&&controls&&last.y+last.height<=controls.y+1,'route controls cover final node');}await shot(p,tag+'-route');
  const ledger=[];for(let i=0;i<3;i++){
   const as=i===1?rush:quiet;
   await run(p,trace,as.slice(0,2));await shot(p,tag+'-round'+(i+1)+'-battle');
   const bytes=await raw(p);await nav(p,'build');assert.equal(await p.locator('.effect-panel').evaluate(e=>getComputedStyle(e,'::after').display),'none');assert.equal(await p.locator('.cost-panel').evaluate(e=>getComputedStyle(e,'::after').display),'none');await shot(p,tag+'-round'+(i+1)+'-construction');await nav(p,'resume');assert.equal(await raw(p),bytes);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.phase15-combat').waitFor();assert.equal(await raw(p),bytes);
   const done=await run(p,trace,as.slice(2));assert.equal(done.raid.result.reward,i===1?120:80);assert.equal(done.raid.history.at(-1).economy.subsidy,200);assert.equal(done.v1.cash,[780,860,900][i]);assert.equal(done.spirits.length,0);assert.equal(done.lineage.pointsEarned,0);await shot(p,tag+'-round'+(i+1)+'-settlement');
   const l={round:i+1,cash:done.v1.cash,film:done.systems.items.barrier,bags:done.bags,stock:done.v1.stock.gold};
   if(i<2){const paid=await run(p,trace,refill);assert.equal(paid.v1.cash,[540,620][i]);assert.equal(paid.bags,2);assert.equal(paid.v1.stock.gold,2);l.afterRefill=paid.v1.cash;}ledger.push(l);
  }
  assert.equal((await state(p)).raid.serial,3);assert.equal(await p.locator('[data-raid-action="raid:start"]').count(),0);await saveCase(tag+'-ordinary-mixed-three',ctx,trace,{ledger});
 }
 for(const [name,tag,ids,dev,combo,cast] of [
  ['single','desktop',['watch'],0,false,'combat:ability:player-watch'],
  ['multi','mobile',['watch','echo'],0,false,'combat:ability:player-watch'],
  ['developed','desktop',['watch','shadow'],50,false,'combat:focus:player-watch'],
  ['combo','mobile',['watch','echo'],25,true,'combat:combo']
 ]){
  const ctx=await context(tag,owned(name,ids,dev,combo)),{p}=ctx,trace=[];await nav(p,'build');await shot(p,name+'-start-build');
  if(name==='multi'){await click(p,'[data-select-spirit="player-echo"]');const initial=await state(p);
   await action(p,trace,'v1:active:remove:player-echo','normal');assert.deepEqual(activeIds(await state(p)),['player-watch']);await action(p,trace,'v1:active:add:player-echo','normal');assert.deepEqual((await state(p)).spirits.map(g=>g.id),initial.spirits.map(g=>g.id));
   // Actual previously installed sync resonance observation via its existing UI.
   await click(p,'#game-resonance-launcher');const f=p.frameLocator('iframe[title="同步共鸣 · 当前游戏数据"]');await f.locator('[data-edge^="relation:"]').first().waitFor();await f.locator('[data-edge^="relation:"]').first().press('Enter');
   const b=await raw(p);await f.locator('[data-live-action^="evo:graph:observe:"]').first().click();assert.equal(await raw(p),b);await f.locator('dialog [data-confirm]').click();await p.evaluate(()=>navigator.locks.request('supernatural-era.prototype.v2:writer',()=>{}));const observed=await state(p);assert.ok(observed.evolution.observed.length);await f.locator('#return-game').click();
  }
  await enterRoute(p);const start=await state(p);
  const seq=['raid:start','raid:rush',cast,'combat:risk','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
  const first=await run(p,trace,seq);assert.equal(first.v1.cash,start.v1.cash+320);assert.equal(first.spirits[0].development,dev+(combo?2:3));await shot(p,name+'-first-reward');
  await run(p,trace,refill);await nav(p,'build');await p.locator('[data-build-raid-growth]').waitFor();await shot(p,name+'-growth');await enterRoute(p);
  const second=await run(p,trace,['raid:start','raid:silent',cast,'combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);
  assert.equal(second.v1.cash,start.v1.cash+360);assert.deepEqual(second.spirits.map(g=>g.id),start.spirits.map(g=>g.id));assert.equal(second.spirits[0].development,dev+(combo?4:6));assert.ok(second.spirits[0].revivalProgress>first.spirits[0].revivalProgress);assert.equal(second.lineage.pointsEarned,0);await shot(p,name+'-second-reward');await saveCase(name,ctx,trace,{fixture:true});
 }
 // Resource shortage and partial legal withdrawal are actual ordinary states.
 {
  const ctx=await context('mobile'),{p}=ctx,trace=[];await enterRoute(p);await run(p,trace,quiet);await run(p,trace,['raid:start','raid:silent','combat:avoid','combat:avoid']);assert.equal(await p.locator('[data-raid-action="raid:contain"]').count(),0);await shot(p,'shortage');await action(p,trace,'raid:leave');assert.equal((await state(p)).raid.result.reward,0);assert.equal(await p.locator('[data-raid-action="'+BUY+'"]').count(),0);await saveCase('shortage',ctx,trace);
 }
 {
  const ctx=await context('desktop'),{p}=ctx,trace=[];await enterRoute(p);const s=await run(p,trace,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']);assert.equal(s.raid.result.reward,40);assert.equal(s.raid.history[0].economy.subsidy,100);assert.equal(s.v1.cash,640);await action(p,trace,BUY);await action(p,trace,'v1:item:gold');await shot(p,'partial-refilled');await saveCase('partial',ctx,trace);
 }
 {
  const ctx=await context('mobile'),{p}=ctx,trace=[];await enterRoute(p);await run(p,trace,['raid:start','raid:rush']);await deathPending(p,trace);await shot(p,'real-death-window');const s=await action(p,trace,'reaction:item','normal');assert.equal(s.life,1);assert.equal(s.systems.death,'alive');assert.equal(s.systems.items.barrier,1);assert.equal(s.raid.history.at(-1).economy.subsidy,0);await shot(p,'reaction-escape');await saveCase('reaction',ctx,trace);
 }
 {
  const ctx=await context('desktop'),{p}=ctx,trace=[];await enterRoute(p);await run(p,trace,quiet);await run(p,trace,['raid:start','raid:rush']);await deathPending(p,trace);const d=await deathCommit(p,trace);assert.equal(d.lineage.unspent,0);assert.equal(d.lineage.deaths.at(-1).grade,'D');await shot(p,'ordinary-real-death-evaluation');await nextLife(p,trace,50);await shot(p,'ordinary-next-life');await saveCase('ordinary-death-reincarnation',ctx,trace);
 }
 {
  const ctx=await context('mobile',owned('death-with-owned',['watch','echo'])),{p}=ctx,trace=[];await enterRoute(p);await run(p,trace,quiet);await run(p,trace,['raid:start','raid:rush']);await deathPending(p,trace);const d=await deathCommit(p,trace);assert.ok(d.lineage.unspent>=1);await shot(p,'owned-real-death-evaluation');const old=await state(p);await click(p,'[data-potential-allocate="mentalBase"]');const n=await state(p);assert.equal(n.traits.mentalBase,60);assert.equal(n.lineage.unspent,old.lineage.unspent-1);trace.push({action:'精神潜质分配',before:projection(old),after:projection(n)});await nextLife(p,trace,60);await shot(p,'owned-next-life');await saveCase('owned-death-reincarnation',ctx,trace,{fixture:true});
 }
 {
  const ctx=await context('desktop',owned('critical',['watch'],0,false,[94])),{p}=ctx,trace=[];await enterRoute(p);await run(p,trace,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:ability:player-watch']);const s=await state(p);assert.ok(s.crisis);assert.equal(s.spirits[0].revivalProgress,100);assert.equal(s.raid.history[0].economy.subsidy,0);assert.ok(!available(s).includes(BUY));await shot(p,'critical-crisis');await saveCase('critical',ctx,trace,{fixture:true});
 }
 {
  const ctx=await context('mobile',owned('conflict',['blood','headless'],0,false,[25,30])),{p}=ctx,trace=[];await nav(p,'build');await shot(p,'high-burden-build');await enterRoute(p);await run(p,trace,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']);const s=await state(p);assert.equal(hostState(s).effectiveBurden,76);assert.equal(hostState(s).balanceState,'失衡');assert.ok(s.spirits[0].revivalProgress>25&&s.spirits[1].revivalProgress>30);await shot(p,'high-burden-partial');await saveCase('high-burden',ctx,trace,{fixture:true});
 }
 await writeFile(OUT+'/results.json',JSON.stringify({testType:'automated browser, not human playtest',cases},null,2));console.log(JSON.stringify(cases.map(x=>({kind:x.kind,actions:x.trace.length,finalCash:x.final.cash,life:x.final.life,death:x.final.death,dev:x.final.spirits.map(g=>g.development),durationMs:x.automatedDurationMs}))));
}finally{await browser.close();}
