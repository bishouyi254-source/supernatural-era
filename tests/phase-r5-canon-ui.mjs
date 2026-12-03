import {browserWriteAvailable,createGameStore} from '../src/game-store.js';
import {createResourceStorage} from '../src/resource-r2-storage.js';
import {canonRescueContext} from '../src/resource-r2-policy.js';
import {createGameShell} from '../src/game-shell.js';
import {createAdventureController} from '../src/adventure-controller.js';
import {createActivityCatalog} from '../src/activity-catalog.js';
import {itemStatusView} from '../src/items-r3-view.js';
import {resourceStatusView} from '../src/resource-r2-view.js';
import {regionalLabel,regionalRisk,regionalRiskPrompt} from '../src/views-regional.js';
import {regionalZones,regionalEdges} from '../src/regional-model.js';
import {withdrawCheck} from '../src/regional.js';
import {mountSettlement} from '../src/settlement-ui/SettlementView.mjs';
import {fixture} from './phase-r5-fixtures.mjs';
import {CANON_RESCUE_APPROVAL} from '../src/canon-rescue.js';
import {sourceChapters} from '../src/canon-provenance.js';
const labels={'r2:open':'打开测试配给账本','r2:allocation:request':'申请借用红色鬼烛',
 'r2:allocation:approve':'测试审批','r2:allocation:reserve':'预留测试库存','r2:allocation:deliver':'交付授权借用品',
 'r3:start':'登记借用鬼烛','r3:red:light':'点燃红色鬼烛','r3:red:extinguish':'熄灭红色鬼烛','r3:red:return':'归还编号鬼烛',
 suppress:'提交原复苏压制','death:commit':'确认死亡','abandon:player-eye':'放弃已有鬼眼'};
const messages={STALE:'记录已更新，请重新确认。',STORAGE_FAILED:'保存失败，原记录保留。',LOCK_UNAVAILABLE:'写锁不可用，当前为只读。'};
const esc=text=>String(text??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
if(location.hostname==='127.0.0.1')await mount();
async function mount(){
 const params=new URLSearchParams(location.search),scenario=params.get('case')||'red6',profile=params.get('profile')||'ordinary';
 const root=document.querySelector('#rescue'), storage=createResourceStorage();
 let role='player', context,store,catalog,adventure,tab='区域救援',feedback='',busy=false;
 const shell=createGameShell({getState:()=>store.snapshot().state,enterTab:value=>{tab=value;render();},openOverlay:value=>{tab=value;render();}});
 async function load(next){
  role=next;context=canonRescueContext(scenario,role);store=createGameStore(storage,{context});
  await store.readResource();
  adventure=createAdventureController({store,context,navigate:shell.navigate});
  catalog=createActivityCatalog({store,context,navigate:shell.navigate});
 }
 function render(){
  const {state:s,token,error}=store.snapshot(),write=!error&&browserWriteAvailable();
  const projection=s&&store.project(), current=s&&catalog.read().find(a=>a.id==='regional');
  const x=s?.regional;
  const known=x?.groups.filter(g=>g.known)||[];
  const result=s?.settlement.records.findLast(row=>row.eventId==='regional');
  const allowed=write?projection?.legal||[]:[];
  const actions=allowed.map(a=>`<button data-action="${esc(a)}" ${regionalRisk(a)?'title="'+esc(regionalRiskPrompt(s,a))+'"':''}>${esc(labels[a]||regionalLabel(a,s))}</button>`).join('');
  root.dataset.currentRole=role;
  root.dataset.revision=s?.revision??'';
  root.innerHTML=`<h1>大昌市 · 区域救援</h1><p>隔离测试借用 · 原著情境的玩家并行救援</p>
  <nav aria-label="查看页面"><button data-open="区域救援">区域救援</button><button data-open="地图">地图</button><button data-open="技能工坊">构筑</button>
   <button data-open="背包与装备">背包</button>${result?'<button data-open="结算历史">救援结算</button>':''}</nav>
  <p role="status">${esc(feedback||(!write?'当前只读。':''))}</p>
  ${!s?write?'<button data-seed>建立独立测试档</button>':'':`
   <section><h2>${esc(current?.statusLabel)} · ${esc(tab==='map'?'现场地图':tab)}</h2><p data-character>身体 ${s.life} · 能量 ${s.energy} · 负荷 ${projection.host.totalBurden} · ${s.crisis?'复苏危机':s.systems.death==='pending'?'待死亡反应':s.systems.death==='committed'?'死亡已提交':'存活'}</p>
   <p>当前位置 ${esc(regionalZones[x.zone])} · 已确认 ${known.length} 处求助 · 已撤出 ${x.outcome?.saved??known.filter(g=>g.state==='SAVED').reduce((n,g)=>n+g.members,0)} 人</p>
   ${tab==='技能工坊'?projection.spirits.map(g=>`<p>${esc(g.name)} · 复苏 ${g.revival}% · 负荷 ${g.burden}</p>`).join(''):''}
   ${tab==='map'?regionalEdges[x.zone].map(zone=>`<p>${esc(regionalZones[zone])} · ${x.routes.some(r=>r.from===x.zone&&r.to===zone&&r.validity==='CURRENT')?'已现场核验':'民用连接，尚待核验'}</p>`).join(''):''}
   ${tab==='背包与装备'?resourceStatusView(s,context,{showLegacy:false,showItem:false}):''}
   ${itemStatusView(s,context)}
   <details><summary>原著依据与借用范围</summary><p>本次为已批准试验库存。原著人物的所有权保留。</p><ul>${sourceChapters.filter(chapter=>CANON_RESCUE_APPROVAL.sources.includes(chapter.id)).map(chapter=>'<li><a href="'+esc(chapter.url)+'" target="_blank" rel="noopener">《'+esc(chapter.title)+'》公开段落</a></li>').join('')}</ul></details>
   </section>
   <section><h2>当前资格</h2><nav aria-label="测试身份"><button data-role="player">测试申请人</button><button data-role="officer">测试审批人</button></nav>
   ${x.active&&!withdrawCheck(s).ok?'<p>撤离条件：需要已核验路线和适用保护。</p>':''}
   <nav aria-label="合法行动">${actions}</nav></section>
   <section><h2>实际结果</h2>${(s.actionReceipt?.facts||[]).map(f=>'<p>'+esc(f)+'</p>').join('')}
   ${x.outcome?'<p data-outcome>撤出 '+x.outcome.saved+' 人 · 敲门源头仍活动</p>':''}</section>
   ${tab==='结算历史'&&result?'<div id="settlement"></div>':''}`}`;
  if(root.querySelector('#settlement'))mountSettlement(root.querySelector('#settlement'),{initialData:result,assetBaseUrl:'../assets/settlement-ui',onReturnToMap:()=>adventure.inspect('地图')});
  for(const b of root.querySelectorAll('button[data-role],button[data-open],button[data-seed],[aria-label="合法行动"] button[data-action]'))
   b.onclick=async()=>{
    if(busy)return;
    busy=true;b.disabled=true;
    try{
     if(b.dataset.open){if(b.dataset.open==='区域救援'&&catalog.open('regional'))return;adventure.inspect(b.dataset.open);return;}
     if(b.dataset.role){await load(b.dataset.role);feedback='';return;}
     const r=b.hasAttribute('data-seed')?await store.seedResourceFixture(fixture(scenario,profile).state,token):await adventure.dispatch(b.dataset.action,token);
     feedback=r.committed?'权威事务已提交。':messages[r.reason]||'行动未提交。';
    }catch{feedback='操作失败，记录保留。';}
    finally{busy=false;render();}
   };
 }
 await load('player');render();
}
