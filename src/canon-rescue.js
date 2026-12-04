import {REGIONAL_RESCUE_EVENT} from './event-registry.js';
import {sourceRecord,sourceChapters} from './canon-provenance.js';

// This is a signed scope for one isolated adaptation, separate from formal approval.
export const CANON_RESCUE_VERSION = 5;
export const CANON_RESCUE_APPROVAL = Object.freeze({
 id:'R5-ISOLATED-REGIONAL-R1-D',
 event:REGIONAL_RESCUE_EVENT.source,
 sources:Object.freeze(['W118','R5-W172','R5-W176']),
 claims:Object.freeze({
  identity:'existing regional rescue chapter',
  rule:'existing regional / R.3 red protection',
  values:'existing R.3 4 or 6 fuel',
  acquisition:'existing isolated R1-B/R1-D allocation',
  ownership:'matching test participant and issued entity'
 }),
 scope:'isolated', formal:false
});
const native = new Set([
 REGIONAL_RESCUE_EVENT.entryAction,'reg:refuse','reg:resume','reg:observe','reg:contact','reg:authorize','reg:wait','reg:next',
 'reg:discover','reg:verify-rule','reg:map','reg:route','reg:execute','reg:pause','reg:withdraw','reg:report',
 'reg:choose:OFFICIAL','reg:choose:INDEPENDENT','reg:choose:PERIPHERAL',
 'reg:tong:contact','reg:tong:ESCORT','reg:tong:PROTECT_CURRENT','reg:candle:observe',
 'reg:rope:observe','reg:death:verify','reg:rope:report','reg:residence',
 'reg:cast:player-eye','death:commit','suppress','abandon:player-eye'
]);
for(const zone of ['cordon','road','hotpot','shops','building','junction','exit'])native.add('reg:move:'+zone);
for(const group of ['shop','house','tong']){
 native.add('reg:share:'+group);
 for(const plan of ['CANDLE','AVOIDANCE','TONG','SPIRIT'])native.add('reg:plan:'+group+':'+plan);
}
const resources = new Set(['r2:open','r2:allocation:request','r2:allocation:approve','r2:allocation:reserve',
 'r2:allocation:deliver','r3:start','r3:red:light','r3:red:extinguish','r3:red:return']);
export const canonRescueActionIds=Object.freeze([...native,...resources]);

function signedSource(action){
 if(!resources.has(action))return CANON_RESCUE_APPROVAL.event;
 return action.startsWith('r3:')?'item.candle-red':'resource.hq';
}

export function rescueAdmission(action,state,context,legal){
 const record=sourceRecord(signedSource(action));
 if(!record||!record.tags.includes('G1')||record.claims.identity.tag==='G2'||
    !CANON_RESCUE_APPROVAL.sources.every(id=>sourceChapters.some(source=>source.id===id)))return false;
 if(!legal.includes(action)||(!native.has(action)&&!resources.has(action)))return false;
 if(state.settlement?.ownerId!==context.ownerId||state.contentVersion!==CANON_RESCUE_VERSION)return false;
 if(context.role!=='player'&&!['r2:allocation:approve','r2:allocation:reserve','r2:allocation:deliver'].includes(action))return false;
 if(action.startsWith('reg:plan:')&&action.endsWith(':CANDLE')&&!state.resourcesR?.r3)return false;
 if(action.startsWith('r2:')&&(state.regional.started||state.regional.declined))return false;
 // Committed stock must be registered before leaving the allocation desk.
 if(['reg:start','reg:refuse'].includes(action)&&!state.resourcesR?.r3&&
    state.resourcesR?.receipts.some(r=>r.id==='r2:allocation:reserve'))return false;
 return true;
}
