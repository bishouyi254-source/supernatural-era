import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {events} from '../src/content.js';
import {ruleFor} from '../src/rules.js';
import {G1A_COSTS,SHROUD_RULES,BLOOD_EXPOSURE_COEFFICIENT} from '../src/g1a-production.js';
import {G1B_COSTS} from '../src/g1b-production.js';
import {G1C_COSTS} from '../src/g1c-production.js';
import {G1D_COSTS,G1D_IDS,G1D_FORMAL_BINDINGS} from '../src/g1d.js';
import {ACTIVITY_REGISTRY} from '../src/activity-catalog.js';
import {EVENT_REGISTRY,routeEventProvenance} from '../src/event-registry.js';
import {sourceRegistry,sourceChapters,sourceForActivity,spiritSource} from '../src/canon-provenance.js';

const folder=process.argv[2]||'phase-r4-artifacts';
const spirits=Object.entries(events).map(([id,event])=>({id,name:event.spirit,displaySource:event.source,
 rule:ruleFor(id,event),hypothesis:event.hypothesis,restriction:event.restriction,ability:event.ability,
 grade:event.grade,load:event.load,initialRevival:event.initialRevival,naturalRevival:event.naturalRevivalRate,
 usageRevival:event.usageRevivalRate,locked:!!event.acquisitionLocked,playerOwnable:event.playerOwnable!==false,
 source:spiritSource(id).record,noNewFormalClaim:true}));
const extra=['g1a-shroud','g1d-child'].map(id=>({id,source:spiritSource(id).record}));
const activities=ACTIVITY_REGISTRY.map(d=>({id:d.id,name:d.name,legacyActions:d.entryActions,source:sourceForActivity(d.id)}));
const routes=[...Object.keys(EVENT_REGISTRY),'shadow-exposed'].map(id=>({id,source:routeEventProvenance(id)}));
const file={sourceChapters,sourceRegistry,spirits,extra,activities,routes,
 costUnits:['能量','本鬼基础复苏百分点','持久负荷'],
 G1A_COSTS,BLOOD_EXPOSURE_COEFFICIENT,SHROUD_RULES,G1B_COSTS,G1C_COSTS,G1D_COSTS,G1D_IDS,
 formalG1DBindings:G1D_FORMAL_BINDINGS,formalNewEntries:0};
assert.equal(spirits.length,19);
assert.equal(activities.length,42);
assert.ok([...spirits,...extra,...activities,...routes].every(row=>row.source));
assert.ok(Object.values(sourceRegistry).every(r=>r.formalApproval==='closed'));
await mkdir(folder,{recursive:true});
await writeFile(folder+'/canon-inventory.json',JSON.stringify(file,null,2)+'\n');
console.log(JSON.stringify({runtimeSpirits:spirits.length,extra:extra.length,activities:activities.length,
 routeDescriptors:routes.length,sources:Object.keys(sourceRegistry).length,chapters:sourceChapters.length}));
