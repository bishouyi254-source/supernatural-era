// Evidence for the existing five-node commission, not a second activity state.
// No payout or procurement entitlement is created by a seal receipt here.
export const newRaidAudit=(legacySeals=0)=>({version:1,legacySeals,risk:null,seals:[],kit:false});
const id=(s,serial,suffix)=>`${s.settlement?.ownerId}:raid:${serial}:${suffix}`;
export function initializeRaidAudit(s){
 const r=s.raid;if(r?.status!=='active'||r.audit)return;
 r.audit=newRaidAudit(r.contained);
 // The old build prepaid the rush cargo. Missing historical proof never vests it.
 if(r.choice==='rush')r.cargo=r.contained;
}
export function recordRaidRisk(s,outcome,exposed,intent){
 if(exposed&&!intent?.simulation)recordShadowExposure(s,outcome);
 const r=s.raid,c=s.combat;
 if(!exposed||intent?.simulation||r?.status!=='active'||r.node!==1||r.choice!=='rush'||!r.audit||r.audit.risk||c?.eventId!=='echo')return;
 r.audit.risk={id:id(s,r.serial,'risk:echo'),event:'echo',node:1,clock:c.clock,turn:c.turn,outcome};
 r.cargo++;
 s.journal.push('抢运核验：实际暴露源头窗口已处理；额外运输物资＋1，不要求身体受伤。');
}
export function recordRaidSeal(s){
 const r=s.raid,c=s.combat;
 r.audit.seals.push({id:id(s,r.serial,'seal:'+r.node),node:r.node,event:c.eventId,turn:c.turn,clock:c.clock});
}
export function validRaidAudit(s,serial,choice,contained,audit){
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 if(typeof s.settlement?.ownerId!=='string'||!audit||audit.version!==1||!int(audit.legacySeals,0,2)||!Array.isArray(audit.seals)||typeof audit.kit!=='boolean'||audit.kit&&contained!==2||audit.seals.length+audit.legacySeals!==contained)return false;
 const v=audit.risk;
 if(v!==null&&(!v||choice!=='rush'||v.id!==id(s,serial,'risk:echo')||v.event!=='echo'||v.node!==1||!int(v.clock,1,1e9)||!int(v.turn,1,1e9)||!['blocked','partial','failed'].includes(v.outcome)))return false;
 return new Set(audit.seals.map(x=>x?.node)).size===audit.seals.length&&audit.seals.every(x=>x&&[1,3].includes(x.node)&&x.event===(x.node===1?'echo':'shadow')&&x.id===id(s,serial,'seal:'+x.node)&&int(x.turn,2,1e9)&&int(x.clock,1,1e9)&&!(audit.legacySeals===1&&x.node===1));
}

// Separate from the original rush ledger, which awards cargo.
const exposureId = route => route.graph.id + ':b1:shadow-exposed:exposure';
function recordShadowExposure(s,outcome) {
 const {raid,combat} = s;
 const route = raid?.route;
 if (raid?.status !== 'active' || route?.graph.version !== 3 ||
     route.current !== 'b1' || combat?.eventId !== 'shadow' || route.exposure !== null ||
     !route.graph.nodes.some(node=>node.id==='b1'&&node.template==='shadow-exposed')) return;
 route.exposure = {
  id:exposureId(route), nodeId:'b1', eventId:'shadow-exposed', eventVersion:1,
  clock:combat.clock, turn:combat.turn, outcome, revision:null, receiptId:null
 };
}

export function finalizeShadowExposure(before,after) {
 const route = after.raid?.route;
 const record = route?.exposure;
 if (record && record.receiptId === null && before.raid?.route?.exposure === null) {
  record.revision = before.revision + 1;
  record.receiptId = after.raid.receipts.at(-1);
 }
}

export function validShadowExposure(s) {
 const {route,receipts} = s.raid;
 if (route.graph.version !== 3) return !Object.hasOwn(route,'exposure');
 const record = route.exposure;
 if (record === null) return true;
 if (!record || Object.keys(record).sort().join(',') !==
     'clock,eventId,eventVersion,id,nodeId,outcome,receiptId,revision,turn') return false;
 const entered = route.visited?.includes('b1');
 const start = route.eventResults?.[0]?.revision;
 const sealed = route.eventResults?.find(row=>row.nodeId==='b1');
 return entered && record.id===exposureId(route) && record.nodeId==='b1' &&
  record.eventId==='shadow-exposed' && record.eventVersion===1 &&
  ['blocked','partial','failed'].includes(record.outcome) &&
  Number.isSafeInteger(record.clock) && record.clock>=1 &&
  Number.isSafeInteger(record.turn) && record.turn>=1 &&
  Number.isSafeInteger(record.revision) && record.revision>start+1 &&
  record.revision<=s.revision && (!sealed||record.revision<sealed.revision) &&
  typeof record.receiptId==='string' && receipts?.[record.revision-start]===record.receiptId;
}
