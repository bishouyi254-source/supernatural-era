import {routeEvent} from './event-registry.js';
import {hostState} from './spirits.js';

// Read-only observations, not a difficulty multiplier, admission rule, or new event.
// A future node's resource snapshot is never a forecast of its actual action eligibility.
export function encounterAssessment(s,legal=[],nodeId=s?.raid?.route?.current){
 const r=s?.raid,p=r?.route;if(r?.mode!=='procedural'||!(p?.graph?.version>=2))return null;
 const node=p.graph.nodes.find(n=>n.id===nodeId),event=routeEvent(node,p.graph);
 if(event?.handler!=='encounter')return null;
 const active=r.status==='active',current=active&&p.current===nodeId;
 const combat=current&&s.combat?.eventId===event.event?s.combat:null;
 const h=hostState(s),remaining=2-r.contained;
 return {
  nodeId,category:event.id==='shadow-exposed'?'高危 · 主动暴露':event.exposed?'高危 · 抢运暴露':'普通 · 运输媒介',
  entryRisk:event.exposed?'直接以暴露状态进入；以真实窗口核验为准':'稳步进入；不表示无风险',
  stage:r.status!=='active'?'活动已结束':combat?(combat.position==='safe'?'当前已避开媒介':'当前处于暴露状态'):p.completed.includes(nodeId)?'该遭遇已封锁':'当前资源快照，非未来行动资格',
  riskOutcome:event.exposed&&p.visited.includes(nodeId)?(event.id==='shadow-exposed'?p.exposure:r.audit.risk)?.outcome??null:null,
  host:{risk:h.hostRisk,balance:h.balanceState,burden:h.effectiveBurden,capacity:h.hostCapacity},
  resources:{life:s.life,energy:s.energy,film:s.systems.items.barrier,bags:s.bags,remainingSeals:remaining,shortfall:Math.max(0,remaining-s.bags)},
  actions:combat?{avoid:legal.includes('combat:avoid'),risk:legal.includes('combat:risk'),film:legal.includes('combat:item'),seal:legal.includes('raid:contain'),withdraw:legal.includes('raid:leave')}:null,
  canEnter:active&&legal.includes('raid:route:choose:'+nodeId),
  canWithdraw:active&&legal.includes('raid:leave'),
  world:'只封锁运输媒介，不处理源头，不取得厉鬼所有权。'
 };
}
