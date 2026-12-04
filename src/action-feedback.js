import {hostState} from './spirits.js';
// A bounded receipt of committed engine facts. No prose generator changes state.
export function actionReceipt(before, after, action) {
  // Some adapters trim their journal during settlement. Match the retained prefix
  // rather than treating array length as an append-only cursor.
  const previous=before.journal, current=after.journal;
  let shared=0;
  for(let n=Math.min(previous.length,current.length);n>0;n--) {
    if(previous.slice(-n).every((line,i)=>line===current[i])){shared=n;break;}
  }
  const facts=current.slice(shared);
  let discoveries;
  const caseKey=action.startsWith('inv:')?'investigation':action.startsWith('school:')?'school':null;
  if(caseKey)discoveries=after[caseKey].evidence.filter(e=>!before[caseKey].evidence.some(old=>old.id===e.id)).map(e=>e.title);
  const changes = [];
  for (const [key, title] of [['life','身体'],['energy','行动能量'],['bags','隔离袋']]) {
    if (before[key] !== after[key]) changes.push(`${title}：${before[key]} → ${after[key]}`);
  }
  if (before.systems.items.barrier !== after.systems.items.barrier)
    changes.push(`防护符膜：${before.systems.items.barrier} → ${after.systems.items.barrier}`);
  for (const ghost of after.spirits) {
    const old = before.spirits.find(g => g.id === ghost.id);
    if (!old) changes.push(`新增驾驭：${ghost.name}；负荷 ${ghost.burden}；复苏 ${ghost.revivalProgress.toFixed(2)}%`);
    else {
      if (old.revivalProgress !== ghost.revivalProgress) changes.push(`${ghost.name}复苏：${old.revivalProgress.toFixed(2)}% → ${ghost.revivalProgress.toFixed(2)}%`);
      if (old.burden !== ghost.burden) changes.push(`${ghost.name}负荷：${old.burden} → ${ghost.burden}`);
    }
  }
  if(before.raid?.status==='active'||after.raid?.status==='active'){
    for(const ghost of after.spirits){
      const old=before.spirits.find(g=>g.id===ghost.id);
      if(old&&old.development!==ghost.development)changes.push(`${ghost.name}实际开发：${old.development}% → ${ghost.development}%`);
    }
    const b=hostState(before),a=hostState(after);
    if(b.effectiveBurden!==a.effectiveBurden)changes.push(`宿主有效负荷：${b.effectiveBurden} → ${a.effectiveBurden}`);
    if(b.balanceState!==a.balanceState||b.balanceBias!==a.balanceBias)changes.push(`宿主平衡：${b.balanceState}（偏移${b.balanceBias}） → ${a.balanceState}（偏移${a.balanceBias}）`);
    if(before.traits?.mentalCharges!==after.traits?.mentalCharges)changes.push(`精神返还能量次数：${before.traits.mentalCharges} → ${after.traits.mentalCharges}`);
    if(before.combat&&after.combat&&before.combat.eventId===after.combat.eventId){
      for(const key of new Set([...Object.keys(before.combat.cooldowns),...Object.keys(after.combat.cooldowns)])){
        const old=before.combat.cooldowns[key]||0,now=after.combat.cooldowns[key]||0;
        if(old!==now)changes.push(`${after.spirits.find(g=>g.id===key)?.name||'组合'}冷却：${old} → ${now}`);
      }
    }
    for(const key of Object.keys(after.v1.items))if(before.v1.items[key]!==after.v1.items[key])changes.push(`背包 ${key}：${before.v1.items[key]} → ${after.v1.items[key]}`);
    if(before.raid?.status==='active'&&before.raid.serial===after.raid?.serial){
      for(const [id,n] of Object.entries(after.raid.mastery)){
        if(n>(before.raid.mastery[id]||0))changes.push(`${after.spirits.find(g=>g.id===id)?.name||id}实际调用：本委托累计 ${n} 次（调用不等同认证规则）`);
      }
    }
  }
  for (const old of before.spirits) if (!after.spirits.some(g=>g.id===old.id)) changes.push(`已不再驾驭：${old.name}；相关历史保留`);
  if (before.systems.death !== after.systems.death) changes.push('生存状态发生变化，请处理当前反应窗口或查看结局。');
  return {format:1, action, tick:after.tick, legal:true, facts:facts.slice(-16), changes:changes.slice(0,32),...(discoveries?{discoveries}: {})};
}
export function validReceipt(s) {
  const r=s.actionReceipt;
  if(r===undefined)return true; // Old saves are not assigned invented actions.
  return !!r && r.format===1 && r.legal===true && typeof r.action==='string' && r.action.length<=200 &&
    Number.isInteger(r.tick)&&r.tick>=0&&r.tick<=s.tick &&
    ['facts','changes'].every(k=>Array.isArray(r[k])&&r[k].length<=(k==='facts'?16:32)&&r[k].every(v=>typeof v==='string'&&v.length<=2000))&&
    (r.discoveries===undefined||Array.isArray(r.discoveries)&&r.discoveries.length<=32&&r.discoveries.every(t=>typeof t==='string'&&t.length<=2000));
}
