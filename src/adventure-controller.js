import {available,act} from './engine.js';
import {withGameWriteLock} from './game-store.js';
import {isCanonRescue} from './resource-r2-policy.js';
import {activityProjection} from './adventure-lifecycle.js';

// One authority: all actions are still available/act + GameStore's existing
// revision, token and atomic commit. The app's existing locked draft path calls
// plan to preserve its settlement/cache/checkpoint side effects.
export function createAdventureController({store,navigate,context=null}){
 const project=(snap=store.snapshot())=>Object.freeze({...activityProjection(snap.state),version:snap.version,revision:snap.revision,
  legal:Object.freeze(snap.state?available(snap.state,context):[])});
 return Object.freeze({
  read:()=>project(store.read()),
  subscribe(fn){return store.subscribe((snap,event)=>fn(project(snap),event));},
  inspect(target,options){return navigate(target,options);},
  resume(){return navigate('shell:resume');},
  plan(state,action){return state&&available(state,context).includes(action)?act(state,action,context):state;},
  dispatch(action,token){if(isCanonRescue(context))return store.dispatchResource(action,token);return withGameWriteLock(()=>store.dispatch(action,token,{source:'adventure'}));}
 });
}
