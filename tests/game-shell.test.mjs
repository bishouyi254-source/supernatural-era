import test from 'node:test';
import assert from 'node:assert/strict';
import {createGameShell,resolveNavigation, shellPage,resumeTab,CORE_ROUTES} from '../src/game-shell.js';
import {newGame,available,act,validate} from '../src/engine.js';
import {newCombat} from '../src/combat.js';
const newState=()=>newGame('隔离测试','普通职员',42,'phase11-isolated',{heightCm:182,weightKg:70,age:22});
const legal=(s,a)=>{assert.ok(available(s).includes(a),a);const n=act(s,a);assert.notEqual(n,s);assert.ok(validate(n));return n};
test('core routes and overlay entrances share one dispatcher; no save/engine call',()=>{
 const state=newState();const before=JSON.stringify(state),events=[];
 const shell=createGameShell({getState:()=>state,enterTab:(p,o)=>events.push(['tab',p,o]),openOverlay:(p,o)=>events.push(['overlay',p,o])});
 for(const [id,tab] of Object.entries(CORE_ROUTES)){
   assert.ok(shell.navigate('shell:'+id));assert.equal(events.at(-1)[1],id==='battle'?'首页':tab);
 }
 assert.equal(shell.navigate('shell:unknown'),false);assert.equal(shell.navigate(null),false);
 assert.ok(shell.navigate('地图'));assert.equal(events.at(-1)[1],'map');
 assert.ok(shell.navigate('地图',{origin:'world-map'}));assert.equal(events.at(-1)[1],'地图');
 assert.ok(shell.navigate('厉鬼图鉴'));assert.equal(events.at(-1)[1],'codex');
 assert.ok(shell.navigate('同步共鸣'));assert.equal(events.at(-1)[1],'resonance');
 assert.deepEqual(resolveNavigation('驾驭厉鬼',state),{kind:'tab',tab:'技能工坊'});
 assert.deepEqual(resolveNavigation('背包与装备',state,{origin:'codex'}),{kind:'tab',tab:'拼图背包'});
 assert.equal(JSON.stringify(state),before);
});
test('resume chooses real ongoing route, combat and crisis/death without mutating snapshot',()=>{
 let s=newState();s=legal(s,'raid:start');assert.equal(resumeTab(s),'灵异挑战');
 s=legal(s,'raid:silent');assert.equal(resumeTab(s),'现场');const before=JSON.stringify(s);
 for(const target of ['shell:lobby','shell:route','shell:battle','shell:build','shell:settlement','shell:resume'])resolveNavigation(target,s);
 assert.equal(JSON.stringify(s),before);assert.equal(s.raid.status,'active');
 assert.equal(resumeTab({...s,crisis:true}),'现场');
 assert.equal(resumeTab({...s,systems:{...s.systems,death:'committed'}}),'现场');
});
test('actual mounted surface takes precedence over legacy tab',()=>{
 let s=newState();assert.equal(shellPage({tab:'主大厅',state:s}),'lobby');
 assert.equal(shellPage({tab:'技能工坊',state:s}),'build');
 assert.equal(shellPage({tab:'结算历史',state:s}),'settlement');
 assert.equal(shellPage({tab:'首页',state:s,raid:true}),'route');
 s=legal(legal(s,'raid:start'),'raid:silent');assert.equal(shellPage({tab:'灵异挑战',state:s,raid:true}),'battle');
 assert.equal(shellPage({tab:'现场',state:s,settlement:true}),'settlement');
 assert.equal(shellPage({tab:'现场',state:s,battle:true}),'battle');
});
test('existing raid lifecycle, valid format 2, settlement and actor ownership retained',()=>{
 let s=newState();const owner=s.settlement.ownerId;
 for(const a of ['raid:start','raid:silent','combat:avoid','combat:avoid','raid:contain','raid:leave'])s=legal(s,a);
 assert.equal(s.raid.status,'done');assert.equal(s.raid.result.reward,40);assert.equal(s.spirits.length,0);assert.equal(s.version,2);assert.equal(s.settlement.ownerId,owner);
 let b=newState();b.scene='echo';b.phase='异常';b.combat=newCombat('echo',b);assert.ok(validate(b));
 b=legal(b,'combat:retreat');assert.equal(b.settlement.records.length,1);assert.equal(b.settlement.records[0].ownerId,owner);assert.equal(b.settlement.records[0].resultCode,'escaped');
});
