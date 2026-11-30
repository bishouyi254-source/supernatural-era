// Pure versioned topology; no state, resources, events or rewards are applied here.
export const ROUTE_VERSION=1;
export const ROUTE_TEMPLATES=Object.freeze({
 entry:{kind:'entry',name:'起点'},echo:{kind:'encounter',name:'接线室',event:'echo'},
 shadow:{kind:'encounter',name:'熄灯楼道',event:'shadow'},
 rest:{kind:'logistics',name:'短歇',action:'raid:recover'},
 salvage:{kind:'logistics',name:'取膜',action:'raid:salvage'},
 finish:{kind:'finish',name:'撤收'},withdraw:{kind:'withdraw',name:'提前撤离'}
});
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
function roll(seed,domain){let x=2166136261;for(const c of ROUTE_VERSION+':'+seed+':'+domain)x=Math.imul(x^c.charCodeAt(0),16777619);x^=x>>>16;x=Math.imul(x,0x7feb352d);x^=x>>>15;x=Math.imul(x,0x846ca68b);return ((x^x>>>16)>>>0)%100;}
export function generateRoute(seed,owner,{optional=true}={}){
 if(!uint(seed)||typeof owner!=='string'||!owner||owner.length>160||typeof optional!=='boolean')throw Error('invalid route inputs');
 const nodes=[],edges=[];
 const n=(id,template,layer)=>nodes.push({id,template,layer});
 const e=(from,to)=>edges.push({from,to});
 n('start','entry',0);n('a1','echo',1);n('b1','shadow',1);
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
 const g={version:ROUTE_VERSION,id:'p32:'+owner+':'+seed,seed,optional,nodes,edges};
 if(!inspectRoute(g).ok)throw Error('route topology rejected');return g;
}
export const nextNodes=(g,id)=>g.edges.filter(e=>e.from===id).map(e=>g.nodes.find(n=>n.id===e.to));
export function inspectRoute(g){
 try{
  if(!g||g.version!==ROUTE_VERSION||!uint(g.seed)||typeof g.id!=='string'||typeof g.optional!=='boolean'||!Array.isArray(g.nodes)||!Array.isArray(g.edges)||g.nodes.length<9||g.nodes.length>11)return {ok:false};
  const ids=new Set(g.nodes.map(n=>n.id));if(ids.size!==g.nodes.length||!['start','finish','exit'].every(x=>ids.has(x)))return {ok:false};
  const by=new Map(g.nodes.map(n=>[n.id,n]));
  if(g.nodes.some(n=>!Object.hasOwn(ROUTE_TEMPLATES,n.template)||!Number.isInteger(n.layer)||n.layer<0||n.layer>4))return {ok:false};
  if(by.get('start').template!=='entry'||by.get('finish').template!=='finish'||by.get('exit').template!=='withdraw')return {ok:false};
  const links=new Set();for(const e of g.edges){const a=by.get(e.from),b=by.get(e.to);const key=e.from+'>'+e.to;if(!a||!b||a.layer>=b.layer||links.has(key))return {ok:false};links.add(key);}
  const reached=new Set(),full=[],terminal=[];
  function walk(id,p){reached.add(id);const q=[...p,id],next=nextNodes(g,id);
   if(!next.length){if(!['finish','exit'].includes(id))throw Error('dead end');terminal.push(q);if(id==='finish')full.push(q);return;}
   if(id==='finish'||id==='exit'||!next.some(n=>n.id==='exit'))throw Error('missing safe exit');
   for(const v of next)walk(v.id,q);
  }
  walk('start',[]);
  if(reached.size!==ids.size||!full.length||full.some(p=>{const t=p.map(id=>by.get(id).template);return p.length<5||p.length>6||t.filter(x=>x==='echo').length!==1||t.filter(x=>x==='shadow').length!==1||t.filter(x=>['rest','salvage'].includes(x)).length!==1;}))return {ok:false};
  return {ok:true,full,terminal,branches:g.nodes.filter(n=>nextNodes(g,n.id).filter(x=>x.id!=='exit').length>1).length};
 }catch{return {ok:false};}
}
export function verifyGenerated(g,owner){
 try{return inspectRoute(g).ok&&JSON.stringify(generateRoute(g.seed,owner,{optional:g.optional}))===JSON.stringify(g);}catch{return false;}
}
