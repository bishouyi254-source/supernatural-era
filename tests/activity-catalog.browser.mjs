import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,act,available,validate} from '../src/engine.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE14_EVIDENCE||'phase14-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})}),results=[];
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY);
const state=async p=>JSON.parse(await raw(p));
const same=async(p,b)=>assert.equal(await raw(p),b,'read-only browse changed core save');
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:20000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const raid=(p,a)=>click(p,'[data-raid-action="'+a+'"]');
const catalogRow=(p,id)=>p.locator('[data-catalog-row="'+id+'"]');
async function lobby(p){await nav(p,'lobby');await p.locator('[data-activity-catalog]').waitFor();}
async function map(p,id,name,expectEnabled,open=false){
 const before=await raw(p);await click(p,'[data-tab="地图"]');const f=p.frameLocator('#world-map-overlay iframe');await f.locator('[name="query"]').waitFor();
 await f.locator('[name="query"]').fill(name);await f.locator('[data-dungeon="'+id+'"]').click();
 const a=f.locator('[data-action="enter"]');assert.equal(await a.isEnabled(),expectEnabled,id);
 const frame=p.frames().find(fr=>fr.url().includes('world-map.html'));
 const projected=await frame.evaluate(async id=>{const {liveRecords}=await import('/src/world-map/live-adapter.js');const read=JSON.parse(worldMapBridge.store.readJSON());const r=liveRecords(read.state,{version:read.version,revision:read.revision}).find(x=>x.id===id);return {status:r.catalogStatus,version:r.version,revision:r.revision,target:r.target,canOpen:r.canOpen};},id);
 const stamp=await p.locator('#app').evaluate(e=>({version:e.dataset.storeVersion,revision:e.dataset.gameRevision}));assert.equal(String(projected.version),stamp.version);assert.equal(String(projected.revision),stamp.revision);
 if(open)await a.click();else await f.locator('[data-action="back"]').first().click();
 await p.locator('#world-map-overlay').waitFor({state:'hidden'});await same(p,before);return projected;
}
try{
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const ctx=await browser.newContext({viewport}),p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#create').waitFor();await p.locator('#create [name=name]').fill('隔离目录 '+tag);await click(p,'#create button');await p.locator('.topbar').waitFor();
  const initial=await raw(p);await lobby(p);assert.equal(await catalogRow(p,'raid').getAttribute('data-catalog-status'),'available');await p.screenshot({path:OUT+'/'+tag+'-lobby-catalog.png'});
  await click(p,'[data-shell-target="activity:raid"]');await p.locator('[data-raid-action="raid:start"]').waitFor();await same(p,initial);
  await lobby(p);const m=await map(p,'raid','运输封锁',true,true);assert.equal(m.target,'灵异挑战');assert.equal(m.status,'available');await p.locator('[data-raid-action="raid:start"]').waitFor();await same(p,initial);
  await raid(p,'raid:start');await lobby(p);assert.equal(await catalogRow(p,'raid').getAttribute('data-catalog-status'),'active');assert.equal(await catalogRow(p,'door').locator('button').count(),0);
  await map(p,'door','C-017',false);const during=await raw(p);await map(p,'raid','运输封锁',true,true);await p.locator('[data-raid-action="raid:silent"]').waitFor();await same(p,during);
  await raid(p,'raid:silent');await raid(p,'combat:avoid');await raid(p,'combat:avoid');await raid(p,'raid:contain');await raid(p,'raid:recover');await raid(p,'combat:avoid');await raid(p,'combat:avoid');await raid(p,'raid:contain');await raid(p,'raid:finish');
  const done=await state(p);assert.equal(done.raid.result.reward,80);assert.equal(done.v1.cash-JSON.parse(initial).v1.cash,80+200);
  await lobby(p);assert.equal(await catalogRow(p,'raid').getAttribute('data-catalog-status'),'available');
  await click(p,'[data-shell-target="activity:door"]');await p.locator('[data-action="door:enter"]').first().waitFor();await click(p,'[data-action="door:enter"]');
  assert.equal((await state(p)).doorCase.active,true);await lobby(p);assert.equal(await catalogRow(p,'door').getAttribute('data-catalog-status'),'active');assert.equal(await catalogRow(p,'raid').locator('button').count(),0);
  await map(p,'raid','运输封锁',false);await map(p,'door','C-017',true,true);await p.locator('#app[data-view="公寓现场"]').waitFor();await p.screenshot({path:OUT+'/'+tag+'-legacy-resumed.png'});
  await click(p,'[data-action="door:leave"]');assert.equal((await state(p)).doorCase.active,false);assert.ok((await state(p)).doorCase.records.length);
  // Isolate an actual legacy archive from the door path; use the same role
  // creation rules and test actual chapter entry via the catalog in the UI.
  const legacy=newGame('隔离旧章节','普通职员',102,'phase14-old-'+tag,{heightCm:182,weightKg:70,age:22});assert.ok(validate(legacy));
  await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#app').waitFor();await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,legacy]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();
  await lobby(p);await click(p,'[data-shell-target="activity:chapter-legacy"]');await p.locator('[data-action="chapter:inside"]').first().waitFor();await click(p,'[data-action="chapter:inside"]');await click(p,'[data-action="chapter:advance"]');await click(p,'[data-action="chapter:withdraw"]');assert.equal((await state(p)).chapter.stage,4);
  const withdrawn=await state(p);assert.equal(withdrawn.settlement.records.at(-1).resultCode,'escaped');assert.equal(withdrawn.settlement.records.at(-1).missionCompleted,false);
  await p.locator('#live-settlement-root').waitFor();await click(p,'#live-settlement-root [data-action="return"]');await p.locator('#world-map-overlay:visible').waitFor();
  const ack=await state(p);assert.deepEqual(ack.settlement.records,withdrawn.settlement.records);assert.equal(ack.settlement.latestId,null);
  await p.frameLocator('#world-map-overlay iframe').locator('[data-action="back"]').first().click();await p.locator('#world-map-overlay').waitFor({state:'hidden'});
  await lobby(p);await click(p,'[data-shell-target="activity:chapter-legacy"]');await p.locator('#app[data-view="剧情"]').waitFor();
  await click(p,'[data-action="chapter:finish"]');assert.equal((await state(p)).chapter.completed,true);assert.deepEqual(errors,[]);
  results.push({tag,viewport,lobbyAndMapSameEntry:true,fullRaid:true,reward:80,blockedAlternateEntry:true,activeResume:true,doorWithdrawal:true,legacyChapterArchive:true,originalSettlementReturned:true,exactSaveBytes:true,sharedVersion:true});await ctx.close();
 }
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
