import {available} from './engine.js';

const doorActions = new Set([
 'door:enter','door:wait','door:move:open','door:move:hall','door:move:stairs',
 'door:remove','door:experiment:open','door:survey','door:window','door:support','door:leave'
]);
const schoolActions = new Set([
 'school:search','school:stop-audio','school:cover','school:avoid','school:listen',
 'school:wait','school:engage-audio','school:move:stairs','school:move:yard',
 'school:move:exit','school:check-exit','school:calm','school:escape'
]);

export function encounterSlice(s, chapter) {
 const door = chapter === 'door';
 if (!door && chapter !== 'school') return null;
 const state = door ? s.doorCase : s.school;
 const legal = available(s);
 const nativeCombat = !door && s.combat?.nativeSchool;
 const actions = legal.filter(action => {
  if (nativeCombat) return action.startsWith('combat:') || action.startsWith('eye6:');
  return door
   ? doorActions.has(action) || /^door:(probe|restrict):/.test(action)
   : schoolActions.has(action) || /^school:interfere:/.test(action);
 });
 const receipt = s.actionReceipt;
 const related = receipt?.action.startsWith(chapter + ':') ||
  (!door && state.active && receipt?.action === 'combat:retreat');
 const critical = s.crisis || s.systems.death !== 'alive';
 let status;
 if (critical) status = '当前须处理原危机或死亡反应。';
 else if (door) {
  if (state.sealed) status = '原案件已封存。';
  else if (state.official) status = '现场已由原案件的其他处理人员限制。';
  else if (state.playerMark && state.removedDoors && state.zone === 'open')
   status = '此处的追踪接近已暂停。现有标记保留。';
  else if (state.playerMark) status = '已有追踪标记。更换位置或撤离后仍须应对。';
  else if (state.removedDoors) status = '开放设备区的有效门已移除，局部处置已记录。';
  else if (state.records.at(-1)?.result === 'ESCAPED') status = '已沿现实出口撤离，案件继续推进。';
  else status = '可以沉默观察，并在实际行动允许时前往开放设备区。';
 } else {
  if (state.playerEscaped) status = '已由七中有效出口离开。';
  else if (nativeCombat) status = '当前正在应对外部音频。退出对抗后返回七中现场。';
  else if (state.residual) status = '目前仍在残余空间，请按当前可用行动核对出口。';
  else if (state.earsCovered && state.audioStopped) status = '隔音棉与停止播放均已生效。';
  else status = '关闭本机音频，使用实际找到的防护，并按现场连接避险。';
 }
 return {status, actions:critical?[]:actions, receipt:related?receipt:null};
}

const esc = value => String(value).replace(/[&<>"']/g, char =>
 ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function encounterSliceView(s, chapter, label) {
 const slice = encounterSlice(s, chapter);
 const door = chapter === 'door';
 const title = door ? '门界追踪' : '音频撤避';
 const parent = door ? '公寓现场' : '七中现场';
 const record = slice.receipt;
 const changes = record ? [...record.facts, ...record.changes] : [];
 return `<article data-chapter-slice="${chapter}"><h2>${title}</h2><p>${esc(slice.status)}</p>
 <div class="actions">${slice.actions.map(action =>
  `<button type="button" data-action="${esc(action)}">${esc(label(action,s))}</button>`
 ).join('')}<button type="button" data-tab="${parent}">返回${parent}</button></div>
 ${changes.length ? `<details open data-slice-receipt><summary>上次行动结果</summary><ul>${changes.map(line=>`<li>${esc(line)}</li>`).join('')}</ul></details>` : ''}</article>`;
}
