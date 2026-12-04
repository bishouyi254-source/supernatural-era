import {describeActivities,resolveActivityEntry} from '../activity-catalog.js';
import {validate} from '../engine.js';
import {publicRecords,ARCHIVE_IDS} from '../codex/live-adapter.js';
import {genericResult,recordedResult,RESULT_LABELS} from '../encounter-outcomes.js';

// Location art and archive disclosure remain presentation-only; activity
// entry, history and current occupancy now come from the shared catalog.
export function liveRecords(input,meta={}){
 const s=input&&validate(input)?input:null,publicRows=s?publicRecords(s):[];
 return describeActivities(s,meta).map(row=>{
  const {id,city,name,art,key}=row;
  const supported=row.coverage!=='location-only';
  const resultCode=genericResult(s,id)||recordedResult(s,id);
  const archive=publicRows.find(a=>a.id===(ARCHIVE_IDS[id]||'CASE-'+key)&&a.discovered);
  const clues=archive?.clues||[];
  const archives=archive?[{disclosure:archive.name!=='未知档案'?'confirmed':archive.rating?'rating-only':'unknown',name:archive.name,rating:archive.rating,description:[archive.source,...archive.clues,...archive.rules,...archive.encounters].join('；')||'尚无公开内容。'}]:[{disclosure:'unknown',description:'当前没有此地点的已公开关联档案。身份和评级保持未知。'}];
  return {id,city,name,art,type:row.type,danger:'未知',status:row.statusLabel,catalogStatus:row.status,resultCode,canOpen:row.canOpen,canStart:row.canStart,canResume:row.canResume,target:row.viewTarget,mode:row.mode,history:row.history,coverage:row.coverage,legalEntryActions:row.legalEntryActions,version:row.version,revision:row.revision,clues,archives,
   progress:supported&&s?(row.history||row.active||archive?'已有线索 '+clues.length+' 条'+(row.history?' · 已有处理记录':'')+(resultCode?' · '+RESULT_LABELS[resultCode]:''):'尚无本人调查记录'):'未接入可玩事件',
   description:!s?'尚未载入有效角色存档。请返回游戏创建角色或导入已有副本。':!supported?'地点插画来自批准参考。此地点的正式事件尚待开发，不能进入。':row.coverage==='registered-only'?'现有活动已登记，继续使用原章节入口。':row.active?'你仍在此活动中。地图查看与切换不推进时间。':row.history?'存在本人历史记录；完成不代表源头永久关押。':'打开现有现场或记录页面；实际进入仍需选择合法行动。',
   condition:row.reason,lockdown:'封锁信息未公开',preparation:supported?['查看已有现场准备清单']:[]};
 });
}
export function openTarget(s,id){return resolveActivityEntry(s,id);}
