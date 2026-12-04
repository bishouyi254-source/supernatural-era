import {validItemsR3} from './items-r3.js';
import {redProtection} from './items-r3-effects.js';

const stages={empty:'空盒',placed:'目标已置入 · 盒盖未封',sealed:'有效封合',custody:'案件托管',
 transferred:'已移交',held:'持有 · 未点燃',lit:'燃烧中',spent:'已燃尽',returned:'已归还'};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function itemStatusView(state,context) {
 const item=state?.resourcesR?.r3;
 if(!item||!validItemsR3(state,context))return '';
 let detail;
 if(item.kind==='gold'){
  detail=`<p>${stages[item.stage]} · ${item.grams} 克</p><p>目标 ${item.target?'值班室异常磁带':'未置入'}</p>
   <p>置入前须找到实际目标并隔离广播接线。封合后已有留痕继续保留。</p>`;
 }else{
  const view=redProtection(state), latest=item.burns.at(-1), contact=latest?.contact;
  const names=view.coverage.map(id=>id==='player'?'本人':state.regional.groups.find(g=>g.id===id).name);
  detail=`<p>${stages[item.stage]} · 余燃料 <strong>${item.fuel}/${item.initial}</strong> 格</p>
   <p>覆盖 ${esc(names.join('、')||'当前无覆盖')}。适用接触前须保留 3 格。</p>
   <p>${contact?(contact.applied?'实际阻断接近风险。':'本次未阻断。'):'上一燃烧窗口无已核验接触。'} ${latest?'余燃料 '+latest.before+' → '+latest.after+' 格。':''}</p>`;
 }
 return `<div data-item="${item.stage}" data-fuel="${item.fuel??''}">${detail}
  <p>来源 ${item.kind==='gold'?'实物加工凭证':'库存审批与交付凭证'} · ${item.authority.approval}</p></div>`;
}
