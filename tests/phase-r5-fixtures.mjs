import {act,available,newGame,validate} from '../src/engine.js';
import {canonRescueContext} from '../src/resource-r2-policy.js';
import {CANON_RESCUE_VERSION} from '../src/canon-rescue.js';
import {makeSpirit} from '../src/progression.js';
export const officerActions=new Set(['r2:allocation:approve','r2:allocation:reserve','r2:allocation:deliver']);
export const loanActions=['r2:open','r2:allocation:request',...officerActions,'r3:start'];
export const sceneEntry=['reg:start','reg:observe','reg:contact','reg:choose:OFFICIAL','reg:authorize'];
export function fixture(scenario='red6',profile='ordinary'){
 const player=canonRescueContext(scenario),officer=canonRescueContext(scenario,'officer');
 let state=newGame('区域救援隔离角色','普通职员',101,player.ownerId);
 for(const action of ['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish','dc:start',
  'dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk']){
  if(!available(state).includes(action))throw Error('Fixture prerequisite '+action);
  state=act(state,action);
 }
 // Validated, explicitly isolated history cutoff, consistent with R.3.
 state.reunion.world.nodes=Array.from({length:41},(_,i)=>120+i);
 state.contentVersion=CANON_RESCUE_VERSION;
 state.systems.items.barrier=0;
 if(profile!=='ordinary'){
  const eye=makeSpirit('eye');
  Object.assign(eye,{development:25,awakeningProgress:20,revivalProgress:profile==='critical'?94:25});
  state.spirits=[eye];
  state.v1.eye.layer=1;
  state.outcomes.eye='已驾驭';
  state.restricted.eye=true;
 }
 if(!validate(state,player))throw Error('Invalid isolated fixture');
 return {state,player,officer};
}
export function toStreet(state,go){
 for(const a of sceneEntry)state=go(state,a);
 while(state.regional.world.chapter<165)state=go(state,'reg:wait');
 for(const a of ['reg:next','reg:move:road','reg:move:shops'])state=go(state,a);
 while(state.regional.world.chapter<172)state=go(state,'reg:wait');
 return state;
}
export function escortReady(state,go){
 for(const a of ['reg:discover','reg:verify-rule','reg:map','reg:next','reg:next','reg:move:road','reg:move:hotpot','reg:candle:observe'])state=go(state,a);
 while(state.regional.world.chapter<174)state=go(state,'reg:wait');
 for(const a of ['reg:next','reg:move:road','reg:move:shops','reg:route'])state=go(state,a);
 return state;
}
