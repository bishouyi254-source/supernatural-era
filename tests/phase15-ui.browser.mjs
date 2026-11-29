import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,available,act,validate} from '../src/engine.js';
import {events} from '../src/content.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE15_EVIDENCE||'phase15-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})}),results=[];
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>JSON.parse(await raw(p));
const same=async(p,b)=>assert.equal(await raw(p),b);
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:20000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const raid=(p,a)=>click(p,'[data-raid-action="'+a+'"]');
async function page(p,expected){await p.locator('#app[data-phase15-page="'+expected+'"]').waitFor({timeout:20000});}
async function capture(p,tag,screen,rootSelector){
 const root=p.locator(rootSelector);await root.waitFor();await root.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 await p.evaluate(()=>document.fonts.ready);
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('img')].map(i=>i.decode().catch(()=>{}))));
 const m=await p.evaluate(sel=>{const elem=document.querySelector(sel),rect=elem.getBoundingClientRect(),bad=[...elem.querySelectorAll('img')].filter(i=>!i.complete||!i.naturalWidth).map(i=>i.getAttribute('src'));const buttons=[...elem.querySelectorAll('.p15-lobby-links button,.p15-lobby-right button,.p15-header button,.p15-route-actions button,.p15-node-select,.p15-ordinary button,.p15-action-detail .p15-button,.p15-build-tabs button,.workshop-actions button,.page-back,.mosaic-card[data-select-spirit]')].filter(b=>b.getClientRects().length);const hitboxes=buttons.map(b=>{const r=b.getBoundingClientRect();return {label:b.innerText.slice(0,22),width:r.width,height:r.height};});const h=performance.getEntriesByType('resource').filter(x=>x.name.includes('/assets/phase15/'));return {viewport:[innerWidth,innerHeight],documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,rootWidth:rect.width,rootHeight:rect.height,hitboxes,failedImages:bad,assetRequests:h.length,assetTransfer:h.reduce((n,x)=>n+x.transferSize,0),domInteractive:performance.getEntriesByType('navigation')[0]?.domInteractive,overflowElements:document.documentElement.scrollWidth>innerWidth+2?[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+8&&e.getClientRects().length).slice(0,12).map(e=>({tag:e.tagName,cls:String(e.className).slice(0,80),right:e.getBoundingClientRect().right})):[]};},rootSelector);
 assert.deepEqual(m.failedImages,[],tag+' '+screen);assert.ok(m.hitboxes.every(b=>b.width>=47.9&&b.height>=47.9),tag+' '+screen+' touch area '+JSON.stringify(m.hitboxes.filter(b=>b.width<47.9||b.height<47.9)));assert.ok(m.documentWidth<=m.viewport[0]+2,tag+' '+screen+' horizontal overflow '+JSON.stringify(m));assert.ok(m.rootWidth<=m.viewport[0]+2);
 await p.screenshot({path:OUT+'/'+tag+'-'+screen+'.png'});if(tag==='mobile'||tag==='desktop')await root.screenshot({path:OUT+'/'+tag+'-'+screen+'-full-surface.png'});return m;
}
function multi(id){const s=newGame('隔离双鬼 · '+id,'普通职员',101,'phase15-'+id,{heightCm:182,weightKg:70,age:22});for(const [id,revival] of [['watch',34],['echo',22]]){const e=events[id];s.spirits.push({id:'player-'+id,sourceId:id,name:e.spirit,burden:e.load,revivalProgress:revival,naturalRevivalRate:e.naturalRevivalRate,usageRevivalRate:e.usageRevivalRate,suppressionRemaining:0,suppressionReceived:0,activityLevel:'正常',development:0,stability:'稳定'});}assert.ok(validate(s));return s;}
async function seed(p,s){await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#app').waitFor();await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,s]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();}
try{
 for(const [tag,viewport] of [['desktop',{width:1920,height:1080}],['mobile',{width:390,height:844}],['desktop1440',{width:1440,height:900}],['tablet',{width:768,height:1024}],['compact',{width:320,height:720}]]){
  const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[],requestFailures=[];p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.url().includes('/assets/phase15/')&&r.status()>=400)requestFailures.push(r.url());});
  await p.goto(BASE,{waitUntil:'domcontentloaded'});await p.locator('#create').waitFor();await p.locator('#create [name=name]').fill('隔离UI '+tag);await click(p,'#create button');await page(p,'lobby');
  let b=await raw(p);const metrics={lobby:await capture(p,tag,'lobby','.p15-lobby-scene')};
  assert.equal(await p.locator('.p15-lobby-hero img').getAttribute('src'),'assets/phase15/shared/hero-standing-v1.png');await same(p,b);
  // Real stage selection, never act on navigation.
  await click(p,'.p15-lobby-right [data-shell-target="activity:raid"]');await page(p,'route');await same(p,b);assert.equal(await p.locator('.p15-route-node').count(),5);
  await click(p,'[data-route-node="4"]');await same(p,b);assert.equal(await p.locator('[data-route-node="4"]').getAttribute('aria-pressed'),'true');
  await raid(p,'raid:start');await page(p,'route');assert.equal((await state(p)).raid.node,0);metrics.route=await capture(p,tag,'route','.phase15-route');
  await raid(p,'raid:silent');await page(p,'combat');assert.equal((await state(p)).combat.turn,0);assert.equal(await p.locator('.battle-line').count(),0);metrics.combat=await capture(p,tag,'combat','.phase15-combat');
  await nav(p,'build');await page(p,'build');metrics.buildOrdinary=await capture(p,tag,'ordinary-build','.workshop-page');b=await raw(p);await nav(p,'resume');await page(p,'combat');await same(p,b);
  if(tag==='desktop'||tag==='mobile'){
   for(const a of ['combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'])await raid(p,a);
   const done=await state(p);assert.equal(done.raid.result.reward,80);assert.equal(done.v1.cash,580+200);assert.equal(done.raid.status,'done');
  }
  // Distinct validator-approved fixture; never a real player's save.
  const m=multi(tag);await seed(p,m);await nav(p,'build');await page(p,'build');await click(p,'[data-select-spirit="player-echo"]');assert.ok((await p.locator('#spirit-detail').innerText()).includes('22'));metrics.build=await capture(p,tag,'build','.workshop-page');
  const mRaw=await raw(p);await nav(p,'route');await page(p,'route');await same(p,mRaw);await raid(p,'raid:start');await raid(p,'raid:silent');await page(p,'combat');assert.equal(await p.locator('.battle-line').count(),0);assert.ok(await p.locator('[data-skill-owner]').count()>=2);metrics.multi=await capture(p,tag,'multi-combat','.phase15-combat');
  // Filter immutable; execute allowed actual ordinary action for real separate revival calculation.
  const prior=await raw(p);await p.locator('[data-phase15-skill-filter]').selectOption('available');await same(p,prior);
  await raid(p,'combat:ability:player-watch');await same(p,prior);assert.equal((await state(p)).combat.turn,0);
  await click(p,'[data-raid-confirm]');const cast=await state(p);assert.equal(cast.combat.turn,1);assert.deepEqual(cast.spirits.map(g=>g.revivalProgress),[46,22]);assert.equal(cast.combat.cooldowns['player-watch'],1);
  assert.ok(await p.locator('[data-skill-owner="player-watch"][data-skill-status="cooldown"]:disabled').count()>0);assert.equal(await p.locator('.battle-line').count(),0);
  if(tag==='desktop'||tag==='mobile')metrics.afterCast=await capture(p,tag,'multi-after-cast','.phase15-combat');
  await raid(p,'combat:avoid');assert.equal((await state(p)).combat.turn,2);
  if(tag==='desktop'||tag==='mobile'){
   // Independent valid fixture at a non-combat raid node; never alter a live battle's bound settlement session.
   const danger=act(multi(tag+'-danger'),'raid:start');danger.spirits[0].revivalProgress=100;danger.crisis=true;danger.life=0;danger.systems.death='pending';assert.ok(validate(danger));
   await seed(p,danger);const dangerBytes=await raw(p);assert.equal(await p.locator('[data-raid-action="raid:leave"]').count(),0);assert.equal((await state(p)).systems.death,'pending');assert.ok(available(danger).includes('death:commit'));
   await p.screenshot({path:OUT+'/'+tag+'-protected-death-reaction.png'});await same(p,dangerBytes);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requestFailures,[]);
  results.push({tag,viewport,metrics,realRaid:tag==='desktop'||tag==='mobile',noPrematureTrajectory:true,multiActualState:true,realCastRevival:[46,22],cooldown:true,assetFailures:0,layoutOverflow:0});await c.close();
 }
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(r=>({tag:r.tag,realRaid:r.realRaid,assetFailures:r.assetFailures,layoutOverflow:r.layoutOverflow}))));
}finally{await browser.close();}
