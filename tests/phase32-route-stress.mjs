import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {generateRoute,inspectRoute,ROUTE_TEMPLATES} from '../src/procedural-route.js';
const output=process.env.PHASE32_EVIDENCE||'phase32-artifacts';await mkdir(output,{recursive:true});
const all=[];
for(const optional of [false,true]){
 const digest=createHash('sha256'),structures=new Set(),sizes={},lengths={},branches={},types={},times=[];let terminal=0,full=0;
 for(let seed=0;seed<10000;seed++){
  const t=performance.now(),g=generateRoute(seed,'stress',{optional});times.push(performance.now()-t);const x=inspectRoute(g);assert.ok(x.ok);assert.ok(x.full.length);const shape=JSON.stringify({nodes:g.nodes,edges:g.edges});structures.add(shape);digest.update(JSON.stringify(g));
  sizes[g.nodes.length]=(sizes[g.nodes.length]||0)+1;branches[x.branches]=(branches[x.branches]||0)+1;terminal+=x.terminal.length;full+=x.full.length;
  for(const p of x.full)lengths[p.length]=(lengths[p.length]||0)+1;for(const n of g.nodes){assert.ok(Object.hasOwn(ROUTE_TEMPLATES,n.template));types[n.template]=(types[n.template]||0)+1;}
  for(const bags of [0,1,2]){const feasible=x.terminal.filter(p=>p.filter(id=>['echo','shadow'].includes(g.nodes.find(n=>n.id===id).template)).length<=bags);assert.ok(feasible.some(p=>p.at(-1)==='exit'));assert.equal(feasible.some(p=>p.at(-1)==='finish'),bags===2);}
 }
 times.sort((a,b)=>a-b);
 all.push({optional,count:10000,passed:10000,failed:0,structures:structures.size,sizes,lengths,branches,types,full,terminal,digest:digest.digest('hex'),medianMs:times[5000],p95Ms:times[9500],maxMs:times.at(-1)});
}
await writeFile(output+'/stress-'+(process.env.PHASE32_RUN||'a')+'.json',JSON.stringify(all,null,2));console.log(JSON.stringify(all));
