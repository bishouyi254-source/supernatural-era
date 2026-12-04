import {encounterAssessmentView} from './encounter-assessment-view.js';
import {runEffectSummary,preparationOffers} from './run-effects-view.js';
import {proceduralProjection,isProcedural} from './procedural-raid.js';
import {sourceIdentityLabel} from './canon-provenance.js';
import {hostState,revivalStage} from './spirits.js';
import {activeIds} from './v1.js';
import {activityById} from './activity-catalog.js';
import {activityProjection} from './adventure-lifecycle.js';
import {catalogView} from './activity-catalog-view.js';
import {events} from './content.js';
import {raidLabels} from './raid.js';
import {raidEconomy} from './raid-economy.js';
import {buildRealCombatData} from './combat-stage4-adapter.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const base='assets/phase15/';
const optimizedArt=new Map([
 ['shared/hero-standing-v1.png','shared/hero-standing-v1.webp'],
 ['combat/hero-battle-v1.png','combat/hero-battle-v1.webp'],
 ['combat/unidentified-anomaly-v1.png','combat/unidentified-anomaly-v1.webp'],
 ['build/cassette-art-v1.png','build/cassette-art-v1.webp'],
 ['build/echo-phone-art-v1.png','build/echo-phone-art-v1.webp'],
 ['route/route-background-v1.png','route/route-thumbnail-v1.webp']
]);
const art=(path,cls='',alt='')=>{
 const png=`<img class="${cls}" src="${base+path}" alt="${esc(alt)}" draggable="false">`;
 const webp=optimizedArt.get(path);
 const responsive=path==='shared/hero-standing-v1.png'?`<source type="image/webp" media="(max-width:600px) and (max-resolution:1.5dppx)" srcset="${base}shared/hero-standing-mobile.webp"><source type="image/webp" media="(max-width:1440px) and (max-resolution:1dppx)" srcset="${base}shared/hero-standing-medium.webp">`:'';
 return webp?`<picture class="p16-picture">${responsive}<source type="image/webp" srcset="${base+webp}">${png}</picture>`:png;
};
const icon=name=>art('shared/icon-'+name+'-default-v1.png','p15-icon');
const nameOf=(s)=>s.spirits.length?'驾驭者':'普通人';
const nav=(target,txt,ic,cls='')=>`<button class="p15-button ${cls}" data-tab="${esc(target)}" aria-label="${esc(txt)}">${ic?icon(ic):''}<span>${esc(txt)}</span></button>`;
const shell=(target,txt,ic,cls='')=>`<button class="p15-button ${cls}" data-shell-target="${esc(target)}" aria-label="${esc(txt)}">${ic?icon(ic):''}<span>${esc(txt)}</span></button>`;
const logo=()=>art('shared/game-logo-v1.png','p15-logo','神秘复苏 RPG · 灵异时代');
function header(title){return `<header class="p15-header p15-panel">${shell('shell:lobby','返回大厅','back','p15-back')}${logo()}<h1>${esc(title)}</h1>${nav('更新与显示','设置','gear','p15-settings')}</header>`;}
function meter(label,value,max,kind){return `<div class="p15-meter"><span>${icon(kind)}${esc(label)}</span><b>${esc(value)} / ${esc(max)}</b><progress class="p15-progress ${kind}" value="${Math.min(value,max)}" max="${max||1}" aria-label="${esc(label)}"></progress></div>`;}
function status(s,portrait=false){const h=hostState(s);return `<section class="p15-panel p15-status" aria-label="当前角色状态"><div class="p15-person">${portrait?art('shared/hero-avatar-v1.png','p15-avatar','角色头像'):icon('person')}<div><strong>${esc(nameOf(s))}</strong><small>${esc(s.name)}</small></div></div>${meter('身体',s.life,100,'body')}${meter('能量',s.energy,3,'energy')}${meter('宿主负荷',h.effectiveBurden,h.hostCapacity,'burden')}</section>`;}
const labels={body:'身体',energy:'能量',burden:'宿主负荷'};
export function isLobby(s,tab){if(!s||s.crisis||s.systems.death!=='alive')return false;if(tab==='主大厅')return true;const life=activityProjection(s);return tab==='首页'&&!s.combat&&['idle','ended'].includes(life.phase);}
export function lobbyScreen(s,snapshot){
 const h=hostState(s),life=activityProjection(s),raid=activityById(s,'raid');
 const running=['active','awaiting-settlement','awaiting-archive','restricted'].includes(life.phase);
 const start=running?shell('shell:resume','继续当前活动','arrow','p15-primary'):raid?.canStart?shell('activity:raid','开始挑战','arrow','p15-primary'):nav('地图','查看可用活动','map','p15-primary');
 return `<div class="phase15-lobby p15-surface"><section class="p15-lobby-scene"><header class="p15-lobby-head">${logo()}${nav('更新与显示','设置','gear','p15-settings')}</header><div class="p15-lobby-left">${status(s)}<nav class="p15-lobby-links" aria-label="大厅功能">${nav('角色','角色档案','document')}${shell('shell:build','厉鬼构筑','puzzle')}${nav('背包与装备','背包物资','bag')}${nav('厉鬼图鉴','厉鬼图鉴','book')}</nav></div><div class="p15-lobby-hero">${art('shared/hero-standing-v1.png','','普通人状态的中性主角立绘')}</div><div class="p15-lobby-right"><section class="p15-panel p15-driving"><h2>当前驾驭状态</h2><strong>${s.spirits.length?('持有 '+s.spirits.length+' · 启用 '+activeIds(s).length):'尚未驾驭厉鬼'}</strong><p>宿主 · ${esc(h.balanceState)} / ${esc(h.hostRisk)}风险</p><small>旧制现金 ${s.v1.cash} · 容器 入包 ${s.v1.items.gold} / 已部署 ${s.bags} · 剩余委托 ${3-(s.raid?.serial||0)}</small></section><button class="p15-panel p15-map-entry" data-tab="地图">${icon('map')}<span><strong>世界地图</strong><small>选择区域 · 查看事件</small></span><span class="p15-map-thumb" aria-hidden="true"></span></button><p class="p15-start-hint">${running?'恢复已有活动，不重新开始':raid?.canStart?'出发前确认物资':esc(raid?.entryReason||'查看当前活动')}</p>${start}</div></section><div class="p15-catalog-wrap">${catalogView(s,snapshot)}</div></div>`;
}
function raidButton(a,label,cls=''){return `<button class="p15-button ${cls}" data-raid-action="${esc(a)}">${esc(a==='combat:avoid'?'执行行动 · 避开媒介':a==='v1:item:gold'?'部署容器 +1':raidLabels[a]||label(a)||a)}</button>`;}
const nodeIcons=['person','encounter','supply','encounter','check'];
const riskNote=r=>r.mode==='procedural'?(r.choice==='rush'?(r.audit?.risk?'实际抢运风险已核验 · 无正式奖励':'抢运暴露风险待真实窗口核验 · 无正式奖励'):'隔离路线 · 无正式额外收益'):r.choice==='rush'?(r.audit?.risk?'抢运风险已核验 · 额外货物已入账':(r.node===1?'抢运风险待核验 · 实际暴露窗口处理后才入账':'抢运风险未核验 · 额外货物未入账')):r.choice==='silent'?'稳健路线': '路线尚未选择';
const nodeNotes=['选择接近方式；稳步或抢运（额外物资需经实际暴露窗口核验）。','真实接线室对抗；封锁路径需避险、行动窗口与容器。','取符膜或短歇，仅按现有资格。','真实背影对抗；未解决区域的危险仍保留。','按实际成果提交撤收，奖励由原引擎结算。'];
function routeNodes(s,row){const r=s.raid,active=r?.status==='active',i=active?r.node:-1;
 return `<ol class="p15-route-nodes" aria-label="五个真实活动节点">${row.nodes.map(n=>{const state=n.index===i?'current':active&&n.index<i?'complete':!active&&n.index===0?(row.canStart?'available':'disabled'):'future';return `<li class="p15-route-node ${state}" data-node-index="${n.index}" data-node-state="${state}" ${state==='current'?'aria-current="step"':''}><button type="button" class="p15-node-select" data-route-node="${n.index}" data-route-note="${esc(nodeNotes[n.index])}" aria-pressed="${state==='current'||state==='available'}"><div class="p15-node-disc">${art('shared/node-'+state+'-v1.png','p15-node-ring')}${(state==='current'||state==='available')?art('effects/node-'+(state==='current'?'current':'selected')+'-ring-polish-v1.png','p15-node-halo'):''}${icon(nodeIcons[n.index])}</div><strong>${esc(n.name)}</strong><span>${state==='current'?'当前位置':state==='complete'?'已推进':state==='available'?'可出发':state==='disabled'?'受限制':'未到达'}</span></button></li>`;}).join('')}</ol>`;
}
function raidHistory(s){const r=s.raid,x=r?.result,e=raidEconomy(s);return x?`<section class="raid-result"><h3>${esc(x.ending)}</h3><p>${esc(x.world)}</p><p>基础现金 ＋${x.reward} · 履约补助 ＋${e.subsidy} · <strong data-raid-total>实际到账 ${e.total}</strong> · 封锁 ${r.contained}/2 · 运回物资 ${r.cargo}</p><p>身体 ${r.start.life} → ${x.after.life}；能量 ${r.start.energy} → ${x.after.energy}；容器 ${r.start.bags} → ${x.after.bags}${r.start.barrier!==undefined&&x.after.barrier!==undefined?'；可用符膜 '+r.start.barrier+' → '+x.after.barrier:''}；负荷 ${r.start.burden} → ${x.after.burden}</p>${x.after.spirits.map(g=>{const old=r.start.spirits.find(v=>v.id===g.id);return `<p>${esc(g.name)}：开发 ${old?.development??0} → ${g.development}% · 独立复苏 ${old?.revival??0} → ${g.revival.toFixed(2)}%</p>`;}).join('')}</section>`:'';}
function routeScreen(s,legal,label){
 const row=activityById(s,'raid'),r=s.raid,active=r?.status==='active';const i=active?r.node:0;
 const actions=legal.filter(a=>a.startsWith('raid:')||!active&&['rest','v1:item:gold'].includes(a)),economy=raidEconomy(s,legal);
 return `<article class="raid phase15-route p15-surface">${header('住宅区 · 灵异路线')}<div class="p15-route-main">${status(s,true)}<div class="p15-route-graph">${routeNodes(s,row)}</div></div><section class="p15-panel p15-route-bottom"><div data-route-detail><h2>${active?'当前节点 · '+esc(row.nodes[i]?.name):'运输封锁 · 五节点真实路线'}</h2><p>${esc(active?nodeNotes[i]:row.canStart?'选择开始挑战；不会强制授予首鬼。':row.entryReason)}</p><small data-route-source>来源 · ${esc(sourceIdentityLabel(row.provenance))}</small><small data-route-inspect>当前操作区仅执行实际当前位置动作。</small><small>容器 ${s.bags} · 符膜 ${s.systems.items.barrier}${active?' · 已封锁 '+r.contained+'/2 · 运回 '+(r.audit?r.cargo:r.choice==='rush'?r.contained:r.cargo):''}</small><small data-raid-economy>现金 ${s.v1.cash} · 入包容器 ${economy.inventory} · 普通店库存 ${s.v1.stock.gold} · 已部署 ${economy.deployed} · 剩余委托 ${economy.commissionsLeft}</small>${!active?`<small data-raid-supply>下一委托专属采购：剩余 ${economy.remaining} 次 · ${economy.price}现金/个 · ${esc(economy.canBuy?'可购买至背包，需另行部署':economy.reason)}</small>`:''}${active?'<small data-raid-risk>'+esc(riskNote(r))+'</small>':''}</div><div class="p15-route-actions">${actions.map(a=>raidButton(a,label, a==='raid:leave'||a==='rest'?'':'p15-primary')).join('')}${!active&&!row.canStart?shell('shell:resume','返回当前活动','back'):''}</div></section><nav class="p15-aux">${nav('地图','世界地图','map')}${shell('shell:build','厉鬼构筑','puzzle')}${nav('背包与装备','物资','bag')}${nav('调查现场','旧调查路线','book')}</nav>${raidHistory(s)}</article>`;
}
function ghostArt(id){return id==='watch'?art('build/cassette-art-v1.png','p15-skill-art'):id==='echo'?art('build/echo-phone-art-v1.png','p15-skill-art'):icon('ghost');}
function raidCombat(s,legal,label,preview,context=null){
 const c=s.combat,r=s.raid,data=buildRealCombatData(s,context),known=data.enemy.displayName,h=hostState(s),a=activeIds(s);
 const skills=data.skills.filter(k=>k.ghostId!=='utility'||legal.includes(k.id)&&!['combat:avoid','combat:item','combat:risk','combat:observe'].includes(k.id));
 const ordinary=legal.filter(a=>['combat:avoid','combat:item','combat:risk','raid:contain','raid:leave'].includes(a));
 const skillKeys=new Set(skills.map(x=>x.id));
 const other=legal.filter(x=>!ordinary.includes(x)&&!skillKeys.has(x));
 const receipt=s.actionReceipt;
 const actual=c.turn>0&&receipt&&(/^(combat:|g1[abcd]p:|eye6:|v1:)/.test(receipt.action))?receipt:null;
 const ruleFact=actual?.facts.filter(t=>/规则对抗：|未满足触发条件|实际暴露源头窗口|专属规则拦截/.test(t)).at(-1);
 const feedback=c.turn===0?'本回合尚未执行行动':ruleFact||actual?.facts.find(t=>/部署对抗媒介|集中压制|收束掩护|嵌套媒介阻断|避开触发媒介|隔离符膜消耗/.test(t))||c.logs?.at(-1)?.text||'已执行 '+c.turn+' 个实际行动窗口';
 const committed=actual?`<details data-raid-actual><summary>上次已执行行动 · ${esc(data.skills.find(k=>k.id===actual.action)?.name||label(actual.action)||actual.action)}</summary>${actual.facts.map(t=>'<p>'+esc(t)+'</p>').join('')}${actual.changes.map(t=>'<p>'+esc(t)+'</p>').join('')||'<p>没有新增可见数值变化。</p>'}</details>`:'';

 const selected=preview&&data.skills.find(v=>v.id===preview);
 const chosen=selected||data.skills.find(v=>v.id==='combat:avoid'&&v.status==='available');
 return `<article class="raid phase15-combat p15-surface">${header('灵异战斗 · '+esc(c.eventId==='echo'?'接线室':'住宅区对抗'))}<div class="p15-battle-caption p15-panel">回合 ${c.turn+1} · ${esc(data.phase)} · ${esc(data.stageState)}</div><div class="p15-battle-stage ${c.eventId==='echo'?'p15-echo':''}"><div class="p15-player-art">${art('combat/hero-battle-v1.png','','主角战斗立绘')}</div><div class="p15-enemy-art">${art('combat/unidentified-anomaly-v1.png','','未识别异常的视觉示意')}</div><div class="p15-battle-feedback p15-panel" role="status">${esc(feedback)}</div><div class="p15-battle-huds">${status(s)}<section class="p15-panel p15-enemy"><h2>${esc(known)}</h2><p>${esc(data.stageRisk)}</p><p>目标：维持避险并封锁路径</p><strong>源头行动窗口 ${c.sourceGauge} / 100</strong><progress max="100" value="${c.sourceGauge}" aria-label="源头行动窗口"></progress><small>不是生命值 · 封锁 ${r.contained}/2</small><small data-raid-risk>${esc(riskNote(r))}</small></section></div></div><section class="p15-panel p15-console"><div class="p15-console-head"><h2>动态厉鬼能力库</h2><span>${s.spirits.length} 持有 · ${a.length} 启用</span><label class="p15-skill-filter">筛选 <select data-phase15-skill-filter><option value="all">全部</option>${s.spirits.map(g=>`<option value="${esc(g.id)}">${esc(g.name)}</option>`).join('')}<option value="available">仅可用</option></select></label></div><div class="p15-console-grid"><div><div class="p15-skills" aria-label="实际能力卡片">${skills.map(k=>{const g=s.spirits.find(x=>x.id===k.ghostId),allowed=legal.includes(k.id);return `<button data-skill-owner="${esc(k.ghostId)}" data-skill-participants="${esc(k.participating.join(' '))}" data-skill-status="${esc(k.status)}" class="p15-skill ${preview===k.id?'selected':''} ${allowed?'':'disabled'}" ${allowed?'data-raid-action="'+esc(k.id)+'"':'disabled'}>${ghostArt(g?.sourceId)}<strong>${esc(k.name)}</strong><span>${allowed?'能量 '+k.energy:k.status==='cooldown'?'冷却中 · '+k.cooldownRemaining:esc(k.reason)}</span></button>`;}).join('')||'<p>尚未驾驭厉鬼。可从普通行动、物品或合法撤离处理。</p>'}</div><div class="p15-ordinary"><strong>普通行动</strong>${ordinary.map(x=>raidButton(x,label,x==='combat:avoid'?'p15-primary':'')).join('')}${other.map(x=>raidButton(x,label)).join('')}</div></div><div class="p15-panel p15-action-detail"><h3>${chosen?esc(chosen.name):'当前行动资格'}</h3><p>${chosen?esc(chosen.description):'仅显示实际规则提供的可用动作。'}</p>${chosen?`<p>基础能量消耗 ${chosen.energy} · 额外负荷 ${chosen.burden}（实际返还与结算以回执为准）</p>`:''}${committed}${encounterAssessmentView(s,legal)}${runEffectSummary(s)}<details open><summary>逐鬼独立复苏与开发</summary>${s.spirits.map(g=>`<div><span>${esc(g.name)} · ${esc(revivalStage(g.revivalProgress))}</span><b>${g.revivalProgress.toFixed(1)}% · 负荷 ${g.burden}</b><small>实际开发 ${g.development}% · 本委托调用 ${r.mastery[g.id]||0} 次</small><progress class="p15-revival" value="${g.revivalProgress}" max="100"></progress>${chosen&&Object.hasOwn(chosen.revivalByGhost,g.id)?'<small>本动作预估 +'+esc(chosen.revivalByGhost[g.id])+'%</small>':''}</div>`).join('')||'<p>无持有厉鬼</p>'}</details><details><summary>查看规律</summary><p>${esc(data.knownRules?.join('；')||'尚无已确认规律；以实际现场和合法行动为准。')}</p></details>${nav('背包与装备','查看物品','bag')}${nav('地图','地图','map')}</div></div></section></article>`;
}
export function phase15RaidView(s,legal,label,preview=null,context=null){return s.combat&&s.raid?.status==='active'?raidCombat(s,legal,label,preview,context):isProcedural(s)?proceduralScreen(s,legal,label):routeScreen(s,legal,label);}
// Phase 3.2: render committed topology, never generate or advance from a preview.
function proceduralScreen(s,legal,label,selected=null){
 const p=proceduralProjection(s,legal),r=s.raid;
 if(!p)return `<article class="raid phase15-route p15-surface">${header('程序化路线 · 隔离验证')}<section class="p15-panel p15-route-bottom"><p>仅开发验证；无正式奖励、采购与重复受理。</p>${legal.includes('raid:route:start')?raidButton('raid:route:start',()=> '确认生成路线','p15-primary'):''}</section></article>`;
 const layout=mobile=>{const pos={};for(let layer=0;layer<=4;layer++){const list=p.nodes.filter(n=>n.layer===layer).sort((a,b)=>a.id.localeCompare(b.id));list.forEach((n,i)=>{const spread=(i+1)/(list.length+1);pos[n.id]=mobile?{x:spread*100,y:10+layer*20}:{x:10+layer*20,y:spread*100};});}return pos;};
 const desktop=layout(false),mobile=layout(true),line=(pos,cls)=>`<svg class="p32-links ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${p.edges.map(e=>`<line x1="${pos[e.from].x}" y1="${pos[e.from].y}" x2="${pos[e.to].x}" y2="${pos[e.to].y}" class="${p.visited.includes(e.from)&&p.visited.includes(e.to)&&p.visited.indexOf(e.to)===p.visited.indexOf(e.from)+1?'traversed':e.to==='exit'?'exit-edge':e.from===p.current&&p.nodes.find(n=>n.id===e.to)?.state==='available'?'frontier':''}"/>`).join('')}</svg>`;
 const n=p.nodes.find(n=>n.id===selected)||p.nodes.find(n=>n.id===p.current),action=n.id==='exit'?'raid:leave':'raid:route:choose:'+n.id;
 const labels={current:'当前位置',complete:'已完成',available:'可达',future:'未探索',disabled:'受限制'};
 const notes={entry:'路线已生成并保存。',echo:'实际接线室媒介遭遇。进入后使用原战斗规则。',shadow:'实际背影媒介遭遇。进入后使用原战斗规则。',rest:'使用原短歇：身体＋8、能量＋1（上限不变）。',salvage:'取膜一份，须实际符膜未满；与短歇互斥。',finish:'结束隔离验证；不发放正式奖励。',withdraw:'当前规则允许时提前撤离；真实消耗及后果保留。'};
 const can=legal.includes(action);
 return `<article class="raid phase15-route p15-surface p32-route">${header('住宅区 · 程序化路线（隔离）')}<p class="p32-notice">开发验证 · 种子 ${p.seed} · 生成器 v${p.version} · 无正式奖励/采购 · 虚线为提前撤离连接</p><div class="p15-route-main p32-main">${status(s,true)}<div class="p32-graph" aria-label="实际保存的路线图">${line(desktop,'p32-desktop')}${line(mobile,'p32-mobile')}${p.nodes.map(x=>`<button type="button" class="p32-node ${x.state}" data-proc-node="${esc(x.id)}" aria-pressed="${n.id===x.id}" aria-label="${esc(x.name+' '+labels[x.state])}" style="--dx:${desktop[x.id].x}%;--dy:${desktop[x.id].y}%;--mx:${mobile[x.id].x}%;--my:${mobile[x.id].y}%"><span class="p32-emblem">${art('shared/node-'+x.state+'-v1.png','p32-ring')}${icon(({entry:'person',echo:'encounter','echo-rush':'warning','shadow-exposed':'warning',shadow:'encounter',rest:'rest',salvage:'supply',finish:'check',withdraw:'door'})[x.template])}</span><strong>${esc(x.name)}</strong><small>${labels[x.state]}</small></button>`).join('')}</div></div><section class="p15-panel p15-route-bottom"><div data-proc-detail><h2>${esc(n.name)} · ${labels[n.state]}</h2><p>${esc(n.description||notes[n.template])}</p><p>${esc(n.resource||'')}</p><small data-route-source>来源 · ${esc(sourceIdentityLabel(n.provenance))}</small>${!can&&n.state==='disabled'?'<p>'+esc(n.reason||'当前分支不可达或活动已结束')+'</p>':''}${n.result?'<p data-event-result>实际结果：身体 '+n.result.before.life+' → '+n.result.after.life+' · 能量 '+n.result.before.energy+' → '+n.result.after.energy+' · 容器 '+n.result.before.bags+' → '+n.result.after.bags+' · 符膜 '+n.result.before.barrier+' → '+n.result.after.barrier+'</p>':''}${encounterAssessmentView(s,legal,n.id)}${runEffectSummary(s)}${preparationOffers(legal)}<p>访问 ${p.visited.length} · 封锁 ${r.contained}/2 · 容器 ${s.bags} · 符膜 ${s.systems.items.barrier}</p>${p.ending?'<p data-proc-ending>隔离结束：'+esc(({complete:'正常完成',withdraw:'提前撤离',death:'死亡',crisis:'复苏危机'})[p.ending])+'；现金奖励0，'+esc(r.result.world)+'</p>':''}</div><div class="p15-route-actions">${can?`<button class="p15-button p15-primary" data-proc-confirm="${esc(action)}">确认 ${esc(n.name)}</button>`:'<button class="p15-button" disabled data-proc-confirm>当前不可执行</button>'}${legal.includes('raid:leave')?'<button class="p15-button" data-proc-node="exit">查看撤离</button>':''}</div></section><nav class="p15-aux">${nav('地图','世界地图','map')}${shell('shell:build','厉鬼构筑','puzzle')}${nav('背包与装备','物资','bag')}${s.combat?shell('shell:battle','返回战斗','back'):''}</nav></article>`;
}
export function phase32RouteView(s,legal,label,selected=null){return proceduralScreen(s,legal,label,selected);}

export function stampPhase15(root){
 const page=root.querySelector('.phase15-lobby')?'lobby':root.querySelector('.phase15-route')?'route':root.querySelector('.phase15-combat')?'combat':root.querySelector('.workshop-page')?'build':root.querySelector('#real-combat-root')?'real-combat':'';
 if(page){
 root.dataset.phase15Page=page;
 const w=root.querySelector('.workspace'),surface=w?.querySelector('.p15-surface,.workshop-page,#real-combat-root');
 if(w&&surface){
  for(const node of surface.querySelectorAll('[data-route-node]'))node.onclick=()=>{
   surface.querySelectorAll('[data-route-node]').forEach(b=>b.setAttribute('aria-pressed',String(b===node)));
   const out=surface.querySelector('[data-route-inspect]');if(out)out.textContent='查看节点 '+(Number(node.dataset.routeNode)+1)+'：'+node.dataset.routeNote+' 当前操作仍以实际位置为准。';
  };
  const filter=surface.querySelector('[data-phase15-skill-filter]');
  if(filter)filter.onchange=()=>{for(const card of surface.querySelectorAll('[data-skill-owner]'))card.hidden=!(filter.value==='all'||filter.value==='available'&&card.dataset.skillStatus==='available'||(card.dataset.skillOwner===filter.value||card.dataset.skillParticipants?.split(' ').includes(filter.value)));};
  const confirm=w.querySelector('.raid-preview'),detail=surface.querySelector('.p15-action-detail');
  if(confirm&&detail)detail.prepend(confirm);
  const extras=[...w.children].filter(x=>x!==surface&&!x.matches('.game-shell-nav,.raid-preview,.status,.view-heading'));
  if(extras.length){
   const details=document.createElement('details');details.className='p15-legacy-help';const summary=document.createElement('summary');summary.textContent='原有教程、行动与辅助档案';details.append(summary,...extras);w.append(details);
  }
 }
 }else delete root.dataset.phase15Page;
}
