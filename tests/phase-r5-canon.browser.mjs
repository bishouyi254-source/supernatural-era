import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {loanActions,officerActions} from './phase-r5-fixtures.mjs';
const origin='http://127.0.0.1:8765';
const out=resolve(process.env.PHASE_R5_EVIDENCE||'phase-r5-artifacts/browser');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const base=resolve(process.env.PHASE_R5_BASELINE||'phase-r5-base');
const report=[];
try{
 for(const [width,height,scenario,profile] of [[1920,1080,'red4','ordinary'],[1440,900,'red6','eye'],[390,844,'noStock','ordinary'],[320,720,'red6','ordinary']]){
  const ctx=await browser.newContext({viewport:{width,height}});
  const p=await ctx.newPage(),url=origin+'/tests/phase-r5-canon.html?case='+scenario+'&profile='+profile;
  p.setDefaultTimeout(15000);
  const key='supernatural-era.prototype.v2.phase-r5.regional.'+scenario;
  const bytes=()=>p.evaluate(async key=>{const m=await import('/src/resource-r2-storage.js');const db=m.createResourceStorage();await db.sync(key);return db.getItem(key);},key);
  const state=async()=>JSON.parse(await bytes());
  await p.goto(url);await p.locator('[data-seed]').waitFor();
  assert.equal(await bytes(),null);
  if(width===1920){
   const q=await ctx.newPage();await q.goto(url);await q.locator('[data-seed]').waitFor();
   await Promise.all([p,q].map(page=>page.locator('[data-seed]').click()));
   for(const page of [p,q])await page.getByRole('status').filter({hasText:/权威事务已提交|记录已更新/}).waitFor();
   const outcomes=await Promise.all([p,q].map(page=>page.getByRole('status').textContent()));
   assert.equal(outcomes.filter(t=>t.includes('权威事务已提交')).length,1);
   await q.close();await p.reload();
  }else await p.locator('[data-seed]').click();
  await p.locator('[data-character]').waitFor();
  const performed=[];
  const doAction=async(id)=>{
   const before=(await state()).revision;
   await p.locator('button[data-action="'+id+'"]').click();
   await p.locator('#rescue[data-revision="'+(before+1)+'"]').waitFor();
   await p.getByRole('status').filter({hasText:'权威事务已提交。'}).waitFor();
   assert.equal((await state()).revision,before+1,id);
   performed.push(id);
  };
  const ledger=scenario==='noStock'?loanActions.slice(0,3):loanActions;
  for(const a of ledger){
   await p.locator('[data-role='+ (officerActions.has(a)?'officer':'player')+']').click();
   await p.locator('#rescue[data-current-role='+ (officerActions.has(a)?'officer':'player')+']').waitFor();
   await doAction(a);
  }
  await p.locator('[data-role=player]').click();
  await p.locator('#rescue[data-current-role=player]').waitFor();
  const pre=(await state()).revision;
  for(const a of ['reg:start','reg:observe','reg:contact','reg:choose:OFFICIAL','reg:authorize'])await doAction(a);
  while((await state()).regional.world.chapter<165)await doAction('reg:wait');
  for(const a of ['reg:next','reg:move:road','reg:move:shops'])await doAction(a);
  while((await state()).regional.world.chapter<172)await doAction('reg:wait');
  if(scenario!=='noStock'){
   await doAction('r3:red:light');
   await doAction('reg:discover');
   assert.ok((await state()).resourcesR.r3.burns.at(-1).contact.applied);
  }else await doAction('reg:discover');
  const active=await bytes();
  await p.locator('[data-open=地图]').click();
  await p.getByRole('heading',{name:/现场地图/}).waitFor();
  await p.locator('[data-action="reg:route"]').waitFor();
  assert.equal(await bytes(),active);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.ok((await p.locator('[data-action="reg:route"]').boundingBox()).height>=48);
  await p.screenshot({path:resolve(out,'route-'+width+'.png'),fullPage:true});
  await p.reload();await p.locator('[data-character]').waitFor();assert.equal(await bytes(),active);
  if(width===1920){
   await ctx.route('**/r5-baseline/**',async route=>{
    const relative=decodeURIComponent(new URL(route.request().url()).pathname.slice('/r5-baseline/'.length));
    const file=resolve(base,relative);assert.ok(file.startsWith(base+sep));
    await route.fulfill({body:await readFile(file),contentType:'text/javascript'});
   });
   assert.equal(await p.evaluate(async bytes=>(await import('/r5-baseline/src/engine.js')).validate(JSON.parse(bytes)),active),false);
  }
  if(profile==='eye'){
   if((await state()).resourcesR.r3.stage==='lit')await doAction('r3:red:extinguish');
   await doAction('reg:cast:player-eye');
   assert.equal((await state()).energy,2);
  }
  if(await p.locator('[data-action="reg:verify-rule"]').count())await doAction('reg:verify-rule');
  await doAction('reg:route');
  if(scenario==='noStock'){
   for(const a of ['reg:map','reg:next','reg:next','reg:move:road','reg:move:hotpot','reg:candle:observe'])await doAction(a);
   while((await state()).regional.world.chapter<174)await doAction('reg:wait');
   for(const a of ['reg:next','reg:move:road','reg:move:shops','reg:route','reg:plan:shop:AVOIDANCE','reg:execute','reg:execute'])await doAction(a);
   assert.equal((await state()).regional.groups.find(g=>g.id==='shop').state,'SAVED');
  }
  await doAction('reg:withdraw');
  if(await p.locator('[data-action="r3:red:return"]').count())await doAction('r3:red:return');
  const finished=await state();
  assert.equal(finished.regional.outcome.knocking,'ACTIVE');
  assert.equal(finished.settlement.records.filter(r=>r.eventId==='regional').length,1);
  await p.locator('[data-open="结算历史"]').click();
  await p.locator('#settlement [data-role=title]').waitFor();
  await p.screenshot({path:resolve(out,'settlement-'+width+'.png'),fullPage:true});
  const finishedBytes=await bytes();
  await p.locator('#settlement [data-action=return]').click();
  await p.getByRole('heading',{name:/现场地图/}).waitFor();
  assert.equal(await bytes(),finishedBytes);
  assert.equal(await p.evaluate(()=>localStorage.getItem('supernatural-era.prototype.v2')),null);
  report.push({width,height,scenario,profile,actions:finished.revision-pre,outcome:finished.regional.outcome,revival:finished.spirits[0]?.revivalProgress??null,candle:finished.resourcesR?.r3?.stage??null,format:finished.version,performed});
  await ctx.close();
 }
 const noLock=await browser.newContext();
 await noLock.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const page=await noLock.newPage();await page.goto(origin+'/tests/phase-r5-canon.html');
 await page.getByText('当前只读。').waitFor();assert.equal(await page.locator('[data-seed]').count(),0);
 await noLock.close();
 await writeFile(resolve(out,'browser.json'),JSON.stringify(report,null,2));
}finally{await browser.close();}
