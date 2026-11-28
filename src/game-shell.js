// Phase 1.1: navigation only. The existing app and engine own the save/state.
export const CORE_ROUTES=Object.freeze({
 lobby:'主大厅',route:'灵异挑战',battle:'现场',build:'技能工坊',settlement:'结算历史'
});
const aliases=Object.freeze({'驾驭厉鬼':'技能工坊','物资背包':'背包与装备','档案记录':'历史'});
export function resumeTab(state){
 if(state?.crisis||state?.systems?.death==='committed'||state?.combat)return '现场';
 if(state?.raid?.status==='active')return '灵异挑战';
 if(state?.investigation?.active)return '调查现场';
 // Legacy activity priority is retained in app.render(); no lifecycle ownership here.
 return '首页';
}
export function resolveNavigation(target,state,{origin='app'}={}){
 if(typeof target!=='string'||!target.trim())return null;
 if(target==='shell:resume')return {kind:'tab',tab:resumeTab(state)};
 if(target==='shell:battle')return {kind:'tab',tab:state?.combat?'现场':resumeTab(state)};
 if(target.startsWith('shell:')){
  const id=target.slice(6);const route=Object.hasOwn(CORE_ROUTES,id)?CORE_ROUTES[id]:null;
  return route?{kind:'tab',tab:route}:null;
 }
 if(target==='地图'&&origin!=='world-map')return {kind:'overlay',overlay:'map'};
 if(target==='厉鬼图鉴')return {kind:'overlay',overlay:'codex'};
 if(target==='同步共鸣')return {kind:'overlay',overlay:'resonance'};
 if(target==='背包与装备'&&origin==='codex')target='拼图背包';
 return {kind:'tab',tab:aliases[target]||target};
}
export function createGameShell({getState,enterTab,openOverlay}){
 return Object.freeze({
  navigate(target,options={}){
   const route=resolveNavigation(target,getState(),options);
   if(!route)return false;
   if(route.kind==='overlay')openOverlay(route.overlay,options);
   else enterTab(route.tab,options);
   return true;
  }
 });
}
// Classify the surface actually mounted, not just the requested tab. Existing
// chapter/crisis redirects may override navigation; this is not a game state.
export function shellPage({tab,state,settlement=false,battle=false,raid=false}){
 if(!state)return 'registration';
 if(settlement||tab==='结算历史')return 'settlement';
 if(state.crisis||state.systems?.death!=='alive')return 'legacy';
 if(battle||raid&&state.combat)return 'battle';
 if(raid||tab==='灵异挑战')return 'route';
 if(['技能工坊','构筑','拼图背包','背包与装备','双鬼结构'].includes(tab))return 'build';
 if(['主大厅','首页'].includes(tab))return 'lobby';
 return 'legacy';
}
export function stampShell(root,tab,state){
 root.dataset.shellPage=shellPage({tab,state,settlement:!!root.querySelector('#live-settlement-root'),battle:!!root.querySelector('#real-combat-root'),raid:!!root.querySelector('.raid')});
 for(const button of root.querySelectorAll('.game-shell-nav [data-shell-target]')){
  if(button.dataset.shellTarget==='shell:'+root.dataset.shellPage)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
 }
}
