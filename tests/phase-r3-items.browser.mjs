import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {goldAuthority,redAuthority,goldInvestigation,officerActions} from './phase-r3-fixtures.mjs';

const origin='http://127.0.0.1:8765', base=resolve(process.env.PHASE_R3_BASELINE||'phase-r3-base');
const output=process.env.PHASE_R3_EVIDENCE||'phase-r3-artifacts';
const launch=process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{};
const browser=await chromium.launch({headless:true,...launch});
await mkdir(output,{recursive:true});
const report={};
async function bytes(page,kind){
 return page.evaluate(async kind=>{
  const key='supernatural-era.prototype.v2.phase-r3.'+kind;
  const {createResourceStorage}=await import('/src/resource-r2-storage.js');
  const storage=createResourceStorage();await storage.sync(key);
  return storage.getItem(key);
 },kind);
}
const button=(p,a)=>p.locator('[data-action="'+a+'"]');
async function press(p,a){await button(p,a).click();await p.locator('[role=status]').filter({hasText:'权威事务已提交。'}).waitFor();}
async function seed(p,kind,profile='normal'){
 await p.goto(origin+'/tests/phase-r3-items.html?case='+kind+'&profile='+profile);
 await p.locator('[data-seed]').click();
 await p.locator('[role=status]').filter({hasText:'权威事务已提交。'}).waitFor();
}
async function grant(p,path){
 let role='player';
 for(const a of path){
  const next=officerActions.has(a)?'officer':'player';
  if(next!==role)await p.locator('[data-role='+next+']').click();
  await press(p,a);role=next;
 }
}
async function shot(p,name){
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,name);
 const buttons=await p.locator('[data-action]').evaluateAll(items=>items.map(el=>el.getBoundingClientRect().height));
 assert.ok(buttons.every(x=>x>=48),name);
 assert.ok(!(await p.locator('main').textContent()).includes('undefined'),name);
 await p.screenshot({path:resolve(output,name+'.png'),fullPage:true});
}
async function redPrep(p) {
 for(const a of ['reg:start','reg:observe','reg:contact','reg:choose:OFFICIAL','reg:authorize'])await press(p,a);
 for(let i=0;i<20&&!await button(p,'reg:next').count();i++)await press(p,'reg:wait');
 for(const a of ['reg:next','reg:move:road','reg:move:shops'])await press(p,a);
 for(let i=0;i<30&&!await button(p,'r3:red:light').count();i++)await press(p,'reg:wait');
}
try{
 for(const [w,h,kind,profile] of [[1920,1080,'gold','normal'],[1440,900,'red6','multi'],[390,844,'gold','single'],[320,720,'red4','normal']]){
  const ctx=await browser.newContext({viewport:{width:w,height:h}});
  const p=await ctx.newPage();
  p.setDefaultTimeout(12000);
  await seed(p,kind,profile);
  if(kind==='gold'){
   await grant(p,goldAuthority(w===1920?0:10));
   for(const a of goldInvestigation)await press(p,a);
   await press(p,'r3:gold:place');await shot(p,w+'-gold-open');
   await press(p,'inv:wait');await press(p,'r3:gold:seal');
   await press(p,'r3:gold:custody');await press(p,'r3:gold:transfer');
  }else{
   await grant(p,redAuthority);await redPrep(p);await press(p,'r3:red:light');
   await shot(p,w+'-red-coverage');
   if(kind==='red6') {
    const other=await ctx.newPage();
    await other.goto(origin+'/tests/phase-r3-items.html?case='+kind);
    await button(other,'reg:discover').waitFor();
    await Promise.all([button(p,'reg:discover').click(),button(other,'reg:discover').click()]);
    await Promise.all([p.locator('[role=status]').filter({hasText:/权威事务已提交|记录已更新/}).waitFor(),
     other.locator('[role=status]').filter({hasText:/权威事务已提交|记录已更新/}).waitFor()]);
    const values=await Promise.all([p.locator('[role=status]').textContent(),other.locator('[role=status]').textContent()]);
    assert.equal(values.filter(t=>t.includes('记录已更新')).length,1);
    assert.equal(values.filter(t=>t.includes('权威事务已提交')).length,1);
    await other.close();await p.reload();await p.locator('[data-fuel="2"]').waitFor();
    await press(p,'r3:red:extinguish');
   }else{
    await press(p,'reg:discover');await p.locator('[data-item=spent]').waitFor();
   }
  }
  await shot(p,w+'-'+kind+'-result');
  const snapshot=await bytes(p,kind);
  await p.reload();await p.locator('[data-item]:not([data-item=none])').waitFor();
  assert.equal(await bytes(p,kind),snapshot);
  assert.equal(await p.evaluate(()=>localStorage.getItem('supernatural-era.prototype.v2')),null);
  const state=JSON.parse(snapshot);
  report[w]={item:state.resourcesR.r3, life:state.life, spirits:state.spirits.map(g=>g.id)};
  if(w===1920){
   await ctx.route('**/r3-baseline/**',async route=>{
    const relative=decodeURIComponent(new URL(route.request().url()).pathname.slice('/r3-baseline/'.length));
    const file=resolve(base,relative);
    assert.ok(file.startsWith(base+sep));
    await route.fulfill({body:await readFile(file),contentType:'text/javascript'});
   });
   assert.deepEqual(await p.evaluate(async raw=>{
    const before=await import('/r3-baseline/src/engine.js');
    return [before.validate(JSON.parse(raw)),before.validate(JSON.parse(raw),null)];
   },snapshot),[false,false]);
  }
  await ctx.close();
 }
 const readOnly=await browser.newContext();
 await readOnly.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 const p=await readOnly.newPage();
 await p.goto(origin+'/tests/phase-r3-items.html?case=red6');
 await p.getByText('当前记录只读。').waitFor();
 assert.equal(await p.locator('button[data-seed]').count(),0);
 assert.equal(await bytes(p,'red6'),null);
 await readOnly.close();
 await writeFile(resolve(output,'items-browser.json'),JSON.stringify(report,null,2));
 console.log('R.3 browser passed: four isolated viewports, refresh, old-client rejection, competing tabs and no-lock read-only');
}finally{await browser.close();}
