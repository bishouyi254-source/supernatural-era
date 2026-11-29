import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {validate} from '../src/engine.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE22_EVIDENCE||'phase22-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>{const s=JSON.parse(await raw(p));assert.ok(validate(s));return s;};
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:30000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const raid=async(p,a)=>{const b=await raw(p);await click(p,'[data-raid-action="'+a+'"]');if(a==='raid:rush'||a==='combat:risk'){assert.equal(await raw(p),b);await click(p,'[data-raid-confirm]');}};
async function shot(p,tag){await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await p.screenshot({path:OUT+'/'+tag+'.png',fullPage:true});}
const results=[];
try{
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.locator('#create').waitFor();assert.equal(await raw(p),null);
  await p.locator('#create [name=name]').fill('隔离抢运 '+tag);await click(p,'#create button');
  await click(p,'.p15-lobby-right [data-shell-target="activity:raid"]');await raid(p,'raid:start');await shot(p,tag+'-route-choice');
  await raid(p,'raid:rush');assert.match(await p.locator('[data-raid-risk]').innerText(),/待核验/);assert.equal((await state(p)).raid.cargo,0);await shot(p,tag+'-pending');
  let b=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-raid-risk]').waitFor();assert.equal(await raw(p),b);
  await raid(p,'raid:leave');assert.equal((await state(p)).raid.result.reward,0);
  await click(p,'.game-shell-nav [data-shell-target="shell:route"]');await raid(p,'raid:start');await raid(p,'raid:rush');
  // Prior uncontained zones correctly advance the source gauge by 40, so the first protected action resolves the real window.
  await raid(p,'combat:item');let s=await state(p);assert.equal(s.raid.audit.risk.outcome,'blocked');assert.equal(s.life,100);assert.equal(s.raid.cargo,1);
  assert.match(await p.locator('[data-raid-risk]').innerText(),/已核验/);await shot(p,tag+'-verified');
  b=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-raid-risk]').waitFor();assert.equal(await raw(p),b);
  await raid(p,'combat:avoid');await raid(p,'raid:contain');assert.equal((await state(p)).raid.audit.seals.length,1);await shot(p,tag+'-branch');
  for(const a of ['raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'])await raid(p,a);
  s=await state(p);assert.equal(s.raid.result.reward,120);assert.equal(s.v1.cash,620+200);assert.equal(s.raid.audit.seals.length,2);assert.equal(s.raid.history.length,2);await shot(p,tag+'-result');
  assert.deepEqual(errors,[]);results.push({tag,viewport,earlyReward:0,fullReward:120,cash:s.v1.cash,body:s.life,proof:s.raid.audit,errors});await c.close();
 }
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
