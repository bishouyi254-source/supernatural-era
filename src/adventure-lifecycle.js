// Read-only lifecycle projection. No persisted flags, rewards or transitions.
import {advancedBusy} from './evolution-model.js';

export function schoolArchived(s){
 const x=s.school;
 return !!(x?.started&&!x.active&&!x.residual&&s.chapter?.completed&&
  (x.playerEscaped&&x.result==='ESCAPED'||x.canonResolved&&!x.participated&&x.result==='OUTSIDE'));
}
export function citySetupArchived(s){
 const d=s.dachang;
 return !!(d?.started&&d.setupCompleted&&d.zone==='street'&&
  !['CONFLICT','CHECKED'].includes(d.intrusion.state)&&
  !d.residuals.some(r=>r.attached==='player'));
}
// Late chapter routes have their own exclusive engine priorities. Until their
// end-to-end exit is certified, retain the former exclusion for those routes.
function laterRoute(s){
 if(s.bus?.transit?.started||s.identityCase?.closed)return ['transit','公交现场'];
 if(s.identityCase?.started)return ['identity','赵磊事件'];
 if(s.postwar?.started)return ['postwar','战后大昌市'];
 if(s.finale?.started||s.hungry?.world?.chapter===249)return ['finale','终局现场'];
 if(s.hungry?.started||s.hungry?.active)return ['hungry','危机现场'];
 if(s.cityCrisis?.started||s.cityCrisis?.active)return ['city-crisis','城市态势'];
 if(s.ghostMirror?.started||s.ghostMirror?.active)return ['mirror','古宅现场'];
 if(s.regional?.started||s.regional?.active)return ['regional','区域救援'];
 if(s.reunion?.started||s.reunion?.active)return ['reunion','城市回归'];
 if(s.village?.started||s.village?.active||s.village?.escaped&&!s.village.aftermath?.submitted)return ['village',s.village.escaped?'撤离与交接':'黄岗村现场'];
 if(s.social?.started||s.social?.inside||s.social?.conflict?.active||s.social?.human?.active)return ['social',s.social.human.active?'人为传播调查':'小强俱乐部'];
 if(s.mall?.started||s.mall?.active)return ['mall','商场现场'];
 return null;
}
export function legacyOccupancy(s){
 if(!s)return null;
 const active=(id,tab,phase='active')=>({id,tab,phase});
 if(s.investigation?.active)return active('investigation','调查现场');
 if(s.doorCase?.active)return active('door','公寓现场');
 if(s.doorCase?.playerMark&&!s.doorCase.sealed&&!s.doorCase.restricted&&!(s.doorCase.removedDoors&&s.doorCase.zone==='open'))return active('door-trace','公寓现场','restricted');
 if(s.school?.started&&!schoolArchived(s))return active('school','七中现场',s.school.active?'active':'restricted');
 if(s.chapter?.stage>0&&!s.chapter.completed)return active('chapter','剧情',s.chapter.stage===4?'awaiting-archive':'active');
 if(s.journey?.active)return active('journey','后续章节');
 if(s.city?.active)return active('city','城市事件');
 if(s.bus?.active||s.bus?.onBus||s.bus?.transit?.stranded)return active('bus','异常道路');
 if(advancedBusy(s))return active('evolution','规则压制','restricted');
 if(s.systems?.second)return active('second','第二鬼','restricted');
 const later=laterRoute(s);
 if(later){const actual=({transit:s.bus?.transit?.started&&!s.bus.transit.completed,identity:s.identityCase?.started&&!s.identityCase.closed,postwar:s.postwar?.started&&!s.postwar.settled,finale:s.finale?.started&&!s.finale.resolution,hungry:s.hungry?.active,'city-crisis':s.cityCrisis?.active,mirror:s.ghostMirror?.active,regional:s.regional?.active,reunion:s.reunion?.active,village:s.village?.active,social:s.social?.inside||s.social?.conflict?.active||s.social?.human?.active,mall:s.mall?.active})[later[0]];return active(...later,actual?'active':'restricted');}
 if(s.dachang?.started&&!citySetupArchived(s))return active('dachang','城市生活','restricted');
 return null;
}
export function raidEntryAllowed(s){
 return !!(s?.scene==='hub'&&!s.combat&&!s.crisis&&s.systems?.death==='alive'&&
  !legacyOccupancy(s)&&!s.g1c?.events.some(e=>e.type==='lost-control')&&!s.g1d?.events.some(e=>e.type==='lost-control')&&
  (!s.raid||s.raid.status==='done')&&(s.raid?.serial||0)<3);
}
export function activityProjection(s){
 if(!s)return {id:null,phase:'no-save',tab:'首页',history:{school:false,dachang:false}};
 const history={school:!!s.school?.started,dachang:!!s.dachang?.started,raid:!!s.raid};
 const legacy=legacyOccupancy(s), raid=s.raid?.status==='active';
 const context=raid?'raid':legacy?.id||(s.combat?'combat':s.scene!=='hub'?'scene':null);
 const result=(id,phase,tab)=>({id,phase,tab,history,legacy,raidReady:raidEntryAllowed(s),raidOutcome:s.raid?.status==='done'?s.raid.result?.ending??null:null,settlementId:s.settlement?.latestId??null});
 if(s.systems?.death==='committed')return result(context,'dead','现场');
 if(s.systems?.death!=='alive')return result(context,'death-reaction','现场');
 if(s.crisis)return result(context,'crisis','现场');
 if(s.combat)return result(context,'active','现场');
 if(raid)return result('raid',s.raid.node===4?'awaiting-settlement':'active','灵异挑战');
 if(s.village?.escaped&&!s.village.aftermath?.submitted)return result('village','awaiting-settlement','撤离与交接');
 if(legacy)return result(legacy.id,legacy.phase,legacy.tab);
 if(s.scene!=='hub')return result('scene','active','现场');
 if(s.settlement?.latestId)return result(null,'settled','现场');
 if(s.raid?.status==='done')return result('raid','ended','首页');
 return result(null,'idle','首页');
}
export function shouldShowRaid(s,tab){
 if(!s||s.crisis||s.systems?.death!=='alive')return false;
 if(s.raid?.status==='active')return ['首页','现场','灵异挑战'].includes(tab);
 if(s.scene!=='hub'||s.combat||legacyOccupancy(s))return false;
 return tab==='灵异挑战'||['首页','现场'].includes(tab)&&(s.raid?.status==='done'||raidEntryAllowed(s));
}
export function inspectionTab(tab,s){
 return !!(s?.systems?.death==='alive'&&!s.crisis&&['技能工坊','构筑','背包与装备','拼图背包','结算历史'].includes(tab));
}
