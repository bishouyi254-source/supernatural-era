import {available} from '../engine.js';
import {gameStoreFor,SAVE_KEY} from '../game-store.js';
import {events} from '../content.js';
import {activeIds} from '../v1.js';
import {cdLabel} from '../views-cd.js';
import {v1Label} from '../views-v1.js';
import {growthFor} from '../spirits.js';
import {spiritSource} from '../canon-provenance.js';
import {GRADES,resolveExistingAction} from './model.js';
export {SAVE_KEY};
export function liveItems(state){
 const active=activeIds(state),legal=available(state);
 return state.spirits.map(g=>{const e=events[g.sourceId],source=spiritSource(g.sourceId);return {id:g.id,name:g.name,sourceId:g.sourceId,owned:true,equipped:active.includes(g.id),kind:null,slotLabel:active.includes(g.id)?'启用列表第'+(active.indexOf(g.id)+1)+'位':'未启用',origin:source.label,provenance:source.record,sourceNote:e.source,visualGrade:GRADES.includes(g.rank)?g.rank:null,development:g.development,revival:g.revivalProgress,burden:g.burden,stability:g.stability,keywords:[g.sourceId,e.medium,e.source],medium:e.medium,ability:e.ability,restriction:e.restriction,knowledge:state.knowledge[g.sourceId]?.hypotheses.true||'未认证',callGrowth:growthFor(state,g,true),combinationBlocked:state.systems.combinations.some(c=>c.disabledId===g.id),actions:legal.filter(a=>['study:','practice:','v1:active:add:','v1:active:remove:'].some(p=>a===p+g.id)).map(id=>({id,label:cdLabel(id,state)||v1Label(id,state)||id}))};});
}
export function readLive(storage,store=gameStoreFor(storage)){const read=store.read();if(read.error&&read.error!=='MIGRATION_WRITE_FAILED')throw Error('存档校验失败，原始存档未覆盖');return {...read,items:read.state?liveItems(read.state):[]};}
export function submitLive(storage,expectedToken,id,type,store=gameStoreFor(storage)){
 let current;try{current=readLive(storage,store);}catch{return {committed:false,reason:'INVALID'};}
 if(!current.state)return {committed:false,reason:'NO_SAVE'};
 if(current.token!==expectedToken)return {committed:false,reason:'STALE'};
 const item=current.items.find(x=>x.id===id),action=item&&resolveExistingAction(item,type);
 if(!action||!available(current.state).includes(action))return {committed:false,reason:'NO_ACTION'};
 const result=store.dispatch(action,expectedToken,{source:'backpack'});
 return {...result,action};
}
