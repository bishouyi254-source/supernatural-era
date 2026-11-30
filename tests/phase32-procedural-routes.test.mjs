import test from 'node:test';
import assert from 'node:assert/strict';
import {generateRoute,inspectRoute,verifyGenerated,ROUTE_TEMPLATES} from '../src/procedural-route.js';
import {newGame,available,act,validate} from '../src/engine.js';
import {makeSpirit} from '../src/progression.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {activityById} from '../src/activity-catalog.js';
const fresh=(seed=101,tag='ordinary')=>{const s=newGame('隔离路线','普通职员',seed,'p32-'+seed+'-'+tag);return [s,{phase32Integration:'PHASE32-ISOLATED',ownerId:s.settlement.ownerId}];};
function step(s,c,a){assert.ok(validate(s,c),'before '+a);assert.ok(available(s,c).includes(a),a);const n=act(s,a,c);assert.notEqual(n,s);assert.ok(validate(n,c),'after '+a);return n;}
const go=(s,c,actions)=>actions.reduce((v,a)=>step(v,c,a),s);
const seal=['combat:avoid','combat:avoid','raid:contain'];
const choose=id=>'raid:route:choose:'+id;
test('determinism, both branches, real logistics alternative and terminal paths',()=>{
 for(const opt of [false,true])for(let seed=0;seed<100;seed++){
  const g=generateRoute(seed,'qa',{optional:opt});assert.deepEqual(g,generateRoute(seed,'qa',{optional:opt}));assert.ok(verifyGenerated(g,'qa'));
  const x=inspectRoute(g);assert.ok(x.ok);assert.ok(x.full.every(p=>p.length===5));assert.ok(x.full.some(p=>p.includes('a1'))&&x.full.some(p=>p.includes('b1')));assert.ok(g.nodes.every(n=>Object.hasOwn(ROUTE_TEMPLATES,n.template)));
  if(!opt)assert.equal(g.nodes.length,9);
 }
});
test('six invalid graph mutations plus invalid version/duplicate IDs rejected',()=>{
 const g=generateRoute(101,'qa',{optional:false});const cases=[
  x=>x.nodes.find(n=>n.id==='a1').template='candidate-009',
  x=>x.edges.push({from:'start',to:'missing'}),
  x=>x.edges.push({from:'a2',to:'a1'}),
  x=>x.edges=x.edges.filter(e=>!(e.from==='a2'&&e.to==='exit')),
  x=>x.nodes.find(n=>n.id==='a3').template='echo',
  x=>x.edges=x.edges.filter(e=>e.to!=='b1'),
  x=>x.version=2,x=>x.nodes[1].id=x.nodes[0].id];
 for(const m of cases){const x=structuredClone(g);m(x);assert.equal(inspectRoute(x).ok,false);assert.equal(verifyGenerated(x,'qa'),false);}
 assert.throws(()=>generateRoute(-1,'qa'));assert.equal(verifyGenerated(g,'other'),false);
});
test('production ordinary entry remains closed; single embedded route with exact persisted graph',()=>{
 let [s,c]=fresh();assert.ok(!available(s).includes('raid:route:start'));assert.equal(act(s,'raid:route:start'),s);
 assert.ok(activityById(s,'raid',{context:c}).canStart);
 s=step(s,c,'raid:route:start');assert.ok(!validate(s));assert.deepEqual(available(s),[]);
 assert.equal(s.raid.route.graph.seed,s.seed);const saved=JSON.parse(JSON.stringify(s));assert.ok(validate(saved,c));assert.deepEqual(saved.raid.route.graph,s.raid.route.graph);
 assert.equal(act(s,choose('b3'),c),s);assert.equal(act(s,choose('a1'),{...c,ownerId:'wrong'}),s);
 assert.equal(activityById(s,'raid',{context:c}).nodes.length,s.raid.route.graph.nodes.length);
});
test('both routes execute actual combat in opposite order, no awards or procurement',()=>{
 for(const lane of ['a','b']){
 let [s,c]=fresh(101,lane);s=step(s,c,'raid:route:start');s=step(s,c,choose(lane+'1'));assert.equal(s.combat.eventId,lane==='a'?'echo':'shadow');
 assert.equal(activityById(s,'raid',{context:c}).nodes.find(n=>n.id===(lane==='a'?'b':'a')+'3').state,'disabled');
 s=go(s,c,seal);assert.equal(s.bags,1);assert.equal(act(s,choose((lane==='a'?'b':'a')+'2'),c),s);
 s=step(s,c,choose(lane+'2'));assert.equal(act(s,choose(lane+'2'),c),s);
 s=step(s,c,choose(lane+'3'));assert.equal(s.combat.eventId,lane==='a'?'shadow':'echo');s=go(s,c,seal);s=step(s,c,choose('finish'));
 assert.equal(s.raid.route.ending,'complete');assert.equal(s.raid.route.visited.length,5);assert.equal(s.bags,0);assert.equal(s.v1.cash,500);assert.equal(s.raid.result.reward,0);assert.equal(s.raid.history.length,0);assert.deepEqual(available(s,c),[]);assert.equal(s.spirits.length,0);assert.equal(s.lineage.pointsEarned,0);
 }
});
test('optional real salvage consumes choice, no second logistics; full film always permits rest',()=>{
 let seed=0;while(!generateRoute(seed,'qa').nodes.some(n=>n.id==='aextra'))seed++;
 let [s,c]=fresh(seed,'film');s.systems.items.barrier=1;s=go(s,c,['raid:route:start',choose('a1'),...seal]);
 assert.ok(available(s,c).includes(choose('aextra')));s=step(s,c,choose('aextra'));assert.equal(s.systems.items.barrier,2);assert.equal(act(s,choose('a2'),c),s);assert.ok(available(s,c).includes(choose('a3')));
 let [f,ctx]=fresh(seed,'full');f=go(f,ctx,['raid:route:start',choose('a1'),...seal]);assert.ok(!available(f,ctx).includes(choose('aextra')));assert.ok(available(f,ctx).includes(choose('a2')));
});
test('zero and one bag preserve actual withdrawal and no reward',()=>{
 for(const bags of [0,1]){let [s,c]=fresh(101,'bags'+bags);s.bags=bags;s=go(s,c,['raid:route:start',choose('b1'),'combat:avoid','combat:avoid']);if(bags)s=step(s,c,'raid:contain');else assert.ok(!available(s,c).includes('raid:contain'));s=step(s,c,'raid:leave');assert.equal(s.raid.route.ending,'withdraw');assert.equal(s.raid.route.current,'exit');assert.equal(s.v1.cash,500);}
});
test('actual death and crisis close route without clearing original consequences',()=>{
 let [s,c]=fresh(101,'death');s=go(s,c,['raid:route:start',choose('a1')]);for(let i=0;i<6&&s.systems.death==='alive';i++)s=step(s,c,'combat:risk');assert.equal(s.systems.death,'pending');assert.equal(s.raid.route.ending,'death');assert.ok(!available(s,c).includes('raid:leave'));s=step(s,c,'reaction:item');assert.equal(s.life,1);assert.equal(s.raid.route.ending,'death');assert.equal(s.v1.cash,500);
 let [q,d]=fresh(101,'crisis');q.spirits=[{...makeSpirit('watch'),revivalProgress:94}];q=go(q,d,['raid:route:start',choose('a1'),'combat:ability:player-watch']);assert.ok(q.crisis);assert.equal(q.spirits[0].revivalProgress,100);assert.equal(q.raid.route.ending,'crisis');assert.ok(!available(q,d).includes('raid:leave'));
});
test('same GameStore token rejects stale, failed writes and ordinary load of isolated state',()=>{
 let [s,c]=fresh();let raw=JSON.stringify(s),fail=false;const storage={getItem:k=>k===SAVE_KEY?raw:null,setItem(k,v){if(fail)throw Error('write failed');raw=v;}};
 const store=createGameStore(storage,{context:c});let token=store.read().token;assert.ok(store.dispatch('raid:route:start',token).committed);assert.equal(store.dispatch('raid:route:start',token).reason,'STALE');token=store.snapshot().token;
 fail=true;assert.equal(store.dispatch(choose('a1'),token).committed,false);assert.equal(raw,token);fail=false;assert.ok(store.dispatch(choose('b1'),token).committed);
 const reload=createGameStore(storage,{context:c});assert.equal(reload.read().state.raid.route.current,'b1');assert.equal(createGameStore(storage).read().error,'INVALID');
});
