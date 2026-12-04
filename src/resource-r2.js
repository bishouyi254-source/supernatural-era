import {legacyOccupancy} from './adventure-lifecycle.js';
import {resourceAuthorization, resourceContextMatches, RESOURCE_POLICY_VERSION, resourceContextRole, isCanonRescue} from './resource-r2-policy.js';

import {CANON_RESCUE_VERSION} from './canon-rescue.js';

export const RESOURCE_CONTENT_VERSION = 2;
export const ITEM_CONTENT_VERSION = 3;
const SCHEMA = 1;
const sku = 'fixture:rescue-supply';
const goldActions = ['authorize','redeem','fabricate-0','fabricate-10','occupy','transfer','recover'];
const allocationActions = ['request','approve','reserve','deliver','consume','return','cancel'];
const playerActions = ['r2:open','r2:fiat:tool-100','r2:fiat:tool-500','r2:gold:redeem',
 'r2:gold:fabricate-0','r2:gold:fabricate-10','r2:gold:occupy','r2:gold:transfer','r2:gold:recover',
 'r2:allocation:request','r2:allocation:consume','r2:allocation:return','r2:occultNotes:pay-a','r2:occultNotes:pay-b'];
const officerActions = ['r2:gold:authorize','r2:allocation:approve','r2:allocation:reserve',
 'r2:allocation:deliver','r2:allocation:cancel'];
const allActions = new Set([...playerActions, ...officerActions]);

function canUseResourceDesk(s) {
 return s.scene === 'hub' && s.phase === '异常' && !s.combat && !s.crisis &&
  s.systems?.death === 'alive' && !legacyOccupancy(s) && s.raid?.status!=='active' && !s.settlement?.active &&
  !Object.values(s.settlement?.pending || {}).some(Boolean);
}

function root(context) {
 return {schema: SCHEMA, fixture: context.scenario, ownerId: context.ownerId, receipts: []};
}

function ledgers() {
 return {
  fiat: {issuedFen: 0, balanceFen: 0, sellerFen: 0, tools: []},
  gold: {issuedGrams: 0, lots: [], rights: [], vessels: [], lossGrams: 0},
  allocation: {initialStock: 0, stock: 0, grant: null},
  occultNotes: {notes: [], delivery: null},
  opened: false
 };
}

function open(books, context) {
 const {budget, grams, stock, issuer} = context.profile;
 const isolatedRescue=isCanonRescue(context);
 const domains=isolatedRescue?['allocation']:['fiat','gold','allocation','occultNotes'];
 const authorizations = domains.map(domain =>
  resourceAuthorization(domain, context, context.ownerId));
 if (books.opened || !issuer || authorizations.some(auth => !auth)) return null;
 books.opened = true;
 Object.assign(books.fiat, {issuedFen: budget, balanceFen: budget});
 Object.assign(books.gold, {issuedGrams: grams, lots: isolatedRescue?[]:[{id: 'fixture:funded-lot', grams, holder: issuer.supplier}]});
 Object.assign(books.allocation, {initialStock: stock, stock});
 books.occultNotes.notes = (isolatedRescue?[]:context.profile.oneB?['a','b1']:['a','b1','b2']).map((key, index) => ({
  id: 'fixture:r2-note-' + key, denominationKey: index ? 'T-B' : 'T-A',
  seriesKey: 'fixture:r2-paper', sourceId: issuer.supplier, holder: context.ownerId,
  acceptedBy: null, receiptId: 'r2:open'
 }));
 return {budgetFen: budget, goldGrams: grams, stock, noteIds: books.occultNotes.notes.map(note => note.id), authorizations};
}

function tradeFiat(book, kind, context) {
 const price = {'tool-100': 10_000, 'tool-500': 50_000}[kind];
 if (!price || book.balanceFen < price) return null;
 book.balanceFen -= price;
 book.sellerFen += price;
 book.tools.push(kind);
 return {amountFen: price, assetId: 'fixture:' + kind, payer: context.ownerId, payee: context.profile.issuer.payee};
}

function applyGold(book, kind, context) {
 if (!goldActions.includes(kind)) return null;
 const [supplierLot, materials] = book.lots;
 const right = book.rights[0], asset = book.vessels[0], issuer = context.profile.issuer;
 if (kind === 'authorize' && !right && supplierLot.grams > 0) {
  const entry = {id: 'fixture:r2-right', limitGrams: context.profile.grams, remainingGrams: context.profile.grams,
   holder: context.ownerId, scope: issuer.caseId, expires: issuer.period, status: 'authorized'};
  book.rights.push(entry);
  return {rightId: entry.id, limitGrams: entry.limitGrams, holder: entry.holder};
 }
 if (kind === 'redeem' && right?.status === 'authorized' && right.remainingGrams <= supplierLot.grams) {
  const grams = right.remainingGrams;
  supplierLot.grams -= grams;
  right.remainingGrams = 0;
  right.status = 'redeemed';
  book.lots.push({id: 'fixture:r2-materials', grams, holder: context.ownerId});
  return {rightId: right.id, lotId: 'fixture:r2-materials', grams};
 }
 if (kind.startsWith('fabricate-') && materials && !asset) {
  const grams = 200, loss = kind === 'fabricate-10' ? 20 : 0;
  if (materials.grams < grams + loss) return null;
  materials.grams -= grams + loss;
  book.lossGrams += loss;
  const equipment = {id: 'fixture:r2-gold-sample', grams, lotId: materials.id, holder: context.ownerId, state: 'free'};
  book.vessels.push(equipment);
  return {assetId: equipment.id, lotId: materials.id, grams, lossGrams: loss};
 }
 if (kind === 'occupy' && asset?.state === 'free') {
  asset.state = 'occupied';
  asset.caseId = issuer.caseId;
  return {assetId: asset.id, caseId: issuer.caseId, disposition: asset.state};
 }
 if (kind === 'transfer' && asset?.state === 'occupied') {
  asset.state = 'custody';
  asset.holder = issuer.supplier;
  return {assetId: asset.id, holder: asset.holder, disposition: asset.state};
 }
 if (kind === 'recover' && asset?.state === 'custody') {
  asset.state = 'recovered';
  asset.holder = context.ownerId;
  return {assetId: asset.id, holder: asset.holder, disposition: asset.state};
 }
 return null;
}

function applyAllocation(book, kind, context) {
 if (!allocationActions.includes(kind)) return null;
 const {issuer, participant} = context.profile, grant = book.grant;
 if (kind === 'request' && !grant && issuer.identity === 'authorized-test-officer' &&
     participant?.identity === 'fixture:known-responder' && participant.region === issuer.region &&
     participant.period === issuer.period && participant.caseId === issuer.caseId &&
     participant.contribution === issuer.contribution) {
  book.grant = {id: 'fixture:r2-allocation', caseId: issuer.caseId, sku: context.item?.kind === 'red' ? 'fixture:r3-red-candle' : sku, holder: context.ownerId,
   sourceUnit: issuer.supplier, stockBatch: 'fixture:r2-supply-lot', quantity: 0, consumed: 0,
   scope: issuer.caseId, expiry: issuer.period, status: 'requested'};
 } else if (kind === 'approve' && grant?.status === 'requested') grant.status = 'approved';
 else if (kind === 'reserve' && grant?.status === 'approved' && book.stock > 0) {
  book.stock--;
  grant.quantity = 1;
  grant.status = 'reserved';
 } else if (kind === 'deliver' && grant?.status === 'reserved') grant.status = 'delivered';
 else if (kind === 'consume' && grant?.status === 'delivered') {
  grant.status = 'consumed';
  grant.consumed = 1;
 } else if ((kind === 'return' && grant?.status === 'delivered') ||
            (kind === 'cancel' && grant?.status === 'reserved')) {
  grant.status = kind === 'return' ? 'returned' : 'cancelled';
  book.stock++;
 } else return null;
 return {...book.grant, remainingStock: book.stock};
}

function payNotes(book, kind, context, receiptId) {
 const expected = {'pay-a': ['T-A'], 'pay-b': ['T-B','T-B']}[kind];
 if (!expected || book.delivery || context.profile.paperRefused) return null;
 const notes = book.notes.filter(note => note.holder === context.ownerId &&
  note.seriesKey === 'fixture:r2-paper' && note.denominationKey === expected[0]);
 if (notes.length !== expected.length) return null;
 const recipient = context.profile.issuer.recipient, assetId = 'fixture:r2-paper-delivery';
 for (const note of notes) Object.assign(note, {holder: recipient, acceptedBy: recipient, receiptId});
 book.delivery = {assetId, holder: context.ownerId, notes: notes.map(note => note.id), recipient};
 return {...book.delivery};
}

function post(books, receipts, action, context) {
 if (context.item && action!=='r2:open'){
  const permitted = context.item.kind==='gold' ? /^r2:gold:(authorize|redeem|fabricate-(?:0|10))$/ : /^r2:allocation:(request|approve|reserve|deliver)$/;
  if(!permitted.test(action))return null;
 }
 if (!allActions.has(action) || receipts.some(r => r.id === action)) return null;
 const [,domain,kind] = action.split(':');
 if (action !== 'r2:open' && !books.opened) return null;
 const role = officerActions.includes(action) ? 'officer' : 'player';
 if (context.role !== role) return null;
 const issuer = context.profile.issuer;
 if (!issuer) return null;
 const authorization = domain === 'open' ? null : resourceAuthorization(domain, context, context.ownerId);
 if (domain !== 'open' && !authorization) return null;
 let detail;
 if (domain === 'open') detail = open(books, context);
 else if (domain === 'fiat') detail = tradeFiat(books.fiat, kind, context);
 else if (domain === 'gold') detail = applyGold(books.gold, kind, context);
 else if (domain === 'allocation') detail = applyAllocation(books.allocation, kind, context);
 else if (domain === 'occultNotes') detail = payNotes(books.occultNotes, kind, context, action);
 return detail ? {id: action, domain, role, issuer: issuer.id, ownerId: context.ownerId,
  caseId: issuer.caseId, policy: RESOURCE_POLICY_VERSION, authorization, detail} : null;
}

function conserved(b) {
 const gold = b.gold;
 const reservedOrDelivered = ['reserved','delivered','consumed'].includes(b.allocation.grant?.status) ? 1 : 0;
 return b.fiat.balanceFen >= 0 && b.fiat.balanceFen + b.fiat.sellerFen === b.fiat.issuedFen &&
  gold.lots.every(lot => lot.grams >= 0) && gold.lots.reduce((n,lot) => n + lot.grams,0) +
  gold.vessels.reduce((n,asset) => n + asset.grams,0) + gold.lossGrams === gold.issuedGrams &&
  b.allocation.stock >= 0 && b.allocation.stock + reservedOrDelivered === b.allocation.initialStock;
}

function replay(data, context) {
 if (data?.schema !== SCHEMA || data.fixture !== context.scenario || data.ownerId !== context.ownerId ||
     Object.keys(data).length !== (Object.hasOwn(data,'r3') ? 5 : 4) || !Array.isArray(data.receipts) ||
     data.receipts.length < 1 || data.receipts.length > allActions.size) return null;
 const books = ledgers(), log = [];
 const other = resourceContextRole(context, context.role === 'player' ? 'officer' : 'player');
 for (const row of data.receipts) {
  if (!row || !['officer','player'].includes(row.role)) return null;
  // Replay fixes the authority of each operation without relying on who last opened the save.
  const expected = post(books, log, row.id, row.role === context.role ? context : other);
  if (!expected || JSON.stringify(expected) !== JSON.stringify(row) || !conserved(books)) return null;
  log.push(expected);
 }
 return books;
}

export function validResourcesR(state, context) {
 if (!state) return false;
 if (!Object.hasOwn(state, 'resourcesR')) return ![RESOURCE_CONTENT_VERSION, ITEM_CONTENT_VERSION].includes(state.contentVersion);
 const item = Object.hasOwn(state.resourcesR ?? {}, 'r3');
 const version=isCanonRescue(context)?CANON_RESCUE_VERSION:item?ITEM_CONTENT_VERSION:RESOURCE_CONTENT_VERSION;
 return state.contentVersion === version && state.version === 2 &&
  resourceContextMatches(context, state.settlement?.ownerId) && (!item || !!context.item) &&
  !!replay(state.resourcesR, context);
}

export function resourceBooks(s, context) {
 return s.resourcesR && validResourcesR(s, context) ? replay(s.resourcesR, context) : null;
}

export function resourceActions(s, context) {
 if (!resourceContextMatches(context, s?.settlement?.ownerId) || !canUseResourceDesk(s) || s.resourcesR?.r3 ||
     isCanonRescue(context)&&(s.regional.started||s.regional.declined) ||
     !validResourcesR(s, context)) return [];
 if (!s.resourcesR) return context.role === 'player' && context.profile.issuer ? ['r2:open'] : [];
 const options = context.role === 'officer' ? officerActions : playerActions;
 const books = replay(s.resourcesR, context);
 return options.filter(action => post(structuredClone(books), s.resourcesR.receipts, action, context));
}

export function actResource(s, action, context) {
 if (!resourceActions(s, context).includes(action)) return s;
 const data = s.resourcesR ?? root(context);
 const books = s.resourcesR ? replay(data, context) : ledgers();
 const receipt = post(books, data.receipts, action, context);
 if (!receipt || !conserved(books)) return s;
 return {...s, contentVersion: isCanonRescue(context)?CANON_RESCUE_VERSION:RESOURCE_CONTENT_VERSION,
  resourcesR: {...data, receipts: [...data.receipts, receipt]}};
}

export function projectResourcesR(s, context) {
 const legacy = {cash: s.v1.cash, baggedGold: s.v1.items.gold, deployedGold: s.bags,
  films: s.v1.items.film, barrier: s.systems.items.barrier};
 const books = resourceBooks(s, context);
 const item=books&&s.resourcesR.r3;
 if(item?.kind==='gold'){
  const asset=books.gold.vessels[0];
  asset.state=item.stage==='empty'?'free':item.stage;
  if(item.target)asset.targetRef=item.target;
  if(item.custodian)asset.holder=item.custodian;
 }
 if(item?.kind==='red'){
  const grant=books.allocation.grant;
  grant.fuelRemaining=item.fuel;
  if(item.stage==='spent'){grant.status='consumed';grant.consumed=1;}
  if(item.stage==='returned'){
   grant.status='returned';
   grant.holder=item.custodian;
   books.allocation.stock++;
  }
 }
 return {legacy, opened: !!books, supply: 'closed', fixture: books ? context.scenario : null,
  books, receipts: books ? structuredClone(s.resourcesR.receipts) : []};
}
