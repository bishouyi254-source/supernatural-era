// Versioned descriptors only. The raid/engine owns all effects; these data cannot grant rewards.
export {sourceForRoute as routeEventProvenance} from './canon-provenance.js';
export const EVENT_REGISTRY_VERSION=1;
// The chapter has one historical lifecycle. It is not a transport node template.
export const REGIONAL_RESCUE_EVENT=Object.freeze({
 id:'regional',source:'activity.regional',version:1,scope:'isolated',entryAction:'reg:start',
 persistence:'regional and existing settlement records',repeat:'once per validated regional history'
});
export const TRANSPORT_REGION='residential-transport';
const make=(id,kind,name,layers,handler,source,description,resource,extra={})=>Object.freeze({
 id,version:1,kind,name,layers:Object.freeze(layers),handler,source,region:TRANSPORT_REGION,
 description,resource,scope:'isolated',repeat:'once-per-node; one logistics per completed route',
 entryAction:id==='entry'?'raid:route:start':id==='withdraw'?'raid:leave':'raid:route:choose:<node>',
 outcome:kind==='encounter'?'actual raid:contain receipt':kind==='logistics'?'actual committed action':'route lifecycle',
 persistence:'graph node ID + event version; original raid receipts and engine state',
 world:kind==='encounter'?'transport-medium seal only; source persists':'no new formal world outcome',
 ...extra
});
export const EVENT_REGISTRY=Object.freeze({
 entry:make('entry','entry','起点',[0],'entry','raid:start','路线生成后保存。','无'),
 echo:make('echo','encounter','接线室',[1,3],'encounter','content.echo; raid:silent/newCombat','既有运输媒介，稳步进入；行动遵循真实规则。','封锁须实际完成两次行动并消耗容器1',{event:'echo',exposed:false}),
 shadow:make('shadow','encounter','熄灯楼道',[1,3],'encounter','content.shadow; raid:recover/newCombat','既有背影运输媒介，稳步进入。','封锁须实际完成两次行动并消耗容器1',{event:'shadow',exposed:false}),
 'echo-rush':make('echo-rush','encounter','接线室 · 抢运暴露',[1],'encounter','raid:rush; recordRaidRisk; content.echo','选择此路将从暴露状态进入；可使用已有合法防护/避险。风险须经真实窗口核验，不发现金或采购。','真实风险、符膜或能力代价；封锁容器1',{event:'echo',exposed:true,riskChoice:'rush',sinceRoute:2}),
 rest:make('rest','logistics','短歇',[2],'logistics','raid:recover','原短歇效果：身体＋8、能量＋1（各自上限不变）。','不清除独立复苏或负荷；与取膜互斥',{action:'raid:recover'}),
 salvage:make('salvage','logistics','取膜',[2],'logistics','raid:salvage','实际符膜未满时可取一份；与短歇互斥。','实际符膜须小于2',{action:'raid:salvage'}),
 finish:make('finish','finish','撤收',[4],'finish','raid:finish (isolated terminal)','双封完成后隔离结束，不发正式奖励。','真实已消耗资源保留'),
 withdraw:make('withdraw','withdraw','提前撤离',[4],'withdraw','raid:leave','按原资格撤离，危机与死亡待反应优先。','已消耗不返；无正式结算')
});
const shadowExposure=make('shadow-exposed','encounter','熄灯楼道 · 主动暴露',[1],'encounter','content.shadow; newCombat','从暴露位置进入，可以先避险或部署实际防护。','封锁需容器1。暴露凭据无额外奖励。',{event:'shadow',exposed:true,sinceRoute:3});
export function registeredEvents({region=TRANSPORT_REGION,kind,layer,routeVersion=2,event,includeRisk=true}={}){
 if(region!==TRANSPORT_REGION||![1,2,3].includes(routeVersion))return [];
 const candidates=routeVersion===3?[...Object.values(EVENT_REGISTRY),shadowExposure]:Object.values(EVENT_REGISTRY);
 return candidates.filter(x=>(x.sinceRoute||1)<=routeVersion&&(!kind||x.kind===kind)&&(layer===undefined||x.layers.includes(layer))&&(!event||x.event===event)&&(includeRisk||!x.exposed)).sort((a,b)=>a.id.localeCompare(b.id,'en'));
}
export function routeEvent(node,graph){
 const x=node?.template===shadowExposure.id?shadowExposure:Object.hasOwn(EVENT_REGISTRY,node?.template)?EVENT_REGISTRY[node.template]:null;
 if(!x||!graph||![1,2,3].includes(graph.version)||(!x.layers.includes(node.layer))||(x.sinceRoute||1)>graph.version)return null;
 if(graph.version>=2&&(graph.registryVersion!==EVENT_REGISTRY_VERSION||graph.region!==x.region||node.eventVersion!==x.version))return null;
 if(graph.version===1&&node.eventVersion!==undefined)return null;
 return x;
}
export function eventEntryReason(s,x){
 if(!x)return '未登记事件';
 if(s.crisis||s.systems.death!=='alive'||s.combat?.eyeV6?.pending)return '必须先处理原危机或死亡反应';
 if(s.combat)return '当前遭遇尚未结束';
 if(x.id==='salvage'&&s.systems.items.barrier>=2)return '符膜已满（2/2），请选择短歇';
 if(x.kind==='finish'&&s.raid?.contained!==2)return '尚未实际封锁两处运输媒介';
 return null;
}
// The engine's actual legal list is the only source of ability/target eligibility.
export function encounterActions(s,legal,x){
 if(!x||x.handler!=='encounter'||s.combat?.eventId!==x.event)return [];
 return [...legal.filter(a=>/^(g1ap:|g1bp:|g1cp:|g1dp:|eye6:|combat:(avoid$|risk$|item$|ability:|focus:|cover:|combo$|aid:)|v1:(domain:cast$|seal:cast$|reset:))/.test(a)),...(s.combat.turn>=2&&s.combat.position==='safe'&&s.bags>0?['raid:contain']:[]),'raid:leave'];
}
