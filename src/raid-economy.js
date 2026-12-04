// Phase 2.4: receipt-backed commission benefits, not a new currency or merchant.
import {raidEntryAllowed} from './adventure-lifecycle.js';
import {itemTypes} from './v1.js';
export const RAID_GOLD_ACTION='raid:buy:gold';
export const RAID_SEAL_SUBSIDY=100;
const failed=h=>['死亡','失控中断'].includes(h.ending);
const proven=h=>failed(h)?[]:(h.audit?.seals||[]).map(x=>x.id);
export function awardRaidEconomy(s,h){
 if(h.economy!==undefined)return;
 const seals=proven(h);
 h.economy={format:1,seals,subsidy:seals.length*RAID_SEAL_SUBSIDY,purchased:[]};
 s.v1.cash+=h.economy.subsidy;
 if(h.economy.subsidy)s.journal.push('真实封区履约补助＋'+h.economy.subsidy+'现金；仅按已核验封区回执发放。');
}
export function validRaidEconomy(h){
 const e=h?.economy;if(e===undefined)return true;
 if(!e||e.format!==1||!Array.isArray(h.audit?.seals)||h.audit.seals.some(x=>typeof x?.id!=='string')||!Array.isArray(e.seals)||!Array.isArray(e.purchased))return false;
 const ids=proven(h);
 return JSON.stringify(e.seals)===JSON.stringify(ids)&&e.subsidy===ids.length*RAID_SEAL_SUBSIDY&&
 new Set(e.purchased).size===e.purchased.length&&e.purchased.every(id=>ids.includes(id))&&!(h.serial>=3&&e.purchased.length);
}
export function raidEconomy(s,legal=[]){
 const r=s.raid,h=r?.status==='done'?r.history.find(x=>x.serial===r.serial):null,e=h?.economy,price=itemTypes.gold.cash;
 const remaining=h&&h.serial<3&&e?e.seals.filter(id=>!e.purchased.includes(id)).length:0;
 let reason='';
 if(r?.status==='active')reason='委托进行中，采购须在合法结算后';
 else if((r?.serial||0)>=3)reason='三份委托已结束，无下一委托采购资格';
 else if(!remaining)reason='本间隔无未使用的真实封区采购资格';
 else if(s.dachang?.started)reason='大昌市原购买限制保留，未批准独立城市采购';
 else if(!raidEntryAllowed(s))reason='当前存在活动、危机或其他准入限制';
 else if(s.bags+s.v1.items.gold>=2)reason='已部署与持有容器合计已足两份';
 else if(s.v1.cash<price)reason='现金不足';
 // Ordinary v1 trade/build authority must actually be present. At >=120 cash,
 // an available build plan is a stock-independent witness of this local gate.
 else if(!legal.some(a=>a.startsWith('v1:build:')))reason='当前原有局外交易条件不满足';
 return {price,remaining,canBuy:!reason,reason,commissionsLeft:3-(r?.serial||0),base:r?.status==='done'?r.result?.reward??0:0,subsidy:e?.subsidy??0,total:(r?.status==='done'?r.result?.reward??0:0)+(e?.subsidy??0),inventory:s.v1.items.gold,deployed:s.bags};
}
export function buyRaidGold(s){
 const h=s.raid.history.find(x=>x.serial===s.raid.serial),e=h.economy,id=e.seals.find(x=>!e.purchased.includes(x));
 // Only the existing available/act transaction calls this function.
 s.v1.cash-=itemTypes.gold.cash;s.v1.items.gold++;e.purchased.push(id);
 s.journal.push('住宅区下一委托专属付费补给：现金－'+itemTypes.gold.cash+'，背包黄金容器＋1；请按原规则部署。普通商店库存不变。');
}
