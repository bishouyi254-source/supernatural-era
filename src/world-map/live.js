import {mountMap} from './controller.js';import {setRecords} from './fixture.js';import {liveRecords,openTarget} from './live-adapter.js';
import {gameStoreFor,importStoreBridge} from '../game-store.js';
const currentGameStore=()=>importStoreBridge(window.worldMapBridge?.store,gameStoreFor(localStorage));
let root=document.getElementById('map-demo'),view=null;
const badge=document.createElement('p');badge.dataset.gameRole='';badge.setAttribute('role','status');badge.style.cssText='margin:6px 18px;color:#e9e0d8;font:14px system-ui';root.before(badge);
function refresh(){const bridge=window.worldMapBridge;if(window.parent!==window&&!bridge?.store)return;const read=currentGameStore().read(),s=read.state;view?.destroy();const replacement=root.cloneNode(false);root.replaceWith(replacement);root=replacement;setRecords(liveRecords(s));view=mountMap(root,{onOpen:event=>{const target=openTarget(currentGameStore().read().state,event.dungeon);if(target&&bridge)bridge.navigate(target);else if(target)location.assign('index.html#map-route='+encodeURIComponent(target));else refresh();}});
root.dataset.storeVersion=String(read.version);root.dataset.gameRevision=String(read.revision??'');badge.textContent=s?'当前角色：'+s.name:'尚未载入有效角色存档';
root.addEventListener('click',e=>{const action=e.target.closest('[data-action]')?.dataset.action;if(action==='back'){if(bridge)bridge.close();else location.href='index.html';}if(action==='legacy'){if(bridge)bridge.navigate('地图');else location.href='index.html';}});
}
window.worldMapLive={refresh};refresh();window.addEventListener('storage',e=>{if(e.key==='supernatural-era.prototype.v2'&&!window.worldMapBridge)refresh();});
document.addEventListener('keydown',e=>{if(e.defaultPrevented||root.querySelector('dialog'))return;if(e.key==='Escape'){e.preventDefault();window.worldMapBridge?.close();}if(e.key==='Tab'){const items=[...root.querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')].filter(el=>el.getClientRects().length);const first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}});
