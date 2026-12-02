(()=>{'use strict';if(window.__COSMIC_PLATFORM__)return;window.__COSMIC_PLATFORM__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
const siteRoot=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
const css=document.createElement('style');css.textContent="#cosmic-platform-panel{position:fixed;right:14px;bottom:58px;z-index:2147483647;width:min(560px,calc(100vw - 24px));max-height:82vh;overflow:auto;padding:14px;border:1px solid #2dccff;border-radius:14px;background:#06131cf7;color:#eaf8ff;font:13px system-ui;box-shadow:0 20px 60px #000b;scrollbar-color:#22566b #06131c}#cosmic-platform-panel h3{margin:0 0 8px;color:#62dcff}#cosmic-platform-panel section{padding:10px 0;border-top:1px solid #173746}#cosmic-platform-panel button,#cosmic-platform-panel input{box-sizing:border-box;border:1px solid #22566b;border-radius:8px;background:#091e2a;color:#dff8ff;padding:7px;margin:3px}#cosmic-platform-panel input,#cosmic-platform-panel textarea{width:calc(100% - 6px)}#cosmic-platform-panel textarea{box-sizing:border-box;border:1px solid #22566b;border-radius:8px;background:#091e2a;color:#dff8ff;padding:8px;margin:3px;font:inherit;resize:vertical}#cosmic-platform-launch{position:fixed;right:14px;bottom:14px;z-index:2147483647;border:1px solid #2dccff;border-radius:999px;background:#06131c;color:#9feaff;padding:9px 13px;font:800 12px system-ui;cursor:pointer;box-shadow:0 8px 30px #0008}#cp-engineering{margin:10px 0;padding:12px;border:1px solid #28627a!important;border-radius:12px;background:linear-gradient(145deg,#0b1d2b,#07131d)}#cp-engineering .cp-eng-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}#cp-engineering .cp-eng-title{color:#8fe8ff;font-weight:900;font-size:15px}#cp-engineering .cp-eng-intro{margin:7px 0 11px;color:#a8c5d3;line-height:1.5;font-size:11px}#cp-engineering .cp-eng-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#cp-engineering [data-capability]{min-width:0;padding:10px;border:1px solid #1e4759;border-radius:9px;background:rgba(3,12,20,.66)}#cp-engineering [data-capability] strong{display:block;color:#e5f8ff;font-size:12px;line-height:1.35}#cp-engineering [data-capability] p{margin:6px 0;color:#9ab5c4;font-size:10.5px;line-height:1.45}#cp-engineering [data-capability] a{display:inline-block;color:#6edfff;font-size:11px;font-weight:800;text-decoration:underline;text-underline-offset:3px}#cp-engineering .cp-status{display:block;margin-top:6px;color:#91c5d5;font-size:10px;line-height:1.45;overflow-wrap:anywhere}#cp-engineering .cp-engineering-primary{background:#2dccff!important;border-color:#2dccff!important;color:#031721!important;font-weight:900}#cp-engineering .cp-eng-head button{font-size:11px}#cp-engineering [data-capability=\"portability\"] button{font-size:11px}#cosmic-platform-launch:focus-visible,#cosmic-platform-panel button:focus-visible,#cosmic-platform-panel a:focus-visible{outline:2px solid #9feaff;outline-offset:3px}#cosmic-platform-auth-hint{position:fixed;right:14px;bottom:62px;z-index:2147483647;max-width:min(360px,calc(100vw - 28px));padding:12px 14px;border:1px solid #e0b45b;border-radius:10px;background:#1f1a0d;color:#fff2cc;font:700 12px/1.45 system-ui;box-shadow:0 12px 32px #000b}@media(max-width:520px){#cosmic-platform-panel{right:8px;bottom:54px;width:calc(100vw - 16px);max-height:84vh;padding:10px}#cp-engineering{padding:9px}#cp-engineering .cp-eng-grid{grid-template-columns:minmax(0,1fr)}#cp-engineering [data-capability]{padding:9px}}";document.head.appendChild(css);
const profile=()=>window.CosmicCloudProfile?.local?.()||{};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function open(url,name,type='external'){window.CosmicSpaces?.open({url,name,type})}
function engineeringSectionHtml(){return `<section id="cp-engineering" aria-labelledby="cp-engineering-title">
<div class="cp-eng-head"><div><div id="cp-engineering-title" class="cp-eng-title">🛡 Engineering &amp; Reliability</div><small>Release safety, compatibility, profiles, accessibility, and APIs</small></div><button type="button" class="cp-engineering-primary" data-platform-tour>Tour these features</button></div>
<p class="cp-eng-intro">The eight ideas now have a home here. Items are labeled honestly: some are working CI/build foundations, not yet full production switches or automatic fixes for every third-party game.</p>
<div id="cp-engineering-list" class="cp-eng-grid">
<article data-capability="canary"><strong>01 · Canary Releases</strong><p>Candidate release manifest with critical-file hashes. Live promotion and rollback are still manual; there is no automatic traffic switch.</p><a data-artifact="release-manifest.json" target="_blank" rel="noopener noreferrer">Open release manifest ↗</a></article>
<article data-capability="compatibility"><strong>02 · Compatibility Corpus</strong><p>Eight curated local game fixtures define input, focus, resize, and recovery checks. File presence is not proof of playable behavior.</p><a data-artifact="scripts/cosmic-compatibility-corpus.json" target="_blank" rel="noopener noreferrer">Open compatibility corpus ↗</a></article>
<article data-capability="profiles"><strong>03 · Cloud Profile Schema</strong><p>Schema v1 marks profile migration. Old or malformed profile data is backed up where possible and malformed content is preserved.</p><button type="button" data-profile-migration>Show migration status</button><small class="cp-status" data-profile-migration-status role="status">Inspect this browser profile migration.</small></article>
<article data-capability="observatory"><strong>04 · Regression Observatory</strong><p>Machine-readable per-build checks are archived for 90 days. Historical failure-rate trends are not yet calculated automatically.</p><a data-artifact="cosmic-regression-summary.json" target="_blank" rel="noopener noreferrer">Open latest build summary ↗</a></article>
<article data-capability="accessibility"><strong>05 · Accessibility Compatibility</strong><p>Keyboard, touch, focus, resize, and recovery expectations are tracked. Broad wrapper changes are not imposed on third-party or cross-origin games.</p><a data-artifact="scripts/cosmic-compatibility-corpus.json" target="_blank" rel="noopener noreferrer">View accessibility checks ↗</a></article>
<article data-capability="integrity"><strong>06 · Asset Integrity</strong><p>SHA-256 hashes and sizes for a selected set of 14 critical assets are generated and verified during builds; this is not yet a full-catalog baseline.</p><a data-artifact="asset-integrity-manifest.json" target="_blank" rel="noopener noreferrer">Open asset manifest ↗</a></article>
<article data-capability="portability"><strong>07 · Data Portability &amp; Account Recovery</strong><p>Export or import saved Cosmic data without account credentials. Restores local profile, favorites, settings, and syncs to Cloud when signed in.</p><button type="button" data-export-local>Export local Cosmic data</button><button type="button" data-import-local>Import exported data</button><input type="file" accept="application/json,.json" data-import-local-file hidden><small class="cp-status" data-export-status role="status"></small></article>
<article data-capability="contracts"><strong>08 · API Contract Tests</strong><p>Build checks cover profile, account creation/login, password updates, export, and activity route expectations between the UI and Worker.</p><a data-artifact="scripts/test-cosmic-api-contracts.mjs" target="_blank" rel="noopener noreferrer">View API contract checks ↗</a></article>
</div>
</section>`}
function accountReady(){try{return window.__COSMIC_ACCOUNT_AUTHENTICATED__===true&&!!window.CosmicAccount?.isSignedIn?.()}catch(_){return false}}
function isPlatformDeveloper(){try{const acct=profile();const name=String(acct?.username||localStorage.getItem('cosmicCurrentUserV1')||'').trim().toLowerCase();return name==='thedevilangel';}catch(_){return false;}}
async function show(){if(!eligible())return;document.getElementById('cosmic-platform-auth-hint')?.remove();let p=document.getElementById('cosmic-platform-panel');if(p){p.remove();return}p=document.createElement('div');p.id='cosmic-platform-panel';p.innerHTML='<h3>☄ Cosmic Platform</h3><button data-close>Close</button><section><b>Cosmic Spaces</b><div><button data-space="games">Games</button><button data-space="youtube">YouTube</button><button data-space="apps">Apps</button><button data-space="studio">Cosmic Studio</button><button data-space="current">Current Page</button></div><small>Open multiple Cosmic surfaces as movable/resizable windows.</small></section>'+engineeringSectionHtml()+'<section><b>Cosmic Feature Center</b><p style="opacity:.8">Achievements, accessibility, quiz packs and duels, live chat, Cosmic YouTube discussions and Continue Watching, Friends Activity, support tickets, account archives, Creator Analytics, scalable activity journals, saved YouTube, sync choices, Spaces workspaces, public profiles, notifications, and developer diagnostics.</p><button data-open-feature-center>Open Feature Center</button></section><section><b>New Features (v39)</b><p style="opacity:.8">Live Presence, Community Events, Discovery Engine, Playtime Insights, Handoff, Community Polls, Quest Board, Player Showcase, Guide Companion Mode.</p><button data-open-new-features>Open Feature Center for New Features</button></section><section><b>Cloud Profile</b><input id="cp-user" placeholder="Choose any username" value="'+esc(profile().username||localStorage.getItem('cosmicCurrentUserV1')||'')+'"><input id="cp-pass" type="password" autocomplete="current-password" placeholder="Cloud password"><textarea id="cp-request-message" rows="2" maxlength="280" placeholder="Optional short message to the Cosmic owner"></textarea><button data-account>Create / Connect</button><button data-sync>Sync Profile</button><div id="cp-status"></div></section><section><b>Arcade Network</b><button data-events>Load Event</button><div id="cp-event"></div></section><section><b>Game Rooms</b><input id="cp-room" placeholder="Room name"><button data-create-room>Create Room</button><input id="cp-code" placeholder="Join code"><button data-join-room>Join Room</button><div id="cp-room-status"></div></section>'+(isPlatformDeveloper()?'<section><b>Developer Tools</b><div><input id="cp-entry" placeholder="HTML entry URL or path"><button data-foundry>Foundry Scan</button><button data-shield>Deployment Shield</button></div><pre id="cp-foundry" style="white-space:pre-wrap"></pre><pre id="cp-shield" style="white-space:pre-wrap"></pre></section>':'');document.body.appendChild(p);
p.querySelector('[data-close]').onclick=()=>p.remove();
p.querySelector('[data-open-feature-center]')?.addEventListener('click',()=>{location.href=siteRoot+'cosmic-features.html';});
p.querySelector('[data-open-new-features]')?.addEventListener('click',()=>{location.href=siteRoot+'cosmic-features.html';});

p.querySelectorAll('[data-artifact]').forEach(a=>{let asset=String(a.getAttribute('data-artifact')||'');while(asset.startsWith('/'))asset=asset.slice(1);a.href=new URL(siteRoot+asset,location.origin).href;});
p.querySelector('[data-platform-tour]')?.addEventListener('click',()=>window.dispatchEvent(new CustomEvent('cosmic-platform-tour-request',{detail:{stepTitle:'Engineering & Reliability: where the eight ideas live'}})));
p.querySelector('[data-profile-migration]')?.addEventListener('click',()=>{
 const status=p.querySelector('[data-profile-migration-status]');
 const migration=window.CosmicCloudProfile?.migration?.()||{};
 let backups=0;try{const b=JSON.parse(localStorage.getItem('cosmicProfileMigrationBackupV1')||'null');backups=Object.keys(b?.entries||{}).length}catch(_){}
 status.textContent='Schema v'+String(migration.version||window.CosmicCloudProfile?.profileSchemaVersion||'unknown')+'. '+backups+' legacy profile record(s) backed up in this browser. Original malformed values are preserved when found.';
});
p.querySelector('[data-export-local]')?.addEventListener('click',()=>{
 const status=p.querySelector('[data-export-status]');
 try{
  const payload=window.CosmicCloudProfile?.exportLocalData?.();
  if(!payload)throw new Error('The local export helper is unavailable.');
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='cosmic-local-data-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  status.textContent='Export downloaded. Account tokens, passwords, and sync metadata are excluded.';
 }catch(error){status.textContent=error?.message||'Export could not be created in this browser.'}
});
const importFileInput=p.querySelector('[data-import-local-file]');
p.querySelector('[data-import-local]')?.addEventListener('click',()=>importFileInput?.click());
importFileInput?.addEventListener('change',async()=>{
 const file=importFileInput.files?.[0];
 importFileInput.value='';
 if(!file)return;
 const status=p.querySelector('[data-export-status]');
 try{
  if(typeof window.CosmicCloudProfile?.importLocalData!=='function')throw new Error('The import helper is unavailable.');
  status.textContent='Importing exported Cosmic data…';
  const text=await file.text();
  const res=await window.CosmicCloudProfile.importLocalData(text,{sync:true});
  const syncNote=res.syncDirection==='upload'?' Uploaded to Cosmic Cloud.':res.syncDirection==='conflict'?' Cloud has newer data; open Conflict Center to choose which version to keep.':res.syncDirection==='download'?' Synced with Cosmic Cloud.':'';
  status.textContent='Imported '+res.applied+' Cosmic item(s).'+syncNote+' Refresh pages to see restored progress.';
 }catch(error){status.textContent=error?.message||'Could not import the selected file.';}
});
const map={games:[new URL(siteRoot+'pages/lessons/lessons.html',location.origin).href,'Games'],youtube:[new URL(siteRoot+'youtube/youtube.html',location.origin).href,'Cosmic YouTube'],apps:[new URL(siteRoot+'apps/apps.html',location.origin).href,'Apps'],studio:[new URL(siteRoot+'cosmic-studio.html',location.origin).href,'Cosmic Studio'],current:[location.href,document.title||'Current Page']};
p.querySelectorAll('[data-space]').forEach(b=>b.onclick=()=>{const x=map[b.dataset.space];open(new URL(x[0],location.href).href,x[1],b.dataset.space)});
const connectButton=p.querySelector('[data-account]');const syncButton=p.querySelector('[data-sync]');const statusNode=p.querySelector('#cp-status');
connectButton.onclick=async()=>{
  const name=String(p.querySelector('#cp-user').value||'').normalize('NFC').trim();
  const password=p.querySelector('#cp-pass').value;
  const requestMessage=p.querySelector('#cp-request-message').value.normalize('NFC').trim();
  if(!name){statusNode.textContent='Enter a username.';return;}
  if(Array.from(requestMessage).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(requestMessage)){statusNode.textContent='Keep your optional message under 280 characters and remove control characters.';return;}
  if(!password){statusNode.textContent='Enter your Cloud password.';return;}
  connectButton.disabled=true;syncButton.disabled=true;statusNode.textContent='Connecting to Cosmic Cloud…';
  try{
    let account;
    try{account=await window.CosmicCloudProfile.reserve(name,password,requestMessage);}
    catch(error){if(error?.message!=='taken')throw error;account=await window.CosmicCloudProfile.login(name,password);}
    if(account?.pending){
      p.querySelector('#cp-pass').value='';p.querySelector('#cp-request-message').value='';
      statusNode.textContent='Your account request has been sent to the Cosmic owner. The account will be created only after approval. Return here to connect once approved.';
      return;
    }
    const result=await window.CosmicCloudProfile.sync();
    if(result.direction==='conflict'){
      try{window.dispatchEvent(new Event('cosmic-cloud-sync-conflict'));}catch(_){}
      window.CosmicCloudProfile.showConflictBanner?.();
      statusNode.textContent='Connected as '+account.username+'. Cosmic Cloud has progress from another session — choose Merge Both, Use Cloud, or Keep Browser in the banner.';
    }else{
      statusNode.textContent='Connected as '+account.username+'. '+(result.direction==='download'?'Downloaded Cloud data.':result.direction==='noop'?'No local snapshot to upload; Cloud data was left unchanged.':'Uploaded this device’s Cosmic data to Cloud.');
    }
  }catch(error){
    const code=error?.message||'';
    const messages={
      'invalid-credentials':'That username exists, but the password did not match.',
      'request-pending':'A request for that username is already waiting for the owner to review.',
      'signup-blocked':'The owner blocked account creation for this username.',
      'site-banned':'This account or browser has been blocked from Cosmic.',
      'invalid-username':'Enter a valid username without control characters.',
      'device-login-blocked':'The Cosmic owner denied this device login.',
      'device-login-expired':'This device login request expired. Try connecting again.',
      'device-login-superseded':'A newer device login request replaced this one. Try again.',
      'invalid-request-message':'Keep your optional message under 280 characters and remove control characters.',
      'rate-limited':'Too many account requests were sent from this browser or network. Please try again later.',
      'cloud-login-not-enabled':'This older account needs a Cloud password set before it can connect.',
      'account-service-unavailable':'Cosmic Cloud could not be reached. Check your connection and try again; if account creation may have completed, try logging in first.',
      'account-request-timeout':'Cosmic Cloud took too long to respond. Please retry; if account creation may have completed, try logging in first.',
      'cosmic-cloud-unavailable':'Cosmic Cloud hit a temporary server/storage error. Please retry; if registration may have completed, try connecting again with the same details.',
      'account-storage-unavailable':'Cosmic Cloud could not save the account. Please retry; if registration may have completed, try logging in first.',
      'account-storage-read-unavailable':'Cosmic Cloud could not read account records. Please retry in a moment.',
      'account-storage-write-unavailable':'Cosmic Cloud could not save account records. Please retry in a moment; if an account may already have been created, try logging in.',
      'account-crypto-unavailable':'Cosmic Cloud could not process the password securely. Please retry in a moment.'
    };
    statusNode.textContent=messages[code]||code||'Cloud connection failed.';
  }finally{connectButton.disabled=false;syncButton.disabled=false;}
};
syncButton.onclick=async()=>{
  syncButton.disabled=true;statusNode.textContent='Syncing Cosmic data…';
  try{
    const result=await window.CosmicCloudProfile.sync();
    if(result.direction==='conflict'){
      try{window.dispatchEvent(new Event('cosmic-cloud-sync-conflict'));}catch(_){}
      window.CosmicCloudProfile.showConflictBanner?.();
      statusNode.textContent='Sync conflict detected — choose Merge Both, Use Cloud, or Keep Browser in the banner (or Feature Center Conflict Center).';
    }else{
      statusNode.textContent=result.direction==='download'?'Downloaded Cosmic data from Cloud.':result.direction==='noop'?'No local snapshot to upload; Cloud data was left unchanged.':'Synced this device’s Cosmic data to Cloud.';
    }
  }catch(error){statusNode.textContent=error?.message||'Cosmic Cloud sync failed.';}
  finally{syncButton.disabled=false;}
};
p.querySelector('[data-events]').onclick=async()=>{
  const out=p.querySelector('#cp-event');
  out.textContent='Loading event…';
  try{
    const d=await window.CosmicEvents.get();
    out.textContent=d?.event?JSON.stringify(d.event,null,2):'No active event yet.';
  }catch(err){
    out.textContent=err?.message||'Could not load Cosmic Arcade events right now.';
  }
};
const roomStatus=p.querySelector('#cp-room-status');
const renderRoom=room=>{if(!room){roomStatus.innerHTML='<span style="opacity:.8">You are not currently in a room.</span>';return}const s=window.CosmicRooms.session?.();const members=(room.players||[]).map(x=>'<div style="display:flex;justify-content:space-between;padding:4px 0"><span>👤 '+esc(x.name)+'</span><small>'+(String(x.id)===String(room.host)?'HOST':'')+'</small></div>').join('');roomStatus.innerHTML='<div style="margin-top:8px;padding:9px;border:1px solid #22566b;border-radius:9px"><b>'+esc(room.name)+'</b><br><small>Join code: <strong>'+esc(room.code)+'</strong> • '+(room.players?.length||0)+' member(s)</small><div style="margin-top:6px">'+members+'</div><button data-leave-room style="margin-top:7px">Leave Room</button></div>';roomStatus.querySelector('[data-leave-room]').onclick=async()=>{const b=roomStatus.querySelector('[data-leave-room]');b.disabled=true;try{await window.CosmicRooms.leave();renderRoom(null)}catch(e){roomStatus.textContent=e.message}}};
p.querySelector('[data-create-room]').onclick=async()=>{try{const name=p.querySelector('#cp-room').value.trim()||'Cosmic Room';const code=Math.random().toString(36).slice(2,6).toUpperCase();const d=await window.CosmicRooms.create(name,code);renderRoom(d.room)}catch(e){roomStatus.textContent=e.message}};
p.querySelector('[data-join-room]').onclick=async()=>{try{const code=p.querySelector('#cp-code').value.trim().toUpperCase();const d=await window.CosmicRooms.join(code);renderRoom(d.room)}catch(e){roomStatus.textContent=e.message}};
window.CosmicRooms.current?.().then(renderRoom).catch(()=>renderRoom(null));
const devAuthorized=isPlatformDeveloper();
p.querySelector('[data-foundry]')?.addEventListener('click',()=>{if(!devAuthorized)return;const x=window.CosmicFoundry.scan(p.querySelector('#cp-entry').value);p.querySelector('#cp-foundry').textContent=JSON.stringify(x,null,2)});
p.querySelector('[data-shield]')?.addEventListener('click',async()=>{if(!devAuthorized)return;const d=await window.CosmicDeploymentShield.check();p.querySelector('#cp-shield').textContent=JSON.stringify(d,null,2)});
}
window.CosmicPlatform={api:API,show,profile:()=>profile(),openSpaces:open,cloudProfile:window.CosmicCloudProfile,foundry:window.CosmicFoundry,compatibility:window.CosmicCompatibility,events:window.CosmicEvents,rooms:window.CosmicRooms,deploymentShield:window.CosmicDeploymentShield};
let entryAccepted=window.__COSMIC_ENTRY_ACCEPTED__===true;
let autoPlatformTourStarted=false;
function gamesPage(){return /\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(String(location.pathname||''))}
function eligible(){try{const path=String(location.pathname||'');const entryPage=/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(path);return entryPage&&(entryAccepted||window.__COSMIC_ENTRY_ACCEPTED__===true||sessionStorage.getItem('cosmicGamesUnlocked')==='1')}catch(_){return entryAccepted||window.__COSMIC_ENTRY_ACCEPTED__===true}}
function hasRequestedPlatformTour(){const query=new URLSearchParams(location.search).get('cosmicPlatformTour')==='1';try{return query||sessionStorage.getItem('cosmicPlatformTourIntentV1')==='1'}catch(_){return query}}
function clearRequestedPlatformTour(){try{sessionStorage.removeItem('cosmicPlatformTourIntentV1')}catch(_){}try{const u=new URL(location.href);u.searchParams.delete('cosmicPlatformTour');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}catch(_){}}
function maybeStartRequestedPlatformTour(){
 if(autoPlatformTourStarted||!gamesPage()||!eligible()||!hasRequestedPlatformTour())return;
 autoPlatformTourStarted=true;
 document.getElementById('cosmic-platform-auth-hint')?.remove();
 if(!document.getElementById('cosmic-platform-panel'))show();
 window.setTimeout(()=>{
  if(!document.getElementById('cosmic-platform-panel')){autoPlatformTourStarted=false;return}
  clearRequestedPlatformTour();
  window.dispatchEvent(new CustomEvent('cosmic-platform-tour-request',{detail:{stepTitle:'Cosmic Platform · The floating panel',source:'command-center-entry-flow'}}));
 },320);
}
function openPlatformPage(){if(!eligible())return;location.href=siteRoot+'cosmic-platform.html';}
function boot(){
 const existing=document.getElementById('cosmic-platform-launch');
 if(!eligible()){if(existing)existing.hidden=true;document.getElementById('cosmic-platform-panel')?.remove();document.getElementById('cosmic-platform-auth-hint')?.remove();return}
 const b=existing||document.body.appendChild(document.createElement('button'));
 b.hidden=false;
 if(b.id!=='cosmic-platform-launch')b.id='cosmic-platform-launch';
 if(b.textContent!=='☄ Cosmic Platform')b.textContent='☄ Cosmic Platform';
 if(b.getAttribute('aria-label')!=='Open Cosmic Platform after Cosmic Entry')b.setAttribute('aria-label','Open Cosmic Platform after Cosmic Entry');
 if(b.title!=='Available after Cosmic Entry')b.title='Available after Cosmic Entry';
 if(b.onclick!==openPlatformPage)b.onclick=openPlatformPage;
 if(accountReady())document.getElementById('cosmic-platform-auth-hint')?.remove();
 maybeStartRequestedPlatformTour();
}
window.addEventListener('cosmic-entry-ready',()=>{entryAccepted=true;window.__COSMIC_ENTRY_ACCEPTED__=true;boot();maybeStartRequestedPlatformTour()});
window.addEventListener('cosmic-account-authenticated',()=>{window.__COSMIC_ACCOUNT_AUTHENTICATED__=true;document.getElementById('cosmic-platform-auth-hint')?.remove();boot();maybeStartRequestedPlatformTour()});
window.addEventListener('cosmic-games-page-ready',()=>{boot();maybeStartRequestedPlatformTour()});
window.addEventListener('cosmic-account-logged-out',()=>{entryAccepted=false;window.__COSMIC_ENTRY_ACCEPTED__=false;window.__COSMIC_ACCOUNT_AUTHENTICATED__=false;boot()});
window.addEventListener('storage',event=>{if(!event.key||event.key==='cosmicCloudAccountV1'||event.key==='cosmicGamesUnlocked')boot()});
window.addEventListener('pageshow',()=>{boot();maybeStartRequestedPlatformTour()});
// Do not observe the entire body: boot() updates the launcher and must not react to its own DOM writes.
 // Static launcher markup plus Entry/authentication/pageshow events cover the lifecycle safely.
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{boot();maybeStartRequestedPlatformTour()},{once:true});else{boot();maybeStartRequestedPlatformTour()}
})();