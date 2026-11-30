// Development-only route variant inside the existing raid/engine authority.
// No production entry, cash payout, procurement, inventory grants beyond real existing logistics.
import {generateRoute,verifyGenerated,nextNodes,ROUTE_TEMPLATES} from './procedural-route.js';
import {raidEntryAllowed} from './adventure-lifecycle.js';
import {newRaidAudit,recordRaidSeal} from './raid-evidence.js';
export const isolatedRoute=(s,c)=>c?.phase32Integration==='PHASE32-ISOLATED'&&c.ownerId===s?.settlement?.ownerId;
export const isProcedural=s=>s?.raid?.mode==='procedural';
export function proceduralAvailable(s,legal,c){
 if(!isolatedRoute(s,c))return isProcedural(s)?[]:null;
 if(!isProcedural(s))return !s.raid&&raidEntryAllowed(s)&&legal.length?['raid:route:start']:[];
 const r=s.raid,p=r.route;
 if(s.crisis||s.systems.death!=='alive'||s.combat?.eyeV6?.pending)return legal.filter(a=>!a.startsWith('raid:'));
 if(r.status!=='active')return [];
 if(r.receipts.length>=500)return ['raid:leave'];
 if(s.combat)return [...legal.filter(a=>/^(g1ap:|g1bp:|g1cp:|g1dp:|eye6:|combat:(avoid$|risk$|item$|ability:|focus:|cover:|combo$|aid:)|v1:(domain:cast$|seal:cast$|reset:))/.test(a)),...(s.combat.turn>=2&&s.combat.position==='safe'&&s.bags>0?['raid:contain']:[]),'raid:leave'];
 if(!p.completed.includes(p.current))return [];
 return [...nextNodes(p.graph,p.current).filter(n=>n.id!=='exit'&&(n.template!=='salvage'||s.systems.items.barrier<2)).map(n=>'raid:route:choose:'+n.id),'raid:leave'];
}
export function applyProcedural(s,a,c,{sample,encounter,logistics}){
 if(a==='raid:route:start'){
  const graph=generateRoute(s.seed,s.settlement.ownerId,{optional:c.optional!==false});
  s.raid={mode:'procedural',format:1,serial:1,status:'active',node:0,cargo:0,contained:0,choice:null,receipts:[],mastery:{},history:[],start:sample(s),result:null,audit:newRaidAudit(),route:{graph,current:'start',visited:['start'],completed:['start'],ending:null}};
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
 if(a.startsWith('raid:route:choose:')){
  const n=p.graph.nodes.find(x=>x.id===a.slice('raid:route:choose:'.length));visit(n.id);
  const t=ROUTE_TEMPLATES[n.template];
  if(t.kind==='encounter'){r.node=n.layer;encounter(s,t.event,false);}
  else if(t.kind==='logistics'){r.node=2;logistics(s,t.action);complete();}
  else if(t.kind==='finish'){complete();end('complete');s.combat=null;s.scene='hub';}
 }
}
export function advanceProcedural(before,s,a,used,context,sample){
 const r=s.raid;if(!isProcedural(s)||!r)return;
 if(before.raid?.status==='active'||a==='raid:route:start'){
  const id=context?.actionId||s.settlement.ownerId+':procedural:'+s.revision;
  if(!r.receipts.includes(id)){r.receipts.push(id);for(const k of (before.combat?[used].flat().filter(Boolean):[]))r.mastery[k]=(r.mastery[k]||0)+1;}
 }
 if((before.raid?.status==='active'||a==='raid:route:start')&&(s.crisis||s.systems.death!=='alive'||s.g1c?.events.some(e=>e.type==='lost-control')||s.g1d?.events.some(e=>e.type==='lost-control'))){
  r.status='done';r.route.ending=s.systems.death!=='alive'?'death':'crisis';
  r.result={ending:r.route.ending,reward:0,after:sample(s),world:'原危机或死亡后果保留；无正式结算资格'};
 }
 if(r.status==='done'&&before.raid?.status==='active')r.result.after=sample(s);
}
export function validProcedural(s,c){
 try{
  const r=s.raid,p=r.route,g=p.graph,owner=s.settlement.ownerId;
  if(!isolatedRoute(s,c)||!Array.isArray(r.history)||!verifyGenerated(g,owner)||g.seed!==s.seed||r.format!==1||r.serial!==1||r.choice!==null||r.history.length||r.audit.risk!==null||r.audit.kit!==false||r.audit.legacySeals!==0||r.audit.version!==1||r.cargo!==r.contained||!Number.isInteger(r.contained)||r.contained<0||r.contained>2)return false;
  if(!['active','done'].includes(r.status)||!Array.isArray(p.visited)||!Array.isArray(p.completed)||p.visited[0]!=='start'||p.current!==p.visited.at(-1)||new Set(p.visited).size!==p.visited.length||new Set(p.completed).size!==p.completed.length||p.completed[0]!=='start'||p.completed.some((id,i)=>!p.visited.includes(id)||i&&p.visited.indexOf(id)<=p.visited.indexOf(p.completed[i-1])))return false;
  if(p.visited.some((id,i)=>!g.nodes.some(n=>n.id===id)||i&&!g.edges.some(e=>e.from===p.visited[i-1]&&e.to===id)))return false;
  const current=g.nodes.find(n=>n.id===p.current),visitedEnc=p.completed.map(id=>g.nodes.find(n=>n.id===id)).filter(n=>ROUTE_TEMPLATES[n.template].kind==='encounter');
  if(!Array.isArray(r.audit.seals)||r.audit.seals.length!==r.contained||visitedEnc.length!==r.contained||r.audit.seals.some((x,i)=>x.id!==owner+':raid:1:seal:'+visitedEnc[i].layer||x.node!==visitedEnc[i].layer||x.event!==visitedEnc[i].template||!Number.isInteger(x.turn)||x.turn<2||!Number.isInteger(x.clock)||x.clock<1))return false;
  if(!Number.isInteger(r.node)||r.node<0||r.node>4||!Array.isArray(r.receipts)||r.receipts.length>512||new Set(r.receipts).size!==r.receipts.length||r.receipts.some(x=>typeof x!=='string'||x.length>=250)||!r.mastery||typeof r.mastery!=='object'||Array.isArray(r.mastery)||Object.values(r.mastery).some(n=>!Number.isInteger(n)||n<0||n>512))return false;
  if(r.status==='active'){
   if(p.ending!==null||r.result!==null||p.completed.length!==p.visited.length-(s.combat?1:0)||p.completed.some((id,i)=>id!==p.visited[i]))return false;
   if(s.combat){if(ROUTE_TEMPLATES[current.template].kind!=='encounter'||s.combat.eventId!==current.template||r.node!==current.layer)return false;}
   else if(s.scene!=='hub'||!p.completed.includes(current.id)||['finish','exit'].includes(current.id)||r.node!==(current.layer===0?0:current.layer===3?4:2))return false;
  }else{
   if(!['complete','withdraw','death','crisis'].includes(p.ending)||r.result?.ending!==p.ending||r.result?.reward!==0||!r.result.after||r.economy!==undefined)return false;
   if(p.ending==='complete'&&(p.current!=='finish'||r.contained!==2||p.visited.length<5||p.visited.length>6||JSON.stringify(p.completed)!==JSON.stringify(p.visited)))return false;
   if(p.ending==='withdraw'&&(p.current!=='exit'||!p.completed.includes('exit')||p.completed.length<p.visited.length-1))return false;
  }
  const snap=x=>x&&Number.isInteger(x.life)&&x.life>=0&&x.life<=100&&Number.isInteger(x.energy)&&x.energy>=0&&x.energy<=3&&Number.isInteger(x.bags)&&x.bags>=0&&x.bags<=2&&Number.isSafeInteger(x.cash)&&x.cash>=0&&Array.isArray(x.spirits)&&Number.isFinite(x.burden)&&x.burden>=0;
  return snap(r.start)&&r.start.cash===s.v1.cash&&(r.status==='active'||snap(r.result.after)&&r.result.after.cash===r.start.cash);
 }catch{return false;}
}
export function proceduralProjection(s,legal=[]){
 const p=s.raid?.route;if(!p)return null;
 const reachable=new Set(legal.filter(a=>a.startsWith('raid:route:choose:')).map(a=>a.slice('raid:route:choose:'.length)));
 const future=new Set();const walk=id=>{for(const n of nextNodes(p.graph,id))if(!future.has(n.id)){future.add(n.id);walk(n.id);}};walk(p.current);
 const immediate=new Set(nextNodes(p.graph,p.current).map(n=>n.id));
 if(legal.includes('raid:leave'))reachable.add('exit');
 return {id:p.graph.id,seed:p.graph.seed,version:p.graph.version,current:p.current,ending:p.ending,nodes:p.graph.nodes.map(n=>({...n,name:ROUTE_TEMPLATES[n.template].name,state:n.id===p.current?'current':p.completed.includes(n.id)?'complete':reachable.has(n.id)?'available':s.raid.status==='done'||!future.has(n.id)||p.completed.includes(p.current)&&immediate.has(n.id)?'disabled':'future'})),edges:p.graph.edges,visited:p.visited,completed:p.completed};
}
