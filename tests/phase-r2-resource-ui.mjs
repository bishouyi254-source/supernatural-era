import {createResourceStorage} from '../src/resource-r2-storage.js';
import {newGame} from '../src/engine.js';
import {createGameStore, browserWriteAvailable} from '../src/game-store.js';
import {resourceFixtureContext} from '../src/resource-r2-policy.js';
import {resourceStatusView} from '../src/resource-r2-view.js';

const root = document.querySelector('#r2');
const labels = {
 'r2:open':'开启隔离账本','r2:fiat:tool-100':'购买工具 ¥100','r2:fiat:tool-500':'购买工具 ¥500',
 'r2:gold:authorize':'签发黄金支用权','r2:gold:redeem':'实际兑现支用权','r2:gold:fabricate-0':'加工测试样件 · 无损耗',
 'r2:gold:fabricate-10':'加工测试样件 · 损耗 10%','r2:gold:occupy':'登记样件占用','r2:gold:transfer':'移交样件',
 'r2:gold:recover':'回收样件','r2:allocation:request':'申请总部物资','r2:allocation:approve':'审批申请',
 'r2:allocation:reserve':'预留实物','r2:allocation:deliver':'交付物资','r2:allocation:consume':'消耗借用物资',
 'r2:allocation:return':'归还未使用物资','r2:allocation:cancel':'撤销预留',
 'r2:occultNotes:pay-a':'交付一张 T-A','r2:occultNotes:pay-b':'交付两张 T-B'
};
const feedback = {STALE:'其他页面已更新，请重新确认。', STORAGE_FAILED:'保存失败，原记录未改变。',
 LOCK_UNAVAILABLE:'写锁不可用，当前仅供查看。', NO_ACTION:'当前不具备行动资格。'};

if (location.hostname === '127.0.0.1') await mount();

async function mount(){
 const scenario = new URLSearchParams(location.search).get('case') || 'standard';
 const storage = createResourceStorage();
 let role = 'player', context, store, notice = '';
 let storageAvailable = true;
 const fresh = () => newGame('R.2 隔离档案','普通职员',14,context.ownerId);
 async function select(nextRole){
  role = nextRole;
  context = resourceFixtureContext(scenario, role);
  store = createGameStore(storage,{context});
  try {await store.readResource();} catch {storageAvailable = false;}
 }
 await select(role);
 function render(){
  const result = store.snapshot();
  const state = result.state || fresh();
  const writable = browserWriteAvailable() && storageAvailable;
  const legal = result.state ? store.project().legal.filter(a=>Object.hasOwn(labels,a)) : [];
  root.innerHTML = `<h1>资源事务隔离验收</h1>
   <p>测试签发方与测试供给 · 正式资源入口关闭</p>
   <nav aria-label="隔离角色">
    <button data-role="player" aria-pressed="${role==='player'}">测试申请人</button>
    <button data-role="officer" aria-pressed="${role==='officer'}">测试审批人</button>
   </nav>
   ${resourceStatusView(state,context)}
   <p role="status">${notice || (!writable ? feedback.LOCK_UNAVAILABLE : result.error ? '此隔离档无法读取。' : '')}</p>
   <nav aria-label="实际资格操作">
    ${!result.token && !result.error && writable ? '<button data-seed>建立独立测试档案</button>' : ''}
    ${writable ? legal.map(a=>`<button data-r2-action="${a}">${labels[a]}</button>`).join('') : ''}
   </nav>`;
  for(const button of root.querySelectorAll('[data-role]')){
   button.onclick = async ()=>{await select(button.dataset.role);render();};
  }
  const seed = root.querySelector('[data-seed]');
  if(seed) seed.onclick = async ()=>{
   root.querySelector('[role=status]').textContent = '正在保存。';
   const receipt = await store.seedResourceFixture(fresh(),result.token);
   notice = receipt.committed ? '独立档案已保存。' : feedback[receipt.reason] || '档案未保存。';
   render();
  };
  for(const button of root.querySelectorAll('[data-r2-action]')){
   button.onclick = async ()=>{
    button.disabled = true;
    root.querySelector('[role=status]').textContent = '正在保存。';
    const receipt = await store.dispatchResource(button.dataset.r2Action,result.token);
    notice = receipt.committed ? '实际凭证已保存。' : feedback[receipt.reason] || '行动未提交。';
    render();
   };
  }
 }
 render();
 window.addEventListener('focus',async ()=>{
  try {await store.readResource();} catch {storageAvailable = false;}
  render();
 });
}
