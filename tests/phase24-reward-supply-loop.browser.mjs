import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,validate,available} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE24_EVIDENCE||'phase24-artifacts',BUY='raid:buy:gold';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>{const s=JSON.parse(await raw(p));assert.ok(validate(s));return s;};
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:30000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const confirmable=a=>a===BUY||a==='v1:item:gold'||a==='raid:rush'||a==='combat:risk'||a.startsWith('combat:ability:');
const raid=async(p,a)=>{const b=await raw(p);await click(p,'[data-raid-action="'+a+'"]');if(confirmable(a)){assert.equal(await raw(p),b);await click(p,'[data-raid-confirm]');}};
const quiet=['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const run=async(p,as)=>{for(const a of as)await raid(p,a);};
async function shot(p,tag){await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await p.screenshot({path:OUT+'/'+tag+'.png',fullPage:true});}
const failWrites=p=>p.evaluate(k=>{window.savedSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key===k)throw Error('isolated quota');return window.savedSet.call(this,key,value);};},KEY);
const restore=p=>p.evaluate(()=>{Storage.prototype.setItem=window.savedSet;});
const results=[];let noLockSeed;
try{
 for(const [tag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(BASE);await p.locator('#create').waitFor();assert.equal(await raw(p),null);await p.locator('#create [name=name]').fill('隔离经济 '+tag);await click(p,'#create button');await nav(p,'route');
  const ledger=[];
  for(let i=1;i<=3;i++){
   await run(p,quiet.slice(0,-1));
   if(i===1){const b=await raw(p);await failWrites(p);await raid(p,'raid:finish');assert.equal(await raw(p),b);await restore(p);}
   await raid(p,'raid:finish');let s=await state(p);assert.equal(s.v1.cash,780+(i-1)*40);assert.equal(s.raid.result.reward,80);assert.equal(s.raid.history.at(-1).economy.subsidy,200);assert.match(await p.locator('[data-raid-total]').innerText(),/280/);await shot(p,tag+'-round'+i+'-reward');
   ledger.push({round:i,cashAfter:s.v1.cash,base:s.raid.result.reward,subsidy:s.raid.history.at(-1).economy.subsidy,stock:s.v1.stock.gold,inventory:s.v1.items.gold,deployed:s.bags});
   if(i===3){assert.equal(await p.locator('[data-raid-action="'+BUY+'"]').count(),0);assert.match(await p.locator('[data-raid-supply]').innerText(),/三份委托/);break;}
   if(i===1){noLockSeed=s;const b=await raw(p);await click(p,'[data-raid-action="'+BUY+'"]');assert.equal(await raw(p),b);await shot(p,tag+'-purchase-confirm');await failWrites(p);await click(p,'[data-raid-confirm]');assert.equal(await raw(p),b);await restore(p);
    // Actual competing same-revision UI callbacks under the shared browser lock.
    const p2=await c.newPage();await p2.goto(BASE);await p2.locator('.topbar').waitFor();await nav(p2,'route');
    await click(p,'[data-raid-action="'+BUY+'"]');await click(p2,'[data-raid-action="'+BUY+'"]');assert.equal(await raw(p),b);
    for(const page of [p,p2])await page.evaluate(()=>{window.oldB=document.querySelector('[data-raid-confirm]');window.oldF=window.oldB.onclick;});
    await Promise.all([p,p2].map(page=>page.evaluate(()=>window.oldF.call(window.oldB,new MouseEvent('click')))));
    await p.evaluate(()=>navigator.locks.request('supernatural-era.prototype.v2:writer',()=>{}));s=await state(p);assert.equal(s.v1.cash,660);assert.equal(s.v1.items.gold,1);assert.equal(s.raid.history[0].economy.purchased.length,1);
    const committed=await raw(p);await p.evaluate(()=>window.oldF.call(window.oldB,new MouseEvent('click')));await p.evaluate(()=>navigator.locks.request('supernatural-era.prototype.v2:writer',()=>{}));assert.equal(await raw(p),committed);await p2.close();await p.reload({waitUntil:'domcontentloaded'});await nav(p,'route');
   }else await raid(p,BUY);
   await shot(p,tag+'-round'+i+'-inventory');
   await raid(p,'v1:item:gold');await raid(p,BUY);await raid(p,'v1:item:gold');s=await state(p);assert.equal(s.bags,2);assert.equal(s.v1.items.gold,0);assert.equal(s.v1.cash,540+(i-1)*40);assert.equal(s.v1.stock.gold,2);assert.equal(await p.locator('[data-raid-action="'+BUY+'"]').count(),0);await shot(p,tag+'-round'+i+'-deployed');
   ledger.at(-1).afterRefill={cash:s.v1.cash,stock:s.v1.stock.gold,inventory:s.v1.items.gold,deployed:s.bags};const bytes=await raw(p);await nav(p,'build');await nav(p,'route');assert.equal(await raw(p),bytes);
  }
  assert.deepEqual(errors,[]);results.push({tag,viewport,ledger,atomicFailure:true,sharedLock:true,errors});await c.close();
  // Owned validated isolated instance, never actual acquisition.
  const m=await browser.newContext({viewport}),q=await m.newPage(),fixture=newGame('隔离持鬼 '+tag,'普通职员',101,'phase24-multi-'+tag,{heightCm:182,weightKg:70,age:22});
  fixture.spirits=[{...makeSpirit('watch'),revivalProgress:20},{...makeSpirit('echo'),revivalProgress:22}];fixture.relations.push(relationship(...fixture.spirits));assert.ok(validate(fixture));
  await q.goto(BASE);await q.locator('#create').waitFor();assert.equal(await raw(q),null);await q.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[KEY,fixture]);await q.reload({waitUntil:'domcontentloaded'});await nav(q,'build');await nav(q,'route');
  await run(q,['raid:start','raid:rush','combat:ability:player-watch','combat:risk','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);let s=await state(q);assert.equal(s.v1.cash,820);assert.equal(s.raid.history[0].economy.subsidy,200);assert.equal(s.spirits[0].development,3);
  await shot(q,tag+'-owned-reward');await run(q,[BUY,'v1:item:gold',BUY,'v1:item:gold']);const first=await state(q);assert.equal(first.v1.cash,580);
  await nav(q,'build');await q.locator('[data-build-raid-growth]').waitFor();await shot(q,tag+'-owned-build');await nav(q,'route');await run(q,['raid:start','raid:silent','combat:ability:player-watch','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);s=await state(q);assert.equal(s.v1.cash,860);assert.deepEqual(s.spirits.map(g=>g.id),first.spirits.map(g=>g.id));assert.equal(s.spirits[0].development,6);assert.ok(s.spirits[0].revivalProgress>first.spirits[0].revivalProgress);await shot(q,tag+'-owned-second');
  results.push({tag:tag+'-owned',fixture:true,firstCash:first.v1.cash,secondCash:s.v1.cash,firstSpirits:first.spirits,secondSpirits:s.spirits});await m.close();
 }
 const ro=await browser.newContext();await ro.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined,configurable:true}));const p=await ro.newPage();await p.goto(BASE);await p.locator('#create').waitFor();await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify(s)),[KEY,noLockSeed]);await p.reload({waitUntil:'domcontentloaded'});const b=await raw(p);
 const probe=await p.evaluate(async()=>{const {gameStoreFor,browserWriteAvailable}=await import('/src/game-store.js');const store=gameStoreFor(localStorage);const r=store.dispatch('raid:buy:gold',store.read().token);return {mode:browserWriteAvailable(),reason:r.reason,committed:r.committed};});
 assert.deepEqual(probe,{mode:false,reason:'LOCK_UNAVAILABLE',committed:false});assert.equal(await raw(p),b);await shot(p,'no-web-locks');await ro.close();results.push({noWebLocks:probe,bytesPreserved:true});
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(x=>({tag:x.tag,ledger:x.ledger,secondCash:x.secondCash,noWebLocks:x.noWebLocks}))));
}finally{await browser.close();}
