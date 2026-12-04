import {PREPARATION_REGISTRY,PREP_ACTION} from './run-preparation.js';
import {runEffectsProjection} from './run-effects.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function preparationOffers(legal){
 const options=[...Object.entries(PREPARATION_REGISTRY).map(([key,o])=>({key,...o})),{key:'decline',name:'放弃后勤',description:'提交真实后勤行动，不取得任何收益。'}].filter(o=>legal.includes(PREP_ACTION+o.key));
 if(!options.length)return '';
 return '<section class="p34-effects p342-options" data-preparation-options><h3>本次后勤选择 · 最多一项</h3><p>即时短歇或合法取膜仍可选择；以下凭证不进入背包，放弃不会发放资源。</p>'+options.map(o=>'<button type="button" class="p15-button" data-proc-confirm="'+PREP_ACTION+o.key+'"><strong>'+esc(o.name)+'</strong><small>'+esc(o.description)+'</small></button>').join('')+'</section>';
}
function preparationSummary(p){
 const q=p.preparation;if(!q)return p.preparationEnabled?'<p data-preparation-state>尚未取得新增局内凭证。</p>':'';
 const name=q.key==='decline'?'放弃后勤':PREPARATION_REGISTRY[q.key].name;
 const reasons={consumed:'已触发',withdraw:'撤离失效',complete:'活动结束失效',crisis:'危机失效',death:'死亡失效','encounter-ended':'遭遇结束失效'};
 const c=q.closed,d=c?.detail;
 return '<div data-preparation-state><h3>'+esc(name)+'</h3><p>来源：本次真实封区后的唯一后勤节点；放弃即时后勤。</p><p>剩余 '+q.remaining+' 次 · '+esc(q.key==='decline'?'已合法放弃':c?reasons[c.reason]:'已取得，仅下一遭遇有效')+'</p>'+(c?.reason==='consumed'?'<p data-preparation-result>'+esc(q.key==='D'?'能量 '+d.energyBefore+' → '+d.originalAfter+'（原付费）→ '+d.after:'真实损伤 '+d.hit.damage+' · 身体 '+d.hit.lifeBefore+' → '+d.originalAfter+' → '+d.after)+'</p>':'')+'</div>';
}
export function runEffectSummary(s){
 const p=runEffectsProjection(s);if(!p)return '';
 const x=p.active,last=p.latest,log=p.logistics;
 const endings={consumed:'已消耗（实际规则对抗）',replaced:'已被其他防护替换','encounter-ended':'已随遭遇结束失效',withdraw:'已随撤离失效',complete:'已随撤收失效',crisis:'已随危机失效',death:'已随死亡失效','ward-cleared':'原防护已清除'};
 const outcomes={blocked:'成功阻断',partial:'部分阻断',failed:'未能阻断'};
 const recent=p.latestClosed,result=recent?.closed,source=last&&s.raid.route.graph.nodes.find(n=>n.id===last.nodeId),closedSource=recent&&s.raid.route.graph.nodes.find(n=>n.id===recent.nodeId);
 const title=source?.template==='echo-rush'?'接线室 · 抢运暴露':last?.eventId==='echo'?'接线室':'熄灯楼道';
 return `<section class="p34-effects" data-run-effects aria-label="本次探索的临时防护"><h3>${p.preparationEnabled?'局内临时效果':'局内临时防护'}</h3><p data-run-active>${x?(x.record?'隔离符膜 · 生效中':'原战斗防护 · 生效中（无符膜来源记录）')+' · 权重 '+x.weight+' · 媒介 '+esc(({all:'全媒介',audio:'声音',visual:'视觉',body:'身体'})[x.medium]||'原规则')+' · 剩余1次':'当前无生效的战斗防护'}</p>${x?.record?'<p>来源：'+esc(title)+' · 已消耗实际符膜1；同类或能力防护替换，不叠加；真实触发或离开遭遇时失效。</p>':x?'<p>按原战斗规则结算，不新增强化，也不补造来源。</p>':''}${result?'<p data-run-last>最近符膜来源：'+esc(closedSource?.template==='echo-rush'?'接线室 · 抢运暴露':recent?.eventId==='echo'?'接线室':'熄灯楼道')+' · '+esc(endings[result.reason]||result.reason)+(result.detail?' · '+esc(outcomes[result.detail.outcome])+' · 身体损伤 '+result.detail.damage:'')+'；不返还。</p>':''}<p data-run-inventory>实际符膜库存 ${p.inventory}/2 · 非局内强化，可按原规则保留。</p>${preparationSummary(p)}${log&&!log.selection?'<p>已执行后勤：'+(log.eventId==='rest'?'短歇，身体 '+log.before.life+'→'+log.after.life+'、能量 '+log.before.energy+'→'+log.after.energy:'取膜，实际库存 '+log.before.barrier+'→'+log.after.barrier)+'；不计为临时强化。</p>':''}</section>`;
}
