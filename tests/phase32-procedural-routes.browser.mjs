import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const OUT=process.env.PHASE32_EVIDENCE||'phase32-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const cases=[];
const base='http://127.0.0.1:8765/tests/phase32-route-qa.html';
const read=p=>p.evaluate(()=>window.phase32QA.read());
const step=async(p,selector)=>{const r=await read(p);await p.locator(selector).filter({visible:true}).first().click();await p.waitForFunction(rev=>window.phase32QA.read().snapshot.revision>rev,r.snapshot.revision);return read(p);};
const nav=async(p,selector)=>{const before=(await read(p)).raw;await p.locator(selector).first().click();assert.equal((await read(p)).raw,before);};
async function choose(p,id){
 const before=await read(p);await p.locator('.p32-node[data-proc-node="'+id+'"]').click();assert.equal((await read(p)).raw,before.raw);
 return step(p,'[data-proc-confirm]:not([disabled])');
}
async function shot(p,name){
 await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
 const metrics=await p.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,boxes:[...document.querySelectorAll('.p32-node,[data-proc-confirm]:not([disabled]),.qa32-nav button')].filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height]})}));
 assert.ok(metrics.scroll<=metrics.width+2,JSON.stringify(metrics));assert.ok(metrics.boxes.every(x=>x[0]>=48&&x[1]>=48),JSON.stringify(metrics));
 await p.screenshot({path:OUT+'/'+name+'.png',fullPage:true});return metrics;
}
async function context(tag,viewport,seed,fixture='ordinary',optional=true){
 const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+'?seed='+seed+'&case='+fixture+'&optional='+(optional?'1':'0'));await p.waitForFunction(()=>!!window.phase32QA);
 assert.equal(await p.evaluate(()=>localStorage.getItem('supernatural-era.prototype.v2')),null);
 assert.equal((await read(p)).snapshot.state.raid,undefined);return {c,p,errors,tag,viewport};
}
async function seal(p){await step(p,'[data-raid-action="combat:avoid"]');await step(p,'[data-raid-action="combat:avoid"]');await step(p,'[data-raid-action="raid:contain"]');}
try{
 for(const [tag,viewport,seed,lane,fixture,optional] of [
  ['desktop',{width:1440,height:900},4,'a','ordinary',true],
  ['wide',{width:1920,height:1080},1,'b','ordinary',false],
  ['mobile',{width:390,height:844},4,'b','ordinary',true],
  ['compact',{width:320,height:720},0,'a','film',true]
 ]){
  const {c,p,errors}=await context(tag,viewport,seed,fixture,optional);const initial=await read(p);assert.equal(initial.catalog.canStart,true);
  const start=await step(p,'[data-raid-action="raid:route:start"]'),graph=start.snapshot.state.raid.route.graph;
  assert.ok(graph.nodes.length>=9&&graph.nodes.length<=11);assert.equal(start.catalog.nodes.length,graph.nodes.length);
  assert.ok(start.catalog.nodes.every(n=>n.provenance?.claims.identity));
  await p.locator('[data-route-source]').filter({hasText:'原创'}).waitFor();
  const metrics=await shot(p,tag+'-route-start');
  await p.locator('.p32-node[data-proc-node="'+lane+'3"]').click();assert.ok(await p.locator('[data-proc-confirm]').isDisabled());assert.equal((await read(p)).raw,start.raw);
  await p.locator('.p32-node[data-proc-node="'+lane+'1"]').click();
  // Save failure on the actual UI confirmation, then retry; byte stable.
  await p.evaluate(()=>window.phase32QA.failNext());await p.locator('[data-proc-confirm]:not([disabled])').click();await p.waitForFunction(()=>/FAILED|INVALID/.test(document.querySelector('.qa32-banner').innerText));
  assert.equal((await read(p)).raw,start.raw);
  const entered=await choose(p,lane+'1');assert.equal(entered.snapshot.state.combat.eventId,lane==='a'?'echo':'shadow');assert.equal(entered.catalog.nodes.find(n=>n.id===(lane==='a'?'b':'a')+'3').state,'disabled');
  assert.equal(await p.evaluate(async old=>(await window.phase32QA.dispatch('raid:route:choose:a1',old)).reason,start.snapshot.token),'STALE');
  await nav(p,'[data-shell-target="shell:build"]');await nav(p,'[data-tab="背包与装备"]');await nav(p,'[data-tab="地图"]');await nav(p,'[data-shell-target="shell:resume"]');
  const beforeReload=await read(p);await p.reload();await p.waitForFunction(()=>!!window.phase32QA);assert.equal((await read(p)).raw,beforeReload.raw);
  await nav(p,'[data-shell-target="shell:resume"]');await seal(p);
  const afterSeal=await read(p);assert.equal(afterSeal.snapshot.state.bags,1);await shot(p,tag+'-after-seal');
  const extra=fixture==='film'&&graph.nodes.some(n=>n.id===lane+'extra');
  await choose(p,extra?lane+'extra':lane+'2');if(extra)assert.equal((await read(p)).snapshot.state.systems.items.barrier,2);
  const second=await choose(p,lane+'3');assert.equal(second.snapshot.state.combat.eventId,lane==='a'?'shadow':'echo');await seal(p);
  const done=await choose(p,'finish');assert.equal(done.snapshot.state.raid.route.ending,'complete');assert.equal(done.snapshot.state.raid.route.visited.length,5);assert.equal(done.snapshot.state.v1.cash,500);assert.equal(done.snapshot.state.bags,0);assert.deepEqual(done.snapshot.state.raid.route.graph,graph);await shot(p,tag+'-complete');
  assert.deepEqual(errors,[]);cases.push({tag,viewport,seed,optional,graph,visited:done.snapshot.state.raid.route.visited,actualSeals:done.snapshot.state.raid.audit.seals,metrics,rawReloadStable:true,cash:done.snapshot.state.v1.cash,bags:done.snapshot.state.bags,ending:'complete',storageFailure:true,stale:true});await c.close();
 }
 const norm=g=>JSON.stringify({nodes:g.nodes,edges:g.edges});assert.equal(norm(cases[0].graph),norm(cases[2].graph));assert.notEqual(norm(cases[0].graph),norm(cases[1].graph));
 for(const tag of ['empty','critical','death']){
  const {c,p,errors}=await context(tag,{width:390,height:844},101,tag);await step(p,'[data-raid-action="raid:route:start"]');await choose(p,'a1');
  if(tag==='empty'){await step(p,'[data-raid-action="combat:avoid"]');await step(p,'[data-raid-action="combat:avoid"]');assert.equal(await p.locator('[data-raid-action="raid:contain"]').count(),0);await step(p,'[data-raid-action="raid:leave"]');assert.equal((await read(p)).snapshot.state.raid.route.ending,'withdraw');}
  if(tag==='critical'){await step(p,'[data-raid-action="combat:ability:player-watch"]');assert.equal((await read(p)).snapshot.state.raid.route.ending,'crisis');assert.ok((await read(p)).snapshot.state.crisis);}
  if(tag==='death'){for(let i=0;i<6&&(await read(p)).snapshot.state.systems.death==='alive';i++)await step(p,'[data-raid-action="combat:risk"]');assert.equal((await read(p)).snapshot.state.systems.death,'pending');}
  const before=await read(p);await p.reload();await p.waitForFunction(()=>!!window.phase32QA);assert.equal((await read(p)).raw,before.raw);assert.equal(before.snapshot.state.v1.cash,500);await p.screenshot({path:OUT+'/'+tag+'-terminal.png',fullPage:true});assert.deepEqual(errors,[]);cases.push({tag,ending:before.snapshot.state.raid.route.ending,rawReloadStable:true,crisis:before.snapshot.state.crisis,death:before.snapshot.state.systems.death});await c.close();
 }
 await writeFile(OUT+'/results.json',JSON.stringify({classification:'isolated actual engine and UI, not production player entry',cases},null,2));
 console.log(JSON.stringify(cases.map(({tag,ending,seed,graph})=>({tag,ending,seed,nodes:graph?.nodes.length}))));
}finally{await browser.close();}
