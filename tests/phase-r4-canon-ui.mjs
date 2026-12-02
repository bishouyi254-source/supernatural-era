import {canonFixtureContext} from '../src/canon-domain.js';
import {available} from '../src/engine.js';
import {createGameStore,browserWriteAvailable} from '../src/game-store.js';
import {createResourceStorage} from '../src/resource-r2-storage.js';
import {liveItems} from '../src/backpack/live-model.js';
import {retainedRole,futureCopy} from './phase-r4-fixtures.mjs';
const element=id=>document.getElementById(id);
if(location.hostname==='127.0.0.1'){
 const context=canonFixtureContext(),legacy=retainedRole(context.ownerId);
 const store=createGameStore(createResourceStorage(),{context});
 const status=document.querySelector('[role=status]');
 let readable=true,busy=false;
 try{await store.readResource();}catch{readable=false;}
 function render(){
  const state=store.snapshot().state;
  element('seed').hidden=!!state||!readable||!browserWriteAvailable();
  element('check').hidden=!state;
  element('availability').textContent=state?
   '真实可执行行动 '+available(state,context).length+' 项。待来源、规则、数值、获得及所有权逐项签核。':
   '隔离档未创建。';
  if(!browserWriteAvailable()||!readable)status.textContent='当前仅供查看。';
 }
 element('seed').onclick=async()=>{
  if(busy)return;busy=true;
  const result=await store.seedResourceFixture(futureCopy(legacy),store.snapshot().token);
  status.textContent=result.committed?'隔离档已保存。':result.reason==='STALE'?'其他页面已保存，请刷新。':'本次保存未提交。';
  busy=false;render();
 };
 element('check').onclick=async()=>{
  const result=await store.dispatchResource('v1:buy:film',store.snapshot().token);
  status.textContent=result.reason==='NO_ACTION'?'权威动作拒绝。':result.reason==='LOCK_UNAVAILABLE'?'当前仅供查看。':'请核对当前记录。';
 };
 const legal=available(legacy);
 element('legacy').textContent=(legal.includes('v1:buy:film')?'旧域可按原价购买符膜。':'旧域当前无购买资格。')+
  ' 旧现金 '+legacy.v1.cash+'；已部署符膜 '+legacy.systems.items.barrier+'；旧容器 '+legacy.bags+'。';
 for(const x of liveItems(legacy)){
  const li=document.createElement('li');
  li.textContent=x.name+' · '+x.origin+' · '+x.id+' · 开发 '+x.development+'／100';
  element('owned').append(li);
 }
 render();
}
