import {act, available, newGame, validate} from '../src/engine.js';
import {itemFixtureContext} from '../src/resource-r2-policy.js';
import {makeSpirit, relationship} from '../src/progression.js';

export const officerActions=new Set(['r2:gold:authorize','r2:allocation:approve','r2:allocation:reserve','r2:allocation:deliver']);
export const goldAuthority=loss=>['r2:open','r2:gold:authorize','r2:gold:redeem','r2:gold:fabricate-'+loss,'r3:start'];
export const redAuthority=['r2:open','r2:allocation:request','r2:allocation:approve','r2:allocation:reserve','r2:allocation:deliver','r3:start'];
export const goldInvestigation=['inv:enter','inv:wait','inv:move:office','inv:search','inv:respond','inv:cut'];
export function setup(scenario, ids=[], options={}){
 const ctx=itemFixtureContext(scenario),officer=itemFixtureContext(scenario,'officer');
 let s=newGame('R.3 隔离角色','普通职员',101,ctx.ownerId);
 const advance=a=>{
  if(!available(s).includes(a))throw Error('fixture prerequisites: '+a);
  s=act(s,a);
 };
 if(scenario.startsWith('red')){
  for(const a of ['chapter:inside','chapter:advance','chapter:withdraw','chapter:finish','dc:start',
   'dc:home:own','dc:local','dc:call','dc:verify','dc:contact:local','dc:review-risk'])advance(a);
  // Closed, format-2-validated historical clock fixture. All rescue actions run natively.
  s.reunion.world.nodes=Array.from({length:41},(_,i)=>120+i);
 }
 s.spirits=ids.map(id=>makeSpirit(id));
 if(ids.length===2)s.relations.push(relationship(...s.spirits));
 if(options.revival)s.spirits[0].revivalProgress=options.revival;
 if(!validate(s,ctx))throw Error('Invalid starting fixture '+scenario);
 return {s,ctx,officer};
}

export const redEntry=['reg:start','reg:observe','reg:contact','reg:choose:OFFICIAL','reg:authorize'];
export function advanceRedToStreet(s, go){
 for(const a of redEntry)s=go(s,a);
 while(s.regional.world.chapter<165)s=go(s,'reg:wait');
 for(const a of ['reg:next','reg:move:road','reg:move:shops'])s=go(s,a);
 while(s.regional.world.chapter<172)s=go(s,'reg:wait');
 return s;
}
