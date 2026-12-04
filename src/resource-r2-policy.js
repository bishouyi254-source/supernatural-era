import registry from './resource-source-register.js';
import {isCanonContext} from './canon-domain.js';

const claims = new Map(registry.records.map(record => [record.id, record]));
const chapters = new Map(registry.sources.map(source => [source.id, source]));
const categories = new Set(['S1', 'S2', 'G1', 'G2', 'U']);
const contexts = new WeakSet();
const rescues = new WeakSet();
export const isCanonRescue = context => !!context && rescues.has(context);

export const SOURCE_R2 = Object.freeze({records: claims.size, chapters: chapters.size});
export const RESOURCE_POLICY_VERSION = 'R2-isolated-1';
// Monetary values are integer fen. The historical candidates have no action or issuer.
export const HISTORICAL_POLICY_CANDIDATES = Object.freeze({
 eventEarlier: 20_000_000, eventLater: 100_000_000, confinement: 1_000_000_000
});

function freeze(value) {
 if (value && typeof value === 'object') {
  Object.values(value).forEach(freeze);
  Object.freeze(value);
 }
 return value;
}

const issuer = {
 id: 'fixture:r2-desk', identity: 'authorized-test-officer', region: 'isolation',
 period: 'r2-acceptance', caseId: 'fixture:r2-case', contribution: 'fixture:r2-report',
 supplier: 'fixture:r2-supply', payee: 'fixture:r2-shop', recipient: 'fixture:r2-paper-shop'
};
const participant = {identity: 'fixture:known-responder', region: 'isolation', period: 'r2-acceptance', caseId: 'fixture:r2-case', contribution: 'fixture:r2-report'};
const scenarios = freeze({
 empty: {budget: 0, grams: 0, stock: 0, issuer: null},
 zero: {budget: 0, grams: 1000, stock: 1, issuer, participant},
 standard: {budget: 500_000, grams: 1000, stock: 1, issuer, participant},
 expanded: {budget: 2_000_000, grams: 5000, stock: 1, issuer, participant},
 noStock: {budget: 500_000, grams: 1000, stock: 0, issuer, participant},
 refusedNotes: {budget: 500_000, grams: 1000, stock: 1, issuer, participant, paperRefused: true},
 oneB: {budget: 500_000, grams: 1000, stock: 1, issuer, participant, oneB: true},
 invalidReport: {budget: 500_000, grams: 1000, stock: 1, issuer, participant: {...participant, contribution: null}}
});

const reviewed = freeze({
 fiat: ['resource.fiat', 'G1', ['W64', 'W80'], 'R1-B'],
 gold: ['resource.gold', 'G1', ['W64'], 'R1-C'],
 goldBox: ['item.gold-box', 'G1', ['W64'], 'R1-C'],
 redCandle: ['item.candle-red', 'G1', ['W118'], 'R1-D'],
 allocation: ['resource.hq', 'G1', ['W64', 'W118', 'W975'], 'R1-B'],
 occultNotes: ['resource.scrip', 'G1', ['W1083', 'W1084', 'W1085'], 'R1-E']
});

export function resourceClaimAccepted({domain, id, tag, refs, approval, scope} = {}) {
 if (scope !== 'isolated' || !Object.hasOwn(reviewed, domain) || !categories.has(tag)) return false;
 const [claim, classification, approvedRefs, approvalId] = reviewed[domain];
 const record = claims.get(id);
 // Approvals bind a particular designed claim and its evidence, not a title or a FILE entry.
 return id === claim && tag === classification && approval === approvalId && record?.tags.includes(tag) &&
  Array.isArray(refs) && refs.length === approvedRefs.length && refs.every((ref, i) => {
   const source = chapters.get(ref);
   return ref === approvedRefs[i] && record.sourceRefs.includes(ref) &&
    source?.edition && source.title && /^https:\/\/www\.webnovel\.com\//.test(source.url);
  });
}

export function resourceAuthorization(domain, context, ownerId) {
 if (!resourceContextMatches(context, ownerId) || !context.profile.issuer || !Object.hasOwn(reviewed, domain)) return null;
 const [id, tag, refs, approval] = reviewed[domain];
 if (!resourceClaimAccepted({domain, id, tag, refs, approval, scope: 'isolated'})) return null;
 return {approval, claimId: id, evidence: [...refs], policy: RESOURCE_POLICY_VERSION, scope: 'isolated'};
}

export function resourceFixtureContext(scenario, role = 'player') {
 if (!Object.hasOwn(scenarios, scenario) || !['player', 'officer'].includes(role)) throw Error('Unknown R.2 fixture');
 const context = Object.freeze({
  scenario, role, ownerId: 'phase-r2-' + scenario, profile: scenarios[scenario]
 });
 contexts.add(context);
 return context;
}

export function resourceContextMatches(context, ownerId) {
 return !!context && contexts.has(context) && context.ownerId === ownerId;
}

const itemFixtures = Object.freeze({
 gold: Object.freeze({kind:'gold', fuel:0}),
 red4: Object.freeze({kind:'red', fuel:4}),
 red6: Object.freeze({kind:'red', fuel:6})
});

export function itemFixtureContext(scenario, role = 'player') {
 if (!Object.hasOwn(itemFixtures, scenario) || !['player', 'officer'].includes(role)) throw Error('Unknown R.3 fixture');
 const context = Object.freeze({
  scenario, role, ownerId: 'phase-r3-' + scenario, profile: scenarios.standard,
  item: itemFixtures[scenario]
 });
 contexts.add(context);
 return context;
}

export function canonRescueContext(scenario, role = 'player') {
 if(!['red4','red6','noStock'].includes(scenario)||!['player','officer'].includes(role))throw Error('Unknown R.5 fixture');
 const context=Object.freeze({scenario,role,ownerId:'phase-r5-'+scenario,
  profile:freeze({...scenarios.standard,budget:0,grams:0,stock:scenario==='noStock'?0:1}),
  item:itemFixtures[scenario==='noStock'?'red4':scenario]});
 contexts.add(context);
 rescues.add(context);
 return context;
}

export function resourceContextRole(context, role) {
 if(isCanonRescue(context))return canonRescueContext(context.scenario,role);
 return context.item ? itemFixtureContext(context.scenario, role) : resourceFixtureContext(context.scenario, role);
}

export function resourceStorageSuffix(context) {
 if(isCanonRescue(context))return '.phase-r5.regional.'+context.scenario;
 if(isCanonContext(context))return '.phase-r4.canon-review';
 return resourceContextMatches(context, context?.ownerId) ? (context.item ? '.phase-r3.' : '.phase-r2.') + context.scenario : '';
}
