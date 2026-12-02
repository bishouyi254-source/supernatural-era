import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {legacyRole} from './phase-r4-fixtures.mjs';
const origin='http://127.0.0.1:8765';
const output=process.env.PHASE_R4_EVIDENCE||'phase-r4-artifacts';
const base=resolve(process.env.PHASE_R4_BASELINE||'phase-r4-base');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const url=origin+'/tests/phase-r4-canon.html';
const raw=page=>page.evaluate(async ()=>{
 const {createResourceStorage}=await import('/src/resource-r2-storage.js');
 const storage=createResourceStorage(),key='supernatural-era.prototype.v2.phase-r4.canon-review';
 await storage.sync(key);return storage.getItem(key);
});
const report={};
try{
 for(const [width,height] of [[1920,1080],[1440,900],[390,844],[320,720]]){
  const ctx=await browser.newContext({viewport:{width,height}});
  const p=await ctx.newPage();p.setDefaultTimeout(15000);
  await p.goto(url);await p.locator('#seed').waitFor();
  if(width===1920){
   const q=await ctx.newPage();await q.goto(url);await q.locator('#seed').waitFor();
   await Promise.all([p.locator('#seed').click(),q.locator('#seed').click()]);
   const text=/隔离档已保存|其他页面已保存/;
   for(const page of [p,q])await page.locator('[role=status]').filter({hasText:text}).waitFor();
   const outcomes=await Promise.all([p,q].map(page=>page.locator('[role=status]').textContent()));
   assert.equal(outcomes.filter(a=>a.includes('隔离档已保存')).length,1);
   assert.equal(outcomes.filter(a=>a.includes('其他页面已保存')).length,1);
   await q.close();await p.reload();
   await ctx.route('**/r4-baseline/**',async route=>{
    const relative=decodeURIComponent(new URL(route.request().url()).pathname.slice('/r4-baseline/'.length));
    const file=resolve(base,relative);assert.ok(file.startsWith(base+sep));
    await route.fulfill({body:await readFile(file),contentType:'text/javascript'});
   });
   const accepted=await p.evaluate(async bytes=>{
    const old=await import('/r4-baseline/src/engine.js');
    return old.validate(JSON.parse(bytes));
   },await raw(p));
   assert.equal(accepted,false);
  }else await p.locator('#seed').click();
  await p.locator('#check').waitFor();
  const before=await raw(p);assert.ok(before);const state=JSON.parse(before);
  await p.locator('#check').click();
  await p.getByText('权威动作拒绝。').waitFor();
  await p.getByText('旧域可按原价购买符膜。',{exact:false}).waitFor();
  assert.equal(await p.locator('#owned li').count(),2);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.ok((await p.locator('#check').boundingBox()).height>=48);
  await p.screenshot({path:resolve(output,'canon-'+width+'.png'),fullPage:true});
  await p.reload();await p.locator('#check').waitFor();
  assert.equal(await raw(p),before);
  assert.equal(await p.evaluate(()=>localStorage.getItem('supernatural-era.prototype.v2')),null);
  report[width]={legacyCash:state.v1.cash,legacyFilm:state.systems.items.barrier,legacyContainers:state.bags,spirits:state.spirits.map(g=>g.id),futureLegal:0};
  const app=p;
  const key='supernatural-era.prototype.v2';
  const owner=legacyRole('phase-r4-legacy-labels-'+width);
  owner.spirits=['watch','eye'].map(makeSpirit);
  owner.relations=[relationship(...owner.spirits)];
  assert.ok(validate(owner));
  await app.goto(origin+'/');
  assert.equal(await app.evaluate(k=>localStorage.getItem(k),key),null);
  const ownerBytes=JSON.stringify(owner);
  await app.evaluate(([k,v])=>localStorage.setItem(k,v),[key,ownerBytes]);
  await app.reload();
  await app.locator('.game-shell-nav [data-shell-target="shell:build"]').filter({visible:true}).first().click();
  await app.locator('[data-published-page="拼图背包"],[data-tab="拼图背包"]').filter({visible:true}).first().click();
  const backpack=app.locator('#live-backpack-root');
  const label=async id=>backpack.locator('[data-select="player-'+id+'"] .card-copy small').textContent();
  assert.match(await label('watch'),/ · 原创$/);
  assert.match(await label('eye'),/ · 原著依据$/);
  assert.equal(await app.evaluate(k=>localStorage.getItem(k),key),ownerBytes);
  await app.screenshot({path:resolve(output,'backpack-source-'+width+'.png')});
  Object.assign(report[width],{originalLabel:'原创',canonBasisLabel:'原著依据'});
  await ctx.close();
 }
 const noLock=await browser.newContext();
 await noLock.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const p=await noLock.newPage();await p.goto(url);
 await p.getByText('当前仅供查看。').waitFor();
 assert.ok(!(await p.locator('#seed').isVisible()));
 assert.equal(await raw(p),null);
 await noLock.close();
 await writeFile(resolve(output,'canon-browser.json'),JSON.stringify(report,null,2));
 console.log('R.4 four viewports, old-client rejection, CAS, no-lock read-only and byte-stable reload passed');
}finally{await browser.close();}
