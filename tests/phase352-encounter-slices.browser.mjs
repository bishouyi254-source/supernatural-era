import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,available,act,validate} from '../src/engine.js';

const origin='http://127.0.0.1:8765';
const key='supernatural-era.prototype.v2';
const output=process.env.PHASE352_EVIDENCE||'phase352-artifacts';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const scenarios=[];
const raw=page=>page.evaluate(k=>localStorage.getItem(k),key);
const state=async page=>JSON.parse(await raw(page));
const click=(page,selector)=>page.locator(selector).filter({visible:true}).first().click({timeout:20000});
const saveAction=async(page,action,root='')=>{
 const before=(await state(page)).revision;
 await click(page,root+' [data-action="'+action+'"]');
 await page.waitForFunction(([k,r])=>JSON.parse(localStorage.getItem(k))?.revision>r,[key,before]);
};
function schoolFixture(tag){
 let s=newGame('隔离音频','普通职员',4,'phase352-school-'+tag);
 const step=a=>{assert.ok(available(s).includes(a));s=act(s,a);assert.ok(validate(s));};
 ['school:start','school:move:stairs','school:search'].forEach(step);
 while(s.school.window<1)step('school:wait');
 return s;
}
async function boot(page,s){
 await page.goto(origin);
 await page.locator('#app').waitFor();
 await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,s]);
 await page.reload();
 await page.locator('.topbar').waitFor();
}
async function shot(page,name){
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await page.screenshot({path:output+'/'+name+'.png',fullPage:false});
}

try {
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const ctx=await browser.newContext({viewport});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await boot(page,newGame('隔离门案','普通职员',4,'phase352-door-'+tag));
  await click(page,'.game-shell-nav [data-shell-target="shell:lobby"]');
  await click(page,'[data-shell-target="activity:door"]');
  let before=await raw(page);
  await click(page,'[data-tab="门界追踪"]');
  assert.equal(await raw(page),before);
  const door='[data-chapter-slice="door"]';
  await saveAction(page,'door:enter',door);
  await saveAction(page,'door:move:open',door);
  await saveAction(page,'door:remove',door);
  assert.ok((await state(page)).doorCase.removedDoors);
  assert.equal(await page.locator(door+' [data-action="door:seal"]').count(),0);
  await shot(page,tag+'-door');
  before=await raw(page);
  await click(page,door+' [data-tab="公寓现场"]');
  await click(page,'[data-tab="门界追踪"]');
  assert.equal(await raw(page),before);
  await page.reload();
  assert.equal(await raw(page),before);
  await saveAction(page,'door:leave');
  assert.equal((await state(page)).doorCase.records.at(-1).result,'ESCAPED');
  assert.equal((await state(page)).doorCase.rewarded,false);
  await boot(page,schoolFixture(tag));
  before=await raw(page);
  await click(page,'[data-tab="音频撤避"]');
  assert.equal(await raw(page),before);
  const school='[data-chapter-slice="school"]';
  await saveAction(page,'school:stop-audio',school);
  await saveAction(page,'school:cover',school);
  await saveAction(page,'school:avoid',school);
  assert.ok((await state(page)).school.earsCovered);
  assert.equal(await page.locator(school+' [data-action="school:engage-audio"]').count(),0);
  await shot(page,tag+'-school');
  before=await raw(page);
  await click(page,school+' [data-tab="七中现场"]');
  assert.equal(await raw(page),before);
  await ctx.close();
  const route=await browser.newContext({viewport});
  const v=await route.newPage();v.on('pageerror',e=>errors.push(e.message));
  await v.goto(origin+'/tests/phase32-route-qa.html?version=3&seed=4');
  await v.waitForFunction(()=>!!window.phase32QA);
  const read=()=>v.evaluate(()=>window.phase32QA.read());
  async function routeAction(selector){
   const revision=(await read()).snapshot.revision;
   await click(v,selector);
   await v.waitForFunction(rev=>window.phase32QA.read().snapshot.revision>rev,revision);
  }
  await routeAction('[data-raid-action="raid:route:start"]');
  assert.equal((await read()).snapshot.state.raid.route.graph.version,3);
  await click(v,'[data-proc-node="b1"]');
  await routeAction('[data-proc-confirm="raid:route:choose:b1"]');
  assert.equal((await read()).snapshot.state.combat.position,'exposed');
  await routeAction('[data-raid-action="combat:item"]');
  await routeAction('[data-raid-action="combat:risk"]');
  const observed=(await read()).snapshot.state;
  assert.equal(observed.raid.route.exposure.outcome,'blocked');
  assert.equal(observed.raid.cargo,0);
  await shot(v,tag+'-H1');
  const old=(await read()).raw;
  await v.reload();
  await v.waitForFunction(()=>!!window.phase32QA);
  assert.equal((await read()).raw,old);
  assert.equal(await raw(v),null);
  assert.deepEqual(errors,[]);
  scenarios.push({tag,viewport,chapterNavigationStable:true,H1Blocked:true,H1Cargo:0});
  await route.close();
 }
 await writeFile(output+'/results.json',JSON.stringify(scenarios,null,2));
 console.log(JSON.stringify(scenarios));
}finally{await browser.close();}
