import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,available,act,validate} from '../src/engine.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE13_EVIDENCE||'phase13-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const results=[];
const fresh=id=>newGame('隔离生命周期','普通职员',102,'phase13-browser-'+id,{heightCm:182,weightKg:70,age:22});
function step(s,a){assert.ok(available(s).includes(a),a);s=act(s,a);assert.ok(validate(s));return s;}
function city(s){s=step(s,'school:outside');for(let i=0;i<150&&!s.school.canonResolved;i++)s=step(s,'rest');assert.ok(s.school.canonResolved);return ['dc:start','dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk'].reduce(step,s);}
async function click(p,selector){await p.locator(selector).filter({visible:true}).first().click({timeout:20000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY);
const state=async p=>JSON.parse(await raw(p));
const same=async(p,b)=>assert.equal(await raw(p),b,'navigation modified core bytes');
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const phase=(p,x)=>p.locator('#app[data-adventure-phase="'+x+'"]').waitFor({timeout:20000});
const activity=(p,x)=>p.locator('#app[data-adventure-activity="'+x+'"]').waitFor({timeout:20000});
async function seed(p,s){await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#app').waitFor();await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,s]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();}
async function raid(p,a){await click(p,'[data-raid-action="'+a+'"]');}
try{
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const cx=await browser.newContext({viewport}),p=await cx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  const c=city(fresh(tag));await seed(p,c);await nav(p,'route');await p.locator('[data-raid-action="raid:start"]').waitFor();await p.screenshot({path:OUT+'/'+tag+'-archived-city-raid-entry.png'});
  await raid(p,'raid:start');await activity(p,'raid');await phase(p,'active');
  let b=await raw(p);await nav(p,'build');await same(p,b);await nav(p,'resume');await same(p,b);
  await raid(p,'raid:silent');await phase(p,'active');await raid(p,'combat:avoid');await raid(p,'combat:avoid');await raid(p,'raid:contain');await raid(p,'raid:recover');
  await raid(p,'combat:avoid');await raid(p,'combat:avoid');await raid(p,'raid:contain');await phase(p,'awaiting-settlement');
  b=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await phase(p,'awaiting-settlement');await same(p,b);await p.screenshot({path:OUT+'/'+tag+'-awaiting-settlement.png'});
  await raid(p,'raid:finish');await phase(p,'ended');const done=await state(p);assert.equal(done.raid.result.reward,80);assert.equal(done.v1.cash-c.v1.cash,80+200);assert.ok(done.school.started&&done.dachang.started);
  // A separate validator-approved snapshot reached by actual engine actions:
  // finished raid must not mask the next door case. No real player data.
  const door=step(done,'door:enter');await seed(p,door);await activity(p,'door');await phase(p,'active');assert.ok(await p.locator('.raid').count()===0);
  b=await raw(p);await nav(p,'build');await p.locator('#app[data-shell-page="build"]').waitFor();await same(p,b);await p.screenshot({path:OUT+'/'+tag+'-legacy-build.png'});
  await click(p,'[data-published-page="拼图背包"],[data-tab="拼图背包"]');await p.locator('#live-backpack-root').waitFor();await same(p,b);
  await click(p,'[data-published-page="厉鬼装配"]');await p.locator('.game-shell-nav').waitFor();await same(p,b);
  await nav(p,'resume');await p.locator('#app[data-view="公寓现场"]').waitFor();await same(p,b);
  await click(p,'[data-tab="地图"]');await p.locator('#world-map-overlay:visible').waitFor();await p.frameLocator('#world-map-overlay iframe').locator('[data-action="back"]').first().click();await p.locator('#world-map-overlay').waitFor({state:'hidden'});await same(p,b);
  await click(p,'#game-codex-launcher');await p.locator('#game-codex-overlay[data-open=true]').waitFor();await p.locator('#game-codex-overlay .cx-live-back').click();await p.locator('#game-codex-overlay[data-open=false]').waitFor({state:'attached'});await same(p,b);
  await nav(p,'settlement');await p.locator('#app[data-shell-page="settlement"]').waitFor();await same(p,b);await nav(p,'resume');await same(p,b);
  await p.reload({waitUntil:'domcontentloaded'});await p.locator('#app[data-view="公寓现场"]').waitFor();await same(p,b);
  await p.screenshot({path:OUT+'/'+tag+'-legacy-resume.png'});
  await click(p,'[data-action="door:leave"]');assert.equal((await state(p)).doorCase.active,false);
  assert.ok((await state(p)).doorCase.records.length);assert.deepEqual(errors,[],tag+' browser errors');
  results.push({tag,viewport,cityHistory:'pass',fullRaid:'pass',reward:80,legacyView:'pass',inspect:'pass',refresh:'pass',legalWithdrawal:'pass',exactSaveBytes:'pass'});await cx.close();
 }
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();}
