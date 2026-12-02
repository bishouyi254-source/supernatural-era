import {createResourceStorage} from '../src/resource-r2-storage.js';
import {createGameStore,browserWriteAvailable} from '../src/game-store.js';
import {itemFixtureContext} from '../src/resource-r2-policy.js';
import {resourceStatusView} from '../src/resource-r2-view.js';
import {redProtection} from '../src/items-r3-effects.js';
import {regionalZones} from '../src/regional-model.js';
import {setup} from './phase-r3-fixtures.mjs';

const labels={
 'r2:open':'登记隔离资源账本','r2:gold:authorize':'签发支用权','r2:gold:redeem':'兑现实体黄金',
 'r2:gold:fabricate-0':'加工 200 克盒 · 无加工损耗','r2:gold:fabricate-10':'加工 200 克盒 · 20 克加工损耗',
 'r2:allocation:request':'申请借用物资','r2:allocation:approve':'核验并审批',
 'r2:allocation:reserve':'预留库存实体','r2:allocation:deliver':'交付单支授权借用品',
 'r3:start':'登记物品并打开隔离验证','r3:gold:place':'置入已限制的异常磁带','r3:gold:seal':'完成有效封合',
 'r3:gold:custody':'登记现场托管','r3:gold:transfer':'移交已封盒与目标',
 'r3:red:light':'点燃红色鬼烛','r3:red:extinguish':'主动熄灭','r3:red:return':'归还借用品与余燃料',
 'inv:enter':'进入废弃值班室','inv:wait':'等待 · 推进行动窗口','inv:move:office':'进入值班室',
 'inv:move:hall':'退至走廊','inv:search':'搜索当前区域','inv:respond':'回应广播姓名','inv:cut':'隔离广播接线',
 'inv:leave':'依法撤离','inv:evacuate':'疏散未标记者','inv:question':'询问证词',
 'reg:start':'进入区域救援','reg:observe':'外围观察','reg:contact':'联系官方','reg:choose:OFFICIAL':'选择官方协助',
 'reg:authorize':'核对救援身份与授权','reg:wait':'观察当前区域','reg:next':'推进至下一阶段',
 'reg:discover':'呼叫并确认幸存者','reg:route':'核验撤离路线','reg:verify-rule':'核验声音避险',
 'reg:map':'确认民用地图','reg:candle:observe':'观察章内鬼烛记录','reg:execute':'执行当前护送方案',
 'reg:withdraw':'按现有路线撤离','death:commit':'确认死亡'
};
const stages={empty:'空盒',placed:'目标已置入 · 盒盖未封',sealed:'有效封合',custody:'案件托管',
 transferred:'已移交',held:'持有 · 未点燃',lit:'燃烧中',spent:'已燃尽',returned:'已归还'};
const reasons={LOCK_UNAVAILABLE:'写锁不可用，当前为只读。',STALE:'记录已更新，请重新确认。',
 STORAGE_FAILED:'保存失败，原记录不变。',ATOMIC_STORAGE_REQUIRED:'原子存储不可用，当前为只读。'};
const root=document.querySelector('#r3');
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

if(location.hostname==='127.0.0.1')await mount();
async function mount(){
 const query=new URLSearchParams(location.search), scenario=query.get('case')||'gold', storage=createResourceStorage();
 const ids=query.get('profile')==='multi'?['echo','shadow']:query.get('profile')==='single'?['echo']:[];
 let role='player', context, store, response='', busy=false, readable=true;
 async function select(next){
  role=next;context=itemFixtureContext(scenario,role);
  store=createGameStore(storage,{context});
  try{await store.readResource();}catch{readable=false;}
 }
 await select(role);
 const actionLabel=a=>labels[a]||(a.startsWith('reg:move:')?'前往'+regionalZones[a.split(':').at(-1)]:
  a.startsWith('reg:plan:')?'选择护送方案':a.startsWith('inv:hypothesis:')?'提交现有调查假设':a.split(':')[0]==='reaction'?'执行现有死亡反应':null);
 function render(){
  const {state,token,error}=store.snapshot(), item=state?.resourcesR?.r3;
  const writable=readable&&browserWriteAvailable()&&!error;
  const x=state?.regional;
  const coverage=item?.kind==='red'?redProtection(state):null;
  const people=coverage?.coverage.map(id=>id==='player'?'本人':x.groups.find(g=>g.id===id).name)||[];
  const burn=item?.burns?.at(-1), contact=burn?.contact;
  const itemView=!item?'当前尚未登记授权物品。':item.kind==='gold'?
   `<p>${stages[item.stage]} · ${item.grams} 克</p><p>目标 ${item.target?'值班室异常磁带':'未置入'}</p>
    <p>需先搜出真实目标及隔离广播接线。封合后仍保留已有留痕。</p>`:
   `<p>${stages[item.stage]} · 余燃料 <strong>${item.fuel}/${item.initial}</strong> 格</p>
    <p>覆盖 ${safe(people.join('、')||'当前无覆盖')}。实际防护需 3 格，未核验的并发规则不在范围内。</p>
    <p>${contact?(contact.applied?'实际阻断接近风险。':'本次未阻断。'):'上一窗口无已核验接触。'} ${burn?'上一燃烧窗口 '+burn.before+' → '+burn.after+' 格。':''}</p>`;
  const allowed=state&&writable?(store.project()?.legal||[]).filter(a=>actionLabel(a)):[];
  root.innerHTML=`<h1>灵异物品隔离验收</h1>
   <p>测试签发方和测试库存。正式领取、价格与玩家入口关闭。</p>
   <nav aria-label="验证身份"><button data-role="player" aria-pressed="${role==='player'}">测试申请人</button>
    <button data-role="officer" aria-pressed="${role==='officer'}">测试审批人</button></nav>
   <section><h2>${scenario==='gold'?'黄金盒':'红色鬼烛'}</h2>
    <div data-item="${safe(item?.stage||'none')}" data-fuel="${item?.fuel??''}">${itemView}</div>
    ${item?`<p>来源 ${item.kind==='gold'?'实物加工凭证':'库存审批与交付凭证'} · ${safe(item.authority.approval)}</p>`:''}
    ${state?`<p data-character>身体 ${state.life} / 能量 ${state.energy} / ${state.systems.death==='alive'?'存活':state.systems.death==='pending'?'待死亡反应':'死亡已提交'}</p>`:''}
   </section>
   <p role="status" data-feedback>${safe(response||(!writable?'当前记录只读。':''))}</p>
   <nav aria-label="合法行动">
    ${!state&&writable?'<button data-seed>建立独立测试档</button>':''}
    ${allowed.map(a=>`<button data-action="${safe(a)}">${safe(actionLabel(a))}</button>`).join('')}
   </nav><section><h2>实际行动反馈</h2>
    ${(state?.actionReceipt?.facts||[]).map(x=>`<p>${safe(x)}</p>`).join('')}
   </section>${state?resourceStatusView(state,context):''}`;
  for(const el of root.querySelectorAll('button'))el.onclick=async()=>{
   if(busy)return;
   busy=true;el.disabled=true;root.querySelector('[role=status]').textContent='正在核验并保存。';
   try{
    if(el.dataset.role){await select(el.dataset.role);response='';}
    else{
     const result=el.hasAttribute('data-seed')?await store.seedResourceFixture(setup(scenario,ids).s,token):
      await store.dispatchResource(el.dataset.action,token);
     response=result.committed?'权威事务已提交。':reasons[result.reason]||'行动未提交。';
    }
   }catch{response='当前操作无法保存。';}
   finally{busy=false;render();}
  };
 }
 render();
}
