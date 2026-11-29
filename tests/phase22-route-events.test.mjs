import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame,act,available,validate} from '../src/engine.js';
import {makeSpirit,relationship} from '../src/progression.js';
import {createGameStore,SAVE_KEY} from '../src/game-store.js';
import {hostState} from '../src/spirits.js';
const fresh=id=>newGame('隔离专项','普通职员',101,'phase22-'+id,{heightCm:182,weightKg:70,age:22});
const step=(s,a,ctx)=>{assert.ok(validate(s),'before '+a);assert.ok(available(s,ctx).includes(a),a);const n=act(s,a,ctx);assert.notEqual(n,s,a);assert.ok(validate(n),'after '+a);return n;};
const path=(s,as)=>as.reduce((x,a)=>step(x,a),s);
const start=['raid:start','raid:rush'],tail=['combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const finish=['combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish'];
const fixture=(tag,ids,development=0,revivals=[34,22],combo=false)=>{const s=fresh(tag);s.spirits=ids.map((id,i)=>({...makeSpirit(id),development,revivalProgress:revivals[i]}));if(combo){s.relations.push(relationship(...s.spirits));s.systems.combinations.push({ids:s.spirits.map(g=>g.id),name:'嵌套媒介',disabledId:s.spirits[1].id});}assert.ok(validate(s));return s;};
test('rush entry and even safe source checks never vest cargo; three commissions and prior world danger remain',()=>{
 let s=fresh('early');
 for(let i=1;i<=3;i++){s=path(s,start);assert.equal(s.raid.cargo,0);assert.equal(s.raid.audit.risk,null);s=path(s,['combat:avoid','combat:avoid','raid:leave']);assert.equal(s.raid.result.reward,0);assert.equal(s.v1.cash,500);assert.equal(s.raid.history.length,i);assert.equal(s.raid.history.at(-1).audit.risk,null);}
 assert.ok(!available(s).includes('raid:start'));
 const immediate=path(fresh('immediate'),[...start,'raid:leave']);assert.equal(immediate.raid.result.reward,0);
});
test('quiet base reward unchanged; real rush exposure vests exactly once and only two actual seal subsidies',()=>{
 const q=path(fresh('quiet'),['raid:start','raid:silent',...tail]);
 assert.equal(q.raid.result.reward,80);assert.equal(q.raid.audit.risk,null);
 let s=path(fresh('rush'),[...start,'combat:risk']);assert.equal(s.raid.cargo,0);s=step(s,'combat:risk');assert.equal(s.raid.cargo,1);assert.equal(s.raid.audit.risk.outcome,'failed');assert.equal(s.life,55);
 s=path(s,finish);assert.equal(s.raid.result.reward,120);assert.equal(s.v1.cash,620+200);assert.equal(s.bags,0);assert.deepEqual(s.raid.audit.seals.map(x=>[x.node,x.event]),[[1,'echo'],[3,'shadow']]);assert.equal(new Set(s.raid.audit.seals.map(x=>x.id)).size,2);
 const proof=structuredClone(s.raid.history[0].audit);s=step(s,'raid:start');assert.deepEqual(s.raid.history[0].audit,proof);assert.equal(s.raid.audit.seals.length,0);
});
test('actual blocked exposure by consumable earns cargo without injury; early ward before window earns none',()=>{
 let s=path(fresh('film'),[...start,'combat:item']);assert.equal(s.raid.audit.risk,null);assert.equal(s.systems.items.barrier,1);
 s=step(s,'combat:risk');assert.equal(s.life,100);assert.equal(s.raid.audit.risk.outcome,'blocked');assert.equal(s.raid.cargo,1);
 s=path(s,finish);assert.equal(s.raid.result.reward,120);
 const early=path(fresh('film-early'),[...start,'combat:item','raid:leave']);assert.equal(early.raid.result.reward,0);
});
test('isolated basic, developed and combined ability paths obey cooldown and per-ghost cost; actual blocked window counts',()=>{
 let s=path(fixture('basic',['watch','echo']),[...start,'combat:ability:player-watch']);assert.equal(s.combat.cooldowns['player-watch'],1);assert.ok(!available(s).includes('combat:ability:player-watch'));assert.deepEqual(s.spirits.map(x=>x.revivalProgress),[46,22]);s=step(s,'combat:risk');assert.equal(s.raid.audit.risk.outcome,'partial');assert.equal(s.life,77);
 let d=path(fixture('developed',['watch','shadow'],50),[...start,'combat:focus:player-watch','combat:risk']);assert.equal(d.raid.audit.risk.outcome,'blocked');assert.equal(d.life,100);assert.ok(hostState(d).effectiveBurden>0);assert.ok(d.spirits[0].revivalProgress>d.spirits[1].revivalProgress);
 let c=path(fixture('combo',['watch','echo'],25,[20,22],true),[...start,'combat:combo','combat:risk']);assert.equal(c.raid.audit.risk.outcome,'blocked');assert.equal(c.life,100);assert.ok(c.spirits[0].revivalProgress>20&&c.spirits[1].revivalProgress>22);assert.ok(c.combat.cooldowns.combo>0);
});
test('zero, one and two containers require actual consumption, preserve receipt identity and no new purchase',()=>{
 let s=path(fresh('bags'),['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave']);assert.equal(s.bags,1);assert.equal(s.raid.history[0].audit.seals.length,1);
 s=path(s,['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:recover','combat:avoid','combat:avoid']);assert.equal(s.bags,0);assert.ok(!available(s).includes('raid:contain'));
 s=step(s,'raid:leave');assert.equal(s.raid.result.reward,40);assert.notEqual(s.raid.history[0].audit.seals[0].id,s.raid.history[1].audit.seals[0].id);
 s=path(s,[...start,'combat:item','combat:risk','combat:avoid']);assert.ok(!available(s).includes('raid:contain'));s=step(s,'raid:leave');assert.equal(s.raid.result.reward,40);assert.equal(s.raid.audit.seals.length,0);
});
test('legacy format2 active prepaid cargo safely defaults on actual action, settled archive stays unchanged, past seal not fabricated',()=>{
 let legacy=path(fresh('legacy'),start);delete legacy.raid.audit;legacy.raid.cargo=1;assert.ok(validate(legacy));const read=JSON.stringify(legacy);available(legacy);assert.equal(JSON.stringify(legacy),read);
 let end=step(legacy,'raid:leave');assert.equal(end.raid.result.reward,0);
 let previous=path(fresh('past'),['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain']);delete previous.raid.audit;assert.ok(validate(previous));previous=path(previous,['raid:recover','combat:avoid','combat:avoid','raid:contain','raid:finish']);assert.equal(previous.raid.audit.legacySeals,1);assert.deepEqual(previous.raid.audit.seals.map(x=>x.node),[3]);assert.equal(previous.raid.result.reward,80);
 let archived=path(fresh('archived'),['raid:start','raid:silent',...tail]);delete archived.raid.audit;delete archived.raid.history[0].audit;delete archived.raid.history[0].choice;const priorSubsidy=archived.raid.history[0].economy.subsidy;delete archived.raid.history[0].economy;archived.v1.cash-=priorSubsidy;archived.raid.result.after.cash-=priorSubsidy;archived.raid.history[0].growth.after.cash-=priorSubsidy;assert.ok(validate(archived));const history=JSON.stringify(archived.raid.history);archived=step(archived,'raid:start');assert.equal(JSON.stringify(archived.raid.history),history);
});
test('real death and crisis close with zero reward; risk evidence never grants ownership or retroactive payment',()=>{
 let s=path(fresh('death'),[...start,'combat:risk','combat:risk','combat:risk','combat:risk']);assert.equal(s.systems.death,'pending');assert.equal(s.raid.result.reward,0);assert.equal(s.raid.audit.risk.outcome,'failed');assert.equal(s.v1.cash,500);assert.ok(!available(s).includes('raid:leave'));s=step(s,'death:commit');assert.equal(s.systems.death,'committed');
 let d=path(fixture('crisis',['watch'],0,[94]),['raid:start','raid:silent','combat:ability:player-watch']);assert.ok(d.crisis);assert.equal(d.raid.result.reward,0);assert.ok(!available(d).includes('raid:leave'));
});
test('format2 persistence, stale transaction and write failure cannot duplicate or lose proof',()=>{
 let s=path(fresh('store'),[...start,'combat:item']);let bytes=JSON.stringify(s),fail=false;
 const storage={getItem:k=>k===SAVE_KEY?bytes:null,setItem:(k,v)=>{if(fail)throw Error('isolated write failure');if(k===SAVE_KEY)bytes=v;}};
 const store=createGameStore(storage);const snap=store.read(),old=bytes;fail=true;assert.equal(store.dispatch('combat:risk',snap.token).committed,false);assert.equal(bytes,old);fail=false;
 const next=store.dispatch('combat:risk',snap.token);assert.ok(next.committed);assert.equal(next.state.raid.cargo,1);const saved=bytes;assert.equal(store.dispatch('combat:risk',snap.token).committed,false);assert.equal(bytes,saved);
 const loaded=createGameStore(storage);assert.deepEqual(loaded.read().state.raid.audit,next.state.raid.audit);
 const out=loaded.dispatch('raid:leave',loaded.read().token);assert.ok(out.committed);assert.equal(out.state.raid.result.reward,40);assert.equal(loaded.dispatch('raid:leave',loaded.read().token).committed,false);assert.equal(out.state.v1.cash,540);
});
test('audit validator rejects malformed identities, duplicate seal, invalid cargo and missing owner',()=>{
 const s=path(fresh('invalid'),['raid:start','raid:silent',...tail]);
 for(const mutate of [x=>x.raid.audit.seals.push(x.raid.audit.seals[0]),x=>x.raid.audit.seals[0].id='wrong',x=>x.raid.cargo++,x=>delete x.settlement,x=>x.raid.history[0]=null,x=>x.raid.history.push(structuredClone(x.raid.history[0])),x=>x.raid.history[0].reward=120]){const x=structuredClone(s);mutate(x);assert.equal(validate(x),false);}
});

test('later source checks cannot vest the once-per-commission risk receipt again',()=>{
 let s=path(fresh('once'),[...start,'combat:item','combat:risk']);const proof=structuredClone(s.raid.audit.risk);
 s=path(s,['combat:item','combat:risk']);assert.equal(s.raid.cargo,1);assert.deepEqual(s.raid.audit.risk,proof);assert.equal(s.life,55);
 s=step(s,'raid:leave');assert.equal(s.raid.result.reward,40);
});
