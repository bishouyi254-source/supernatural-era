// Effects are called only by the existing investigation and rescue handlers.
const item = s => s.resourcesR?.r3;
export const openGoldBox = s => item(s)?.kind === 'gold' && item(s).stage === 'placed';
const red = s => item(s)?.kind === 'red' ? item(s) : null;
const indoors = zone => !['cordon','exit'].includes(zone);
const covered = s => {
 const x=s.regional;
 return ['player', ...x.groups.filter(g => g.known && g.zone===x.zone &&
  ['WAITING','MOVING'].includes(g.state)).map(g=>g.id)];
};

export function redProtection(s, groupId) {
 const a=red(s);
 if (!a) return null;
 const x=s.regional;
 const remaining=a.window?.before??a.fuel;
 const light=a.stage==='lit' && remaining>0 && x.active && indoors(x.zone);
 const coverage=light ? covered(s) : [];
 return {active:light && (!groupId || coverage.includes(groupId)), coverage,
  effectiveness:!light?'INACTIVE':x.world.rope==='ACTIVE'||remaining<3?'OUT_OF_SCOPE':'APPLICABLE',
  pressure:'现有敲门异常', remainder:a.fuel+' 格',
  limitations:'只覆盖现场已验证的接近风险。接触前必须预留 1 格基础及 2 格额外燃料。'};
}

export function beginRedWindow(s, action) {
 const a=red(s);
 if(!a) return;
 if(action==='r3:red:light')a.stage='lit';
 if(action==='r3:red:extinguish'){a.stage='held';return;}
 if(a.stage!=='lit'||!s.regional.active||!indoors(s.regional.zone))return;
 if(action!=='r3:red:light'&&!action.startsWith('reg:'))return;
 a.window={id:'r3:burn:'+s.revision, action, zone:s.regional.zone, tick:s.tick, covered:covered(s), contact:null,
  before:a.fuel, extra:0, base:1};
 a.fuel--;
}

export function protectRedContact(s, subjects) {
 const a=red(s), w=a?.window;
 if(!w||s.regional.world.rope==='ACTIVE'||w.zone!==s.regional.zone||
    subjects.some(id=>!w.covered.includes(id)))return false;
 if(w.contact){
  w.contact.subjects=[...new Set([...w.contact.subjects,...subjects])];
  return w.contact.applied;
 }
 const applied=a.fuel>=2;
 w.contact={source:'regional:knocking', subjects:[...new Set(subjects)], applied};
 if(!applied){
  s.journal.push('红色鬼烛余量不足：原接近风险照常结算。');
  return false;
 }
 w.extra=2;
 a.fuel-=2;
 s.journal.push('红色鬼烛挡住本次接近风险，额外消耗 2 格。');
 return true;
}

export function finishRedWindow(s) {
 const a=red(s);
 if(!a)return;
 if(a.window){
  a.burns.push({...a.window, after:a.fuel});
  delete a.window;
 }
 if(a.fuel===0 && a.stage==='lit'){
  a.stage='spent';
  s.journal.push('红色鬼烛燃尽，覆盖结束。');
 }else if(a.stage==='lit' && (!s.regional.active||!indoors(s.regional.zone)||s.crisis||s.systems.death!=='alive')){
  a.stage='held';
  a.events.push({id:'r3:auto:'+s.revision,action:'r3:red:auto-off',tick:s.tick});
  s.journal.push('退出当前救援窗口，火焰熄灭，借用品余量保留。');
 }
}
