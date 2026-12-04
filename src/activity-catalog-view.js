import {describeActivities,activityById} from './activity-catalog.js';
import {sourceIdentityLabel} from './canon-provenance.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function catalogView(s,meta){
 const activities=describeActivities(s,meta).filter(r=>r.coverage!=='location-only');
 const group=(rows)=>rows.map(r=>`<article data-catalog-row="${esc(r.id)}" data-catalog-status="${esc(r.status)}"><h3>${esc(r.name)} · ${esc(r.statusLabel)}</h3><p>${esc(r.reason)}</p><small data-catalog-source>来源 · ${esc(sourceIdentityLabel(r.provenance))}</small>${r.canOpen?`<button data-shell-target="activity:${esc(r.id)}">${r.mode==='history'?'查看记录':r.mode==='resume'?'恢复活动':r.mode==='prepare'?'查看准备':'打开活动入口'}</button>`:''}</article>`).join('');
 return `<section aria-label="现有活动目录" data-activity-catalog data-store-version="${esc(meta.version)}" data-game-revision="${esc(meta.revision)}"><h2>现有活动目录</h2><p>以下为真实引擎活动，打开入口不会消耗时间。实际进入须执行合法行动。</p>${group(activities.filter(r=>r.coverage!=='registered-only'))}<details><summary>已登记长章节（保留原入口）</summary>${group(activities.filter(r=>r.coverage==='registered-only'))}</details></section>`;
}
export function activityDetail(s,id,label){
 const row=activityById(s,id);
 if(!row||!row.canOpen||row.mode!=='entry'||row.viewTarget!=='活动详情:'+id)return '<article><h2>活动入口不可用</h2><p>当前条件已经变化；请返回活动目录或当前现场。</p><button data-shell-target="shell:resume">返回当前活动</button></article>';
 return `<article aria-label="活动进入详情"><h2>${esc(row.name)}</h2><p>${esc(row.entryReason)}</p><small data-catalog-source>来源 · ${esc(sourceIdentityLabel(row.provenance))}</small><div class="actions">${row.legalEntryActions.map(a=>`<button data-action="${esc(a)}">${esc(label(a))}</button>`).join('')}</div><button data-shell-target="shell:lobby">返回活动目录</button></article>`;
}
