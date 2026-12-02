import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {generateRoute,inspectRoute,verifyGenerated} from '../src/procedural-route.js';

const suites=[];
for(const optional of [false,true]){
 const sha=createHash('sha256');
 let full=0,terminal=0;
 const sizes={};
 for(let seed=0;seed<1000;seed++){
  const route=generateRoute(seed,'r1-audit',{version:3,optional});
  const result=inspectRoute(route);
  assert.ok(result.ok&&verifyGenerated(route,'r1-audit'));
  assert.equal(route.nodes.find(n=>n.id==='b1').template,'shadow-exposed');
  assert.ok(result.full.every(path=>path.length>=5&&path.length<=6));
  assert.ok(result.terminal.some(path=>path.at(-1)==='exit'));
  sizes[route.nodes.length]=(sizes[route.nodes.length]||0)+1;
  full+=result.full.length;terminal+=result.terminal.length;
  sha.update(JSON.stringify(route));
 }
 suites.push({optional,count:1000,sizes,full,terminal,sha256:sha.digest('hex')});
}
assert.deepEqual(suites.map(s=>s.sha256),[
 '25d5b0bb737be01fc4d80c695702c81417a923f59dcd5548c7505f4be550097f',
 '33eb4afb92aea7701278d236392806edd20144dfc6818fe8a113104d838be215'
]);
const out=process.env.PHASE_R2_EVIDENCE||'phase-r2-artifacts';
await mkdir(out,{recursive:true});
await writeFile(out+'/v3-topology.json',JSON.stringify(suites,null,2));
console.log('V3 topology: 2,000 matches R.1 deterministic hashes');
