import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,validate,act,available} from '../src/engine.js';
import {events} from '../src/content.js';
const OUT=process.env.PHASE12_EVIDENCE||'phase12-artifacts',BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const result=[];
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:20000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
async function nav(p,id){await click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');}
async function raw(p){return p.evaluate(k=>localStorage.getItem(k),KEY)}
async function state(p){return JSON.parse(await raw(p))}
async function replay(p){await p.evaluate(()=>window.oldAction.call(window.oldButton,new MouseEvent('click')));}
async function keep(p,sel){await p.evaluate(sel=>{window.oldButton=document.querySelector(sel);window.oldAction=window.oldButton.onclick;},sel)}
async function same(p,b){assert.equal(await raw(p),b,'pure navigation / stale request changed core bytes');}
async function stamp(p){return p.locator('#app').evaluate(el=>({version:el.dataset.storeVersion,revision:el.dataset.gameRevision}));}
async function map(p,name,tag,expectOpen=true){
 const before=await raw(p),v=await stamp(p);
 await click(p,'[data-tab="地图"]');const f=p.frameLocator('#world-map-overlay iframe');
 await f.locator('[data-game-role]').filter({hasText:name}).waitFor({timeout:20000});
 const frame=p.frames().find(x=>x.url().includes('world-map.html'));
 await frame.waitForFunction(()=>!!window.worldMapBridge?.store);
 const actual=await frame.evaluate(async()=>{const {validate}=await import('/src/engine.js'),{liveRecords}=await import('/src/world-map/live-adapter.js');const s=JSON.parse(worldMapBridge.store.readJSON()),root=document.querySelector('#map-demo');return {name:s.state.name,valid:validate(s.state),watch:liveRecords(s.state).find(r=>r.id==='watch').canOpen,version:root.dataset.storeVersion,revision:root.dataset.gameRevision,bridgeVersion:String(s.version)};});
 assert.equal(actual.name,name);assert.equal(actual.valid,true);if(expectOpen)assert.equal(actual.watch,true);assert.equal(actual.version,v.version);assert.equal(actual.bridgeVersion,v.version);assert.equal(actual.revision,v.revision);
 await p.screenshot({path:OUT+'/'+tag+'-map.png'});
 await f.locator('[data-action="back"]').click();await p.locator('#world-map-overlay').waitFor({state:'hidden'});await same(p,before);
 return actual;
}
async function fixture(p,s){assert.ok(validate(s));await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,s]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();}
try{
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const cx=await browser.newContext({viewport});const p=await cx.newPage();const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#create').waitFor();await p.locator('#create [name=name]').fill('GameStore '+tag);await click(p,'#create button');await p.locator('.topbar').waitFor();
  const name='GameStore '+tag;const initial=await map(p,name,tag+'-fresh');
  await nav(p,'route');const start=await raw(p);
  // Simulate browser storage write failure only in this fresh context.
  await p.evaluate(k=>{window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,v){if(key===k)throw Error('isolated quota test');return window.originalSet.call(this,key,v);};},KEY);
  await click(p,'[data-raid-action="raid:start"]');await same(p,start);await p.evaluate(()=>{Storage.prototype.setItem=window.originalSet;});
  await keep(p,'[data-raid-action="raid:start"]');await click(p,'[data-raid-action="raid:start"]');const started=await raw(p);assert.equal((await state(p)).raid.status,'active');await replay(p);await same(p,started);
  await click(p,'[data-raid-action="raid:silent"]');await click(p,'[data-raid-action="combat:avoid"]');await click(p,'[data-raid-action="combat:avoid"]');await click(p,'[data-raid-action="raid:contain"]');
  const contained=await state(p);assert.equal(contained.bags,1);
  await map(p,name,tag+'-after-action',false);
  await nav(p,'build');const s0=await raw(p),version=await stamp(p);
  await click(p,'[data-published-page="拼图背包"],[data-tab="拼图背包"]');await p.locator('#live-backpack-root').waitFor();assert.equal(await p.locator('#live-backpack-root').getAttribute('data-store-version'),version.version);await same(p,s0);
  await click(p,'[data-published-page="厉鬼装配"]');await p.locator('.game-shell-nav').waitFor();await same(p,s0);
  await click(p,'#game-resonance-launcher');const rs=p.frameLocator('iframe[title="同步共鸣 · 当前游戏数据"]');
  const rf=p.frames().find(f=>f.url().includes('resonance/index.html'));await rf.waitForFunction(()=>!!window.resonanceBridge?.store);
  assert.equal(await rf.locator('html').getAttribute('data-store-version'),version.version);assert.equal(await rf.locator('html').getAttribute('data-game-revision'),version.revision);
  await rs.locator('#return-game').click();await same(p,s0);
  await click(p,'#game-codex-launcher');await p.locator('#game-codex-overlay[data-open=true]').waitFor();assert.equal(await p.locator('#game-codex-overlay').getAttribute('data-store-version'),version.version);await p.locator('#game-codex-overlay .cx-live-back').click();await same(p,s0);
  await nav(p,'resume');const p2=await cx.newPage();await p2.goto(BASE,{waitUntil:'domcontentloaded'});await p2.locator('[data-raid-action="raid:leave"]').waitFor();await keep(p2,'[data-raid-action="raid:leave"]');
  await keep(p,'[data-raid-action="raid:leave"]');assert.equal(await p.evaluate(()=>!!navigator.locks),true);
  await Promise.all([replay(p),replay(p2)]);const end=await state(p);assert.equal(end.raid.result.reward,40);assert.equal(end.v1.cash,540+100);const endRaw=await raw(p);await replay(p);await same(p,endRaw);
  await p2.waitForFunction(rev=>document.querySelector('#app')?.dataset.gameRevision===String(rev),end.revision);await replay(p2);await same(p2,endRaw);
  await p2.goto(BASE+'world-map.html',{waitUntil:'domcontentloaded'});await p2.locator('[data-game-role]').filter({hasText:name}).waitFor();await same(p2,endRaw);await p2.close();await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();await same(p,endRaw);assert.deepEqual(errors,[]);
  result.push({tag,initialMap:initial,resourceAfterAction:contained.bags,sameVersion:true,storageFailure:true,duplicateRejected:true,crossTabStaleRejected:true,simultaneousWriterLock:true,standaloneMap:true,rewardOnce:true,reload:true});await cx.close();
 }
 const cx=await browser.newContext({viewport:{width:390,height:844}}),p=await cx.newPage();
 const multi=newGame('隔离双鬼','普通职员',101,'phase12-multi',{heightCm:182,weightKg:70,age:22});
 for(const [id,v] of [['watch',34],['echo',22]]){const e=events[id];multi.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:v,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}
 await fixture(p,multi);await nav(p,'build');await click(p,'[data-select-spirit="player-watch"]');await click(p,'[data-action="practice:player-watch"]');let next=await state(p);assert.deepEqual(next.spirits.map(g=>g.revivalProgress),[46,22]);assert.equal(next.energy,2);
 const ver=await stamp(p),bytes=await raw(p);await click(p,'[data-published-page="拼图背包"],[data-tab="拼图背包"]');await p.locator('#live-backpack-root').waitFor();const pack=await p.evaluate(async()=>{const {readLive}=await import('/src/backpack/live-model.js');return readLive(localStorage).items.map(g=>({id:g.id,revival:g.revival,burden:g.burden}));});assert.deepEqual(pack.map(g=>g.revival),[46,22]);assert.equal(await p.locator('#live-backpack-root').getAttribute('data-store-version'),ver.version);await same(p,bytes);
 await click(p,'[data-published-page="厉鬼装配"]');await p.locator('.game-shell-nav').waitFor();await click(p,'#game-resonance-launcher');const frame=p.frames().find(f=>f.url().includes('resonance/index.html'));await frame.waitForFunction(()=>!!window.resonanceBridge?.store);const projection=await frame.evaluate(async()=>{const {projectResonance}=await import('/src/resonance-model.js');const s=JSON.parse(resonanceBridge.store.readJSON());return {version:s.version,ghosts:projectResonance(s.state).ghosts.map(g=>g.revival),host:projectResonance(s.state).host.effectiveBurden};});assert.deepEqual(projection.ghosts,[46,22]);assert.equal(projection.host,56);assert.equal(String(projection.version),ver.version);await p.screenshot({path:OUT+'/mobile-multi-resonance.png'});await p.frameLocator('iframe[title="同步共鸣 · 当前游戏数据"]').locator('#return-game').click();await same(p,bytes);
 next.spirits[0].revivalProgress=100;next.crisis=true;next.life=0;next.systems.death='pending';assert.ok(validate(next));await fixture(p,next);const danger=await raw(p);await map(p,'隔离双鬼','mobile-death-window',false);await same(p,danger);assert.equal((await state(p)).systems.death,'pending');assert.equal((await state(p)).crisis,true);
 result.push({tag:'multi-ghost and death-window',actualRevival:[46,22],hostBurden:56,sharedVersion:true,deathPendingPreserved:true,crisisPreserved:true});await cx.close();
 await writeFile(OUT+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
