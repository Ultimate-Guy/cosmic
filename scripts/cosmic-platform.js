(()=>{'use strict';if(window.__COSMIC_PLATFORM__)return;window.__COSMIC_PLATFORM__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
const css=document.createElement('style');css.textContent='#cosmic-platform-panel{position:fixed;right:14px;bottom:58px;z-index:2147483002;width:min(420px,calc(100vw - 28px));max-height:78vh;overflow:auto;padding:14px;border:1px solid #2dccff;border-radius:14px;background:#06131cf5;color:#eaf8ff;font:13px system-ui;box-shadow:0 20px 60px #000b}#cosmic-platform-panel h3{margin:0 0 8px;color:#62dcff}#cosmic-platform-panel section{padding:10px 0;border-top:1px solid #173746}#cosmic-platform-panel button,#cosmic-platform-panel input{box-sizing:border-box;border:1px solid #22566b;border-radius:8px;background:#091e2a;color:#dff8ff;padding:7px;margin:3px}#cosmic-platform-panel input{width:calc(100% - 6px)}#cosmic-platform-launch{position:fixed;right:14px;bottom:14px;z-index:2147483001;border:1px solid #2dccff;border-radius:999px;background:#06131c;color:#9feaff;padding:9px 13px;font:800 12px system-ui;cursor:pointer;box-shadow:0 8px 30px #0008}';document.head.appendChild(css);
const profile=()=>window.CosmicCloudProfile?.local?.()||{};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function open(url,name,type='external'){window.CosmicSpaces?.open({url,name,type})}
async function show(){let p=document.getElementById('cosmic-platform-panel');if(p){p.remove();return}p=document.createElement('div');p.id='cosmic-platform-panel';p.innerHTML='<h3>☄ Cosmic Platform</h3><button data-close>Close</button><section><b>Cosmic Spaces</b><div><button data-space="games">Games</button><button data-space="youtube">YouTube</button><button data-space="apps">Apps</button><button data-space="studio">Cosmic Studio</button><button data-space="current">Current Page</button></div><small>Open multiple Cosmic surfaces as movable/resizable windows.</small></section><section><b>Cloud Profile</b><input id="cp-user" placeholder="Choose any username" value="'+esc(profile().username||localStorage.getItem('cosmicCurrentUserV1')||'')+'"><input id="cp-pass" type="password" autocomplete="current-password" placeholder="Cloud password"><button data-account>Create / Connect</button><button data-sync>Sync Profile</button><div id="cp-status"></div></section><section><b>Arcade Network</b><button data-events>Load Event</button><div id="cp-event"></div></section><section><b>Game Rooms</b><input id="cp-room" placeholder="Room name"><button data-create-room>Create Room</button><input id="cp-code" placeholder="Join code"><button data-join-room>Join Room</button><div id="cp-room-status"></div></section>'+((()=>{try{return localStorage.getItem('cosmicCurrentUserV1')==='TheDevilAngel'}catch(_){return false}})()?'<section><b>Developer Tools</b><div><input id="cp-entry" placeholder="HTML entry URL or path"><button data-foundry>Foundry Scan</button><button data-shield>Deployment Shield</button></div><pre id="cp-foundry" style="white-space:pre-wrap"></pre><pre id="cp-shield" style="white-space:pre-wrap"></pre></section>':'');document.body.appendChild(p);
p.querySelector('[data-close]').onclick=()=>p.remove();
const siteRoot=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
const map={games:[new URL(siteRoot+'pages/lessons/lessons.html',location.origin).href,'Games'],youtube:[new URL(siteRoot+'youtube/youtube.html',location.origin).href,'Cosmic YouTube'],apps:[new URL(siteRoot+'apps/apps.html',location.origin).href,'Apps'],studio:[new URL(siteRoot+'cosmic-studio.html',location.origin).href,'Cosmic Studio'],current:[location.href,document.title||'Current Page']};
p.querySelectorAll('[data-space]').forEach(b=>b.onclick=()=>{const x=map[b.dataset.space];open(new URL(x[0],location.href).href,x[1],b.dataset.space)});
const connectButton=p.querySelector('[data-account]');const syncButton=p.querySelector('[data-sync]');const statusNode=p.querySelector('#cp-status');
connectButton.onclick=async()=>{
  const name=String(p.querySelector('#cp-user').value||'').normalize('NFC').trim();
  const password=p.querySelector('#cp-pass').value;
  if(!name){statusNode.textContent='Enter a username.';return;}
  if(!password){statusNode.textContent='Enter your Cloud password.';return;}
  connectButton.disabled=true;syncButton.disabled=true;statusNode.textContent='Connecting to Cosmic Cloud…';
  try{
    let account;
    try{account=await window.CosmicCloudProfile.reserve(name,password);}
    catch(error){if(error?.message!=='taken')throw error;account=await window.CosmicCloudProfile.login(name,password);}
    const result=await window.CosmicCloudProfile.sync();
    statusNode.textContent='Connected as '+account.username+'. '+(result.direction==='download'?'Downloaded Cloud data.':result.direction==='noop'?'No local snapshot to upload; Cloud data was left unchanged.':'Uploaded this device’s Cosmic data to Cloud.');
  }catch(error){
    const code=error?.message||'';
    statusNode.textContent=code==='invalid-credentials'?'That username exists, but the password did not match.':
      code==='cloud-login-not-enabled'?'This older account needs a Cloud password set before it can connect.':
      code==='account-service-unavailable'?'Cosmic Cloud is unavailable. Check your connection and try again.':
      (code||'Cloud connection failed.');
  }finally{connectButton.disabled=false;syncButton.disabled=false;}
};
syncButton.onclick=async()=>{
  syncButton.disabled=true;statusNode.textContent='Syncing Cosmic data…';
  try{
    const result=await window.CosmicCloudProfile.sync();
    statusNode.textContent=result.direction==='download'?'Downloaded Cosmic data from Cloud.':result.direction==='noop'?'No local snapshot to upload; Cloud data was left unchanged.':'Synced this device’s Cosmic data to Cloud.';
  }catch(error){statusNode.textContent=error?.message||'Cosmic Cloud sync failed.';}
  finally{syncButton.disabled=false;}
};
p.querySelector('[data-events]').onclick=async()=>{const d=await window.CosmicEvents.get();p.querySelector('#cp-event').textContent=d?.event?JSON.stringify(d.event,null,2):'No active event yet.'};
const roomStatus=p.querySelector('#cp-room-status');
const renderRoom=room=>{if(!room){roomStatus.innerHTML='<span style="opacity:.8">You are not currently in a room.</span>';return}const s=window.CosmicRooms.session?.();const members=(room.players||[]).map(x=>'<div style="display:flex;justify-content:space-between;padding:4px 0"><span>👤 '+esc(x.name)+'</span><small>'+(String(x.id)===String(room.host)?'HOST':'')+'</small></div>').join('');roomStatus.innerHTML='<div style="margin-top:8px;padding:9px;border:1px solid #22566b;border-radius:9px"><b>'+esc(room.name)+'</b><br><small>Join code: <strong>'+esc(room.code)+'</strong> • '+(room.players?.length||0)+' member(s)</small><div style="margin-top:6px">'+members+'</div><button data-leave-room style="margin-top:7px">Leave Room</button></div>';roomStatus.querySelector('[data-leave-room]').onclick=async()=>{const b=roomStatus.querySelector('[data-leave-room]');b.disabled=true;try{await window.CosmicRooms.leave();renderRoom(null)}catch(e){roomStatus.textContent=e.message}}};
p.querySelector('[data-create-room]').onclick=async()=>{try{const name=p.querySelector('#cp-room').value.trim()||'Cosmic Room';const code=Math.random().toString(36).slice(2,6).toUpperCase();const d=await window.CosmicRooms.create(name,code);renderRoom(d.room)}catch(e){roomStatus.textContent=e.message}};
p.querySelector('[data-join-room]').onclick=async()=>{try{const code=p.querySelector('#cp-code').value.trim().toUpperCase();const d=await window.CosmicRooms.join(code);renderRoom(d.room)}catch(e){roomStatus.textContent=e.message}};
window.CosmicRooms.current?.().then(renderRoom).catch(()=>renderRoom(null));
const devAuthorized=(()=>{try{return localStorage.getItem('cosmicCurrentUserV1')==='TheDevilAngel'}catch(_){return false}})();
p.querySelector('[data-foundry]')?.addEventListener('click',()=>{if(!devAuthorized)return;const x=window.CosmicFoundry.scan(p.querySelector('#cp-entry').value);p.querySelector('#cp-foundry').textContent=JSON.stringify(x,null,2)});
p.querySelector('[data-shield]')?.addEventListener('click',async()=>{if(!devAuthorized)return;const d=await window.CosmicDeploymentShield.check();p.querySelector('#cp-shield').textContent=JSON.stringify(d,null,2)});
}
window.CosmicPlatform={api:API,show,profile:()=>profile(),openSpaces:open,cloudProfile:window.CosmicCloudProfile,foundry:window.CosmicFoundry,compatibility:window.CosmicCompatibility,events:window.CosmicEvents,rooms:window.CosmicRooms,deploymentShield:window.CosmicDeploymentShield};
function eligible(){try{const path=location.pathname||'';const entryPage=/\/pages\/lessons\/lessons\.html$/i.test(path);const unlocked=sessionStorage.getItem('cosmicGamesUnlocked')==='1';const account=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');return entryPage&&unlocked&&!!account?.username&&!!account?.account_token}catch(_){return false}}
function boot(){const existing=document.getElementById('cosmic-platform-launch');if(!eligible()){existing?.remove();document.getElementById('cosmic-platform-panel')?.remove();return}const b=existing||document.body.appendChild(document.createElement('button'));b.id='cosmic-platform-launch';b.textContent='☄ Cosmic Platform';b.onclick=show}
window.addEventListener('cosmic-account-authenticated',boot);window.addEventListener('cosmic-account-logged-out',boot);window.addEventListener('storage',event=>{if(!event.key||event.key==='cosmicCloudAccountV1')boot()});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();})();