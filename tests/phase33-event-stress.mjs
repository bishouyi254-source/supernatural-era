import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {generateRoute,inspectRoute} from '../src/procedural-route.js';
import {routeEvent} from '../src/event-registry.js';
const out=process.env.PHASE33_EVIDENCE||'phase33-artifacts';await mkdir(out,{recursive:true});const data=[];
for(const optional of [false,true]){
 const hashes=createHash('sha256'),structures=new Set(),arrangements=new Set(),sequences=new Set(),counts={},sequenceCounts={},sizes={},branchCounts={};let full=0,terminal=0,rush=0;
 for(let seed=0;seed<10000;seed++){
  const g=generateRoute(seed,'event-stress',{optional,version:2}),x=inspectRoute(g);assert.ok(x.ok);hashes.update(JSON.stringify(g));sizes[g.nodes.length]=(sizes[g.nodes.length]||0)+1;branchCounts[x.branches]=(branchCounts[x.branches]||0)+1;
  structures.add(JSON.stringify({nodes:g.nodes.map(n=>({id:n.id,layer:n.layer})),edges:g.edges}));arrangements.add(JSON.stringify({nodes:g.nodes,edges:g.edges}));full+=x.full.length;terminal+=x.terminal.length;
  for(const n of g.nodes){assert.ok(routeEvent(n,g));counts[n.template]=(counts[n.template]||0)+1;if(n.template==='echo-rush')rush++;}
  for(const p of x.full){const seq=p.map(id=>g.nodes.find(n=>n.id===id).template).join('>');sequences.add(seq);sequenceCounts[seq]=(sequenceCounts[seq]||0)+1;}
  for(const bags of [0,1,2]){const feasible=x.terminal.filter(p=>p.filter(id=>routeEvent(g.nodes.find(n=>n.id===id),g).kind==='encounter').length<=bags);assert.ok(feasible.some(p=>p.at(-1)==='exit'));assert.equal(feasible.some(p=>p.at(-1)==='finish'),bags===2);}
 }
 data.push({optional,count:10000,passed:10000,failed:0,topologies:structures.size,arrangements:arrangements.size,sequences:sequences.size,sequenceCounts,counts,sizes,branchCounts,full,terminal,rush,digest:hashes.digest('hex')});
}
await writeFile(out+'/stress-'+(process.env.PHASE33_RUN||'a')+'.json',JSON.stringify(data,null,2));console.log(JSON.stringify(data));
