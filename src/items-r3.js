import {resourceAuthorization,isCanonRescue} from './resource-r2-policy.js';
import {ITEM_CONTENT_VERSION, resourceBooks} from './resource-r2.js';

const target='watch:office:tape';
const start='r3:start';
const goldPlace='r3:gold:place', goldSeal='r3:gold:seal', goldCustody='r3:gold:custody', goldTransfer='r3:gold:transfer';
const redLight='r3:red:light', redOff='r3:red:extinguish', redReturn='r3:red:return', redAutoOff='r3:red:auto-off';
const domain=kind=>kind==='gold'?'goldBox':'redCandle';
const holderSafe=s=>s.systems.death==='alive'&&!s.crisis;
const outside=x=>['cordon','exit'].includes(x.zone);
const invEligible=x=>x.active&&x.zone==='office'&&x.medium==='INACTIVE'&&
 x.source==='LOCATED'&&x.evidence.some(e=>e.id==='medium')&&x.evidence.some(e=>e.id==='record');
const scopeFor=kind=>kind==='gold'?'watch':'regional-rescue';
const availableSeed=(kind,legal)=>legal.includes(kind==='gold'?'inv:enter':'reg:start');

function loan(s, context) {
 if(!context?.item)return null;
 const kind=context.item.kind, book=resourceBooks(s,context);
 const authority=resourceAuthorization(domain(kind), context, s.settlement?.ownerId);
 if(!book||!authority)return null;
 if(kind==='gold'){
  const box=book.gold.vessels[0];
  const source=s.resourcesR.receipts.find(r=>r.detail.assetId===box?.id&&/^r2:gold:fabricate-/.test(r.id));
  if(!box||box.holder!==context.ownerId||box.grams!==200||box.state!=='free'||!source)return null;
  return {entityId:box.id, source:source.id, authority, owner:context.ownerId, grams:box.grams};
 }
 const grant=book.allocation.grant;
 if(grant?.status!=='delivered'||grant.holder!==context.ownerId||grant.quantity!==1||
    grant.sku!=='fixture:r3-red-candle'||grant.sourceUnit!==context.profile.issuer.supplier)return null;
 return {entityId:grant.id, source:'r2:allocation:deliver', authority, owner:context.ownerId, initial:context.item.fuel};
}

export function itemActions(s, context, legal) {
 const a=s.resourcesR?.r3;
 if(context?.role!=='player')return [];
 if(!a)return loan(s,context)&&availableSeed(context.item.kind,legal)?[start]:[];
 if(!holderSafe(s)){
  return legal.filter(id=>/^(reaction:|death:|abandon(?::|$)|suppress$|balance:)/.test(id));
 }
 if(a.kind==='gold'){
  const x=s.investigation;
  if(a.stage==='transferred')return [];
  if(a.stage==='custody')return [goldTransfer];
  if(a.stage==='sealed')return legal.includes('inv:seal')?[goldCustody]:legal.filter(id=>id==='inv:enter');
  const native=legal.filter(id=>id.startsWith('inv:')&&!['inv:contain','inv:capture','inv:seal','inv:pair'].includes(id));
  if(!invEligible(x))return native;
  return [...native,a.stage==='empty'?goldPlace:goldSeal];
 }
 const x=s.regional;
 const native=legal.filter(id=>id.startsWith('reg:')&&!['reg:allocate','reg:candle:light','reg:candle:extinguish'].includes(id));
 if(a.stage==='returned')return native;
 if(a.stage==='lit')return [...native,redOff];
 if(a.stage==='spent')return native;
 if(x.active&&!outside(x)&&x.route==='OFFICIAL'&&x.official.authorized&&x.world.chapter>=172)return [...native,redLight];
 return (!x.active||outside(x))?[...native,redReturn]:native;
}

export function applyItemAction(s, action, context) {
 if(action===start){
  const kind=context.item.kind;
  const authorization=loan(s,context);
  if(!isCanonRescue(context))s.contentVersion=ITEM_CONTENT_VERSION;
  s.resourcesR.r3={kind, scope:scopeFor(kind), ...authorization, stage:kind==='gold'?'empty':'held',
   events:[{id:'r3:'+s.revision, action, tick:s.tick}],
   ...(kind==='gold'?{}:{fuel:authorization.initial,burns:[]})};
  s.journal.push(kind==='gold'?'登记已实际扣料的 200 克试验黄金盒。':'登记测试库存实际交付的一支红色鬼烛。');
  return;
 }
 const a=s.resourcesR.r3;
 if(action===goldPlace){
  a.target=target;
  a.stage='placed';
  s.journal.push('已置入值班室确认的异常磁带。盒仍开放，残余规律仍可传播。');
 }else if(action===goldSeal){
  a.stage='sealed';
  s.investigation.source='CONTAINED';
  s.investigation.escalation='CONTAINED';
  s.journal.push('完成有效封合，隔绝该磁带。已有留痕保留。');
 }else if(action===goldCustody){
  a.stage='custody';
  s.journal.push('建立已封合黄金盒的托管记录。');
 }else if(action===goldTransfer){
  a.stage='transferred';
  a.custodian=context.profile.issuer.supplier;
  s.journal.push('测试托管方签收已占用黄金盒及原关押对象。');
 }else if(action===redReturn){
  a.stage='returned';
  a.custodian=context.profile.issuer.supplier;
  s.journal.push('将原编号借用品及余燃料交还测试供给方。');
 }
}

export function finishItemAction(before,s,action) {
 const a=s.resourcesR?.r3;
 if(!a)return;
 const previous=before.resourcesR?.r3;
 if(action.startsWith('r3:')&&action!==start)a.events.push({id:'r3:'+before.revision,action,tick:s.tick});
 if((previous?.kind==='gold'||action===goldPlace)&&a.stage==='placed'){
  const old=before.investigation,x=s.investigation;
  const leak=(old.playerMark?.remaining??0)>(x.playerMark?.remaining??0)||
   old.npcs.some((n,i)=>(n.mark?.remaining??0)>(x.npcs[i].mark?.remaining??0));
  if(leak){
   a.events.push({id:'r3:leak:'+before.revision, action:'leak', tick:s.tick});
   s.journal.push('未封合处已泄漏：原有标记继续推进。');
  }
  if(!x.active||x.zone!=='office'||!holderSafe(s)){
   a.events.push({id:'r3:fail:'+before.revision, action:'release', tick:s.tick});
   a.stage='empty';
   delete a.target;
   s.journal.push('搬入窗口中断，源头未封存；空盒仍在。');
  }
 }
}

function checkHistory(s,a,context) {
 const actions=a.kind==='gold'?[start,goldPlace,goldSeal,goldCustody,goldTransfer,'leak','release']:
  [start,redLight,redOff,redReturn,redAutoOff];
 const {events}=a;
 if(!Array.isArray(events)||!events.length||events.length>2048||events[0].action!==start||
  new Set(events.map(e=>e.id)).size!==events.length||events.some((e,i)=>!actions.includes(e.action)||
   i>0&&(e.action===start||e.tick<events[i-1].tick)||!Number.isSafeInteger(e.tick)||e.tick>s.tick||
   !/^r3:(?:(?:leak|fail|auto):)?[0-9]+$/.test(e.id)||Number(e.id.split(':').at(-1))>=s.revision))return false;
 if(a.kind==='gold'){
  let stage='empty';
  for(const e of events.slice(1)){
   if(e.action===goldPlace&&stage==='empty')stage='placed';
   else if(e.action===goldSeal&&stage==='placed')stage='sealed';
   else if(e.action===goldCustody&&stage==='sealed')stage='custody';
   else if(e.action===goldTransfer&&stage==='custody')stage='transferred';
   else if(e.action==='release'&&stage==='placed')stage='empty';
   else if(!(e.action==='leak'&&stage==='placed'))return false;
  }
  return a.stage===stage&&a.target===(stage==='empty'?undefined:target)&&
   (stage!=='placed'||invEligible(s.investigation)&&holderSafe(s))&&
   (!['sealed','custody','transferred'].includes(stage)||s.investigation.source==='CONTAINED')&&
   (!['custody','transferred'].includes(stage)||s.investigation.resolution==='Contained')&&
   a.custodian===(stage==='transferred'?context.profile.issuer.supplier:undefined);
 }
 let remaining=a.initial, last=events[0].tick;
 if(!['held','lit','spent','returned'].includes(a.stage)||!Array.isArray(a.burns)||a.burns.length>a.initial)return false;
 const burnIds=new Set();
 let eventIndex=1, lit=false, returned=false;
 for(const w of a.burns){
  if(!/^r3:burn:\d+$/.test(w.id)||Number(w.id.split(':').at(-1))>=s.revision||burnIds.has(w.id))return false;
  burnIds.add(w.id);
  if(!Number.isSafeInteger(w.tick)||w.tick<=last||w.tick>s.tick||w.before!==remaining||
   w.base!==1||(w.extra!==0&&w.extra!==2)||w.after!==remaining-1-w.extra||w.after<0||
   !/^(r3:red:light|reg:[a-z:0-9_-]+)$/i.test(w.action)||outside(w)||
   !Array.isArray(w.covered)||w.covered[0]!=='player'||new Set(w.covered).size!==w.covered.length||
   w.covered.some(id=>!['player','shop','house','tong'].includes(id)))return false;
  const c=w.contact;
  if(c===null?w.extra!==0:(!c||c.source!=='regional:knocking'||!Array.isArray(c.subjects)||
   !c.subjects.length||c.subjects.some(id=>!w.covered.includes(id))||c.applied!==(w.extra===2)||
   !['reg:discover','reg:execute','reg:withdraw','reg:move:cordon','reg:move:exit'].includes(w.action)))return false;
  while(eventIndex<events.length){
   const e=events[eventIndex];
   if(e.tick>w.tick||e.tick===w.tick&&e.action===redAutoOff)break;
   if(e.action===redLight&&!lit&&!returned&&remaining>0)lit=true;
   else if([redOff,redAutoOff].includes(e.action)&&lit&&remaining>0)lit=false;
   else return false;
   eventIndex++;
  }
  if(!lit||(w.action===redLight)!==events.some(e=>e.action===redLight&&e.tick===w.tick))return false;
  remaining=w.after;last=w.tick;
 }
 if(events.filter(e=>e.action===redLight).length!==a.burns.filter(w=>w.action===redLight).length)return false;
 for(const e of events.slice(eventIndex)){
  if(remaining>0&&lit&&!returned&&[redOff,redAutoOff].includes(e.action))lit=false;
  else if(e.action===redReturn&&!lit&&!returned&&remaining>0)returned=true;
  else return false;
 }
 const stage=remaining===0?'spent':returned?'returned':lit?'lit':'held';
 return !Object.hasOwn(a,'window')&&a.fuel===remaining&&a.stage===stage&&
  a.custodian===(returned?context.profile.issuer.supplier:undefined)&&
  (a.stage!=='lit'||s.regional.active&&!outside(s.regional)&&holderSafe(s));
}

export function validItemsR3(s, context) {
 const a=s?.resourcesR?.r3;
 if(!a)return !Object.hasOwn(s?.resourcesR??{},'r3');
 try{
  const auth=loan(s,context);
  return !!auth&&a.kind===context.item.kind&&a.scope===scopeFor(a.kind)&&
   Object.entries(auth).every(([k,v])=>JSON.stringify(a[k])===JSON.stringify(v))&&checkHistory(s,a,context);
 }catch{return false;}
}
