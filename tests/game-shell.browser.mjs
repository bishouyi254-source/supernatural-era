import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,validate,act,available} from '../src/engine.js';
import {newCombat} from '../src/combat.js';
import {events} from '../src/content.js';
const BASE='http://127.0.0.1:8765/';
const KEY='supernatural-era.prototype.v2';
const out=process.env.PHASE11_EVIDENCE||'phase11-artifacts';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const result=[];
const state=(id)=>newGame('隔离导航测试','普通职员',101,id,{heightCm:182,weightKg:70,age:22});
async function click(page,selector){await page.locator(selector).filter({visible:true}).first().click({timeout:15000});await page.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
async function shell(page,target){await click(page,'.game-shell-nav [data-shell-target="shell:'+target+'"]');}
async function pageIs(page,expected){await page.locator('#app[data-shell-page="'+expected+'"]').waitFor({timeout:15000});}
async function raw(page){return page.evaluate(k=>localStorage.getItem(k),KEY)}
async function snapshot(page){return JSON.parse(await raw(page));}
async function same(page,before){assert.equal(await raw(page),before,'Navigation must preserve exact core save bytes');}
async function seed(page,s){assert.ok(validate(s));await page.goto(BASE);await page.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,s]);await page.reload({waitUntil:'domcontentloaded'});}
try{
 for(const [name,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const context=await browser.newContext({viewport});const page=await context.newPage();const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error('browser pageerror:',e.message);});page.on('dialog',d=>d.accept());
  await page.goto(BASE);await page.locator('#create').waitFor();
  await page.locator('#create [name="name"]').fill('隔离导航测试');await page.locator('#create button[type="submit"],#create button').first().click();
  await page.locator('.topbar').waitFor();const initial=await raw(page);
  await shell(page,'lobby');await pageIs(page,'lobby');await same(page,initial);await page.screenshot({path:out+'/'+name+'-lobby.png'});
  await shell(page,'route');await pageIs(page,'route');await same(page,initial);
  await click(page,'[data-raid-action="raid:start"]');await pageIs(page,'route');const active=await raw(page);assert.equal((await snapshot(page)).raid.status,'active');
  await shell(page,'build');await pageIs(page,'build');await same(page,active);await page.screenshot({path:out+'/'+name+'-build.png'});
  await shell(page,'settlement');await pageIs(page,'settlement');await same(page,active);
  await shell(page,'resume');await pageIs(page,'route');await same(page,active);
  await click(page,'[data-raid-action="raid:silent"]');await pageIs(page,'battle');const battle=await raw(page);assert.equal((await snapshot(page)).combat.turn,0);
  await shell(page,'lobby');await pageIs(page,'lobby');await same(page,battle);
  await shell(page,'build');await pageIs(page,'build');await same(page,battle);
  await shell(page,'battle');await pageIs(page,'battle');await same(page,battle);await page.screenshot({path:out+'/'+name+'-battle.png'});
  await click(page,'[data-raid-action="combat:avoid"]');await click(page,'[data-raid-action="combat:avoid"]');
  await click(page,'[data-raid-action="raid:contain"]');await pageIs(page,'route');const contained=await raw(page);
  await shell(page,'lobby');await shell(page,'resume');await pageIs(page,'route');await same(page,contained);
  await page.screenshot({path:out+'/'+name+'-route.png'});
  await click(page,'[data-raid-action="raid:leave"]');const end=await snapshot(page);assert.equal(end.raid.status,'done');assert.equal(end.raid.result.reward,40);assert.equal(end.spirits.length,0);assert.ok(validate(end));
  // Map overlay open and close must not advance or clear the current state.
  const done=await raw(page);
  await click(page,'[data-tab="地图"]');await page.locator('#world-map-overlay:visible').waitFor();
  const frame=page.frameLocator('#world-map-overlay iframe');
  await frame.locator('#map-demo').waitFor();
  await frame.locator('[data-action="back"]').first().click();await page.locator('#world-map-overlay').waitFor({state:'hidden'});await same(page,done);
  await click(page,'[data-tab="地图"]');await page.locator('#world-map-overlay:visible').waitFor();await frame.locator('[data-action="legacy"]').first().click();await page.locator('#world-map-overlay').waitFor({state:'hidden'});await same(page,done);
  await click(page,'#game-codex-launcher');await page.locator('#game-codex-overlay[data-open=true]').waitFor();await page.locator('#game-codex-overlay .cx-live-back').click();await page.locator('#game-codex-overlay[data-open=false]').waitFor({state:'attached'});await same(page,done);assert.deepEqual(errors,[],name+' page errors');result.push({name,raid:'pass',map:'pass',codexReturn:'pass',exactSaveBytes:'pass'});
  await context.close();
 }
 // Independent synthetic, validator-approved real combat state. This is not a player save.
 const context=await browser.newContext({viewport:{width:1440,height:900}});const page=await context.newPage();const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('browser pageerror:',e.message);});
 let s=state('phase11-settlement-isolated');s.scene='echo';s.phase='异常';s.combat=newCombat('echo',s);assert.ok(validate(s));
 await seed(page,s);await pageIs(page,'battle');assert.ok(await page.locator('#real-combat-root').count());
 // Execute actual combat UI; verify genuine settlement.
 assert.ok(available(s).includes('combat:retreat'));await click(page,'#real-combat-root [data-do="retreat"]');await click(page,'#real-combat-root [data-do="confirm-retreat"]');s=await snapshot(page);assert.ok(validate(s));assert.equal(s.settlement.records.length,1);
 await pageIs(page,'settlement');await page.locator('#live-settlement-root [data-action="return"]').waitFor();
 assert.equal(await page.locator('.game-shell-nav').count(),0);
 await page.screenshot({path:out+'/desktop-original-settlement.png'});
 await click(page,'#live-settlement-root [data-action="return"]');await page.locator('#world-map-overlay:visible').waitFor();
 const ack=await snapshot(page);assert.equal(ack.settlement.latestId,null);assert.deepEqual(ack.settlement.records,s.settlement.records);
 const {settlement:_,...beforeCore}=s,{settlement:__,...afterCore}=ack;assert.deepEqual(afterCore,beforeCore);
 await page.frameLocator('#world-map-overlay iframe').locator('[data-action="back"]').first().click();
 await page.locator('#world-map-overlay').waitFor({state:'hidden'});
 await shell(page,'settlement');await pageIs(page,'settlement');const beforeHistory=await raw(page);
 await click(page,'[data-settlement-history]');await page.locator('#live-settlement-root').waitFor();
 await click(page,'#live-settlement-root [data-action="return"]');await page.locator('#world-map-overlay:visible').waitFor();await same(page,beforeHistory);
 assert.deepEqual(errors,[]);result.push({name:'original settlement',mount:'pass',return:'pass',historyReadOnly:'pass'});await context.close();
 const context2=await browser.newContext({viewport:{width:390,height:844}});const p=await context2.newPage();
 const multi=state('phase11-ghost-fixture');
 for(const [id,value] of [['watch',34],['echo',22]]){
   const e=events[id];multi.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:value,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});
 }
 assert.ok(validate(multi));await seed(p,multi);const multiRaw=await raw(p);
 await shell(p,'build');await pageIs(p,'build');await same(p,multiRaw);
 await click(p,'[data-published-page="拼图背包"],[data-tab="拼图背包"]');await p.locator('#live-backpack-root').waitFor();await same(p,multiRaw);
 await click(p,'[data-published-page="厉鬼装配"]');await p.locator('.game-shell-nav').waitFor();await same(p,multiRaw);
 await click(p,'#game-resonance-launcher');await p.locator('iframe[title="同步共鸣 · 当前游戏数据"]:visible').waitFor();
 await p.frameLocator('iframe[title="同步共鸣 · 当前游戏数据"]').locator('#return-game').click();await p.locator('.game-shell-nav').waitFor();await same(p,multiRaw);
 await click(p,'#game-codex-launcher');await p.locator('#game-codex-overlay[data-open=true]').waitFor();
 await p.locator('#game-codex-overlay .cx-live-back').click();await p.locator('#game-codex-overlay[data-open=false]').waitFor({state:'attached'});await same(p,multiRaw);
 await shell(p,'lobby');await same(p,multiRaw);
 await shell(p,'settlement');await pageIs(p,'settlement');await same(p,multiRaw);
 await shell(p,'resume');await same(p,multiRaw);
 multi.spirits[0].revivalProgress=100;multi.crisis=true;assert.ok(validate(multi));await seed(p,multi);
 const crisisRaw=await raw(p);assert.equal((await snapshot(p)).crisis,true);assert.equal(await p.locator('.game-shell-nav').count(),0);
 await click(p,'[data-tab="地图"]');await p.locator('#world-map-overlay:visible').waitFor();
 await p.frameLocator('#world-map-overlay iframe').locator('[data-action="back"]').first().click();await p.locator('#world-map-overlay').waitFor({state:'hidden'});
 await same(p,crisisRaw);assert.equal((await snapshot(p)).spirits[0].revivalProgress,100);
 result.push({name:'two ghost and crisis fixture',exactSaveBytes:'pass',crisisNavigation:'pass',backpackReturn:'pass',resonanceReturn:'pass',codexReturn:'pass'});await context2.close();
 await writeFile(out+'/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();}
