// Read-only definition + auditable projection of an EXISTING ward.
// The combat engine alone spends items, sets the ward and resolves the contest.
import {routeEvent} from './event-registry.js';
export const RUN_EFFECTS_VERSION=1;
export const RUN_EFFECT_REGISTRY=Object.freeze({
 'film-ward':Object.freeze({id:'film-ward',version:1,name:'隔离符膜 · 临时防护',sourceAction:'combat:item',
  source:'当前实际遭遇内使用已部署隔离符膜',target:'当前遭遇的宿主防护',trigger:'实际暴露且进入原媒介规则对抗',
  weight:5,medium:'all',uses:1,cost:'消耗已部署符膜1；不返还',
  duration:'当前遭遇内，直到一次真实规则对抗、替换或遭遇结束',stack:'单防护位，替换而非叠加',
  expiry:'封区、撤离、危机、死亡或被其他防护替换；不带出',carry:false,
  authority:'combat.js applyCombat / resolveEnemy'})
});
export const newRunEffects=(graph,enabled=false)=>({version:RUN_EFFECTS_VERSION,activityId:graph.id,records:[],...(enabled?{preparation:{version:1,choice:null}}:{})});
const ledger=s=>s?.raid?.mode==='procedural'&&s.raid.route?.runEffects;
const lastOpen=s=>ledger(s)?.records?.findLast(r=>r.closed===null);
const rev=s=>s.revision+1;
// Only called after the existing combat:item action actually spends a film.
export function recordFilmWard(s){
 const l=ledger(s),c=s.combat;if(!l||s.raid.status!=='active'||!c)return;
 l.records.push({effectId:'film-ward',version:1,nodeId:s.raid.route.current,eventId:c.eventId,sourceAction:'combat:item',
  acquiredRevision:rev(s),acquiredReceipt:null,clock:c.clock,turn:c.turn,spent:1,filmAfter:s.systems.items.barrier,closed:null});
}
export function closeFilmWard(s,reason,detail=null){
 const r=lastOpen(s);if(!r||s.raid.status!=='active')return;
 r.closed={reason,revision:rev(s),receipt:null,...(detail?{detail}:{})};
}
// Called once from the existing committed raid transaction, never from the HUD.
export function reconcileRunEffects(before,s,action){
 const l=ledger(s);if(!l||before.raid?.status!=='active'&&action!=='raid:route:start')return;
 const r=s.raid,p=r.route,n=before.revision+1,receipt=r.receipts.at(-1),open=lastOpen(s);
 if(open){
  let reason=null;
  if(r.status==='done')reason=p.ending;
  else if(!s.combat||open.nodeId!==p.current)reason='encounter-ended';
  else if(s.combat.wardWeight!==5||s.combat.wardMedium!=='all')reason='ward-cleared';
  if(reason)open.closed={reason,revision:n,receipt:null};
 }
 for(const x of l.records){
  if(x.acquiredReceipt===null)x.acquiredReceipt=receipt;
  if(x.closed?.receipt===null)x.closed.receipt=receipt;
 }
}
const keys=(x,k)=>x&&Object.keys(x).sort().join(',')===k;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
export function validRunEffects(s){
 const r=s.raid,p=r.route,l=p.runEffects;
 // Phase 3.2 V1 and pre-3.4 V2 records remain readable; never invent provenance.
 if(l===undefined)return true;
 if(p.graph.version<2||!keys(l,l.preparation===undefined?'activityId,records,version':'activityId,preparation,records,version')||l.version!==1||l.activityId!==p.graph.id||!Array.isArray(l.records)||l.records.length>r.receipts.length)return false;
 const start=p.eventResults?.[0]?.revision,receiptAt=(n,id)=>integer(n,start,s.revision)&&r.receipts[n-start]===id;
 const reasons=['replaced','consumed','encounter-ended','withdraw','complete','crisis','death','ward-cleared'];
 let prev=null;
 for(const x of l.records){
  if(x.acquiredRevision===s.revision&&s.actionReceipt?.action!=='combat:item')return false;
  if(!keys(x,'acquiredReceipt,acquiredRevision,clock,closed,effectId,eventId,filmAfter,nodeId,sourceAction,spent,turn,version')||
   x.effectId!=='film-ward'||x.version!==1||x.sourceAction!=='combat:item'||x.spent!==1||!integer(x.filmAfter,0,1)||
   !integer(x.clock,0,1e9)||!integer(x.turn,0,1e9)||!receiptAt(x.acquiredRevision,x.acquiredReceipt)||x.acquiredRevision===start||
   prev&&(x.acquiredRevision<=prev.acquiredRevision||!prev.closed||prev.closed.revision>x.acquiredRevision))return false;
  const node=p.graph.nodes.find(n=>n.id===x.nodeId),event=routeEvent(node,p.graph);
  if(!event||event.handler!=='encounter'||event.event!==x.eventId||!p.visited.includes(x.nodeId))return false;
  const result=p.eventResults.find(q=>q.nodeId===x.nodeId);
  if(result&&x.acquiredRevision>=result.revision)return false;
  if(x.closed===null){
   if(r.status!=='active'||p.current!==x.nodeId||s.combat?.eventId!==x.eventId||s.combat.wardWeight!==5||s.combat.wardMedium!=='all'||s.systems.items.barrier!==x.filmAfter||s.combat.clock<x.clock||s.combat.turn<=x.turn)return false;
  }else{
   const c=x.closed;if(!reasons.includes(c.reason)||!receiptAt(c.revision,c.receipt)||c.revision<x.acquiredRevision||result&&c.revision>result.revision)return false;
   if(c.reason==='consumed'){
    const d=c.detail;if(!keys(c,'detail,reason,receipt,revision')||!keys(d,'clock,damage,outcome,turn')||!['blocked','partial','failed'].includes(d.outcome)||!integer(d.damage,0,1e9)||!integer(d.clock,x.clock,1e9)||!integer(d.turn,x.turn+1,1e9))return false;
   }else if(!keys(c,'reason,receipt,revision'))return false;
  }
  prev=x;
 }
 return true;
}
// Nothing here supplies modifiers or legal actions. Show the authoritative ward,
// distinguish legacy/unregistered provenance, and keep carried inventory separate.
export function runEffectsProjection(s){
 const r=s?.raid,p=r?.route;if(r?.mode!=='procedural'||!(p?.graph?.version>=2))return null;
 const l=p.runEffects,open=lastOpen(s),latest=l?.records.at(-1)??null,c=r.status==='active'?s.combat:null;
 const active=c?.wardWeight>0?{weight:c.wardWeight,medium:c.wardMedium,remaining:1,record:open??null}:null;
 const logistics=p.eventResults?.find(x=>['rest','salvage'].includes(x.eventId))??null;
 return {activityId:p.graph.id,tracked:!!l,active,latest,latestClosed:l?.records.findLast(x=>x.closed!==null)??null,logistics,...(l?.preparation?{preparation:l.preparation.choice,preparationEnabled:true}:{}),inventory:s.systems.items.barrier,ended:r.status!=='active'};
}