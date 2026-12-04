import {projectResourcesR} from './resource-r2.js';
import {itemStatusView} from './items-r3-view.js';
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Used by the original shop/backpack and by the loopback-only acceptance page.
const yuan = fen => '¥' + (fen / 100).toFixed(2);
const statuses = {requested:'已申请',approved:'已审批',reserved:'已预留',delivered:'已交付',
 consumed:'已消耗',returned:'已归还',cancelled:'已撤销'};

export function resourceStatusView(state, context, {showLegacy = true, showItem = true} = {}) {
 if (!state) return '';
 const info = projectResourcesR(state, context), {legacy, books} = info;
 const legacyLine = showLegacy ? `<p data-r2-legacy>旧制现金 ${legacy.cash} · 容器入包 ${legacy.baggedGold}／部署 ${legacy.deployedGold} · 符膜入包 ${legacy.films}／部署 ${legacy.barrier}</p>` : '';
 const unavailable = '<p data-r2-closed>人民币、黄金账本、总部配给、鬼钱暂无可用新资源。</p>';
 if (!books) return `<article class="p15-panel r2-status" aria-label="资源账本"><h2>资源账本</h2>${legacyLine}${unavailable}</article>`;
 const {fiat, gold, allocation, occultNotes} = books;
 const owned = gold.lots.filter(lot => lot.holder === state.settlement.ownerId).reduce((total, lot) => total + lot.grams, 0);
 const equipment = gold.vessels[0], right = gold.rights[0];
 const notes = occultNotes.notes.filter(note => note.holder === state.settlement.ownerId);
 const assetStatus = {free:'已加工',occupied:'已占用',placed:'已置入，待封合',sealed:'已封合',
  custody:state.resourcesR?.r3?'案件托管':'已移交',transferred:'已移交',recovered:'已回收'};
 return `<article class="p15-panel r2-status" aria-label="资源账本"><h2>资源账本 · 隔离凭证</h2>${legacyLine}
  <dl><dt>人民币</dt><dd data-r2-fiat>${yuan(fiat.balanceFen)} · 已交付工具 ${fiat.tools.length}</dd>
  <dt>黄金</dt><dd data-r2-gold>持有金料 ${owned} 克 · 可支用 ${right?.remainingGrams ?? 0} 克 · 加工损耗 ${gold.lossGrams} 克${equipment ? ' · 实物 ' + equipment.grams + ' 克（' + assetStatus[equipment.state] + '）' : ''}</dd>
  <dt>总部配给</dt><dd data-r2-allocation>${statuses[allocation.grant?.status] || '尚未申请'} · 供给余量 ${allocation.stock}</dd>
  <dt>鬼钱</dt><dd data-r2-notes>隔离票据 ${notes.length} 张 · ${occultNotes.delivery ? '已交付测试实物' : '未成交'}</dd></dl>
  ${showItem?itemStatusView(state,context):''}
  <p>正式来源关闭 · 已提交凭证 ${info.receipts.length} 笔</p>
  <details><summary>查看经过保存的回执</summary><ol>${info.receipts.map(row=>`<li>${esc(row.id)} · ${esc(row.issuer)} · ${esc(row.policy)}</li>`).join('')}</ol></details>
 </article>`;
}
