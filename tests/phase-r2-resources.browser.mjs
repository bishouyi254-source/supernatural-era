import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {newGame} from '../src/engine.js';

const origin='http://127.0.0.1:8765';
const output=process.env.PHASE_R2_EVIDENCE||'phase-r2-artifacts';
const baseline=resolve(process.env.PHASE_R2_BASELINE||'phase-r2-base');
const key='supernatural-era.prototype.v2';
const isolated=key+'.phase-r2.standard';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const results={};
const raw=(page,k=isolated)=>page.evaluate(async ({k,key})=>{
 if(k===key)return localStorage.getItem(k);
 const {createResourceStorage}=await import('/src/resource-r2-storage.js');
 const storage=createResourceStorage();
 await storage.sync(k);
 return storage.getItem(k);
},{k,key});
const go=(page,fixture='standard')=>page.goto(origin+'/tests/phase-r2-resource.html?case='+fixture);
const button=(page,action)=>page.locator('[data-r2-action="r2:'+action+'"]');
async function click(page, action){
 await button(page,action).click();
 await page.locator('[role=status]').filter({hasText:'实际凭证已保存'}).waitFor();
}
async function seed(page,fixture){
 await go(page,fixture);
 await page.locator('[data-seed]').click();
 await page.locator('[role=status]').filter({hasText:'独立档案已保存'}).waitFor();
}
async function source(page, fixture='standard') {
 await seed(page,fixture);
 await click(page,'open');
}
async function shot(page,name){
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);
 await page.screenshot({path:resolve(output,name),fullPage:true});
}

try {
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 const p=await context.newPage();
 await source(p);
 await click(p,'fiat:tool-100');
 await click(p,'allocation:request');
 await p.locator('[data-role=officer]').click();
 await click(p,'gold:authorize');
 await click(p,'allocation:approve');
 await click(p,'allocation:reserve');
 await click(p,'allocation:deliver');
 await p.locator('[data-role=player]').click();
 await click(p,'gold:redeem');
 await click(p,'gold:fabricate-10');
 await click(p,'gold:occupy');
 await click(p,'gold:transfer');
 await click(p,'gold:recover');
 await click(p,'allocation:consume');
 await click(p,'occultNotes:pay-b');
 assert.match(await p.locator('[data-r2-fiat]').textContent(),/4900\.00/);
 assert.match(await p.locator('[data-r2-gold]').textContent(),/持有金料 780 克.*已回收/);
 assert.match(await p.locator('[data-r2-allocation]').textContent(),/已消耗/);
 assert.match(await p.locator('[data-r2-notes]').textContent(),/隔离票据 1 张/);
 await shot(p,'isolated-ledgers-desktop.png');
 const committed=await raw(p);
 await p.reload();
 await p.locator('[data-r2-fiat]').waitFor();
 assert.equal(await raw(p),committed);
 assert.equal(await raw(p,key),null);
 results.isolated=JSON.parse(committed).resourcesR.receipts;

 // Load the actual inherited client on the same origin, where it can write
 // its own public key. The isolated save must stay byte-identical.
 await context.route('**/r2-baseline/**',async route=>{
  const relative=decodeURIComponent(new URL(route.request().url()).pathname.slice('/r2-baseline/'.length));
  const file=resolve(baseline,relative);
  assert.ok(file.startsWith(baseline+sep));
  await route.fulfill({contentType:'application/javascript; charset=utf-8',body:await readFile(file)});
 });
 const old=await context.newPage();
 await old.goto(origin+'/tests/phase-r2-resource.html?case=empty');
 const legacy=newGame('原档写入实验','普通职员',14,'baseline-r2-actual');
 await old.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[key,legacy]);
 const outcome=await old.evaluate(async ({key,isolated})=>{
  const oldEngine=await import('/r2-baseline/src/engine.js');
  const {createGameStore,withGameWriteLock}=await import('/r2-baseline/src/game-store.js');
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const protectedStorage=createResourceStorage();
  await protectedStorage.sync(isolated);
  const bytes=protectedStorage.getItem(isolated);
  const input=JSON.parse(bytes);
  const store=createGameStore(localStorage), initial=store.read();
  const importAttempt=await withGameWriteLock(()=>store.commit(input,{expectedToken:initial.token,replace:true}));
  const action=await withGameWriteLock(()=>store.dispatch('rest',initial.token));
  await protectedStorage.sync(isolated);
  return {accepted:oldEngine.validate(input),importReason:importAttempt.reason,oldAction:action.committed,
   protectedUnchanged:protectedStorage.getItem(isolated)===bytes && localStorage.getItem(isolated)===null,legacyWritten:localStorage.getItem(key)!==initial.token};
 },{key,isolated});
 assert.deepEqual(outcome,{accepted:false,importReason:'INVALID',oldAction:true,protectedUnchanged:true,legacyWritten:true});
 results.actualOldClient=outcome;

 await old.goto(origin+'/?view=supplies');
 await old.locator('[data-r2-closed]').waitFor();
 assert.match(await old.locator('[data-r2-legacy]').textContent(),/旧制现金 500/);
 const oldBytes=await raw(old,key);
 await old.reload();
 await old.locator('[data-r2-closed]').waitFor();
 assert.equal(await raw(old,key),oldBytes);
 assert.equal(await old.locator('[data-r2-action]').count(),0);
 await shot(old,'legacy-backpack-closed.png');

 const m=await context.newPage();
 await m.setViewportSize({width:390,height:844});
 await seed(m,'empty');
 assert.equal(await m.locator('[data-r2-action]').count(),0);
 await shot(m,'no-authorized-supply-mobile.png');
 await m.goto(origin+'/tests/phase-r2-resource.html?case=standard');
 await m.locator('[data-r2-gold]').waitFor();
 await shot(m,'isolated-ledgers-mobile.png');

 const one=await context.newPage(),two=await context.newPage();
 await one.goto(origin+'/tests/phase-r2-resource.html?case=standard');
 await two.goto(origin+'/tests/phase-r2-resource.html?case=standard');
 const token=await raw(one);
 const operations=await Promise.all([one,two].map(page=>page.evaluate(async token=>{
  const {createGameStore}=await import('/src/game-store.js');
  const {resourceFixtureContext}=await import('/src/resource-r2-policy.js');
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const store=createGameStore(createResourceStorage(),{context:resourceFixtureContext('standard')});
  await store.readResource();
  const result=await store.dispatchResource('r2:fiat:tool-500',token);
  return {commit:result.committed,reason:result.reason};
 },token)));
 assert.equal(operations.filter(x=>x.commit).length,1);
 assert.equal(operations.find(x=>!x.commit).reason,'STALE');
 results.concurrent=operations;

 // The browser still has Web Locks but the single durable write is denied.
 await source(one,'expanded');
 const failure=await one.evaluate(async()=>{
  const {createGameStore,SAVE_KEY}=await import('/src/game-store.js');
  const {resourceFixtureContext}=await import('/src/resource-r2-policy.js');
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const ctx=resourceFixtureContext('expanded'), store=createGameStore(createResourceStorage(),{context:ctx});
  const initial=(await store.readResource()).token;
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(){throw new DOMException('test quota','QuotaExceededError');};
  try{
   const failed=await store.dispatchResource('r2:fiat:tool-100',initial);
   return {reason:failed.reason,unchanged:(await store.readResource()).token===initial,
    balance:store.project().resources.books.fiat.balanceFen};
  }finally{IDBObjectStore.prototype.put=original;}
 });
 assert.deepEqual(failure,{reason:'STORAGE_FAILED',unchanged:true,balance:2000000});
 results.storageFailure=failure;

 const noLock=await context.newPage();
 await noLock.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 await go(noLock,'standard');
 await noLock.locator('[data-r2-good], [data-r2-gold]').first().waitFor();
 const safe=await noLock.evaluate(async()=>{
  const {createGameStore}=await import('/src/game-store.js');
  const {resourceFixtureContext}=await import('/src/resource-r2-policy.js');
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const store=createGameStore(createResourceStorage(),{context:resourceFixtureContext('standard','officer')});
  const bytes=(await store.readResource()).token;
  const result=await store.dispatchResource('r2:allocation:reserve',bytes);
  return {reason:result.reason,unchanged:(await store.readResource()).token===bytes};
 });
 assert.deepEqual(safe,{reason:'LOCK_UNAVAILABLE',unchanged:true});
 assert.equal(await noLock.locator('[data-r2-action]').count(),0);
 results.noLock=safe;

 await source(one,'refusedNotes');
 assert.equal(await button(one,'occultNotes:pay-a').count(),0);
 const rejected=await one.evaluate(async()=>{
  const {createGameStore}=await import('/src/game-store.js');
  const {resourceFixtureContext}=await import('/src/resource-r2-policy.js');
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const store=createGameStore(createResourceStorage(),{context:resourceFixtureContext('refusedNotes')});
  const bytes=(await store.readResource()).token;
  const result=await store.dispatchResource('r2:occultNotes:pay-a',bytes);
  return {reason:result.reason,unchanged:(await store.readResource()).token===bytes,notes:store.project().resources.books.occultNotes.notes.length};
 });
 assert.deepEqual(rejected,{reason:'NO_ACTION',unchanged:true,notes:3});
 results.refusal=rejected;
 await writeFile(resolve(output,'results.json'),JSON.stringify({scenarios:results,viewports:[{width:1440,height:900},{width:390,height:844}]},null,2));
 console.log('R.2 browser application, actual previous client, durable writes and screenshots passed');
}finally{await browser.close();}
