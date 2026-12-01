import {runEffectsProjection} from './run-effects.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function runEffectSummary(s){
 const p=runEffectsProjection(s);if(!p)return '';
 const x=p.active,last=p.latest,log=p.logistics;
 const endings={consumed:'已消耗（实际规则对抗）',replaced:'已被其他防护替换','encounter-ended':'已随遭遇结束失效',withdraw:'已随撤离失效',complete:'已随撤收失效',crisis:'已随危机失效',death:'已随死亡失效','ward-cleared':'原防护已清除'};
 const outcomes={blocked:'成功阻断',partial:'部分阻断',failed:'未能阻断'};
 const recent=p.latestClosed,result=recent?.closed,source=last&&s.raid.route.graph.nodes.find(n=>n.id===last.nodeId),closedSource=recent&&s.raid.route.graph.nodes.find(n=>n.id===recent.nodeId);
 const title=source?.template==='echo-rush'?'接线室 · 抢运暴露':last?.eventId==='echo'?'接线室':'熄灯楼道';
 return `<section class="p34-effects" data-run-effects aria-label="本次探索的临时防护"><h3>局内临时防护</h3><p data-run-active>${x?(x.record?'隔离符膜 · 生效中':'原战斗防护 · 生效中（无符膜来源记录）')+' · 权重 '+x.weight+' · 媒介 '+esc(({all:'全媒介',audio:'声音',visual:'视觉',body:'身体'})[x.medium]||'原规则')+' · 剩余1次':'当前无生效的战斗防护'}</p>${x?.record?'<p>来源：'+esc(title)+' · 已消耗实际符膜1；同类或能力防护替换，不叠加；真实触发或离开遭遇时失效。</p>':x?'<p>按原战斗规则结算，不新增强化，也不补造来源。</p>':''}${result?'<p data-run-last>最近符膜来源：'+esc(closedSource?.template==='echo-rush'?'接线室 · 抢运暴露':recent?.eventId==='echo'?'接线室':'熄灯楼道')+' · '+esc(endings[result.reason]||result.reason)+(result.detail?' · '+esc(outcomes[result.detail.outcome])+' · 身体损伤 '+result.detail.damage:'')+'；不返还。</p>':''}<p data-run-inventory>实际符膜库存 ${p.inventory}/2 · 非局内强化，可按原规则保留。</p>${log?'<p>已执行后勤：'+(log.eventId==='rest'?'短歇，身体 '+log.before.life+'→'+log.after.life+'、能量 '+log.before.energy+'→'+log.after.energy:'取膜，实际库存 '+log.before.barrier+'→'+log.after.barrier)+'；不计为临时强化。</p>':''}</section>`;
}
