import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {newGame,act,available,validate} from '../src/engine.js';
import {events} from '../src/content.js';
import {relationship} from '../src/progression.js';
import {activeIds} from '../src/v1.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE16_EVIDENCE||'phase16-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>JSON.parse(await raw(p));
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:30000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const raid=(p,a)=>click(p,'[data-raid-action="'+a+'"]'),nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const screen=(p,n)=>p.locator('#app[data-phase15-page="'+n+'"]').waitFor({timeout:30000});
const fresh=id=>newGame('隔离验收 '+id,'普通职员',101,'phase16-browser-'+id,{heightCm:182,weightKg:70,age:22});
const seed=async(p,s)=>{assert.ok(validate(s));await p.goto(BASE);await p.evaluate(([key,s])=>localStorage.setItem(key,JSON.stringify(s)),[KEY,s]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();};
const strict=async(p,sel)=>{const rows=await p.locator(sel).filter({visible:true}).evaluateAll(nodes=>nodes.map(b=>{const r=b.getBoundingClientRect();return {text:b.innerText?.slice(0,35)||b.getAttribute('aria-label'),width:r.width,height:r.height};}));assert.ok(rows.length);assert.ok(rows.every(r=>r.width>=48&&r.height>=48),JSON.stringify(rows.filter(r=>r.width<48||r.height<48)));return rows;};
const round=['combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain'];
const results={};
try{
 const c=await browser.newContext({viewport:{width:390,height:844}}),p=await c.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#create [name=name]').fill('隔离连续挑战');await click(p,'#create button');await screen(p,'lobby');
 const src=await p.locator('.p15-lobby-hero img').evaluate(async i=>{await i.decode();return i.currentSrc;});assert.ok(src.endsWith('hero-standing-mobile.webp'),src);
 await click(p,'.p15-lobby-right [data-shell-target="activity:raid"]');await raid(p,'raid:start');await raid(p,'raid:silent');await screen(p,'combat');
 const combatBefore=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await screen(p,'combat');assert.equal(await raw(p),combatBefore);
 for(const a of round)await raid(p,a);
 const waiting=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-raid-action="raid:finish"]').waitFor();assert.equal(await raw(p),waiting);
 await raid(p,'raid:finish');const end=await state(p);assert.equal(end.v1.cash,580+200);assert.equal(end.raid.result.reward,80);assert.equal(end.bags,0);await p.screenshot({path:OUT+'/first-raid-reward.png'});
 const done=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();assert.equal(await raw(p),done);
 await nav(p,'lobby');await click(p,'.p15-lobby-links [data-tab="背包与装备"]');
 // Actual game UI exposes the existing merchant and deployment controls.
 for(const a of ['v1:buy:gold','v1:item:gold','v1:buy:gold','v1:item:gold']){
   const b=p.locator('[data-action="'+a+'"]').first();
   if(!await b.isVisible()){const menu=p.locator('[data-tab="交易"]').filter({visible:true}).first();if(await menu.count())await menu.click();}
   await click(p,'[data-action="'+a+'"]');
 }
 const prepared=await state(p);assert.equal(prepared.bags,2);assert.equal(prepared.v1.cash,340+200);await p.screenshot({path:OUT+'/legal-resupply.png'});
 await nav(p,'route');await raid(p,'raid:start');await raid(p,'raid:silent');for(const a of round)await raid(p,a);await raid(p,'raid:finish');
 const second=await state(p);assert.equal(second.raid.serial,2);assert.equal(second.raid.history.length,2);assert.equal(second.v1.cash,420+400);assert.equal(second.raid.result.reward,80);assert.deepEqual(errors,[]);
 results.continuous={rewards:[80,80],subsidies:[200,200],cash:[500,end.v1.cash,prepared.v1.cash,second.v1.cash],paidSupplies:2,oldRecords:second.raid.history.length,combatReload:true,beforeSettlementReload:true,afterSettlementReload:true,mobileHero:src};await p.screenshot({path:OUT+'/second-raid-reward.png'});await c.close();
 // Separate valid multi-instance fixture. No acquisition or rule changes.
 const m=fresh('multi');for(const [id,revival] of [['watch',34],['echo',22]]){const e=events[id];m.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:revival,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}assert.ok(validate(m));
 const ctx=await browser.newContext({viewport:{width:390,height:844}}),q=await ctx.newPage();await seed(q,m);await nav(q,'route');await raid(q,'raid:start');await raid(q,'raid:silent');await screen(q,'combat');
 const targets=await strict(q,'.p15-skills button,.p15-ordinary button,.p15-skill-filter select');const prior=await raw(q);await raid(q,'combat:ability:player-watch');assert.equal(await raw(q),prior);
 const confirm=await strict(q,'.raid-preview button');await click(q,'[data-raid-confirm]');const cast=await state(q);assert.deepEqual(cast.spirits.map(g=>g.revivalProgress),[46,22]);assert.equal(cast.combat.cooldowns['player-watch'],1);await q.screenshot({path:OUT+'/multi-actual-cast.png',fullPage:true});
 results.strictMulti={targets,confirm,revival:[46,22]};await ctx.close();
 // Browser without Web Locks: no silent fallback write, no automatic upgrade.
 const ro=await browser.newContext({viewport:{width:390,height:844}});await ro.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));
 const a=await ro.newPage();const old=fresh('readonly');delete old.traits;delete old.lineage;assert.ok(validate(old));await seed(a,old);const original=JSON.stringify(old);assert.equal(await raw(a),original);
 const b=await ro.newPage();await b.goto(BASE);await b.locator('.topbar').waitFor();
 const probe=page=>page.evaluate(async()=>{const {gameStoreFor,browserWriteAvailable}=await import('/src/game-store.js');const store=gameStoreFor(localStorage),s=store.read();const r=store.dispatch('raid:start',s.token);return {mode:browserWriteAvailable(),reason:r.reason,committed:r.committed,owned:!!s.state};});
 const both=await Promise.all([probe(a),probe(b)]);assert.ok(both.every(x=>!x.mode&&!x.committed&&x.reason==='LOCK_UNAVAILABLE'&&x.owned));assert.equal(await raw(a),original);assert.equal(await raw(b),original);
 await nav(a,'route');await a.locator('[data-raid-action="raid:start"]').first().click();assert.equal(await raw(a),original);assert.ok(await a.locator('.p16-read-only').isVisible());await a.screenshot({path:OUT+'/web-locks-unavailable.png'});
 results.noWebLocks={both,bytesPreserved:true,noMigration:true,uiWriteBlocked:true};await ro.close();
 // Actual owned-instance configuration and relation confirmation, never an acquisition test.
 const gear=structuredClone(m);gear.relations.push(relationship(gear.spirits[0],gear.spirits[1]));assert.ok(validate(gear));
 const gearContext=await browser.newContext({viewport:{width:390,height:844}}),gp=await gearContext.newPage();await seed(gp,gear);await nav(gp,'build');
 await click(gp,'[data-select-spirit="player-echo"]');await click(gp,'[data-action="v1:active:remove:player-echo"]');const removed=await state(gp);assert.deepEqual(activeIds(removed),['player-watch']);assert.equal(removed.spirits.length,2);await gp.screenshot({path:OUT+'/assembly-unequipped.png',fullPage:true});
 await click(gp,'[data-action="v1:active:add:player-echo"]');const readded=await state(gp);assert.deepEqual(activeIds(readded),['player-watch','player-echo']);assert.ok(validate(readded));
 await click(gp,'#game-resonance-launcher');const gf=gp.frameLocator('iframe[title="同步共鸣 · 当前游戏数据"]');await gf.locator('[data-edge^="relation:"]').first().waitFor();await gf.locator('[data-edge^="relation:"]').first().press('Enter');
 const observe=gf.locator('[data-live-action^="evo:graph:observe:"]').first();await observe.waitFor();const observeBefore=await raw(gp);await observe.click();assert.equal(await raw(gp),observeBefore);await gf.locator('dialog [data-confirm]').click();await gp.evaluate(()=>navigator.locks.request('supernatural-era.prototype.v2:writer',()=>{}));const observed=await state(gp);assert.ok(validate(observed));assert.equal(observed.spirits.length,2);assert.equal(observed.revision,readded.revision+1);await gp.screenshot({path:OUT+'/resonance-actual-observe.png'});
 results.assemblyResonance={unequipped:activeIds(removed),reequipped:activeIds(readded),ownershipPreserved:true,previewByteStable:true,actualObserveCommitted:true};await gearContext.close();
 // Visual QA found narrow status overlap and a collapsed plan ribbon; guard both geometrically.
 results.narrowLayout=[];
 for(const [tag,viewport] of [['compact',{width:320,height:720}],['mobile',{width:390,height:844}],['tablet',{width:768,height:1024}]]){
  const nc=await browser.newContext({viewport}),np=await nc.newPage();await seed(np,fresh('narrow-'+tag));await screen(np,'lobby');await np.evaluate(()=>document.fonts.ready);
  const status=await np.locator('.p15-lobby-left .p15-status').boundingBox(),driving=await np.locator('.p15-driving').boundingBox();assert.ok(status&&driving&&status.y+status.height<=driving.y+1,JSON.stringify({tag,status,driving}));
  await np.locator('.p15-lobby-scene').evaluate(e=>e.scrollIntoView({block:'start'}));await np.screenshot({path:OUT+'/'+tag+'-narrow-lobby.png'});
  await nav(np,'build');await screen(np,'build');await np.evaluate(()=>document.fonts.ready);
  const plan=await np.locator('.plan-ribbon').boundingBox(),label=await np.locator('.ribbon-label').boundingBox(),strip=await np.locator('.plan-strip').boundingBox(),manage=await np.locator('.plan-manage').boundingBox();
  assert.ok(plan&&label&&strip&&manage&&label.y>=plan.y&&strip.y>=label.y+label.height-1&&strip.y>=manage.y+manage.height-1&&strip.y+strip.height<=plan.y+plan.height+1,JSON.stringify({tag,plan,label,strip,manage}));
  const bench=await np.locator('.workshop-workbench').boundingBox(),side=await np.locator('.workshop-sidebar').boundingBox();assert.ok(bench&&side&&side.y>=bench.y+bench.height-1&&side.width>=viewport.width-20,JSON.stringify({tag,bench,side}));
  assert.ok(await np.locator('.plan-card').count()>0);const width=await np.evaluate(()=>document.documentElement.scrollWidth);assert.ok(width<=viewport.width+2);
  await np.locator('.plan-ribbon').screenshot({path:OUT+'/'+tag+'-narrow-plan.png'});results.narrowLayout.push({tag,viewport,nonOverlap:true,planControls:true,bodyWidth:width,status,driving,plan,label,strip,manage,bench,side});await nc.close();
 }
 // Strict review of the existing five-viewport source metrics; no change to 1.5 assertion.
 const priorMetrics=JSON.parse(await readFile((process.env.PHASE15_EVIDENCE||'phase15-artifacts')+'/results.json','utf8'));
 const dimensions=priorMetrics.map(r=>({tag:r.tag,viewport:r.viewport,minimum:Math.min(...Object.values(r.metrics).flatMap(m=>m.hitboxes.flatMap(b=>[b.width,b.height])))}));
 assert.equal(dimensions.length,5);assert.ok(dimensions.every(v=>v.minimum>=48),JSON.stringify(dimensions));results.fiveViewportsStrict=dimensions;
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
