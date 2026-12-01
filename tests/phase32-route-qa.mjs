import {newGame,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {createGameStore,withGameWriteLock} from '../src/game-store.js';
import {createAdventureController} from '../src/adventure-controller.js';
import {createActivityCatalog} from '../src/activity-catalog.js';
import {createGameShell,stampShell} from '../src/game-shell.js';
import {phase32RouteView,phase15RaidView,stampPhase15} from '../src/phase15-ui.js';
import {workshopView} from '../src/rpg-workshop.js';
import {raidLabels} from '../src/raid.js';
if(location.hostname!=='127.0.0.1'&&location.hostname!=='localhost')throw Error('Loopback-only development harness');
const params=new URLSearchParams(location.search),seed=Number(params.get('seed')||101)>>>0,tag=params.get('case')||'ordinary',routeVersion=Number(params.get('version')||1),phase=routeVersion===3?'352':routeVersion===2?(params.get('phase')==='35'?'35':params.get('phase')==='342'?'342':params.get('phase')==='34'?'34':'33'):'32',owner='phase'+phase+'-'+seed+'-'+tag,ns='phase'+phase+'.isolated.v1:'+owner+':';
const context={phase32Integration:'PHASE32-ISOLATED',ownerId:owner,optional:params.get('optional')!=='0',routeVersion,...(['342','35','352'].includes(phase)?{runPreparation:true}:{})};
let failNext=false,tab='灵异挑战',selected=null,last='',preview=null,pending=null;
const storage={getItem:k=>localStorage.getItem(ns+k),setItem(k,v){if(failNext){failNext=false;throw Error('isolated write failure');}localStorage.setItem(ns+k,v);}};
const store=createGameStore(storage,{context});await store.initialize();
if(!store.state&&!store.snapshot().error){
 const state=newGame('隔离路线角色','普通职员',seed,owner);
 if(tag==='empty')state.bags=0;
 if(tag==='film')state.systems.items.barrier=1;
 if(tag==='critical'){state.spirits=[{...makeSpirit('watch'),revivalProgress:94}];}
 if(tag==='single')state.spirits=[makeSpirit('watch')];
 if(tag==='multi'||tag==='conflict'){state.spirits=(tag==='multi'?['watch','echo']:['blood','headless']).map(makeSpirit);state.relations.push(relationship(...state.spirits));}
 if(!validate(state,context))throw Error('invalid isolated new actor');
 await withGameWriteLock(()=>{store.refresh();if(!store.state&&!store.snapshot().error){const init=store.commit(state,{expectedToken:store.snapshot().token,source:'qa-init'});if(!init.committed)throw Error(init.reason);}});
}
const root=document.querySelector('#app');
const name=a=>raidLabels[a]||({['raid:route:start']:'确认生成路线',['combat:avoid']:'避开媒介',['combat:risk']:'承担风险',['combat:item']:'消耗隔离符膜',['death:commit']:'确认死亡',['reaction:item']:'合法死亡反应'})[a]||a;
const shell=createGameShell({getState:()=>store.snapshot().state,enterTab(t){tab=t;selected=null;preview=null;pending=null;render();},openOverlay(t){tab=t==='map'?'地图':'背包与装备';render();}});
const adventure=createAdventureController({store,context,navigate:(t,o)=>shell.navigate(t,o)});
const catalog=createActivityCatalog({store,context,navigate:(t,o)=>shell.navigate(t,o)});
const nav='<nav class="qa32-nav game-shell-nav"><button data-shell-target="shell:route">路线</button><button data-shell-target="shell:battle">战斗</button><button data-shell-target="shell:build">构筑</button><button data-tab="背包与装备">背包</button><button data-tab="地图">地图</button><button data-shell-target="shell:resume">恢复活动</button></nav>';
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(){
 const snap=store.snapshot(),s=snap.state,l=adventure.read().legal;let body='';
 if(!s)body='<p>隔离数据无效；未覆盖。</p>';
 else if(s.crisis||s.systems.death!=='alive')body='<section class="qa32-read"><h2>原危机 / 死亡状态</h2><p>'+e(s.systems.death)+' · '+e(s.crisis)+'</p>'+l.map(a=>'<button data-raid-action="'+e(a)+'">'+e(name(a))+'</button>').join('')+'</section>';
 else if(tab==='技能工坊')body=workshopView(s,l,name);
 else if(tab==='背包与装备')body='<section class="qa32-read"><h2>真实背包 · 只读</h2><p>已部署容器 '+s.bags+'；符膜 '+s.systems.items.barrier+'；入包容器 '+s.v1.items.gold+'</p><p>真实持有 '+s.spirits.map(g=>e(g.name)).join('、')+'</p></section>';
 else if(tab==='地图')body=phase32RouteView(s,l,name,selected);
 else if(tab==='现场'&&s.combat)body=phase15RaidView(s,l,name,preview,context);
 else body=phase32RouteView(s,l,name,selected);
 const row=catalog.read().find(x=>x.id==='raid');
 root.innerHTML='<div class="qa32-banner">Phase 3.'+(phase==='342'?'4.2':phase.slice(-1))+' · 开发隔离模式 · 无正式结算/领取 · '+e(last)+'</div>'+nav+'<div class="workspace">'+body+'</div><div class="qa32-read">活动目录 · '+e(row.statusLabel)+' · '+(row.nodes?.length||0)+' 节点</div>';
 stampShell(root,tab,s);stampPhase15(root);
 root.querySelectorAll('[data-shell-target],[data-tab]').forEach(b=>b.onclick=()=>shell.navigate(b.dataset.shellTarget||b.dataset.tab));
 root.querySelectorAll('[data-proc-node]').forEach(b=>b.onclick=()=>{selected=b.dataset.procNode;pending={token:snap.token,id:selected};render();});
 root.querySelectorAll('[data-proc-confirm]:not([disabled])').forEach(b=>b.onclick=()=>dispatch(b.dataset.procConfirm,pending?.token??snap.token));
 root.querySelectorAll('[data-raid-action]').forEach(b=>b.onclick=()=>dispatch(b.dataset.raidAction,snap.token));
}
async function dispatch(a,token){const result=await adventure.dispatch(a,token);last=result.committed?'已提交':result.reason;selected=null;pending=null;if(result.committed){tab=result.state.combat?'现场':'灵异挑战';}render();return result;}
window.phase32QA={read:()=>({snapshot:store.snapshot(),catalog:catalog.read().find(x=>x.id==='raid'),activity:adventure.read(),raw:storage.getItem('supernatural-era.prototype.v2')}),dispatch,failNext:()=>{failNext=true;}};
render();
