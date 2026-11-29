import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {newGame,validate,available} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {activeIds} from '../src/v1.js';
const BASE='http://127.0.0.1:8765/',KEY='supernatural-era.prototype.v2',OUT=process.env.PHASE23_EVIDENCE||'phase23-artifacts';
await mkdir(OUT,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE}:{})});
const raw=p=>p.evaluate(k=>localStorage.getItem(k),KEY),state=async p=>{const s=JSON.parse(await raw(p));assert.ok(validate(s));return s;};
async function click(p,sel){await p.locator(sel).filter({visible:true}).first().click({timeout:30000});await p.evaluate(()=>navigator.locks?.request('supernatural-era.prototype.v2:writer',()=>{}));}
const nav=(p,id)=>click(p,'.game-shell-nav [data-shell-target="shell:'+id+'"]');
const raid=async(p,a)=>{const b=await raw(p);await click(p,'[data-raid-action="'+a+'"]');if(a==='raid:rush'||a==='combat:risk'||/^combat:(ability|focus|cover|combo)/.test(a)){assert.equal(await raw(p),b);await click(p,'[data-raid-confirm]');}};
async function shot(p,tag){await p.evaluate(()=>document.fonts.ready);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await p.screenshot({path:OUT+'/'+tag+'.png',fullPage:true});}
const fixture=(tag,ids,dev,combo=false)=>{const s=newGame('隔离构筑 '+tag,'普通职员',101,'phase23-browser-'+tag,{heightCm:182,weightKg:70,age:22});s.spirits=ids.map((x,i)=>({...makeSpirit(x),development:dev,revivalProgress:20+i*2}));if(ids.length===2)s.relations.push(relationship(...s.spirits));if(combo)s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id});assert.ok(validate(s));return s;};
const results=[];
try{
 for(const [viewportTag,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
  for(const [tag,ids,dev,combo,a] of [['ordinary',[],0,false,'combat:item'],['single',['watch'],0,false,'combat:ability:player-watch'],['multi',['watch','shadow'],50,false,'combat:focus:player-watch'],['combo',['watch','echo'],25,true,'combat:combo']]){
   const c=await browser.newContext({viewport}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(BASE);await p.locator('#create').waitFor();assert.equal(await raw(p),null);
   if(ids.length){const s=fixture(viewportTag+'-'+tag,ids,dev,combo);await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[KEY,s]);await p.reload({waitUntil:'domcontentloaded'});await p.locator('.topbar').waitFor();await nav(p,'build');await p.locator('#spirit-detail').waitFor();assert.match(await p.locator('#spirit-detail').innerText(),/精神开发上限/);await shot(p,viewportTag+'-'+tag+'-build');}
   else{await p.locator('#create [name=name]').fill('隔离普通人 '+viewportTag);await click(p,'#create button');}
   await nav(p,'route');await raid(p,'raid:start');await raid(p,'raid:rush');
   const start=await state(p),before=await raw(p);assert.ok(available(start).includes(a));await shot(p,viewportTag+'-'+tag+'-before');
   if(combo){await p.locator('[data-phase15-skill-filter]').selectOption('player-echo');assert.ok(await p.locator('[data-raid-action="combat:combo"]').isVisible());assert.equal(await raw(p),before);}
   if(ids.length){await click(p,'[data-raid-action="'+a+'"]');assert.equal(await raw(p),before);await shot(p,viewportTag+'-'+tag+'-preview');await click(p,'[data-raid-cancel]');assert.equal(await raw(p),before);}
   await raid(p,a);const cast=await state(p);assert.equal(cast.combat.turn,1);assert.equal(cast.raid.audit.risk,null);await p.locator('[data-raid-actual] summary').click();await shot(p,viewportTag+'-'+tag+'-actual');
   if(ids.length){assert.match(await p.locator('[data-raid-actual]').innerText(),/实际开发/);assert.ok(Object.keys(cast.raid.mastery).length===(combo?2:1));if(combo)assert.match(await p.locator('[data-skill-owner="resonance"]').innerText(),/冷却中 · 2/);}
   await nav(p,'build');const through=await raw(p);assert.equal(through,JSON.stringify(cast));await nav(p,'resume');assert.equal(await raw(p),through);
   await raid(p,'combat:risk');let s=await state(p);assert.equal(s.raid.audit.risk.outcome,tag==='single'?'partial':'blocked');await shot(p,viewportTag+'-'+tag+'-window');
   const rb=await raw(p);await p.reload({waitUntil:'domcontentloaded'});await p.locator('[data-raid-risk]').waitFor();assert.equal(await raw(p),rb);
   for(const action of ['combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'])await raid(p,action);
   s=await state(p);assert.equal(s.raid.result.reward,120);assert.equal(s.raid.history[0].growth.after.energy,s.energy);assert.deepEqual(s.raid.history[0].growth.after.spirits.map(g=>g.development),s.spirits.map(g=>g.development));assert.deepEqual(errors,[]);await shot(p,viewportTag+'-'+tag+'-settlement');
   if(ids.length){const doneBytes=await raw(p);await nav(p,'build');await p.locator('[data-build-raid-growth]').waitFor();assert.equal(await raw(p),doneBytes);assert.match(await p.locator('[data-build-raid-growth]').innerText(),/实际调用 1 次/);assert.ok(await p.locator('[data-build-raid-growth]').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.closest('#mosaic').getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom&&a.width<=b.width;}));await shot(p,viewportTag+'-'+tag+'-growth');}
   results.push({viewportTag,viewport,tag,fixture:ids.length>0,cast:cast.actionReceipt,final:{life:s.life,energy:s.energy,cash:s.v1.cash,reward:s.raid.result.reward,history:s.raid.history,spirits:s.spirits.map(g=>({id:g.id,dev:g.development,revival:g.revivalProgress})),active:activeIds(s)},errors});await c.close();
  }
 }
 await writeFile(OUT+'/results.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(r=>({viewport:r.viewportTag,tag:r.tag,reward:r.final.reward,life:r.final.life,spirits:r.final.spirits}))));
}finally{await browser.close();}
