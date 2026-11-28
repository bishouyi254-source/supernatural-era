import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {newGame,act,available,validate} from '../src/engine.js';
import {events} from '../src/content.js';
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
 await raid(p,'raid:finish');const end=await state(p);assert.equal(end.v1.cash,580);assert.equal(end.raid.result.reward,80);assert.equal(end.bags,0);await p.screenshot({path:OUT+'/first-raid-reward.png'});
 const done=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();assert.equal(await raw(p),done);
 await nav(p,'lobby');await click(p,'.p15-lobby-links [data-tab="背包与装备"]');
 // Actual game UI exposes the existing merchant and deployment controls.
 for(const a of ['v1:buy:gold','v1:item:gold','v1:buy:gold','v1:item:gold']){
   const b=p.locator('[data-action="'+a+'"]').first();
   if(!await b.isVisible()){const menu=p.locator('[data-tab="交易"]').filter({visible:true}).first();if(await menu.count())await menu.click();}
   await click(p,'[data-action="'+a+'"]');
 }
 const prepared=await state(p);assert.equal(prepared.bags,2);assert.equal(prepared.v1.cash,340);await p.screenshot({path:OUT+'/legal-resupply.png'});
 await nav(p,'route');await raid(p,'raid:start');await raid(p,'raid:silent');for(const a of round)await raid(p,a);await raid(p,'raid:finish');
 const second=await state(p);assert.equal(second.raid.serial,2);assert.equal(second.raid.history.length,2);assert.equal(second.v1.cash,420);assert.equal(second.raid.result.reward,80);assert.deepEqual(errors,[]);
 results.continuous={rewards:[80,80],cash:[500,580,340,420],paidSupplies:2,oldRecords:second.raid.history.length,combatReload:true,beforeSettlementReload:true,afterSettlementReload:true,mobileHero:src};await p.screenshot({path:OUT+'/second-raid-reward.png'});await c.close();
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
 // Strict review of the existing five-viewport source metrics; no change to 1.5 assertion.
 const priorMetrics=JSON.parse(await readFile((process.env.PHASE15_EVIDENCE||'phase15-artifacts')+'/results.json','utf8'));
 const dimensions=priorMetrics.map(r=>({tag:r.tag,viewport:r.viewport,minimum:Math.min(...Object.values(r.metrics).flatMap(m=>m.hitboxes.flatMap(b=>[b.width,b.height])))}));
 assert.equal(dimensions.length,5);assert.ok(dimensions.every(v=>v.minimum>=48),JSON.stringify(dimensions));results.fiveViewportsStrict=dimensions;
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
