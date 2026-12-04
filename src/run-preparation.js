import {routeEvent} from './event-registry.js';

// Approved Phase 3.4.2 preparation descriptors; B/C/E/G are not registered.
export const PREPARATION_VERSION=1;
export const PREPARATION_REGISTRY=Object.freeze({
 D:Object.freeze({id:'energy-reserve',version:1,name:'应急能量储备',description:'放弃本次即时后勤；下一遭遇原合法能力完整付费、正常结算且没有原能量返还后恢复1能量（上限3）。',uses:1}),
 F:Object.freeze({id:'field-recovery',version:1,name:'非致命现场回稳',description:'放弃本次即时后勤；下一遭遇首次真实身体损伤，原死亡与危机处理完成且仍存活后恢复8身体（上限100）。',uses:1})
});
export const PREP_ACTION='raid:route:prepare:';
const prep=s=>s?.raid?.mode==='procedural'?s.raid.route?.runEffects?.preparation:null;
const keys=(x,k)=>x&&Object.keys(x).sort().join(",")===k;
const int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export const paidCost=a=>a==='combat:combo'||a.startsWith('combat:cover:')?2:/^combat:(ability|focus):[^:]+$/.test(a)?1:0;
export function preparationLocation(s){
 const r=s.raid,p=r?.route,l=prep(s);
 if(!l||l.choice!==null||r.status!=='active'||r.choice!==null||r.contained!==1||s.combat||s.crisis||s.systems.death!=='alive'||!p.completed.includes(p.current))return null;
 const from=p.graph.nodes.find(n=>n.id===p.current);
 const event=routeEvent(from,p.graph);
 if(from?.layer!==1||!event||event.exposed||!r.audit.seals.some(x=>x.node===1&&x.event===event.event))return null;
 const next=p.graph.edges.filter(x=>x.from===p.current).map(x=>p.graph.nodes.find(n=>n.id===x.to));
 const rest=next.find(n=>n.template==='rest'&&n.layer===2);if(!rest)return null;
 const target=p.graph.edges.filter(x=>x.from===rest.id).map(x=>p.graph.nodes.find(n=>n.id===x.to)).find(n=>n.layer===3);if(!target)return null;
 return {from,rest,target};
}
export function preparationOptions(s,preview){
 const x=preparationLocation(s);if(!x)return [];
 const paid=s.energy===3&&preview?preview(x.target).filter(a=>paidCost(a)>0):[];
 return [...(paid.length?['D']:[]),'F'].slice(0,2).map(k=>({key:k,...PREPARATION_REGISTRY[k],action:PREP_ACTION+k,paid:k==='D'?paid:[]})).concat({key:'decline',name:'放弃后勤',action:PREP_ACTION+'decline',paid:[]});
}
// Called after authority has accepted the action, before visiting the existing rest slot.
export function acquirePreparation(s,key,preview){
 const x=preparationLocation(s),o=preparationOptions(s,preview).find(v=>v.key===key);if(!x||!o)throw Error('preparation no longer eligible');
 const r=s.raid,p=r.route;
 prep(s).choice={key,effectId:key==='decline'?null:o.id,version:1,nodeId:x.rest.id,sourceNode:x.from.id,targetNode:x.target.id,sourceEvent:'rest',
  sealId:r.audit.seals[0].id,activityId:p.graph.id,acquiredRevision:s.revision+1,acquiredReceipt:null,eligibility:{energy:s.energy,paid:o.paid},remaining:key==='decline'?0:1,closed:null};
 return x.rest;
}
const currentChoice=s=>prep(s)?.choice;
export function markPreparationDamage(s,lifeBefore,damage){
 const q=currentChoice(s),r=s.raid,c=s.combat;
 if(!q||q.key!=='F'||q.remaining!==1||r.status!=='active'||r.route.current!==q.targetNode||!c||damage<=0||q.pendingHit)return;
 q.pendingHit={lifeBefore,lifeAfter:Math.max(0,lifeBefore-damage),damage,clock:c.clock,turn:c.turn,eventId:c.eventId};
}
function close(q,reason,rev,receipt,detail=null){q.remaining=0;q.closed={reason,revision:rev,receipt,...(detail?{detail}:{})};delete q.pendingHit;}
// This runs inside advanceProcedural, AFTER original harm, mental return and terminal decision.
// It cannot authorize actions, restore a terminal host, or grant inventory.
export function settlePreparation(before,s,action,used){
 const q=currentChoice(s);if(!q)return;
 const r=s.raid,p=r.route,rev=before.revision+1,receipt=r.receipts.at(-1);
 if(q.acquiredReceipt===null)q.acquiredReceipt=receipt;
 if(q.key==='decline'||q.remaining!==1)return;
 if(r.status==='done'||s.systems.death!=='alive'||s.crisis||s.life<=0){close(q,p.ending??'crisis',rev,receipt,q.pendingHit?{hit:q.pendingHit}:null);return;}
 if(before.raid?.route?.current===q.targetNode&&!s.combat){close(q,'encounter-ended',rev,receipt);return;}
 if(p.current!==q.targetNode||!s.combat)return;
 if(q.key==='D'){
  const cost=paidCost(action),ids=Array.isArray(used)?used:used?[used]:[];
  // Exact full original cost (including combo/cover), actual used instances,
  // and unchanged original mental charges rule out existing refunds.
  if(cost&&before.combat&&ids.length===(action==='combat:combo'?2:1)&&
    (action==='combat:combo'||action.endsWith(':'+ids[0]))&&before.energy>=cost&&s.energy===before.energy-cost&&s.traits.mentalCharges===before.traits.mentalCharges){
   const original=s.energy;s.energy=Math.min(3,original+1);close(q,'consumed',rev,receipt,{action,cost,used:ids,energyBefore:before.energy,originalAfter:original,after:s.energy});s.journal.push('应急能量储备：原能力全额扣付并正常结算后，行动能量＋1；本轮凭证耗尽。');
  }
 }else if(q.key==='F'&&q.pendingHit){
  const hit=q.pendingHit,original=s.life;s.life=Math.min(100,original+8);close(q,'consumed',rev,receipt,{action,hit,originalAfter:original,after:s.life});s.journal.push('非致命现场回稳：实际受伤及原危机/死亡检查完成，身体＋'+(s.life-original)+'；伤害记录不回退。');
 }
}
export function validPreparation(s,context){
 const r=s.raid,p=r.route,l=prep(s);if(!Object.hasOwn(p.runEffects??{},'preparation'))return true;if(!l)return false;
 if(context?.runPreparation!==true||p.graph.version<2||l.version!==1||!Object.hasOwn(l,'choice')||Object.keys(l).length!==2)return false;
 const q=l.choice;if(q===null)return true;
 if(!keys(q,'acquiredReceipt,acquiredRevision,activityId,closed,effectId,eligibility,key,nodeId,remaining,sealId,sourceEvent,sourceNode,targetNode,version')||!['D','F','decline'].includes(q.key)||q.version!==1||q.effectId!==(q.key==='decline'?null:PREPARATION_REGISTRY[q.key].id)||q.activityId!==p.graph.id||q.sourceEvent!=='rest'||r.choice!==null||!int(q.remaining,0,1)||q.pendingHit!==undefined)return false;
 const from=p.graph.nodes.find(n=>n.id===q.sourceNode),node=p.graph.nodes.find(n=>n.id===q.nodeId),target=p.graph.nodes.find(n=>n.id===q.targetNode);
 const source=routeEvent(from,p.graph);
 if(from?.layer!==1||!source||source.exposed||node?.template!=='rest'||node?.layer!==2||target?.layer!==3||!p.graph.edges.some(e=>e.from===from.id&&e.to===node.id)||!p.graph.edges.some(e=>e.from===node.id&&e.to===target.id)||!p.completed.includes(node.id)||p.visited.indexOf(node.id)!==p.visited.indexOf(from.id)+1||r.audit.seals[0]?.id!==q.sealId)return false;
 const er=p.eventResults.find(x=>x.nodeId===node.id),start=p.eventResults[0].revision,receiptAt=(rev,id)=>int(rev,start,s.revision)&&r.receipts[rev-start]===id;
 if(!er||!keys(q.eligibility,'energy,paid')||er.selection!==q.key||er.revision!==q.acquiredRevision||er.receiptId!==q.acquiredReceipt||!receiptAt(q.acquiredRevision,q.acquiredReceipt)||!q.eligibility||!int(q.eligibility.energy,0,3)||er.before.energy!==q.eligibility.energy||!Array.isArray(q.eligibility.paid)||q.eligibility.paid.length>64||q.eligibility.paid.some(a=>typeof a!=='string'||!paidCost(a))||q.key==='D'&&(q.eligibility.energy!==3||!q.eligibility.paid.length)||q.key!=='D'&&q.eligibility.paid.length)return false;
 if(q.acquiredRevision===s.revision&&s.actionReceipt?.action!==PREP_ACTION+q.key)return false;
 if(q.key==='decline')return q.remaining===0&&q.closed===null;
 if(q.closed===null)return q.remaining===1&&r.status==='active'&&(p.current===q.nodeId&&!s.combat||p.current===q.targetNode&&s.combat?.eventId===target.template);
 const c=q.closed;if(q.remaining!==0||!['consumed','encounter-ended','withdraw','complete','crisis','death'].includes(c.reason)||!receiptAt(c.revision,c.receipt)||c.revision<q.acquiredRevision)return false;
 if(c.reason==='consumed'){
  const d=c.detail,done=p.eventResults.find(x=>x.nodeId===q.targetNode);if(!keys(c,'detail,reason,receipt,revision')||!d||!p.visited.includes(q.targetNode)||c.revision<=q.acquiredRevision||done&&c.revision>=done.revision||c.revision===s.revision&&s.actionReceipt?.action!==d.action)return false;
  if(q.key==='D')return keys(d,'action,after,cost,energyBefore,originalAfter,used')&&paidCost(d.action)===d.cost&&d.cost>0&&Array.isArray(d.used)&&d.used.length===(d.action==='combat:combo'?2:1)&&int(d.energyBefore,d.cost,3)&&d.originalAfter===d.energyBefore-d.cost&&d.after===Math.min(3,d.originalAfter+1);
  const h=d.hit;return keys(d,'action,after,hit,originalAfter')&&keys(h,'clock,damage,eventId,lifeAfter,lifeBefore,turn')&&h.eventId===target.template&&int(h.lifeBefore,1,100)&&int(h.damage,1,1e9)&&h.lifeAfter===Math.max(0,h.lifeBefore-h.damage)&&h.lifeAfter>0&&int(d.originalAfter,1,100)&&d.after===Math.min(100,d.originalAfter+8);
 }
 if(c.reason==='encounter-ended')return !!p.eventResults.find(x=>x.nodeId===q.targetNode&&x.revision===c.revision&&!c.detail);
 return r.status==='done'&&c.reason===p.ending;
}
export const preparationProjection=s=>prep(s)?.choice??null;
