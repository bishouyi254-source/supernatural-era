import {sourceRecord,sourceForRoute} from './canon-provenance.js';
import {isCanonRescue} from './resource-r2-policy.js';
import {CANON_RESCUE_VERSION} from './canon-rescue.js';

export const FUTURE_CONTENT_VERSION=4;
const owner='phase-r4-canon-review';
const contexts=new WeakSet();
export function canonFixtureContext(){
 const context=Object.freeze({ownerId:owner});
 contexts.add(context);
 return context;
}
export const isCanonContext=context=>!!context&&contexts.has(context);

export function validCanonDomain(state,context){
 if(!state)return false;
 if(isCanonRescue(context))return state.contentVersion===CANON_RESCUE_VERSION&&state.version===2&&
  state.settlement?.ownerId===context.ownerId&&!state.regional?.official?.issued&&
  state.systems?.items?.barrier===0&&state.v1?.items?.film===0&&
  Array.isArray(state.spirits)&&state.spirits.every(g=>g.sourceId==='eye'&&g.id==='player-eye');
 if(!isCanonContext(context))return ![FUTURE_CONTENT_VERSION,CANON_RESCUE_VERSION].includes(state.contentVersion);
 return state.contentVersion===FUTURE_CONTENT_VERSION&&state.version===2&&
  state.settlement?.ownerId===owner&&!Object.hasOwn(state,'resourcesR');
}

const entrypoints=Object.freeze({
 'inv:enter':'activity.watch','inv:capture':'spirit.watch','door:enter':'activity.door','door:drive':'spirit.door',
 'enter:echo':'activity.echo','enter:shadow':'activity.shadow','enter:officer':'spirit.officer','enter:eye':'spirit.eye',
 'raid:start':'activity.raid','raid:route:start':'activity.procedural-raid',
 'combat:item':'legacy.film','reaction:item':'legacy.film','v1:buy:film':'legacy.film',
 'v1:item:film':'legacy.film','v1:facility:isolation':'legacy.isolation','raid:salvage':'legacy.film',
 'raid:kit':'legacy.film','balance:medium':'legacy.film','second:match:medium':'legacy.film',
 'raid:finish':'legacy.raid-reward','raid:buy:gold':'reward.raid-supply-credit',
 'r2:open':'resource.hq','r3:start':'item.gold-box'
});

// R.4 establishes the review boundary. A later authorized integration must
// bind an exact source record, an engine action and its owned subjects here.
const signedApprovals=Object.freeze({});

export function canonAdmission(action, state, nativeActions){
 const routePrefix='raid:route:choose:';
 const node=typeof action==='string'&&action.startsWith(routePrefix)?state?.raid?.route?.graph?.nodes?.find(n=>n.id===action.slice(routePrefix.length)):null;
 const record=node?sourceForRoute(node.template):Object.hasOwn(entrypoints,action)?sourceRecord(entrypoints[action]):null;
 const id=record?.id??null;
 if(!record)return {id,allowed:false,reason:'unregistered'};
 if(record.claims.identity.tag==='G2')return {id,allowed:false,reason:'legacy-only'};
 if(record.claims.identity.tag==='U')return {id,allowed:false,reason:'unverified'};
 if(!Object.hasOwn(signedApprovals,action))return {id,allowed:false,reason:'approval-required'};
 const approved=signedApprovals[action];
 if(approved.source!==record.id||record.formalApproval!==approved.id||
  !['identity','rule','values','acquisition','ownership'].every(key=>record.claims[key].approval===approved.id)){
  return {id,allowed:false,reason:'approval-required'};
 }
 if(!nativeActions.includes(action))return {id,allowed:false,reason:'engine-unavailable'};
 if(!approved.owns(state))return {id,allowed:false,reason:'ownership'};
 return {id,allowed:true,reason:'approved'};
}
export const canonActions=(state,nativeActions)=>nativeActions.filter(a=>canonAdmission(a,state,nativeActions).allowed);
