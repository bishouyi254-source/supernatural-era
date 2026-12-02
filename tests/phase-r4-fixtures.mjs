import {newGame} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {FUTURE_CONTENT_VERSION} from '../src/canon-domain.js';

export const legacyRole=id=>newGame('R.4 隔离档','普通职员',17,id);
export const retainedRole=id=>{
 const s=legacyRole(id);
 s.spirits=['watch','echo'].map(makeSpirit);
 s.spirits[0].development=50;
 s.relations=[relationship(...s.spirits)];
 s.relations[0].bias=24;
 s.systems.combinations=[{ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id}];
 s.systems.sealed=['shadow'];
 s.restricted.shadow=true;s.outcomes.shadow='已封存';
 return s;
};
export const futureCopy=s=>({...structuredClone(s),contentVersion:FUTURE_CONTENT_VERSION});
