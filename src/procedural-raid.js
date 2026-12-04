// Development-only route variant inside the existing raid/engine authority.
// No production entry, cash payout, procurement, inventory grants beyond real existing logistics.
import {generateRoute,verifyGenerated,nextNodes,ROUTE_TEMPLATES} from './procedural-route.js';
import {routeEvent,routeEventProvenance,eventEntryReason,encounterActions} from './event-registry.js';
import {raidEntryAllowed} from './adventure-lifecycle.js';
import {newRaidAudit,recordRaidSeal,finalizeShadowExposure,validShadowExposure} from './raid-evidence.js';
import {newRunEffects,reconcileRunEffects,validRunEffects,runEffectsProjection} from './run-effects.js';
import {PREP_ACTION,preparationOptions,acquirePreparation,settlePreparation,validPreparation} from './run-preparation.js';
export const isolatedRoute=(s,c)=>c?.phase32Integration==='PHASE32-ISOLATED'&&c.ownerId===s?.settlement?.ownerId;
export const isProcedural=s=>s?.raid?.mode==='procedural';
export function proceduralAvailable(s,legal,c,preview){
 if(!isolatedRoute(s,c))return isProcedural(s)?[]:null;
 if(!isProcedural(s))return !s.raid&&[1,2,3].includes(c.routeVersion??1)&&raidEntryAllowed(s)&&legal.length?['raid:route:start']:[];
 const r=s.raid,p=r.route;
 if(s.crisis||s.systems.death!=='alive'||s.combat?.eyeV6?.pending)return legal.filter(a=>!a.startsWith('raid:'));
 if(r.status!=='active')return [];
 if(r.receipts.length>=500)return ['raid:leave'];
 if(s.combat)return encounterActions(s,legal,routeEvent(p.graph.nodes.find(n=>n.id===p.current),p.graph));
 if(!p.completed.includes(p.current))return [];
 return [...nextNodes(p.graph,p.current).filter(n=>n.id!=='exit'&&!eventEntryReason(s,routeEvent(n,p.graph))).map(n=>'raid:route:choose:'+n.id),...(c.runPreparation===true?preparationOptions(s,preview).map(o=>o.action):[]),'raid:leave'];
}
export function applyProcedural(s,a,c,{sample,encounter,logistics,preview}){
 if(a==='raid:route:start'){
  const graph=generateRoute(s.seed,s.settlement.ownerId,{optional:c.optional!==false,version:c.routeVersion??1});
  s.raid={mode:'procedural',format:1,serial:1,status:'active',node:0,cargo:0,contained:0,choice:null,receipts:[],mastery:{},history:[],start:sample(s),result:null,audit:newRaidAudit(),route:{graph,current:'start',visited:['start'],completed:['start'],ending:null,...(graph.version>=2?{eventResults:[],runEffects:newRunEffects(graph,c.runPreparation===true)}:{}),...(graph.version===3?{exposure:null}:{})}};
  s.journal.push('隔离路线验证开始；不发放现金、采购凭证或厉鬼。');return;
 }
 const r=s.raid,p=r.route;
 const visit=id=>{p.current=id;p.visited.push(id);};
 const complete=()=>p.completed.push(p.current);
 const end=why=>{r.status='done';p.ending=why;r.result={ending:why,reward:0,after:sample(s),world:r.contained===2?'两处运输媒介已封锁；源头仍存在':'未封锁媒介继续危险；无正式结算资格'};};
 if(a==='raid:leave'){visit('exit');complete();end('withdraw');s.combat=null;s.scene='hub';return;}
 if(a==='raid:contain'){
  recordRaidSeal(s);s.bags--;r.contained++;r.cargo++;s.combat=null;s.scene='hub';s.phase='异常';r.node=p.graph.nodes.find(n=>n.id===p.current).layer===1?2:4;complete();
  s.journal.push('实际完成两次行动并避险，消耗容器1封锁运输媒介；不授所有权。');return;
 }
 if(a.startsWith(PREP_ACTION)){const n=acquirePreparation(s,a.slice(PREP_ACTION.length),preview);visit(n.id);complete();r.node=2;s.journal.push('后勤选择已提交：'+(a.endsWith('decline')?'放弃收益':'仅领取下场一次性准备凭证')+'；未执行即时休整或取膜。');return;}
 if(a.startsWith('raid:route:choose:')){
  const n=p.graph.nodes.find(x=>x.id===a.slice('raid:route:choose:'.length));visit(n.id);
  const t=routeEvent(n,p.graph);if(!t||eventEntryReason(s,t))throw Error('event no longer eligible');
  if(t.handler==='encounter'){r.node=n.layer;if(t.riskChoice)r.choice=t.riskChoice;encounter(s,t.event,t.exposed===true);}
  else if(t.handler==='logistics'){r.node=2;logistics(s,t.action);complete();}
  else if(t.handler==='finish'){complete();end('complete');s.combat=null;s.scene='hub';}
 }
}
export function advanceProcedural(before,s,a,used,context,sample){
 const r=s.raid;if(!isProcedural(s)||!r)return;const p=r.route;
 if(before.raid?.status==='active'||a==='raid:route:start'){
  const id=context?.actionId||s.settlement.ownerId+':procedural:'+(r.route.runEffects?before.revision+1:s.revision);
  if(!r.receipts.includes(id)){r.receipts.push(id);for(const k of (before.combat?[used].flat().filter(Boolean):[]))r.mastery[k]=(r.mastery[k]||0)+1;}
 }
 if((before.raid?.status==='active'||a==='raid:route:start')&&(s.crisis||s.systems.death!=='alive'||s.g1c?.events.some(e=>e.type==='lost-control')||s.g1d?.events.some(e=>e.type==='lost-control'))){
  r.status='done';r.route.ending=s.systems.death!=='alive'?'death':'crisis';
  r.result={ending:r.route.ending,reward:0,after:sample(s),world:'原危机或死亡后果保留；无正式结算资格'};
 }
 finalizeShadowExposure(before,s);
 settlePreparation(before,s,a,used);
 if(r.status==='done'&&before.raid?.status==='active')r.result.after=sample(s);
 if(r.route.graph.version>=2){const prior=new Set(before.raid?.route?.completed||[]);for(const id of r.route.completed.filter(id=>!prior.has(id))){const n=r.route.graph.nodes.find(v=>v.id===id),x=routeEvent(n,r.route.graph);r.route.eventResults.push({nodeId:id,eventId:x.id,eventVersion:x.version,receiptId:r.receipts.at(-1),revision:s.revision,outcome:x.handler==='encounter'?'sealed':x.handler==='logistics'?'logistics':'route',before:resourceSnapshot(before),after:resourceSnapshot(s),...(p.runEffects?.preparation?.choice?.nodeId===id?{selection:p.runEffects.preparation.choice.key}:{})});}}
 reconcileRunEffects(before,s,a);
}
const resourceSnapshot=s=>({life:s.life,energy:s.energy,bags:s.bags,barrier:s.systems.items.barrier,cash:s.v1.cash});
function validResults(s,r,p){if(p.graph.version===1)return p.eventResults===undefined;const rows=p.eventResults;const numeric=x=>x&&[['life',100],['energy',3],['bags',2],['barrier',2],['cash',1e9]].every(([k,max])=>Number.isSafeInteger(x[k])&&x[k]>=0&&x[k]<=max);return Array.isArray(rows)&&rows.length===p.completed.length&&new Set(rows.map(x=>x.receiptId)).size===rows.length&&rows.every((x,i)=>{const n=p.graph.nodes.find(n=>n.id===p.completed[i]),t=routeEvent(n,p.graph);return !!t&&x.nodeId===n.id&&x.eventId===t.id&&x.eventVersion===t.version&&r.receipts.includes(x.receiptId)&&Number.isInteger(x.revision)&&x.revision>0&&x.revision<=s.revision&&(i===0||x.revision>rows[i-1].revision)&&numeric(x.before)&&numeric(x.after)&&x.before.cash===x.after.cash&&x.after.cash===r.start.cash&&x.outcome===(t.handler==='encounter'?'sealed':t.handler==='logistics'?'logistics':'route')&&(t.handler!=='encounter'||x.before.bags-x.after.bags===1)&&(t.id!=='salvage'||x.after.barrier-x.before.barrier===1)&&(x.selection===undefined?p.runEffects?.preparation?.choice?.nodeId!==x.nodeId:t.id==='rest'&&p.runEffects?.preparation?.choice?.nodeId===x.nodeId&&p.runEffects.preparation.choice.key===x.selection&&x.after.life<=x.before.life&&x.after.energy<=x.before.energy&&x.after.barrier===x.before.barrier&&x.after.bags===x.before.bags);});}
export function validProcedural(s,c){
 try{
  const r=s.raid,p=r.route,g=p.graph,owner=s.settlement.ownerId;
  if(!isolatedRoute(s,c)||!Array.isArray(r.history)||!verifyGenerated(g,owner)||g.seed!==s.seed||r.format!==1||r.serial!==1||r.history.length||r.audit.kit!==false||r.audit.legacySeals!==0||r.audit.version!==1||r.cargo!==r.contained+(r.audit.risk?1:0)||!Number.isInteger(r.contained)||r.contained<0||r.contained>2)return false;
  if(g.version===3&&c.routeVersion!==3 || !validShadowExposure(s))return false;
  if(!['active','done'].includes(r.status)||!Array.isArray(p.visited)||!Array.isArray(p.completed)||p.visited[0]!=='start'||p.current!==p.visited.at(-1)||new Set(p.visited).size!==p.visited.length||new Set(p.completed).size!==p.completed.length||p.completed[0]!=='start'||p.completed.some((id,i)=>!p.visited.includes(id)||i&&p.visited.indexOf(id)<=p.visited.indexOf(p.completed[i-1])))return false;
  if(p.visited.some((id,i)=>!g.nodes.some(n=>n.id===id)||i&&!g.edges.some(e=>e.from===p.visited[i-1]&&e.to===id)))return false;
  const current=g.nodes.find(n=>n.id===p.current),visitedEnc=p.completed.map(id=>g.nodes.find(n=>n.id===id)).filter(n=>routeEvent(n,g).kind==='encounter');
  const rush=g.version===2&&p.visited.some(id=>g.nodes.find(n=>n.id===id)?.template==='echo-rush');const risk=r.audit.risk;
  if(r.choice!==(rush?'rush':null)||risk!==null&&(!rush||risk.id!==owner+':raid:1:risk:echo'||risk.event!=='echo'||risk.node!==1||!Number.isInteger(risk.clock)||risk.clock<1||!Number.isInteger(risk.turn)||risk.turn<1||!['blocked','partial','failed'].includes(risk.outcome)))return false;
  if(!Array.isArray(r.audit.seals)||r.audit.seals.length!==r.contained||visitedEnc.length!==r.contained||r.audit.seals.some((x,i)=>x.id!==owner+':raid:1:seal:'+visitedEnc[i].layer||x.node!==visitedEnc[i].layer||x.event!==routeEvent(visitedEnc[i],g).event||!Number.isInteger(x.turn)||x.turn<2||!Number.isInteger(x.clock)||x.clock<1))return false;
  if(!Number.isInteger(r.node)||r.node<0||r.node>4||!Array.isArray(r.receipts)||r.receipts.length>512||new Set(r.receipts).size!==r.receipts.length||r.receipts.some(x=>typeof x!=='string'||x.length>=250)||!r.mastery||typeof r.mastery!=='object'||Array.isArray(r.mastery)||Object.values(r.mastery).some(n=>!Number.isInteger(n)||n<0||n>512))return false;
  if(r.status==='active'){
   if(p.ending!==null||r.result!==null||p.completed.length!==p.visited.length-(s.combat?1:0)||p.completed.some((id,i)=>id!==p.visited[i]))return false;
   if(s.combat){if(routeEvent(current,g).kind!=='encounter'||s.combat.eventId!==routeEvent(current,g).event||r.node!==current.layer)return false;}
   else if(s.scene!=='hub'||!p.completed.includes(current.id)||['finish','exit'].includes(current.id)||r.node!==(current.layer===0?0:current.layer===3?4:2))return false;
  }else{
   if(!['complete','withdraw','death','crisis'].includes(p.ending)||r.result?.ending!==p.ending||r.result?.reward!==0||!r.result.after||r.economy!==undefined)return false;
   if(p.ending==='complete'&&(p.current!=='finish'||r.contained!==2||p.visited.length<5||p.visited.length>6||JSON.stringify(p.completed)!==JSON.stringify(p.visited)))return false;
   if(p.ending==='withdraw'&&(p.current!=='exit'||!p.completed.includes('exit')||p.completed.length<p.visited.length-1))return false;
  }
  const snap=x=>x&&Number.isInteger(x.life)&&x.life>=0&&x.life<=100&&Number.isInteger(x.energy)&&x.energy>=0&&x.energy<=3&&Number.isInteger(x.bags)&&x.bags>=0&&x.bags<=2&&Number.isSafeInteger(x.cash)&&x.cash>=0&&Array.isArray(x.spirits)&&Number.isFinite(x.burden)&&x.burden>=0;
  return snap(r.start)&&r.start.cash===s.v1.cash&&(r.status==='active'||snap(r.result.after)&&r.result.after.cash===r.start.cash)&&validResults(s,r,p)&&validRunEffects(s)&&validPreparation(s,c);
 }catch{return false;}
}
export function proceduralProjection(s,legal=[]){
 const p=s.raid?.route;if(!p)return null;
 const reachable=new Set(legal.filter(a=>a.startsWith('raid:route:choose:')).map(a=>a.slice('raid:route:choose:'.length)));
 const future=new Set();const walk=id=>{for(const n of nextNodes(p.graph,id))if(!future.has(n.id)){future.add(n.id);walk(n.id);}};walk(p.current);
 const immediate=new Set(nextNodes(p.graph,p.current).map(n=>n.id));
 if(legal.includes('raid:leave'))reachable.add('exit');
 return {id:p.graph.id,seed:p.graph.seed,version:p.graph.version,current:p.current,ending:p.ending,...(p.graph.version>=2?{effects:runEffectsProjection(s)}:{}),nodes:p.graph.nodes.map(n=>({...n,provenance:routeEventProvenance(n.template),name:routeEvent(n,p.graph).name,description:routeEvent(n,p.graph).description,resource:routeEvent(n,p.graph).resource,reason:immediate.has(n.id)&&!reachable.has(n.id)?eventEntryReason(s,routeEvent(n,p.graph)):null,result:p.eventResults?.find(x=>x.nodeId===n.id)??null,state:n.id===p.current?'current':p.completed.includes(n.id)?'complete':reachable.has(n.id)?'available':s.raid.status==='done'||!future.has(n.id)||p.completed.includes(p.current)&&immediate.has(n.id)?'disabled':'future'})),edges:p.graph.edges,visited:p.visited,completed:p.completed};
}
