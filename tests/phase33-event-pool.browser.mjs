import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const OUT=process.env.PHASE33_EVIDENCE||'phase33-artifacts';await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const cases=[],base='http://127.0.0.1:8765/tests/phase32-route-qa.html';
const read=p=>p.evaluate(()=>window.phase32QA.read());
async function step(p,sel){const r=await read(p);await p.locator(sel).filter({visible:true}).first().click();await p.waitForFunction(rev=>window.phase32QA.read().snapshot.revision>rev,r.snapshot.revision);return read(p);}
const action=(p,a)=>step(p,'[data-raid-action="'+a+'"]');
async function choose(p,id){const r=await read(p);await p.locator('.p32-node[data-proc-node="'+id+'"]').click();assert.equal((await read(p)).raw,r.raw);return step(p,'[data-proc-confirm]:not([disabled])');}
async function nav(p,selector){const raw=(await read(p)).raw;await p.locator(selector).first().click();assert.equal((await read(p)).raw,raw);}
async function seal(p){for(const a of ['combat:avoid','combat:avoid','raid:contain'])await action(p,a);}
async function screenshot(p,tag,route=true){await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));const metrics=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,boxes:[...document.querySelectorAll('.p32-node,[data-proc-confirm]:not([disabled]),.qa32-nav button')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})}));assert.ok(metrics.scroll<=metrics.width+2);assert.ok(metrics.boxes.every(b=>Math.min(...b)>=48));await p.screenshot({path:OUT+'/'+tag+'.png',fullPage:true});return metrics;}
async function context(tag,viewport,seed,fixture='ordinary',optional=true){
 const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto(base+'?seed='+seed+'&case='+fixture+'&version=2&optional='+(optional?'1':'0'));await p.waitForFunction(()=>!!window.phase32QA);assert.equal(await p.evaluate(()=>localStorage.getItem('supernatural-era.prototype.v2')),null);assert.equal((await read(p)).snapshot.state.raid,undefined);return {c,p,errors};
}
const resource=s=>({life:s.life,energy:s.energy,bags:s.bags,barrier:s.systems.items.barrier,cash:s.v1.cash,spirits:s.spirits.map(x=>({id:x.id,revival:x.revivalProgress,dev:x.development}))});
try{
 for(const [tag,viewport,seed,lane,fixture,optional] of [
  ['desktop',{width:1440,height:900},4,'a','ordinary',true],
  ['wide',{width:1920,height:1080},1,'b','ordinary',false],
  ['mobile',{width:390,height:844},4,'b','multi',true],
  ['compact',{width:320,height:720},4,'a','single',true]
 ]){
  const {c,p,errors}=await context(tag,viewport,seed,fixture,optional);const initial=resource((await read(p)).snapshot.state);
  const start=await action(p,'raid:route:start'),g=start.snapshot.state.raid.route.graph;assert.equal(g.registryVersion,1);assert.equal(g.version,2);
  const metrics=await screenshot(p,tag+'-route');
  await p.locator('.p32-node[data-proc-node="'+lane+'3"]').click();assert.ok(await p.locator('[data-proc-confirm]').isDisabled());assert.equal((await read(p)).raw,start.raw);
  await p.locator('.p32-node[data-proc-node="'+lane+'1"]').click();await p.evaluate(()=>window.phase32QA.failNext());await p.locator('[data-proc-confirm]:not([disabled])').click();await p.waitForFunction(()=>/STORAGE_FAILED|INVALID/.test(document.querySelector('.qa32-banner').innerText));assert.equal((await read(p)).raw,start.raw);
  const entered=await choose(p,lane+'1');assert.equal(entered.snapshot.state.combat.eventId,lane==='a'?'echo':'shadow');assert.equal(entered.snapshot.state.combat.position,lane==='a'?'exposed':'safe');
  assert.equal(await p.evaluate(async token=>(await window.phase32QA.dispatch('raid:route:choose:a1',token)).reason,start.snapshot.token),'STALE');
  await nav(p,'[data-shell-target="shell:build"]');if(fixture==='multi'){const fs=await p.locator('.detail-copy>p,.condition-cell>span,.effect-panel p,.develop-row small').evaluateAll(es=>es.map(e=>parseFloat(getComputedStyle(e).fontSize)));assert.ok(fs.every(x=>x>=13));assert.equal(await p.locator('.skill-detail').evaluate(e=>getComputedStyle(e).position),'static');assert.ok(await p.locator('.condition-rail').evaluate(e=>e.scrollHeight<=e.clientHeight+2));await screenshot(p,'mobile-multi-build');}
  await nav(p,'[data-tab="背包与装备"]');await nav(p,'[data-tab="地图"]');await nav(p,'[data-shell-target="shell:resume"]');
  const raw=(await read(p)).raw;await p.reload();await p.waitForFunction(()=>!!window.phase32QA);assert.equal((await read(p)).raw,raw);await nav(p,'[data-shell-target="shell:resume"]');
  if(tag==='desktop'){await action(p,'combat:item');await action(p,'combat:risk');assert.equal((await read(p)).snapshot.state.raid.audit.risk.outcome,'blocked');assert.equal((await read(p)).snapshot.state.systems.items.barrier,1);await action(p,'combat:avoid');await action(p,'raid:contain');}
  else if(fixture==='single'){await action(p,'combat:ability:player-watch');await seal(p);}
  else await seal(p);
  const one=await read(p);assert.equal(one.snapshot.state.raid.contained,1);assert.equal(one.snapshot.state.raid.route.eventResults.length,2);
  await screenshot(p,tag+'-sealed');
  if(tag==='desktop'){await choose(p,'aextra');assert.equal((await read(p)).snapshot.state.systems.items.barrier,2);assert.ok(!(await read(p)).activity.legal.includes('raid:route:choose:a2'));assert.ok(await p.locator('[data-event-result]').count());await screenshot(p,'desktop-salvage');}
  else await choose(p,lane+'2');
  const second=await choose(p,lane+'3');assert.equal(second.snapshot.state.combat.eventId,lane==='a'?'shadow':'echo');
  if(fixture==='multi'){await action(p,'combat:ability:player-watch');await action(p,'combat:ability:player-echo');}
  await seal(p);const done=await choose(p,'finish'),s=done.snapshot.state;assert.equal(s.raid.route.ending,'complete');assert.equal(s.raid.route.eventResults.length,5);assert.deepEqual(s.raid.route.graph,g);assert.equal(s.v1.cash,500);assert.equal(s.bags,0);assert.equal(s.raid.result.reward,0);if(fixture!=='ordinary')assert.ok(s.spirits.every((v,i)=>v.revivalProgress>initial.spirits[i].revival));await screenshot(p,tag+'-complete');assert.deepEqual(errors,[]);
  cases.push({tag,viewport,seed,graph:g,visited:s.raid.route.visited,events:s.raid.route.eventResults,proof:s.raid.audit,initial,final:resource(s),ending:s.raid.route.ending,metrics,rawReloadStable:true,storageFailure:true,stale:true});await c.close();console.log('Completed '+tag);
 }
 for(const tag of ['empty','critical','death','conflict']){
  const {c,p,errors}=await context(tag,{width:390,height:844},4,tag);await action(p,'raid:route:start');await choose(p,tag==='empty'||tag==='conflict'?'b1':'a1');
  if(tag==='empty'){await action(p,'combat:avoid');await action(p,'combat:avoid');assert.equal(await p.locator('[data-raid-action="raid:contain"]').count(),0);await action(p,'raid:leave');}
  if(tag==='critical')await action(p,'combat:ability:player-watch');
  if(tag==='death')for(let i=0;i<6&&(await read(p)).snapshot.state.systems.death==='alive';i++)await action(p,'combat:risk');
  if(tag==='conflict'){await seal(p);await choose(p,'exit');}
  const before=await read(p),s=before.snapshot.state;assert.equal(s.raid.route.ending,tag==='critical'?'crisis':tag==='death'?'death':'withdraw');assert.equal(s.v1.cash,500);await p.reload();await p.waitForFunction(()=>!!window.phase32QA);assert.equal((await read(p)).raw,before.raw);
  await screenshot(p,tag+'-terminal');assert.deepEqual(errors,[]);cases.push({tag,ending:s.raid.route.ending,crisis:s.crisis,death:s.systems.death,final:resource(s),rawReloadStable:true});await c.close();console.log('Completed '+tag);
 }
 await writeFile(OUT+'/results.json',JSON.stringify({classification:'isolated actual engine and UI; not production entry',cases},null,2));
}finally{await browser.close();}
