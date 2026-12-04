import {isCanonRescue} from './resource-r2-policy.js';
import {proceduralProjection,isProcedural} from './procedural-raid.js';
import {available,validate,upgrade} from './engine.js';
import {activityProjection,schoolArchived,citySetupArchived,shouldShowRaid} from './adventure-lifecycle.js';
import {recordedResult} from './encounter-outcomes.js';
import {raidNodes} from './raid.js';
import {sourceForActivity} from './canon-provenance.js';

// Static presentation metadata only. Entry authorization always comes from
// the current engine available() list. No progress, rewards or saves live here.
const make=(id,city,name,type,coverage,target,entries,extra={})=>Object.freeze({
 id,city,name,type,coverage,target,entryActions:Object.freeze(entries),...extra
});
const integrated='integrated',registered='registered-only',existing='existing-entry',location='location-only';
const place=(id,city,name,art)=>make(id,city,name,'未知',location,null,[],{art});
const rows=[
 make('school','dachang','第七高中 · 旧教学楼','主线',integrated,'七中现场',['school:start','school:outside','school:join'],{art:'school',key:'school',historyPage:'七中记录',lifecycle:'school',subentries:Object.freeze(['school:engage-audio'])}),
 make('village','dachang','黄岗村','主线',existing,'黄岗村现场',['hg:enter'],{art:'village',key:'village',historyPage:'撤离与交接',lifecycle:'village',preparation:Object.freeze(['hg:prep:participants','hg:prep:intel'])}),
 place('estate','dachang','观江小区','estate'),place('temple','dachang','弘法寺','temple'),
 place('cemetery','dahai','福寿园','cemetery'),place('pearl','dahai','明珠大厦','pearl'),
 place('headquarters','dajing','总部',null),place('training','dajing','培训基地','training'),place('peace','dajing','平安大厦','peace'),
 place('house','dadong','王家古宅','house'),place('ningan','dadong','宁安大厦',null),
 place('post','dahan','鬼邮局','post'),place('moon','dachuan','明月小区','moon'),place('room301','dachuan','301室','room301'),
 make('watch','dachang','废弃值班室 · 游戏原创','支线',integrated,'调查现场',['inv:enter'],{key:'investigation',historyPage:'调查档案',lifecycle:'investigation'}),
 make('door','dachang','C-017 公寓 · 游戏原创','支线',integrated,'公寓现场',['door:enter'],{key:'doorCase',historyPage:'公寓档案',lifecycle:'door'}),
 make('echo','dachang','接线室 · 游戏原创','支线',integrated,'活动详情:echo',['enter:echo'],{generic:true,historyPage:'结算历史'}),
 make('mall','dachang','歇业商场 · 已有案件','主线',existing,'商场现场',['mall:enter','mall:resume-handoff'],{key:'mall',historyPage:'商场档案',lifecycle:'mall'}),
 make('raid','dachang','住宅区 · 运输封锁','支线',integrated,'灵异挑战',['raid:start'],{key:'raid',historyPage:'灵异挑战',lifecycle:'raid'}),
 make('chapter-legacy','dachang','七中之夜 · 旧简化章节','主线',integrated,'活动详情:chapter-legacy',['chapter:inside','chapter:perimeter','chapter:elsewhere'],{key:'chapter',historyPage:'剧情',lifecycle:'chapter'}),
 make('dachang','dachang','大昌市 · 城市生活与准备','主线',integrated,'城市生活',['dc:start'],{key:'dachang',historyPage:'城市档案',lifecycle:'dachang'}),
 ...[['shadow','住宅区 · 熄灯后的影子'],['blood','商场余波 · 渗血媒介'],['headless','黄岗村外围 · 脱离的影']].map(([id,name])=>make(id,'dachang',name,'支线',integrated,'活动详情:'+id,['enter:'+id],{generic:true,historyPage:'结算历史'})),
 ...[['mall','歇业商场'],['club','小强俱乐部'],['village','黄岗村']].map(([id,name])=>make('journey-'+id,'dachang',name+' · 旧简化路线','主线',registered,'后续章节',['journey:'+id],{journey:id,lifecycle:'journey'})),
 make('city','dachang','城市事件 · 旧简化路线','主线',registered,'城市事件',['city:start','city:return'],{key:'city',lifecycle:'city'}),
 make('bus','unknown','异常道路与交通记录','主线',registered,'异常道路',['bus:signal','bus:track','bus:board'],{key:'bus',lifecycle:'bus'}),
 make('social','dachang','小强俱乐部 · 个人事务','主线',registered,'小强俱乐部',['social:start','social:club:enter','social:conflict:start','social:human:enter'],{key:'social',lifecycle:'social'}),
 make('reunion','dachang','城市回归','主线',registered,'城市回归',['rj:start','rj:resume'],{key:'reunion',lifecycle:'reunion'}),
 make('regional','dachang','区域救援','主线',registered,'区域救援',['reg:start','reg:resume'],{key:'regional',lifecycle:'regional'}),
 make('mirror','unknown','古宅与镜面调查','主线',registered,'古宅现场',['gm:start','gm:enter'],{key:'ghostMirror',lifecycle:'mirror'}),
 make('city-crisis','dachang','大昌市危机','主线',registered,'城市态势',['cc:start','cc:resume'],{key:'cityCrisis',lifecycle:'city-crisis'}),
 make('hungry','dachang','饿死鬼城市事件','主线',registered,'危机现场',['he:start','he:resume'],{key:'hungry',lifecycle:'hungry'}),
 make('finale','dachang','终局现场','主线',registered,'终局现场',['ff:start','ff:resume'],{key:'finale',lifecycle:'finale'}),
 make('postwar','dachang','战后大昌市','主线',registered,'战后大昌市',['pw:start','pw:resume'],{key:'postwar',lifecycle:'postwar'}),
 make('identity','unknown','赵磊事件','主线',registered,'赵磊事件',['ic:start','ic:resume'],{key:'identityCase',lifecycle:'identity'}),
 make('transit','unknown','公交后段','主线',registered,'公交现场',['tr:start'],{key:'bus',lifecycle:'transit'}),
 make('contract','unknown','鬼橱契约与调查','主线',registered,'鬼橱首页',['cx:start'],{key:'contractCase',preparation:Object.freeze(['cx:wait-route'])}),
 make('advanced-hungry','dachang','初生同源媒介 · 旧高级路线','支线',registered,'高级路线',['advanced:hungry:seek'],{key:'advanced'}),
 make('evolution','unknown','高级路线 · 鬼差同源方案','支线',registered,'规则压制',['evo:officer:start'],{key:'evolution',lifecycle:'evolution'})
];
export const ACTIVITY_REGISTRY=Object.freeze(rows);
export const ACTIVITY_STATUS=Object.freeze({available:'可进入',active:'进行中',resumable:'可恢复',restricted:'受限制',archived:'历史已归档',locked:'未解锁',unimplemented:'未开发地点',empty:'未载入角色'});
const unavailableReason=(s,life,d)=>{
 if(!s)return '需要先创建角色或载入有效格式2存档。';
 if(d.coverage===location)return '仅有地点参考，尚未开发实际活动入口。';
 if(s.systems?.death!=='alive')return '死亡状态或死亡反应窗口；先处理原有合法行动。';
 if(s.crisis)return '复苏危机尚未处理；目录不会清除危机。';
 if(d.id==='raid'){
  if(s.raid?.status==='active')return '当前运输委托仍在进行；恢复原活动，不重新开始。';
  if(s.raid?.serial>=3&&s.raid.status!=='active')return '现有三份运输委托额度已用尽；历史与源头后果仍保留。';
  if(s.combat||s.scene!=='hub'||life.legacy)return '当前现场或旧活动占用／受限制；需按原流程处理，不会清除持续后果。';
  if(s.g1c?.events.some(e=>e.type==='lost-control')||s.g1d?.events.some(e=>e.type==='lost-control'))return '存在原有失控记录限制，不能开始新委托。';
  return '现有引擎没有提供 raid:start，不能开始新委托。';
 }
 if(d.id==='school'&&schoolArchived(s))return '七中已经合法归档；只能查看历史或执行原有后续。';
 if(d.id==='chapter-legacy'&&s.chapter.completed)return '章节已经完成；旧入口不重新开始。';
 if(d.id==='dachang'&&!s.dachang.started&&(!s.chapter.completed||s.school.started&&!s.school.playerEscaped&&!(s.school.canonResolved&&!s.school.participated)))return '七中个人路线／校外世界进程尚未完成，不能开始城市准备。';
 if(d.id==='door'&&s.doorCase.sealed)return '门媒介已封存；原规则不重新提供 door:enter。';
 if(d.generic&&s.outcomes[d.id])return '已有该事件真实处理结果，原普通入口不重新开放。';
 if(s.combat||s.raid?.status==='active'||['active','awaiting-archive','awaiting-settlement','restricted'].includes(life.phase))return '当前活动或阶段限制存在；以现有引擎提供的行动为准。';
 return '现有引擎尚未提供该活动的进入行动；旧章节前置条件仍有效。';
};
function facts(s,d,life){
 if(!s||d.coverage===location)return {active:false,history:false,resume:false};
 const x=d.key?s[d.key]:null;
 if(d.id==='raid')return {active:s.raid?.status==='active',history:s.raid?.status==='done'||!!s.raid?.history?.length,resume:s.raid?.status==='active'};
 if(d.id==='school')return {active:!!s.school.active,history:schoolArchived(s),resume:life.id==='school'};
 if(d.id==='dachang')return {active:false,history:citySetupArchived(s),resume:s.dachang.started&&!citySetupArchived(s)&&life.id==='dachang'};
 if(d.id==='chapter-legacy')return {active:life.id==='chapter',history:!!s.chapter.completed&&!s.school.started,resume:life.id==='chapter'};
 if(d.generic){const active=s.raid?.status!=='active'&&s.scene===d.id;return {active,history:!!(recordedResult(s,d.id)||s.outcomes[d.id]),resume:active};}
 if(d.journey){const active=s.journey.active===d.journey,chapter=s.journey.chapters[d.journey];return {active,history:!!chapter?.completed,resume:active||!!(chapter?.stage&&!chapter.completed)};}
 if(d.id==='transit')return {active:!!s.bus.transit.started&&!s.bus.transit.completed,history:!!s.bus.transit.completed,resume:life.id==='transit'};
 if(d.id==='bus')return {active:!!s.bus.active&&!s.bus.transit.started,history:!!s.bus.completed&&!s.bus.transit.started,resume:life.id==='bus'};
 if(d.id==='advanced-hungry')return {active:x.hungryFate==='encounter',history:!!x.hungryFate&&x.hungryFate!=='encounter',resume:x.hungryFate==='encounter'};
 if(d.id==='evolution')return {active:!!x.encounter?.active,history:false,resume:!!x.encounter?.active};
 if(d.id==='contract')return {active:!!x.started&&!x.completed,history:!!x.completed,resume:!!x.started&&!x.completed};
 if(d.id==='postwar'||d.id==='identity'){const ended=d.id==='postwar'?x.settled:x.closed;return {active:!!x.started&&!!x.participating&&!ended,history:!!ended,resume:!!x.started&&!ended};}
 if(d.id==='social'){const active=!!(x.inside||x.conflict.active||x.human.active);return {active,history:!!x.conflict.records?.length||!!x.human.referred,resume:active};}
 const active=typeof x?.active==='boolean'?x.active:!!(life.id===d.lifecycle&&d.lifecycle&&['active','awaiting-settlement'].includes(life.phase));
 // An archive is based on an actual record/terminal result, not codex ownership.
 const history=!!(x?.records?.length||x?.completed||x?.aftermath?.submitted||x?.resolution||x?.settled||x?.closed||x?.sealed||x?.result||(!active&&x?.outcome)||recordedResult(s,d.id));
 return {active,history,resume:!!(active||life.id===d.lifecycle&&life.phase==='awaiting-settlement')};
}
export function describeActivities(input,{version=null,revision=null,context=null}={}){
 const s=input&&validate(input,context)?upgrade(input):null, legal=new Set(s?available(s,context):[]),life=activityProjection(s),danger=!!s&&(s.systems.death!=='alive'||s.crisis);
 return Object.freeze(ACTIVITY_REGISTRY.map(d=>{
  const f=facts(s,d,life),entryActions=Object.freeze(d.id==='raid'&&legal.has('raid:route:start')?['raid:route:start']:d.entryActions.filter(a=>legal.has(a)));
  const preparation=Object.freeze((d.preparation||[]).filter(a=>legal.has(a)));
  const canStart=entryActions.length>0&&!danger;
  const resumeAction=entryActions.some(a=>/:resume(?:-handoff)?$|:return$|^bus:track$/.test(a));
  const resumeContext=!!(f.resume&&(f.active||resumeAction||d.id==='school'&&(legal.has('rest')||legal.has('school:join'))||d.id==='dachang'&&[...legal].some(a=>a.startsWith('dc:'))||d.id==='village'&&[...legal].some(a=>a.startsWith('hg:'))));
  let status=!s?'empty':d.coverage===location?'unimplemented':danger?'restricted':f.active?'active':(resumeContext||resumeAction)&&!f.active?'resumable':canStart?'available':f.history?'archived':((d.lifecycle&&life.id===d.lifecycle)||s.raid?.status==='active'||s.combat||['active','awaiting-archive','awaiting-settlement','restricted'].includes(life.phase))?'restricted':'locked';
  if(d.id==='raid'&&f.history&&!canStart&&!f.active&&s.raid?.serial<3)status='restricted';
  const entryReason=canStart?'进入行动由现有 available 确认：'+entryActions.join('、')+'；仍须在对应页面执行。':unavailableReason(s,life,d);
  const activeTarget=d.generic?'现场':d.id==='chapter-legacy'?'剧情':d.target;
  const historyTarget=d.generic&&!(s?.settlement?.records?.some(r=>r.eventId===d.id))?'灵异档案':d.historyPage;
  let target=null,mode=null;
  // Registered-only long routes retain their original navigation, even if the
  // engine exposes an entry action. This directory is not a new shortcut.
  const isolatedRegional=d.id==='regional'&&isCanonRescue(context);
  if(s&&!danger&&([integrated,existing].includes(d.coverage)||isolatedRegional)){
   if(f.active||resumeContext||resumeAction){target=activeTarget;mode='resume';}
   else if(canStart||preparation.length){target=d.target;mode=canStart?'entry':'prepare';}
   else if(f.history&&historyTarget&&!s.combat&&s.raid?.status!=='active'&&(!life.legacy||life.id===d.lifecycle)){target=historyTarget;mode='history';}
   if(d.id==='raid'&&target&&!shouldShowRaid(s,target)){target=null;mode=null;}
  }
  const reason=d.coverage===registered&&!isolatedRegional?(canStart?'原有入口已开放；长章节仅登记，请由原页面执行。':preparation.length?'原页面仅提供准备行动；尚未获得正式进入资格。':'长章节仅登记，保留原有保守限制。'+entryReason):
   mode==='resume'?'恢复已有活动页面；不重新执行进入行动。':mode==='history'?'仅查看已归档记录，不重开活动。':mode==='prepare'?'目前仅有原引擎允许的准备行动，不能直接进入。':entryReason;
  const proc=d.id==='raid'&&isProcedural(s)?proceduralProjection(s,[...legal]):null;
  const nodes=proc?Object.freeze(proc.nodes):d.id==='raid'&&legal.has('raid:route:start')?Object.freeze([]):d.id==='raid'?Object.freeze(raidNodes.map((name,index)=>Object.freeze({id:'raid-node-'+index,name,index,current:f.active&&s.raid.node===index}))):Object.freeze([]);
  return Object.freeze({...d,provenance:sourceForActivity(d.id),entryActions:d.entryActions,legalEntryActions:entryActions,legalPreparationActions:preparation,legalSubentryActions:Object.freeze((d.subentries||[]).filter(a=>legal.has(a))),status,statusLabel:ACTIVITY_STATUS[status],canStart,canOpen:!!target,canResume:mode==='resume',history:f.history,active:f.active,viewTarget:target,mode,reason,entryReason,nodes,...(proc?.effects?{effects:proc.effects}:{}),phase:d.id==='raid'&&f.active?life.phase:d.lifecycle&&life.id===d.lifecycle?life.phase:null,nodeIndex:d.id==='raid'?s?.raid?.node??null:null,version,revision:revision??s?.revision??null});
 }));
}
export function activityById(s,id,meta){return describeActivities(s,meta).find(row=>row.id===id)||null;}
export function resolveActivityEntry(s,id){const row=activityById(s,id);return row?.canOpen?row.viewTarget:null;}
export function createActivityCatalog({store,navigate,context=null}){
 const project=snap=>describeActivities(snap.state,{version:snap.version,revision:snap.revision,context});
 return Object.freeze({
  read:()=>project(store.read()),
  subscribe(fn){return store.subscribe((snap,event)=>fn(project(snap),event));},
  open(id,options){const row=project(store.read()).find(v=>v.id===id);return row?.canOpen?navigate(row.viewTarget,options):false;}
 });
}
