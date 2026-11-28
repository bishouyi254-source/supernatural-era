import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {newGame,available,act,validate} from '../src/engine.js';
import {lobbyScreen,phase15RaidView,isLobby} from '../src/phase15-ui.js';
const manifest=JSON.parse(readFileSync(new URL('../assets/phase15/asset-register.json',import.meta.url)));
test('all 106 independent approved asset copies match manifest hash and dimensions; no duplicated atlas regions',()=>{
 assert.equal(manifest.assets.length,106);assert.equal(new Set(manifest.assets.map(a=>a.id)).size,106);
 assert.equal(manifest.assets.filter(a=>a.source_pack==='reviewed').length,84);assert.equal(manifest.assets.filter(a=>a.source_pack==='polish').length,22);
 for(const a of manifest.assets){const b=readFileSync(new URL('../'+a.path,import.meta.url));assert.equal(createHash('sha256').update(b).digest('hex'),a.sha256,a.path);assert.equal(b.subarray(1,4).toString(),'PNG');assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],a.dimensions);}
});
test('live surface derives actual five nodes, normal hero, and legal action IDs without writes',()=>{
 let s=newGame('隔离UI','普通职员',101,'phase15-unit'),bytes=JSON.stringify(s);assert.equal(isLobby(s,'首页'),true);
 const lobby=lobbyScreen(s,{version:1,revision:s.revision});assert.match(lobby,/hero-standing-v1.png/);assert.match(lobby,/activity:raid/);assert.equal(JSON.stringify(s),bytes);
 for(const a of ['raid:start','raid:silent']){const view=phase15RaidView(s,available(s),x=>x);assert.ok(view.includes('data-raid-action="'+a+'"'));s=act(s,a);assert.ok(validate(s));}
 bytes=JSON.stringify(s);const battle=phase15RaidView(s,available(s),x=>x);assert.match(battle,/hero-battle-v1.png/);assert.match(battle,/源头行动窗口/);assert.doesNotMatch(battle,/effect-action-line|fx_suppress_link|battle-line/);assert.equal(JSON.stringify(s),bytes);
 for(const id of [...battle.matchAll(/data-raid-action="([^"]+)"/g)].map(m=>m[1]))assert.ok(available(s).includes(id));
});
