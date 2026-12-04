import imported from './resource-source-register.js';

const extraChapters=[
 {id:'R4-W462',title:'鬼回头',url:'https://en.webnovel.com/book/11168014204763703/37432301431676752'},
 {id:'R4-W463',title:'最后一种能力',url:'https://en.webnovel.com/book/11168014204763703/37454917385437979'},
 {id:'R4-W649',title:'回归平静的时刻',url:'https://en.webnovel.com/book/11168014204763703/44411221407415826'},
 {id:'R4-W356',title:'死亡时间',url:'https://www.webnovel.com/book/11168014204763703/35345728730578123'},
 {id:'R4-W368',title:'新的冯全',url:'https://en.webnovel.com/book/11168014204763703/35602075193589585'},
 {id:'R4-W392',title:'说服',url:'https://en.webnovel.com/book/11168014204763703/36156233049859372'},
 {id:'R5-W172',title:'鬼烛之火',url:'https://www.webnovel.com/book/11168014204763703/32168117302893630'},
 {id:'R5-W176',title:'救人到底',url:'https://www.webnovel.com/book/11168014204763703/32238015475075528'}
];
export const sourceChapters=Object.freeze([...imported.sources.map(s=>Object.freeze({...s})),...extraChapters.map(s=>Object.freeze({...s,edition:'起点国际中文版',visibility:'本轮读到的开放正文'}))]);
const chapters=new Set(sourceChapters.map(s=>s.id));
const originalSpirits=new Set(['door','watch','shadow','echo']);
const selectedIdentity={
 eye:['S1',['W8','W19']], officer:['S1',['R4-W649','R4-W462']], hungry:['S1',['W234']],
 blood:['S1',['W57','W64']], headless:['S1',['W101','W828']], knocker:['S1',['W682']],
 'g1a-rope-candidate':['S2',['W208']], 'g1a-shroud':['S2',['W208']],
 'g1d-hand':['S1',['W682']], 'g1d-paper':['S1',['R4-W356','R4-W368']],
 'g1d-child':['S1',['W681','W682','R4-W392']]
};

function claim(tag, refs=[], approval='review-required'){
 return Object.freeze({tag,refs:Object.freeze(refs.filter(ref=>chapters.has(ref))),approval});
}
function entry(row, identity, rule){
 const type=row.type, tags=Object.freeze([...row.tags]);
 const archived=tags.includes('G1')||tags.includes('G2');
 return Object.freeze({id:row.id,type,tags,
  claims:Object.freeze({
   identity, rule,
   values:claim(archived?'G1':'U',[],archived?'legacy-or-isolated':'review-required'),
   acquisition:claim('U'),
   ownership:claim('U')
  }),
  formalApproval:'closed',
  compatibility:archived?'retain-existing':'review-required'
 });
}
function inherited(row){
 const id=row.id, spirit=id.startsWith('spirit.')?id.slice(7):null;
 let identity=claim('U'), rule=claim('U');
 if(spirit){
  if(originalSpirits.has(spirit)){identity=claim('G2',[],'legacy-or-isolated');rule=identity;}
  else if(Object.hasOwn(selectedIdentity,spirit))identity=claim(...selectedIdentity[spirit]);
  if(!originalSpirits.has(spirit))rule=claim('G1',[],'legacy-or-isolated');
 }else if(row.tags.includes('G2')){
  identity=claim('G2',[],'legacy-or-isolated');rule=claim('G1',[],'legacy-or-isolated');
 }else if(row.tags.includes('S1')){
  identity=claim('S1',row.sourceRefs);
  rule=claim('G1',[],'legacy-or-isolated');
 }else if(row.tags.includes('G1')){
  identity=claim('G1',[],'legacy-or-isolated');rule=identity;
 }
 return entry(row,identity,rule);
}
const rows=new Map(imported.records.map(row=>[row.id,inherited(row)]));
function add(id,type,tag,refs=[]){
 const row=entry({id,type,tags:tag==='G2'?['G2','G1']:[tag,'G1']},
  claim(tag,refs,tag==='G2'?'legacy-or-isolated':'review-required'),claim('G1',[],'legacy-or-isolated'));
 rows.set(id,row);
}
for(const id of ['watch','door','echo','shadow','echo-rush'])add('activity.'+id,'event','G2');
add('activity.raid','event','G2');
add('activity.procedural-raid','event','G2');
add('activity.chapter-legacy','event','G2');
add('activity.evolution','event','G2');
add('activity.contract','event','G2');
add('activity.mirror','event','U');
add('activity.hungry','event','S1',['W234']);
add('activity.school','event','S1',['W8','W19']);
add('activity.mall','event','S1',['W57','W64']);
add('activity.regional','event','S1',['R5-W172','R5-W176']);
add('reward.raid-supply-credit','reward','G1');
add('reward.legacy-chapters','reward','G1');
add('organization.hq-world','organization','S1',['W64','W975']);
add('organization.hq-player-contract','organization','G1');
add('organization.club-player-contract','organization','G2');

const activityIds={
 watch:'activity.watch',door:'activity.door',echo:'activity.echo',shadow:'activity.shadow',blood:'spirit.blood',
 headless:'spirit.headless','advanced-hungry':'spirit.hungry',headquarters:'organization.hq-world',
 school:'activity.school',mall:'activity.mall',hungry:'activity.hungry',regional:'activity.regional',
 raid:'activity.raid',contract:'activity.contract',evolution:'activity.evolution',mirror:'activity.mirror',
 'chapter-legacy':'activity.chapter-legacy'
};
const legacyAdapted=['village','dachang','journey-mall','journey-club','journey-village','city','bus',
 'social','reunion','city-crisis','finale','postwar','identity','transit'];
for(const id of legacyAdapted){
 activityIds[id]='activity.'+id;
 add(activityIds[id],'event','U');
}
for(const id of ['estate','temple','cemetery','pearl','training','peace','house','ningan','post','moon','room301']){
 activityIds[id]='location.'+id;
 add(activityIds[id],'location','U');
}
const routeIds=Object.freeze({
 entry:'activity.procedural-raid',echo:'activity.echo',shadow:'activity.shadow','echo-rush':'activity.echo-rush',
 'shadow-exposed':'legacy.H1',rest:'activity.procedural-raid',salvage:'legacy.film',
 finish:'activity.procedural-raid',withdraw:'activity.procedural-raid'
});
export const sourceRegistry=Object.freeze(Object.fromEntries(rows));
export const sourceRecord=id=>Object.hasOwn(sourceRegistry,id)?sourceRegistry[id]:null;
export const sourceForActivity=id=>Object.hasOwn(activityIds,id)?sourceRecord(activityIds[id]):null;
export const sourceForRoute=id=>Object.hasOwn(routeIds,id)?sourceRecord(routeIds[id]):null;
export function sourceIdentityLabel(record){
 const tag=record?.claims.identity.tag;
 return ({G2:'原创',G1:'游戏化',S1:'原著依据',S2:'来源推论'})[tag]??'来源待核实';
}
export function spiritSource(id){
 const record=sourceRecord('spirit.'+id);
 return {record,label:sourceIdentityLabel(record)};
}
