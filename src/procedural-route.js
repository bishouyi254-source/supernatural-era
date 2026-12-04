// Pure versioned topology; no state, resources, events or rewards are applied here.
import {EVENT_REGISTRY,EVENT_REGISTRY_VERSION,TRANSPORT_REGION,registeredEvents,routeEvent} from './event-registry.js';
export const ROUTE_VERSION=1;
export const EVENT_ROUTE_VERSION=2;
export const ROUTE_TEMPLATES=EVENT_REGISTRY;
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
function roll(seed,domain){let x=2166136261;for(const c of ROUTE_VERSION+':'+seed+':'+domain)x=Math.imul(x^c.charCodeAt(0),16777619);x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);return ((x^x>>>16)>>>0)%100;}
export function generateRoute(seed,owner,{optional=true,version=1,region=TRANSPORT_REGION}={}){
 if(!uint(seed)||typeof owner!=='string'||!owner||owner.length>160||typeof optional!=='boolean'||![1,2,3].includes(version)||region!==TRANSPORT_REGION)throw Error('invalid route inputs');
 const nodes=[],edges=[];
 const n=(id,template,layer)=>{const x=registeredEvents({region,layer,routeVersion:version}).find(v=>v.id===template);if(!x)throw Error('no registered event');nodes.push({id,template,layer,...(version>=2?{eventVersion:x.version}:{})});};
 const e=(from,to)=>edges.push({from,to});
 const firstEcho=registeredEvents({region,kind:'encounter',layer:1,routeVersion:version,event:'echo'});if(!firstEcho.length)throw Error('no eligible echo');
 n('start','entry',0);n('a1',version!==2?'echo':firstEcho[roll(seed,'event-pool-v2-echo')%firstEcho.length].id,1);n('b1',version===3?'shadow-exposed':'shadow',1);
 n('a2','rest',2);n('b2','rest',2);
 n('a3','shadow',3);n('b3','echo',3);n('finish','finish',4);n('exit','withdraw',4);
 for(const lane of ['a','b']){
  e('start',lane+'1');e(lane+'1',lane+'2');e(lane+'2',lane+'3');e(lane+'3','finish');
  if(optional&&roll(seed,'optional-'+lane)<25){
   n(lane+'extra',nodes.find(x=>x.id===lane+'2').template==='rest'?'salvage':'rest',2);
   e(lane+'1',lane+'extra');e(lane+'extra',lane+'3');
  }
 }
 for(const x of nodes)if(x.id!=='finish'&&x.id!=='exit')e(x.id,'exit');
 const g={version,id:(version===1?'p32:':version===2?'p33:':'p352:')+owner+':'+seed,seed,optional,nodes,edges,...(version>=2?{registryVersion:EVENT_REGISTRY_VERSION,region}:{})};
 if(!inspectRoute(g).ok)throw Error('route topology rejected');return g;
}
export const nextNodes=(g,id)=>g.edges.filter(e=>e.from===id).map(e=>g.nodes.find(n=>n.id===e.to));
export function inspectRoute(g){
 try{
  if(!g||![1,2,3].includes(g.version)||!uint(g.seed)||typeof g.id!=='string'||typeof g.optional!=='boolean'||!Array.isArray(g.nodes)||!Array.isArray(g.edges)||g.nodes.length<9||g.nodes.length>11)return {ok:false};
  const ids=new Set(g.nodes.map(n=>n.id));if(ids.size!==g.nodes.length||!['start','finish','exit'].every(x=>ids.has(x)))return {ok:false};
  const by=new Map(g.nodes.map(n=>[n.id,n]));
  if(g.nodes.some(n=>!routeEvent(n,g)||!Number.isInteger(n.layer)||n.layer<0||n.layer>4))return {ok:false};
  if(by.get('start').template!=='entry'||by.get('finish').template!=='finish'||by.get('exit').template!=='withdraw')return {ok:false};
  const links=new Set();for(const e of g.edges){const a=by.get(e.from),b=by.get(e.to);const key=e.from+'>'+e.to;if(!a||!b||a.layer>=b.layer||links.has(key))return {ok:false};links.add(key);}
  const reached=new Set(),full=[],terminal=[];
  function walk(id,p){reached.add(id);const q=[...p,id],next=nextNodes(g,id);
   if(!next.length){if(!['finish','exit'].includes(id))throw Error('dead end');terminal.push(q);if(id==='finish')full.push(q);return;}
   if(id==='finish'||id==='exit'||!next.some(n=>n.id==='exit'))throw Error('missing safe exit');
   for(const v of next)walk(v.id,q);
  }
  walk('start',[]);
  if(reached.size!==ids.size||!full.length||full.some(p=>{const t=p.map(id=>routeEvent(by.get(id),g));return p.length<5||p.length>6||t.filter(x=>x.event==='echo').length!==1||t.filter(x=>x.event==='shadow').length!==1||t.filter(x=>x.kind==='logistics').length!==1;}))return {ok:false};
  return {ok:true,full,terminal,branches:g.nodes.filter(n=>nextNodes(g,n.id).filter(x=>x.id!=='exit').length>1).length};
 }catch{return {ok:false};}
}
export function verifyGenerated(g,owner){
 try{return inspectRoute(g).ok&&JSON.stringify(generateRoute(g.seed,owner,{optional:g.optional,version:g.version,region:g.region??TRANSPORT_REGION}))===JSON.stringify(g);}catch{return false;}
}
