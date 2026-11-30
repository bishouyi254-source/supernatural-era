import {available,act,validate,upgrade} from './engine.js';
import {hostState} from './spirits.js';
import {activeIds} from './v1.js';
import {migratePresentationCache} from './settlement-controller.js';
import {commitSnapshot} from './snapshot-commit.js';
export const SAVE_KEY='supernatural-era.prototype.v2';
const CACHE_KEY='supernatural-era.settlement-ui.v2';
const BACKUP_KEY=SAVE_KEY+'.before-character-v1';
const frozen=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const child of Object.values(value))frozen(child);
  Object.freeze(value);
 }
 return value;
};
const stores=new WeakMap();
// All browser write entrypoints use the same origin-wide exclusive lock.
// A browser that cannot join the writer lock is read-only. A token check alone
// cannot provide cross-tab atomicity. In-memory Node test stores remain writable.
export function browserWriteAvailable(){return typeof globalThis.window==='undefined'||typeof globalThis.navigator?.locks?.request==='function';}
export function withGameWriteLock(fn){
 const locks=globalThis.navigator?.locks;return locks?.request?locks.request(SAVE_KEY+':writer',{mode:'exclusive'},fn):Promise.resolve().then(fn);
}
// One durable key, one committed snapshot per browsing context. The app's
// synchronous draft is private until durable commit succeeds.
export function createGameStore(storage,{context=null}={}){
 let token=undefined,current=null,error=null,sequence=0,draft=null,draftToken=null,busy=false;
 const subscribers=new Set();
 const snapshot=()=>Object.freeze({state:current,token:token??null,version:sequence,revision:current?.revision??null,error});
 const emit=(kind,source)=>{const value=snapshot();for(const fn of [...subscribers]){try{fn(value,{kind,source});}catch(e){console.error('GameStore subscriber',e);}}};
 function refresh({migrate=false,source='external'}={}){
  let raw;
  try{raw=storage.getItem(SAVE_KEY);}catch{if(error!=='STORAGE_FAILED'){error='STORAGE_FAILED';token=undefined;draft=null;draftToken=null;current=null;++sequence;emit('refresh',source);}return snapshot();}
  if(raw===token&&!migrate)return snapshot();
  token=raw;draft=null;draftToken=null;current=null;error=null;
  if(raw!==null){
   try{
    const parsed=JSON.parse(raw);if(!validate(parsed,context))throw Error('invalid');
    let loaded=upgrade(parsed);
    if(!parsed.settlement){let cache=null;try{cache=JSON.parse(storage.getItem(CACHE_KEY)||'null');}catch{}loaded=migratePresentationCache(loaded,cache);}
    if(!validate(loaded,context))throw Error('invalid upgrade');
    current=frozen(loaded);
    if(migrate&&browserWriteAvailable()&&(!parsed.settlement||!parsed.traits&&!parsed.lineage)){
     try{
      if(storage.getItem(SAVE_KEY)!==raw) return refresh({source:'external'});
      if(!storage.getItem(BACKUP_KEY))storage.setItem(BACKUP_KEY,raw);
      const bytes=JSON.stringify(current);if(storage.getItem(SAVE_KEY)!==raw)return refresh({source:'external'});
      storage.setItem(SAVE_KEY,bytes);token=bytes;
     }catch{error='MIGRATION_WRITE_FAILED';}
    }
   }catch{current=null;error='INVALID';}
  }
  ++sequence;emit('refresh',source);return snapshot();
 }
 function isCurrent(expected){
  try{return expected===token&&storage.getItem(SAVE_KEY)===token;}catch{return false;}
 }
 function stage(candidate){
  if(candidate===current){draft=null;draftToken=null;return;}
  if(draft===null)draftToken=token;
  draft=candidate;
 }
 function commit(candidate,{expectedToken=token,source='app',replace=false}={}){
  if(!browserWriteAvailable()){draft=null;draftToken=null;return {committed:false,reason:'LOCK_UNAVAILABLE',state:current};}
  if(busy)return {committed:false,reason:'BUSY',state:current};
  if(!isCurrent(expectedToken)){
   draft=null;draftToken=null;refresh({source:'external'});return {committed:false,reason:'STALE',state:current};
  }
  if(error&&!replace)return {committed:false,reason:'INVALID',state:current};
  // Idempotent same-state writes and stale view submissions never touch the save.
  if(candidate===current)return {committed:false,reason:'NO_ACTION',state:current};
  busy=true;
  try{
   // Normalize realm and detach caller-owned drafts before validation.
   const local=JSON.parse(JSON.stringify(candidate));
   if(JSON.stringify(local)===token)return {committed:false,reason:'NO_ACTION',state:current};
   const result=commitSnapshot(current,local,bytes=>{
    if(!isCurrent(expectedToken))throw Error('STALE');
    storage.setItem(SAVE_KEY,bytes);
   },value=>validate(value,context));
   if(!result.committed){
    if(!isCurrent(expectedToken)){refresh({source:'external'});return {committed:false,reason:'STALE',state:current};}
    return {...result,state:current};
   }
   token=JSON.stringify(local);current=frozen(local);error=null;draft=null;draftToken=null;++sequence;emit('commit',source);
   return {committed:true,reason:null,state:current,version:sequence};
  }catch{return {committed:false,reason:'INVALID',state:current};}
  finally{busy=false;draft=null;draftToken=null;}
 }
 function persistDraft(options={}){
  const candidate=draft,expected=draftToken;draft=null;draftToken=null;
  if(candidate===null)return {committed:false,reason:'NO_ACTION',state:current};
  return commit(candidate,{...options,expectedToken:expected});
 }
 function dispatch(action,expectedToken,{source='ui'}={}){
  if(!isCurrent(expectedToken)){refresh({source:'external'});return {committed:false,reason:'STALE',state:current};}
  if(!current)return {committed:false,reason:'NO_SAVE',state:null};
  if(busy)return {committed:false,reason:'BUSY',state:current};
  if(!available(current,context).includes(action))return {committed:false,reason:'NO_ACTION',state:current};
  try{const next=act(current,action,context);return {...commit(next,{expectedToken,source}),action};}catch{return {committed:false,reason:'INVALID',state:current,action};}
 }
 function project(){
  const s=current;if(!s)return null;
  const active=new Set(activeIds(s));
  return frozen({version:sequence,revision:s.revision,ownerId:s.settlement?.ownerId,character:{name:s.name,background:s.background,traits:structuredClone(s.traits)},
   body:s.life,energy:s.energy,host:hostState(s),spirits:s.spirits.map(g=>({id:g.id,sourceId:g.sourceId,name:g.name,revival:g.revivalProgress,burden:g.burden,development:g.development,active:active.has(g.id)})),
   inventory:{bags:s.bags,items:structuredClone(s.systems.items),v1Items:structuredClone(s.v1.items)},activity:{scene:s.scene,phase:s.phase,raid:s.raid?structuredClone(s.raid):null,combat:s.combat?structuredClone(s.combat):null,crisis:s.crisis,death:s.systems.death},legal:available(s,context)});
 }
 function initialize(){
  const first=refresh({source:'boot'});
  if(!first.state||!first.token)return Promise.resolve(first);
  const parsed=JSON.parse(first.token);
  return !parsed.settlement||!parsed.traits&&!parsed.lineage?withGameWriteLock(()=>refresh({migrate:true,source:'boot'})):Promise.resolve(first);
 }
 const api={initialize,refresh,read:()=>refresh(),snapshot,isCurrent,stage,persistDraft,commit,dispatch,project,subscribe(fn){subscribers.add(fn);return ()=>subscribers.delete(fn);},
  get state(){return draft??current;},set state(candidate){stage(candidate);},
  get hasDraft(){return draft!==null;},discardDraft(){draft=null;draftToken=null;}
 };
 return api;
}
export function gameStoreFor(storage=globalThis.localStorage){let s=stores.get(storage);if(!s){s=createGameStore(storage);stores.set(storage,s);}return s;}
// Explicit serialization boundary for embedded same-origin views. A parent
// realm Object cannot pass the settlement schema's local plain-object check.
export function exportStoreBridge(store,{readOnly=false}={}){const bridge={readJSON:()=>JSON.stringify(store.read())};if(!readOnly)bridge.dispatchJSON=(action,token,source)=>JSON.stringify(store.dispatch(action,token,{source}));return Object.freeze(bridge);}
export function importStoreBridge(bridge,fallback){
 if(!bridge)return fallback;
 return {read:()=>JSON.parse(bridge.readJSON()),dispatch:(action,token,options={})=>JSON.parse(bridge.dispatchJSON(action,token,options.source||'embedded'))};
}
