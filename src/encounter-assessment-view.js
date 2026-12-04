import {encounterAssessment} from './encounter-assessment.js';
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function encounterAssessmentView(s,legal,nodeId){
 const x=encounterAssessment(s,legal,nodeId);if(!x)return '';
 const {host:h,resources:r,actions:a}=x;
 const options=a?Object.entries({avoid:'避险',risk:'承担风险',film:'符膜',seal:'封锁',withdraw:'撤离'}).filter(([k])=>a[k]).map(([,v])=>v).join('、'):'';
 return `<section class="p35-assessment" data-encounter-assessment aria-label="遭遇风险与行动资格"><strong>${e(x.category)}</strong><p>${e(x.entryRisk)} · ${e(x.stage)}</p><p>宿主 ${e(h.risk)}风险 · ${e(h.balance)} · 负荷 ${e(h.burden)}/${e(h.capacity)}</p><p>当前容器 ${e(r.bags)} · 剩余封锁 ${e(r.remainingSeals)} · 符膜 ${e(r.film)}${r.shortfall?' · 当前容器不足以双封':''}</p>${a?`<p data-encounter-actions>现有基本合法行动：${e(options||'无')}；技能资格见能力库。</p>`:''}${x.riskOutcome?`<p>实际暴露核验：${e(({blocked:'阻断',partial:'部分阻断',failed:'未阻断'})[x.riskOutcome])}</p>`:''}<small>${e(x.world)}${x.canWithdraw?' 当前可合法撤离。':''}</small></section>`;
}
