(() => {
  'use strict';
  // This identifier is also checked after a Cloudflare deploy. Keep it in the
  // served script so a successful deploy cannot silently serve an older hub.
  const COSMIC_HUB_RELEASE = 'cosmic-hub-v15-aran-profile-compaction';
  if (window.__COSMIC_HUB_V1__) return;
  window.__COSMIC_HUB_V1__ = true;

  const STORE = 'cosmicHubV1';
  const ACCOUNTS = 'cosmicAccountsV1';
  const SESSION = 'cosmicCurrentUserV1';
  const ADMIN_NAME = 'TheDevilAngel';
  const root = document.documentElement;
  const path = location.pathname || '';
  const pathIsApps = /\/apps\/apps\.html$/i.test(path);
  const pathIsGames = /\/pages\/lessons\/lessons\.html$/i.test(path);
  let isApps = pathIsApps;
  let isGames = pathIsGames;
  let bootStarted = false;
  let bootRetry = null;
  const base = location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  const GAME_ORIGIN = 'https://cosmicv2.v75ultimate.workers.dev';
  const apiBase = location.hostname.endsWith('.github.io') ? GAME_ORIGIN : location.origin;
  const safe = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const load = (k, fallback) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fallback; } catch (_) { return fallback; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const currentUser = () => {
    try {
      const acct = JSON.parse(localStorage.getItem('cosmicCloudAccountV1') || 'null');
      const token = String(acct?.account_token || acct?.accountToken || '').trim();
      if (acct?.username && token) return String(acct.username).trim();
      return localStorage.getItem(SESSION) || 'Guest';
    } catch (_) { return 'Guest'; }
  };
  const profileKey = () => `cosmicProfile:${currentUser()}`;
  const ACTIVITY_JOURNAL_THRESHOLD=80;
  const isAranProfile=()=>String(currentUser()).normalize('NFC').trim().toLowerCase()==='aran'||load(activityMigrationKey(),0)===2;
  const activityScope=()=>encodeURIComponent(String(currentUser()).normalize('NFC').trim().toLowerCase());
  const activityIndexKey=()=>`cosmicHubActivityIndexV1:${activityScope()}`;
  const activityRecentKey=()=>`cosmicHubRecentV1:${activityScope()}`;
  const activityStatKey=id=>`cosmicHubActivityV1:${activityScope()}:${encodeURIComponent(String(id))}`;
  const activityMigrationKey=()=>`cosmicHubActivityMigrationV2:${activityScope()}`;
  const activityStatPrefix=()=>`cosmicHubActivityV1:${activityScope()}:`;
  let profileCacheKey='',profileCacheValue=null,activityIndexCacheKey='',activityIndexCache=[];
  const activityStatsProxies=new WeakSet();
  const normalizeProfile = value => {
    const p=value&&typeof value==='object'&&!Array.isArray(value)?value:{};
    return {
      ...p,
      favorites:Array.isArray(p.favorites)?p.favorites:[],
      recent:Array.isArray(p.recent)?p.recent:[],
      notes:p.notes&&typeof p.notes==='object'&&!Array.isArray(p.notes)?p.notes:{},
      stats:p.stats&&typeof p.stats==='object'&&!Array.isArray(p.stats)?p.stats:{},
      backlog:p.backlog&&typeof p.backlog==='object'&&!Array.isArray(p.backlog)?p.backlog:{},
      theme:typeof p.theme==='string'?p.theme:'nebula',
      motion:Number.isFinite(Number(p.motion))?Number(p.motion):1
    };
  };
  function readActivityIndex(){
    const key=activityIndexKey();
    if(activityIndexCacheKey===key)return activityIndexCache;
    const stored=load(key,[]);
    activityIndexCache=Array.isArray(stored)?stored.map(String):[];
    activityIndexCacheKey=key;
    return activityIndexCache;
  }
  function writeActivityIndex(ids){
    const unique=[...new Set(ids.map(String))];
    localStorage.setItem(activityIndexKey(),JSON.stringify(unique));
    activityIndexCacheKey=activityIndexKey();
    activityIndexCache=unique;
    return unique;
  }
  function lazyActivityStats(ids,seed={}){
    const target=Object.create(null),known=new Set(ids.map(String));
    for(const [id,value] of Object.entries(seed||{})){
      if(value&&typeof value==='object'&&!Array.isArray(value)){target[id]=value;known.add(id);}
    }
    let proxy;
    proxy=new Proxy(target,{
      get(object,key,receiver){
        if(typeof key==='string'&&!Object.prototype.hasOwnProperty.call(object,key)&&known.has(key)){
          const row=load(activityStatKey(key),null);
          if(row&&typeof row==='object'&&!Array.isArray(row))object[key]=row;
        }
        return Reflect.get(object,key,receiver);
      },
      set(object,key,value,receiver){
        if(typeof key==='string')known.add(key);
        return Reflect.set(object,key,value,receiver);
      },
      ownKeys(object){
        for(const id of known)proxy[id];
        return Reflect.ownKeys(object);
      }
    });
    activityStatsProxies.add(proxy);
    return proxy;
  }
  const activitySummaryKey=()=>`cosmicHubActivitySummaryV1:${activityScope()}`;
  function readActivitySummary(ids=readActivityIndex()){
    const stored=load(activitySummaryKey(),null);
    if(stored&&Number.isFinite(Number(stored.totalOpens)))return {totalOpens:Math.max(0,Number(stored.totalOpens)||0)};
    let totalOpens=0;
    for(const id of ids){
      const row=load(activityStatKey(id),null);
      totalOpens+=Math.max(0,Number(row?.opens)||0);
    }
    const summary={totalOpens};
    localStorage.setItem(activitySummaryKey(),JSON.stringify(summary));
    return summary;
  }
  function migrateAranActivity(p,key=profileKey()){
    if(!isAranProfile()&&Object.keys(p.stats||{}).length<ACTIVITY_JOURNAL_THRESHOLD)return p;
    if(load(activityMigrationKey(),0)===2){
      const recent=load(activityRecentKey(),null);
      p.recent=Array.isArray(recent)?recent:[];
      p.stats=lazyActivityStats(readActivityIndex(),{});
      return p;
    }
    try{
      const ids=readActivityIndex().slice(),known=new Set(ids);
      const legacyStats=p.stats&&typeof p.stats==='object'&&!Array.isArray(p.stats)?p.stats:{};
      for(const [id,row] of Object.entries(legacyStats)){
        if(!row||typeof row!=='object'||Array.isArray(row)||known.has(id))continue;
        // Copy each legacy stat before replacing the large original profile.
        localStorage.setItem(activityStatKey(id),JSON.stringify(row));
        ids.push(id);known.add(id);
      }
      const existingRecent=load(activityRecentKey(),null);
      const recent=Array.isArray(existingRecent)?existingRecent:(Array.isArray(p.recent)?p.recent:[]);
      localStorage.setItem(activityRecentKey(),JSON.stringify(recent.slice(0,16)));
      writeActivityIndex(ids);
      readActivitySummary(ids);
      const compact={...p,stats:{},recent:[]};
      localStorage.setItem(key,JSON.stringify(compact));
      localStorage.setItem(activityMigrationKey(),'2');
      p.stats=lazyActivityStats(ids,{});
      p.recent=recent.slice(0,16);
      return p;
    }catch(error){
      // Keep the original profile untouched if the copy cannot complete.
      // The caller can still read/write it using the legacy safe fallback.
      p.__cosmicAranMigrationFailed=true;
      return p;
    }
  }
  const profile = () => {
    const key=profileKey();
    if(profileCacheKey===key&&profileCacheValue)return profileCacheValue;
    let raw=load(key,null);
    if(!raw){
      const lower=String(currentUser()).normalize('NFC').trim().toLowerCase();
      try{
        for(let i=0;i<localStorage.length;i++){
          const k=localStorage.key(i);
          if(k&&k.startsWith('cosmicProfile:')&&k.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase()===lower){
            const candidate=load(k,null);
            if(candidate){raw=candidate;break;}
          }
        }
      }catch(_){}
    }
    profileCacheKey=key;
    profileCacheValue=migrateAranActivity(normalizeProfile(raw||{}),key);
    return profileCacheValue;
  };
  const writeProfile = p => {
    const key=profileKey();
    try{
      if(isAranProfile()&&!p.__cosmicAranMigrationFailed){
        if(!activityStatsProxies.has(p.stats)){
          // Import is an explicit full-profile replacement; copy its stats into
          // the journal once, then keep them out of the main profile blob.
          const ids=readActivityIndex().slice();
          for(const [id,row] of Object.entries(p.stats||{})){
            if(!row||typeof row!=='object'||Array.isArray(row))continue;
            localStorage.setItem(activityStatKey(id),JSON.stringify(row));
            if(!ids.includes(id))ids.push(id);
          }
          writeActivityIndex(ids);
          localStorage.setItem(activityRecentKey(),JSON.stringify((p.recent||[]).slice(0,12)));
          p.stats=lazyActivityStats(ids,{});
          localStorage.setItem(activityMigrationKey(),'2');
        }
        // Never serialize the accumulated stats/recent history into Aran's
        // main profile blob again.
        localStorage.setItem(key,JSON.stringify({...p,stats:{},recent:[]}));
      }else{
        localStorage.setItem(key,JSON.stringify(p));
      }
      profileCacheKey=key;
      profileCacheValue=p;
      window.CosmicCloudProfile?.scheduleSync?.();
    }catch(_){}
  };
  function persistActivity(p,id){
    if(!isAranProfile()){writeProfile(p);return;}
    try{
      const ids=readActivityIndex();
      const existing=load(activityStatKey(id),null);
      if(!ids.includes(String(id)))writeActivityIndex([...ids,String(id)]);
      const next=p.stats[id]||{};
      const summary=readActivitySummary();
      localStorage.setItem(activityStatKey(id),JSON.stringify(next));
      summary.totalOpens=Math.max(0,summary.totalOpens+(Number(next.opens)||0)-(Number(existing?.opens)||0));
      localStorage.setItem(activitySummaryKey(),JSON.stringify(summary));
      localStorage.setItem(activityRecentKey(),JSON.stringify((p.recent||[]).slice(0,12)));
      profileCacheKey=profileKey();
      profileCacheValue=p;
      window.CosmicCloudProfile?.scheduleSync?.();
    }catch(_){
      // Preserve recoverability if local storage runs out of space.
      try{localStorage.setItem(profileKey(),JSON.stringify(p));localStorage.removeItem(activityMigrationKey());}catch(__){}
      p.__cosmicAranMigrationFailed=true;
    }
  }
  const invalidateProfileCache=()=>{profileCacheKey='';profileCacheValue=null;activityIndexCacheKey='';activityIndexCache=[];};
  function refreshDecoratedCardStars(){
    const favs=new Set(profile().favorites||[]);
    const index=isGames?gameItemsByName:appItemsByName;
    document.querySelectorAll(isGames?'.game-card':'.app-card').forEach(card=>{
      const star=card.querySelector('.cosmic-star');
      if(!star)return;
      const name=String(card.dataset.cosmicItemName||card.querySelector('.game-title,.app-title')?.textContent||'').trim().toLowerCase();
      const item=index.get(name);
      if(!item)return;
      const pinned=favs.has(itemId(item));
      star.textContent=pinned?'★':'☆';
      star.title=pinned?'Remove from favorites':'Star this game';
      star.setAttribute('aria-label',pinned?'Remove from favorites':'Star this game');
      star.setAttribute('aria-pressed',String(pinned));
    });
  }
  function refreshSyncedHubState(){
    invalidateProfileCache();
    try{applyTheme();}catch(_){}
    try{refreshAccountButton();}catch(_){}
    if(bootStarted)setTimeout(()=>{try{renderHubSections();refreshDecoratedCardStars();}catch(_){}},0);
  }
  window.addEventListener('storage',event=>{
    const key=event.key||'';
    if(!key||key===SESSION||key===profileCacheKey||
       (isAranProfile()&&(key===activityIndexKey()||key===activityRecentKey()||key.startsWith(activityStatPrefix()))))refreshSyncedHubState();
  });
  window.addEventListener('cosmic-account-changed',refreshSyncedHubState);
  window.addEventListener('cosmic-cloud-sync-complete',refreshSyncedHubState);
  window.addEventListener('cosmic-cloud-sync-resolved',refreshSyncedHubState);

  function itemId(item) { return item.kind === 'game' && /(?:^|\/)Krillion\/index\.html(?:[?#]|$)/i.test(item.path || '') ? 'game:krillion' : `${item.kind}:${item.name}`.toLowerCase(); }
  function kindFor(item) { return item.kind || (isApps ? 'app' : 'game'); }
  function inferCategory(item) {
    const s = `${item.name || ''} ${(item.tags || []).join(' ')}`.toLowerCase();
    if (item.category) return item.category;
    if (/ai|chat|assistant|github|calculator|clock|tool|utility|music|youtube/.test(s)) return 'Utility';
    if (/puzz|2048|chess|word|sudoku|mahjong|memory|brain/.test(s)) return 'Puzzle';
    if (/multiplayer|2 player|2-player|among us|basket|soccer|karts|battle|brawl|bros|versus|vs\.?/.test(s)) return 'Multiplayer';
    if (/new|2026/.test(s)) return 'New';
    return 'Arcade';
  }
  function normalize(item) { return {...item, kind: kindFor(item), category: inferCategory(item), tags: Array.isArray(item.tags) ? item.tags : []}; }

  let games = [], apps = [], collections = [];
  let gameItemsByName = new Map(), appItemsByName = new Map();
  async function getJson(url, fallback) { try { const r = await fetch(url, {cache:'no-store'}); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (_) { return fallback; } }

  const css = `
    html.cosmic-focus-mode body>*:not(#cosmic-focus-exit){display:none!important}html.cosmic-focus-mode{background:#000!important}html.cosmic-focus-mode body{margin:0!important;background:#000!important}
    #cosmic-hub-tools{max-width:1400px;margin:0 auto;padding:0 40px 18px}
    .cosmic-section{margin:18px 0}.cosmic-section h3{margin:0 0 10px;color:var(--accent,#2dccff);font-size:1rem;letter-spacing:1px}.cosmic-row{display:flex;gap:10px;overflow:auto;padding:4px 2px 10px;scrollbar-width:thin}.cosmic-mini{min-width:170px;max-width:210px;padding:12px;border:1px solid var(--card-border,#2dccff);border-radius:14px;background:rgba(6,20,16,.7);color:inherit;cursor:pointer;text-align:left}.cosmic-mini:hover{transform:translateY(-2px);background:rgba(45,204,255,.12)}.cosmic-mini b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cosmic-mini small{opacity:.7}.cosmic-star{position:absolute;right:8px;top:8px;width:32px;height:32px;border:1px solid var(--card-border,#2dccff);border-radius:50%;background:rgba(0,0,0,.55);color:var(--accent,#2dccff);cursor:pointer;font-size:17px;z-index:3}.game-card,.app-card{position:relative}.cosmic-more{margin-top:8px;width:100%;height:30px;border-radius:9px;border:1px solid var(--card-border,#2dccff);background:transparent;color:var(--accent,#2dccff);cursor:pointer}.cosmic-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.cosmic-filter,.cosmic-tool{border:1px solid var(--card-border,#2dccff);border-radius:999px;padding:7px 12px;background:rgba(0,0,0,.22);color:var(--accent,#2dccff);cursor:pointer}.cosmic-filter.active{background:var(--accent,#2dccff);color:#031721}.cosmic-badge{position:fixed;right:14px;bottom:14px;z-index:2147483000;padding:7px 11px;border:1px solid var(--card-border,#2dccff);border-radius:999px;background:rgba(5,12,18,.92);color:var(--accent,#2dccff);font:700 12px system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4)}#cosmic-account{position:fixed;left:12px;top:82px;right:auto;z-index:2147483001;display:block;visibility:visible;pointer-events:auto}.cosmic-modal{position:fixed;inset:0;z-index:2147483002;display:none;place-items:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(8px)}.cosmic-panel{width:min(760px,95vw);max-height:88vh;overflow:auto;padding:24px;border:1px solid var(--card-border,#2dccff);border-radius:20px;background:#07131a;color:#f2f7fa;box-shadow:0 25px 80px rgba(0,0,0,.65)}.cosmic-panel h2{margin-top:0;color:var(--accent,#2dccff)}.cosmic-panel input,.cosmic-panel textarea,.cosmic-panel select{width:100%;box-sizing:border-box;margin:6px 0 12px;padding:10px;border-radius:9px;border:1px solid var(--card-border,#2dccff);background:#02070b;color:#fff}.cosmic-panel button{border:1px solid var(--card-border,#2dccff);border-radius:9px;padding:9px 13px;background:rgba(45,204,255,.1);color:var(--accent,#2dccff);cursor:pointer;margin:3px}.cosmic-primary{background:var(--accent,#2dccff)!important;color:#031721!important}.cosmic-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.cosmic-dev-card{display:flex;flex-direction:column;gap:7px;text-align:left;padding:14px;border:1px solid var(--card-border,#2dccff);border-radius:14px;background:linear-gradient(145deg,rgba(45,204,255,.12),rgba(0,0,0,.22));color:inherit;cursor:pointer;min-height:82px}.cosmic-dev-card:hover{transform:translateY(-2px);background:rgba(45,204,255,.16)}.cosmic-dev-card small{opacity:.72;line-height:1.4}.cosmic-dev-card.static{cursor:default}.cosmic-dev-card.static:hover{transform:none}.cosmic-stat{padding:12px;border:1px solid rgba(45,204,255,.2);border-radius:12px;background:rgba(45,204,255,.06)}#cosmic-palette{align-items:start;padding-top:12vh}.cosmic-result{padding:11px;border-radius:10px;cursor:pointer}.cosmic-result:hover{background:rgba(45,204,255,.12)}.cosmic-help{line-height:1.7}.cosmic-offline{opacity:.75}@media(max-width:700px){#cosmic-hub-tools{padding:0 16px 14px}.cosmic-mini{min-width:145px}#cosmic-account{top:8px;right:8px}.cosmic-badge{right:8px;bottom:8px}}
    body[data-cosmic-theme="deep-space"]{--accent:#8db4ff!important;--card-border:rgba(141,180,255,.45)!important;--card-bg:rgba(7,14,28,.8)!important}body[data-cosmic-theme="solar-flare"]{--accent:#ffb35c!important;--card-border:rgba(255,179,92,.45)!important;--card-bg:rgba(30,16,7,.8)!important}body[data-cosmic-theme="synthwave"]{--accent:#ff63e6!important;--card-border:rgba(255,99,230,.45)!important;--card-bg:rgba(24,7,28,.8)!important}body[data-cosmic-theme="nebula"]{--accent:#2dccff!important;--card-border:rgba(45,204,255,.42)!important;--card-bg:rgba(6,20,16,.76)!important}
  `;
  const style = document.createElement('style'); style.id='cosmic-hub-style'; style.textContent=css; document.head.appendChild(style);

  function modal(id, title, body) { let m=document.getElementById(id); if(!m){m=document.createElement('div');m.id=id;m.className='cosmic-modal';m.innerHTML=`<div class="cosmic-panel"><button data-close style="float:right">×</button><h2>${title}</h2><div data-body>${body||''}</div></div>`;document.body.appendChild(m);m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]'))m.style.display='none';});} return m; }
  function openModal(id,title,body){const m=modal(id,title,body);if(body!==undefined)m.querySelector('[data-body]').innerHTML=body;m.style.display='grid';return m;}
  function applyTheme() { const p=profile(); document.body.dataset.cosmicTheme=p.theme||'nebula'; document.body.dataset.cosmicMotion=String(p.motion??1); }

  function registerPwa() {
    // Service-worker setup is optional and must never prevent the Hub UI from
    // rendering. Some restricted browsers throw synchronously at register().
    if ('serviceWorker' in navigator) {
      const sw=base+'sw.js?v=19';
      try {
        Promise.resolve(navigator.serviceWorker.register(sw,{updateViaCache:'none'}))
          .then(reg=>{try{Promise.resolve(reg.update()).catch(()=>{});}catch(_){}updateOffline();})
          .catch(()=>updateOffline());
      } catch (_) { updateOffline(); }
    } else updateOffline();
    window.addEventListener('online',updateOffline);
    window.addEventListener('offline',updateOffline);
  }
  function updateOffline(){let b=document.getElementById('cosmic-network-badge');if(!b){b=document.createElement('div');b.id='cosmic-network-badge';b.className='cosmic-badge';document.body.appendChild(b)}const online=navigator.onLine;const controlled=!!navigator.serviceWorker?.controller;b.textContent=online?'● Online':(controlled?'● Offline • Cached':'● Offline');b.classList.toggle('cosmic-offline',!online);}
  function refreshAccountButton(){const b=document.getElementById('cosmic-account');if(b)b.textContent=`👤 ${currentUser()}`;}
  function addAccountButton(){
    const b=document.getElementById('cosmic-account')||document.createElement('button');
    b.id='cosmic-account';b.className='cosmic-tool';b.type='button';b.textContent=`👤 ${currentUser()}`;
    b.style.setProperty('position','fixed','important');b.style.setProperty('left','12px','important');b.style.setProperty('top','12px','important');b.style.setProperty('right','auto','important');b.style.setProperty('z-index','2147483001','important');b.style.setProperty('display','block','important');b.style.setProperty('visibility','visible','important');b.style.setProperty('opacity','1','important');b.style.setProperty('pointer-events','auto','important');
    b.onclick=accountModal;
    if(!b.isConnected)document.body.appendChild(b);
    if(b.dataset.cosmicAccountEvents!=='1'){
      b.dataset.cosmicAccountEvents='1';
      window.addEventListener('storage',e=>{if(!e.key||e.key===SESSION||e.key==='cosmicCloudAccountV1')refreshAccountButton();});
      window.addEventListener('cosmic-account-changed',refreshAccountButton);
      window.addEventListener('cosmic-account-logged-out',refreshAccountButton);
    }
  }
  async function logoutAccount(){
    try{
      if(window.CosmicAccount?.logout)await window.CosmicAccount.logout();
      else{
        const cloud=window.CosmicCloudProfile;
        if(cloud?.sync){
          const result=await cloud.sync();
          if(result?.direction==='conflict')try{window.dispatchEvent(new Event('cosmic-account-logout-sync-conflict'));}catch(_){}
        }
        await fetch('/apps/cosmic-pr-xy/session-check.html',{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(2500)}).catch(()=>{});
        localStorage.removeItem('cosmicCloudAccountV1');
        localStorage.removeItem(SESSION);
        try{sessionStorage.removeItem('cosmicGamesUnlocked');sessionStorage.removeItem('cosmicReturnFromGame');}catch(_){}
        window.dispatchEvent(new Event('cosmic-account-logged-out'));
        window.dispatchEvent(new Event('cosmic-account-changed'));
      }
    }catch(error){
      const message='Cosmic could not safely complete the Cloud backup. Your account is still signed in. Check your connection and retry.';
      window.alert(message);
      return false;
    }
    if(!isGames)location.reload();
    return true;
  }
  function hasCloudAccount(){const account=load('cosmicCloudAccountV1',{});return !!(account?.username&&(account.account_token||account.accountToken));}
  function accountModal(){
    const logged=hasCloudAccount();
    const isAdminUser=String(currentUser()).trim().toLowerCase()===ADMIN_NAME.toLowerCase();
    openModal('cosmic-account-modal','Cosmic Account',`<p>${logged?`Signed in as <b>${safe(currentUser())}</b>.`:'You are using Guest mode. Create an account to keep a separate Cosmic profile on this device.'}</p><div class="cosmic-grid"><button id="cosmic-login">${logged?'Switch account':'Log in'}</button><button id="cosmic-create">Create account</button>${logged?'<button id="cosmic-sync-now" class="cosmic-primary">Sync Cloud Now</button><button id="cosmic-logout">Log out</button>':''}</div>${logged?`<div id="cosmic-account-sync-status" class="cosmic-stat" style="margin-top:8px"><b>Developer access</b><br/>${isAdminUser?'Enabled':'Standard user'}</div>`:''}`);
    document.getElementById('cosmic-login').onclick=loginForm;
    document.getElementById('cosmic-create').onclick=createForm;
    document.getElementById('cosmic-logout')?.addEventListener('click',logoutAccount);
    document.getElementById('cosmic-sync-now')?.addEventListener('click',async()=>{
      const btn=document.getElementById('cosmic-sync-now');
      const out=document.getElementById('cosmic-account-sync-status');
      if(btn)btn.disabled=true;
      if(out)out.textContent='Syncing Cosmic Cloud…';
      try{
        if(!window.CosmicCloudProfile?.sync)throw new Error('Cosmic Cloud sync helper is not loaded on this page.');
        const res=await window.CosmicCloudProfile.sync();
        if(res?.direction==='conflict'){
          window.CosmicCloudProfile.showConflictBanner?.();
          if(out)out.textContent='Conflict detected — choose Merge Both, Use Cloud, or Keep Browser in the banner.';
        }else{
          if(out)out.textContent=res?.direction==='download'?'Downloaded latest Cosmic Cloud data.':res?.direction==='noop'?'Cloud and browser are already in sync.':'Uploaded local progress to Cosmic Cloud.';
        }
      }catch(err){
        if(out)out.textContent=err?.message||'Cloud sync failed.';
      }finally{if(btn)btn.disabled=false;}
    });
  }
  function normalizeUsername(value){return String(value??'').normalize('NFC').trim();}
  function cosmicDeviceId(){
    try{
      let id=String(localStorage.getItem('cosmicDeviceIdV1')||'').trim().toLowerCase();
      if(!/^[a-f0-9]{32}$/.test(id)){
        id=Array.from(crypto.getRandomValues(new Uint8Array(16))).map(value=>value.toString(16).padStart(2,'0')).join('');
        localStorage.setItem('cosmicDeviceIdV1',id);
      }
      return id;
    }catch(_){return '';}
  }
  function validUsername(value){const username=normalizeUsername(value);return !!username&&Array.from(username).length<=128&& !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(username);}
  async function passwordHash(password,salt){
    const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'},material,256);
    return Array.from(new Uint8Array(bits)).map(x=>x.toString(16).padStart(2,'0')).join('');
  }
  async function accountApi(path,body,method,extraHeaders={}){
    let response;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),10000);
    try{
      response=await fetch(apiBase+path,{
        method:method||(body?'POST':'GET'),
        headers:(()=>{const headers=new Headers({...extraHeaders,...(body?{'Content-Type':'application/json'}:{})});const deviceId=cosmicDeviceId();if(deviceId)headers.set('X-Cosmic-Device',deviceId);return headers;})(),
        body:body?JSON.stringify(body):undefined,
        credentials:'include',
        cache:'no-store',
        signal:controller.signal
      });
    }catch(error){
      throw new Error(error?.name==='AbortError'?'account-request-timeout':'account-service-unavailable');
    }finally{clearTimeout(timer);}
    let data={};
    const type=(response.headers.get('content-type')||'').toLowerCase();
    try{
      if(!type.includes('application/json'))throw new Error('invalid-api-response');
      data=await response.json();
    }catch(_){throw new Error(response.ok?'invalid-api-response':'cosmic-cloud-unavailable');}
    if(!response.ok||data?.ok===false)throw Object.assign(new Error(data?.error||(!response.ok?'cosmic-cloud-unavailable':'account-service-unavailable')),{status:response.status});
    return data;
  }
  const favoriteSyncQueues = new Map();
  function syncCloudFavorite(item,id,favorite){
    const account=load('cosmicCloudAccountV1',{});
    const token=String(account?.account_token||account?.accountToken||'');
    if(!account?.username||!token)return;
    const body={
      action:'favorite_set',username:account.username,account_token:token,
      item_id:id,item_name:String(item?.name||item?.title||id).slice(0,160),
      kind:item?.kind==='app'?'app':'game',favorite:!!favorite
    };
    const previous=favoriteSyncQueues.get(id)||Promise.resolve();
    const task=previous.catch(()=>{}).then(()=>accountApi('/api/cosmic-features',body,'POST'));
    favoriteSyncQueues.set(id,task);
    task.then(data=>{
      if(Array.isArray(data?.newly_unlocked)&&data.newly_unlocked.length){
        try{window.dispatchEvent(new CustomEvent('cosmic-achievements-unlocked',{detail:{achievements:data.newly_unlocked}}));}catch(_){}
      }
    },error=>console.warn('Cosmic Cloud favorite sync failed:',error?.message||'unknown-error')).finally(()=>{
      if(favoriteSyncQueues.get(id)===task)favoriteSyncQueues.delete(id);
    });
  }

  function saveAccountSession(account,password){
    if(!account?.username||!account?.account_token)throw new Error('account-verification-failed');
    const username=normalizeUsername(account.username),key=username.toLowerCase(),accounts=load(ACCOUNTS,{});
    const previous=Object.prototype.hasOwnProperty.call(accounts,key)?accounts[key]:{};
    const salt=Array.from(crypto.getRandomValues(new Uint8Array(16))).map(x=>x.toString(16).padStart(2,'0')).join('');
    return passwordHash(password,salt).then(hash=>{
      Object.defineProperty(accounts,key,{value:{...previous,username,salt,hash,accountToken:account.account_token,account_token:account.account_token,createdAt:previous.createdAt||Date.now()},configurable:true,enumerable:true,writable:true});
      save(ACCOUNTS,accounts);
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username,account_token:account.account_token}));
      localStorage.setItem(SESSION,username);
      try{window.dispatchEvent(new Event('cosmic-account-changed'));window.dispatchEvent(new Event('cosmic-account-authenticated'));}catch(_){}
      return username;
    });
  }
  function accountErrorText(error){
    const code=error?.message||'';
    const messages={
      taken:'That username is already taken. Choose another one.',
      'request-pending':'A request for that username is already waiting for the owner to review.',
      'signup-blocked':'The owner blocked account creation for this username. Contact the Cosmic owner if you think this was a mistake.',
      'invalid-request-message':'Keep the optional message under 280 characters and remove control characters.',
      'rate-limited':'Too many account requests were sent from this browser or network. Please try again later.',
      'invalid-credentials':'Username or password is incorrect.',
      'device-login-blocked':'The Cosmic owner denied this device login. No account session was created.',
      'device-login-expired':'This device login request expired. Sign in again to create a new request.',
      'device-login-superseded':'A newer device login request replaced this one. Sign in again.',
      'device-login-still-pending':'The owner has not approved this browser yet. Keep this window open while waiting.',
      'cloud-login-not-enabled':'This older account needs a Cloud password. Log in on the device where it was created and set a Cloud password in account settings.',
      'invalid-username':'Please choose a non-empty username without control characters.',
      'weak-password':'Enter a password. Cosmic does not enforce a minimum password length.',
      'account-service-unavailable':'Cosmic Cloud could not be reached. Check your connection and try again; if account creation may have completed, try logging in first.',
      'account-request-timeout':'Cosmic Cloud took too long to respond. Please retry; if account creation may have completed, try logging in first.',
      'cosmic-cloud-unavailable':'Cosmic Cloud hit a temporary server/storage error. Please retry; if registration may have completed, try logging in with the same details first.',
      'account-storage-unavailable':'Cosmic Cloud could not save the account. Please retry; if registration may have completed, try logging in first.',
      'account-storage-read-unavailable':'Cosmic Cloud could not read account records. Please retry in a moment.',
      'account-storage-write-unavailable':'Cosmic Cloud could not save account records. Please retry in a moment; if an account may already have been created, try logging in.',
      'account-crypto-unavailable':'Cosmic Cloud could not process the password securely. Please retry in a moment.',
      'invalid-api-response':'Cosmic Cloud returned an unexpected response. Please try again.',
      'account-verification-failed':'Cosmic Cloud could not verify this account. Please try again.'
    };
    return messages[code]||'Could not complete account authentication. Please try again.';
  }
  async function waitForDeviceLoginApproval(requestData,onPending){
    if(!requestData?.request_id||!requestData?.request_token)throw new Error('invalid-api-response');
    const expiresAt=Number(requestData.expires_at)||Date.now()+24*60*60*1000;
    if(onPending)onPending();
    while(Date.now()<expiresAt){
      await new Promise(resolve=>setTimeout(resolve,8000));
      let result;
      try{
        result=await accountApi('/api/cosmic-features',{
          action:'device_login_request_status',
          request_id:String(requestData.request_id),
          request_token:String(requestData.request_token)
        });
      }catch(error){
        if(Number(error?.status)>=400&&Number(error?.status)<500)throw error;
        continue;
      }
      if(result.status==='approved')return true;
      if(result.status==='blocked')throw new Error('device-login-blocked');
      if(result.status==='expired')throw new Error('device-login-expired');
      if(result.status==='superseded')throw new Error('device-login-superseded');
    }
    throw new Error('device-login-expired');
  }
  async function loginCloudOrLegacy(username,password,onPending){
    let data;
    try{
      data=await accountApi('/api/accounts/login',{username,password});
    }catch(cloudError){
      if(String(cloudError?.message||'').startsWith('device-login-'))throw cloudError;
      const accountCache=load(ACCOUNTS,{});
      const accountKey=username.toLowerCase();
      const cached=Object.prototype.hasOwnProperty.call(accountCache,accountKey)?accountCache[accountKey]:null;
      if(!cached?.salt||!cached?.hash||!cached?.accountToken)throw cloudError;
      const localHash=await passwordHash(password,cached.salt);
      if(localHash!==cached.hash)throw (cloudError.message==='cloud-login-not-enabled'?cloudError:new Error('invalid-credentials'));
      // Old same-device accounts still need a server-verified token before they can sign in.
      await accountApi('/api/cosmic-profile?username='+encodeURIComponent(cached.username||username),undefined,'GET',{Authorization:'Bearer '+cached.accountToken});
      return {username:cached.username||username,account_token:cached.accountToken};
    }
    if(data.pending===true){
      await waitForDeviceLoginApproval(data,onPending);
      data=await accountApi('/api/accounts/login',{username,password});
      if(data.pending===true)throw new Error('device-login-still-pending');
    }
    if(!data.account_token)throw new Error('invalid-api-response');
    return {username:data.username||username,account_token:data.account_token};
  }
  function loginForm(){
    const m=openModal('cosmic-account-modal','Log in',`<label>Username<input id="ca-user" autocomplete="username" required placeholder="Your Cosmic username"></label><label>Password<input id="ca-pass" type="password" autocomplete="current-password" required></label><p id="ca-msg" role="status" aria-live="polite"></p><button class="cosmic-primary" id="ca-go" type="button">Log in</button>`);
    const go=m.querySelector('#ca-go'),msg=m.querySelector('#ca-msg');
    go.onclick=async()=>{
      const u=normalizeUsername(m.querySelector('#ca-user').value),p=m.querySelector('#ca-pass').value;
      if(!validUsername(u)){msg.textContent='Enter a username. Spaces, symbols, and non-English characters are allowed.';return;}
      if(!p){msg.textContent='Enter your password.';return;}
      go.disabled=true;msg.textContent='Checking your login…';
      try{
        if(hasCloudAccount()){try{await window.CosmicCloudProfile?.sync?.();}catch(_){}}
        const account=await loginCloudOrLegacy(u,p,()=>{msg.textContent='Request sent to the Cosmic owner. This window will complete the login when the device is approved.';});
        await saveAccountSession(account,p);
        try{await window.CosmicCloudProfile?.syncAfterAuthentication?.();}catch(_){}
        location.reload();
      }catch(error){msg.textContent=accountErrorText(error);}
      finally{go.disabled=false;}
    };
  }
  function createForm(){
    const m=openModal('cosmic-account-modal','Create account',`<label>Username<input id="cc-user" autocomplete="username" placeholder="Choose any username" required></label><label>Password<input id="cc-pass" type="password" autocomplete="new-password" required></label><label>Confirm password<input id="cc-pass2" type="password" autocomplete="new-password" required></label><label>Optional message to the Cosmic owner<textarea id="cc-request-message" rows="3" maxlength="280" placeholder="Add a short note with your account request (280 characters max)."></textarea></label><p id="cc-msg" role="status" aria-live="polite">New accounts are created only after the Cosmic owner approves the request.</p><button class="cosmic-primary" id="cc-go" type="button">Send request for approval</button>`);
    const go=m.querySelector('#cc-go'),msg=m.querySelector('#cc-msg');
    go.onclick=async()=>{
      const u=normalizeUsername(m.querySelector('#cc-user').value),p=m.querySelector('#cc-pass').value,p2=m.querySelector('#cc-pass2').value,requestMessage=m.querySelector('#cc-request-message').value.normalize('NFC').trim();
      if(!validUsername(u)){msg.textContent='Enter a username. Spaces, symbols, and non-English characters are allowed.';return;}
      if(!p){msg.textContent='Choose a password.';return;}
      if(p!==p2){msg.textContent='Passwords do not match.';return;}
      if(Array.from(requestMessage).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(requestMessage)){msg.textContent='Keep your optional message under 280 characters and remove control characters.';return;}
      go.disabled=true;msg.textContent='Sending your request…';
      try{
        const data=await accountApi('/api/usernames/reserve',{username:u,password:p,request_message:requestMessage});
        if(!data.pending||!data.request_id||!data.request_token)throw new Error('invalid-api-response');
        const pending={username:data.username||u,request_id:data.request_id,request_token:data.request_token};
        try{sessionStorage.setItem('cosmicAccountSignupPendingV1',JSON.stringify(pending));}catch(_){}
        m.querySelector('#cc-pass').value='';m.querySelector('#cc-pass2').value='';m.querySelector('#cc-request-message').value='';
        msg.textContent='Your request was sent. The owner must approve it before your account is created.';
        go.textContent='Request sent';go.disabled=true;
        let pollBusy=false,pollTimer=0;
        const onVisibility=()=>{if(document.visibilityState==='visible')void poll();};
        const poll=async()=>{
          if(!m.isConnected){
            clearInterval(pollTimer);
            document.removeEventListener('visibilitychange',onVisibility);
            return;
          }
          if(document.visibilityState!=='visible'||pollBusy)return;
          pollBusy=true;
          try{
            const state=await accountApi('/api/cosmic-features',{action:'account_request_status',request_id:pending.request_id,request_token:pending.request_token});
            if(state.status==='approved'){clearInterval(pollTimer);document.removeEventListener('visibilitychange',onVisibility);try{sessionStorage.removeItem('cosmicAccountSignupPendingV1')}catch(_){}msg.textContent='Approved! Your account is ready. Close this window and log in with your username and password.';}
            else if(state.status==='blocked'){clearInterval(pollTimer);document.removeEventListener('visibilitychange',onVisibility);try{sessionStorage.removeItem('cosmicAccountSignupPendingV1')}catch(_){}msg.textContent='The owner did not approve this request.';}
            else if(state.status==='approving')msg.textContent='The owner is processing your request…';
          }catch(_){}finally{pollBusy=false;}
        };
        pollTimer=setInterval(poll,60000);
        document.addEventListener('visibilitychange',onVisibility);
        void poll();
      }catch(error){msg.textContent=accountErrorText(error);go.disabled=false;}
    };
  }
  function decorateCard(card,item,launch){if(card.dataset.cosmicEnhanced)return;card.dataset.cosmicEnhanced='1';card.style.position='relative';const star=document.createElement('button');star.className='cosmic-star';star.type='button';star.textContent='☆';const more=document.createElement('button');more.className='cosmic-more';more.type='button';more.textContent='Notes & stats';card.append(star,more);const id=itemId(item);const updateStar=()=>{const pinned=profile().favorites.includes(id);star.textContent=pinned?'★':'☆';star.title=pinned?'Remove from favorites':'Star this game';star.setAttribute('aria-label',pinned?'Remove from favorites':'Star this game');star.setAttribute('aria-pressed',String(pinned));};updateStar();star.onclick=e=>{e.stopPropagation();const q=profile(),i=q.favorites.indexOf(id),favorite=i<0;if(i>=0)q.favorites.splice(i,1);else q.favorites.unshift(id);writeProfile(q);updateStar();renderHubSections();syncCloudFavorite(item,id,favorite);};more.title='Notes and stats';more.onclick=e=>{e.stopPropagation();detailModal(item,launch);};card.addEventListener('click',e=>{if(e.target.closest('button'))return;recordOpen(item);},{capture:true});card.querySelectorAll('button').forEach(btn=>{if(!btn.dataset.cosmicTracked){btn.dataset.cosmicTracked='1';btn.addEventListener('click',()=>{if(btn!==star&&btn!==more)recordOpen(item);},{capture:true});}});}
  function recordOpen(item){
    const p=profile(),id=itemId(item);
    p.recent=[id,...p.recent.filter(x=>x!==id)].slice(0,12);
    p.stats[id]=p.stats[id]||{opens:0,lastScore:'',highScore:''};
    p.stats[id].opens++;p.stats[id].lastOpened=Date.now();persistActivity(p,id);
    const username=currentUser(),cloud=load('cosmicCloudAccountV1',{}),account=load(ACCOUNTS,{})[String(username).toLowerCase()];
    const activeToken=String(cloud?.account_token||cloud?.accountToken||account?.accountToken||account?.account_token||'');
    if(username!=='Guest'&&activeToken&&item.kind==='game'){
      fetch(apiBase+'/api/accounts/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:cloud?.username||username,account_token:activeToken,game_name:item.name})}).catch(()=>{});
      if(p.stats[id].opens===1)recordQuestProgress('try-new-game','game:'+id);
      const category=String(item.category||'').trim().toLowerCase();
      if(category)recordQuestProgress('explore-categories','category:'+category);
    }
    setTimeout(renderHubSections,50);
  }
  function detailModal(item,launch){const p=profile(),id=itemId(item),s=p.stats[id]||{},note=p.notes[id]||'',b=p.backlog[id]||{};const statuses=['Want to Play','Playing','Paused','Completed','Dropped'];const m=openModal('cosmic-detail','',`<div class="cosmic-stat"><b>${safe(window.CosmicPokiCatalog?.displayName(item)||item.name)}</b><br/><small>${safe(item.kind)} • ${safe(item.category||inferCategory(item))}</small></div><label>Personal note<textarea id="cd-note" rows="3" placeholder="e.g. use for math">${safe(note)}</textarea></label>${item.kind==='game'?`<label>Last score<input id="cd-score" value="${safe(s.lastScore||'')}" inputmode="numeric" placeholder="Optional"></label><label>High score<input id="cd-high" value="${safe(s.highScore||'')}" inputmode="numeric" placeholder="Optional"></label>`:''}<p>Opened ${s.opens||0} time(s).</p><fieldset style="border:1px solid rgba(255,255,255,.15);padding:8px;border-radius:8px;margin:8px 0"><legend>Game Backlog</legend><label>Status<select id="cd-backlog-status"><option value="">— none —</option>${statuses.map(st=>`<option value="${safe(st)}"${b.status===st?' selected':''}>${safe(st)}</option>`).join('')}</select></label><label>Rating (1-5)<input id="cd-backlog-rating" type="number" min="1" max="5" value="${safe(b.rating||'')}" placeholder="Optional"></label><label>Playtime estimate<input id="cd-backlog-playtime" value="${safe(b.playtime||'')}" placeholder="e.g. 12h"></label><label>Backlog notes<textarea id="cd-backlog-notes" rows="2" placeholder="Personal notes">${safe(b.notes||'')}</textarea></label></fieldset><button class="cosmic-primary" id="cd-save">Save</button><button id="cd-launch">Open</button>`);m.querySelector('#cd-save').onclick=()=>{const q=profile();q.notes[id]=m.querySelector('#cd-note').value.slice(0,500);q.stats[id]=q.stats[id]||{};const status=m.querySelector('#cd-backlog-status').value;const rating=m.querySelector('#cd-backlog-rating').value;const playtime=m.querySelector('#cd-backlog-playtime').value;const bnotes=m.querySelector('#cd-backlog-notes').value;if(status){q.backlog[id]={status,rating:rating?Math.max(1,Math.min(5,Number(rating)||0)):null,playtime:playtime.slice(0,40),notes:bnotes.slice(0,500),updatedAt:Date.now()};if(status==='Completed'&&!q.backlog[id].completedAt)q.backlog[id].completedAt=Date.now();}else{delete q.backlog[id];}if(item.kind==='game'){q.stats[id].lastScore=m.querySelector('#cd-score').value.slice(0,40);q.stats[id].highScore=m.querySelector('#cd-high').value.slice(0,40);persistActivity(q,id);}writeProfile(q);m.style.display='none';renderHubSections();};m.querySelector('#cd-launch').onclick=()=>{recordOpen(item);location.href=launch;};}
  
  let allItems=[];function itemById(id){return allItems.find(x=>itemId(x)===id);}function renderMini(item){const b=document.createElement('button');b.className='cosmic-mini';b.type='button';b.innerHTML=`<b>${safe(window.CosmicPokiCatalog?.displayName(item)||item.name)}</b><small>${safe(item.category)}</small>`;b.onclick=()=>previewDrawer(item);return b;}
  function gameSourceUrl(item){
    const raw=String(item?.path||'').trim(),entry=String(item?.entry||'').trim();
    if(!raw)throw new Error('Missing registered game path');
    if(/^https?:\/\//i.test(raw)){
      const url=new URL(raw);
      if(entry){
        const suffix=entry.replace(/^\/+/, '');
        if(url.pathname.endsWith('/'))url.pathname+=suffix;
        else if(!/\.html?$/i.test(url.pathname))url.pathname=url.pathname.replace(/\/+$/,'')+'/'+suffix;
        else url.pathname+=suffix;
      }
      return url;
    }
    let pathPart=raw.replace(/\\/g,'/').replace(/^\/+/, '').replace(/^cosmic\//i,'');
    if(entry)pathPart=pathPart.replace(/\/+$/,'')+'/'+entry.replace(/^\/+/, '');
    else if(!/\.html?$/i.test(pathPart.split(/[?#]/,1)[0]))pathPart=pathPart.replace(/\/+$/,'')+'/index.html';
    return new URL(pathPart,GAME_ORIGIN+'/');
  }
  function gameTarget(item){
    if(item?.pokiSlug&&window.CosmicPokiCatalog)return window.CosmicPokiCatalog.launcherUrl(item,new URL(base+'pages/lessons/',location.origin));
    const target=gameSourceUrl(item);
    const shell=new URL(base+'pages/lessons/game-shell.html',location.origin);
    shell.searchParams.set('game',target.href);
    shell.searchParams.set('shell','cosmic-loader-v11-recovery-rearm');
    shell.searchParams.set('name',item.name||'Cosmic Game');
    return shell.href;
  }
  function appTarget(item){const u=new URL(base+'apps/app.html',location.origin);u.searchParams.set('url',item.path+(item.entry||''));u.searchParams.set('name',item.name||'Cosmic App');return u.href;}
  function launchTarget(item){return item.kind==='game'?gameTarget(item):appTarget(item);}
  function renderHubSections(){const host=document.getElementById('cosmic-hub-tools');if(!host)return;const p=profile();host.querySelectorAll('.cosmic-dynamic').forEach(x=>x.remove());const pinned=p.favorites.map(itemById).filter(Boolean),recent=p.recent.map(itemById).filter(Boolean);const add=(title,list)=>{if(!list.length)return;const s=document.createElement('section');s.className='cosmic-section cosmic-dynamic';s.innerHTML=`<h3>${title}</h3>`;const r=document.createElement('div');r.className='cosmic-row';list.forEach(x=>r.appendChild(renderMini(x)));s.appendChild(r);host.appendChild(s);};add('★ Pinned',pinned);add('↻ Recently Played / Opened',recent);const backlogEntries=Object.entries(p.backlog||{});if(backlogEntries.length){const counts={};for(const[,b]of backlogEntries){counts[b.status]=(counts[b.status]||0)+1;}const s=document.createElement('section');s.className='cosmic-section cosmic-dynamic';s.innerHTML=`<h3>📚 Game Backlog (${backlogEntries.length})</h3><div class="cosmic-backlog-summary">${Object.entries(counts).map(([k,v])=>`<span>${safe(k)}: ${v}</span>`).join(' • ')}</div>`;host.appendChild(s);}}
  function localKey(name){return 'cosmic_'+name+'_'+currentUser().toLowerCase();}
  function saveJson(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(_){}}
  function loadJson(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback;}catch(_){return fallback;}}

  function playMeta(item){
    const s=(item.tags||[]).join(' ').toLowerCase()+' '+(item.description||'').toLowerCase()+' '+(item.name||'').toLowerCase();
    const tags=[];
    if(/touch|mobile/.test(s))tags.push('touch');
    else tags.push('keyboard');
    if(/multiplayer|2 player|2-player|versus|vs\.?|battle karts|baseball bros|basket random/.test(s)||item.category==='Multiplayer')tags.push('multiplayer');
    const mins=/quick|mini|2048|puzzle|sudoku|word|memory/.test(s)?'5 min':/story|adventure|rpg|simulator|racing/.test(s)?'15+ min':'10 min';
    return {time:mins,tags};
  }

  function smartPick(){
    if(!allItems.length)return null;
    const p=profile(), recent=new Set(p.recent||[]), fav=new Set(p.favorites||[]);
    let bestItem=allItems[0],bestScore=-Infinity;
    for(const item of allItems){
      const id=itemId(item),s=p.stats[id]||{};
      let score=Math.random()*4;
      if(recent.has(id))score-=7;
      if(fav.has(id))score+=5;
      score+=Math.min(Number(s.opens||0),5);
      if(item.kind==='game')score+=2;
      if(score>bestScore){bestScore=score;bestItem=item;}
    }
    return bestItem;
  }

  function launchItem(item){
    if(!item)return;
    recordOpen(item);
    location.href=launchTarget(item);
  }

  function previewDrawer(item){
    const meta=playMeta(item);
    let d=document.getElementById('cosmic-preview-drawer');
    if(!d){
      d=document.createElement('aside');d.id='cosmic-preview-drawer';
      d.style.cssText='position:fixed;right:0;top:0;bottom:0;width:min(430px,94vw);z-index:2147483003;transform:translateX(102%);transition:transform .22s ease;background:#07131a;color:#f2f7fa;border-left:1px solid var(--card-border,#2dccff);box-shadow:-25px 0 70px rgba(0,0,0,.55);padding:22px;box-sizing:border-box;overflow:auto;';
      document.body.appendChild(d);
    }
    const image=item.image?new URL(item.image,location.href).href:'';
    d.innerHTML='<button id="cp-close" style="float:right">×</button>'+(image?'<img src="'+safe(image)+'" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:14px">':'')+
      '<h2 style="color:var(--accent,#2dccff)">'+safe(window.CosmicPokiCatalog?.displayName(item)||item.name)+'</h2>'+
      '<p><b>'+safe(item.category||'Game')+'</b> • '+safe(meta.time)+'</p>'+
      '<p>'+safe((item.tags||[]).join(' • ')||'No tags yet')+'</p>'+
      '<p>Controls: '+safe(meta.tags.join(' • '))+'</p>'+
      '<p>'+safe(item.description||'Ready to launch from Cosmic.')+'</p>'+
      '<button class="cosmic-primary" id="cp-launch">Launch</button><button id="cp-focus">Focus Mode</button>';
    d.querySelector('#cp-close').onclick=()=>d.style.transform='translateX(102%)';
    d.querySelector('#cp-launch').onclick=()=>launchItem(item);
    d.querySelector('#cp-focus').onclick=()=>{d.style.transform='translateX(102%)';focusMode(true);launchItem(item);};
    requestAnimationFrame(()=>d.style.transform='translateX(0)');
  }

  function focusMode(on){
    document.documentElement.classList.toggle('cosmic-focus-mode',on);
    saveJson('cosmicFocusMode',!!on);
    let b=document.getElementById('cosmic-focus-exit');
    if(on&&!b){b=document.createElement('button');b.id='cosmic-focus-exit';b.textContent='Exit Focus';b.style.cssText='position:fixed;top:12px;left:12px;z-index:2147483646;border:1px solid #2dccff;border-radius:999px;padding:8px 12px;background:#07131a;color:#2dccff;cursor:pointer';b.onclick=()=>focusMode(false);document.body.appendChild(b);}
    if(!on)b?.remove();
  }

  function dailyQuest(){
    if(!allItems.length)return;
    const day=Math.floor(Date.now()/86400000);
    const item=allItems[day%allItems.length];
    const p=profile(),id=itemId(item),stat=p.stats[id]||{};
    const goal=Number(stat.opens||0)>0?'Beat your previous best on '+item.name+'.':'Try '+item.name+' today.';
    let host=document.getElementById('cosmic-daily-quest');
    if(!host){host=document.createElement('section');host.id='cosmic-daily-quest';host.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.prepend(host);}
    host.innerHTML='<h3>✦ Cosmic Daily Quest</h3><div class="cosmic-stat"><b>'+safe(window.CosmicPokiCatalog?.displayName(item)||item.name)+'</b><br><small>'+safe(goal)+'</small><br><button class="cosmic-primary" id="cosmic-daily-go">Start Quest</button></div>';
    host.querySelector('#cosmic-daily-go').onclick=()=>launchItem(item);
  }

  function smartPickUI(){
    let host=document.getElementById('cosmic-smart-pick');
    if(!host){host=document.createElement('section');host.id='cosmic-smart-pick';host.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.prepend(host);}
    const item=smartPick();if(!item)return;
    host.innerHTML='<h3>✦ Pick for Me</h3><div class="cosmic-stat"><b>'+safe(window.CosmicPokiCatalog?.displayName(item)||item.name)+'</b><br><small>'+safe(item.category)+' • '+safe(playMeta(item).time)+'</small><br><button class="cosmic-primary" id="cosmic-pick-go">Play</button> <button id="cosmic-pick-again">Pick Again</button></div>';
    host.querySelector('#cosmic-pick-go').onclick=()=>launchItem(item);
    host.querySelector('#cosmic-pick-again').onclick=smartPickUI;
  }

  function categoryCarousel(){
    const host=document.getElementById('cosmic-category-carousel')||(()=>{const x=document.createElement('section');x.id='cosmic-category-carousel';x.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.appendChild(x);return x;})();
    const cats=['Arcade','Puzzle','Multiplayer','Utility','AI','New'];
    host.innerHTML='<h3>✦ Explore Categories</h3><div class="cosmic-row"></div>';
    const row=host.querySelector('.cosmic-row');
    cats.forEach(cat=>{const items=allItems.filter(x=>x.category===cat).slice(0,8);if(!items.length)return;const b=document.createElement('button');b.className='cosmic-mini';b.innerHTML='<b>'+cat+'</b><small>'+items.length+' picks</small>';b.onclick=()=>{const q=document.querySelector('#gamesearchinput,#search');if(q){q.value=cat;q.dispatchEvent(new Event('input',{bubbles:true}));}};row.appendChild(b);});
  }

  function achievements(){
    const p=profile(),opens=isAranProfile()?readActivitySummary().totalOpens:Object.values(p.stats||{}).reduce((n,x)=>n+Number(x.opens||0),0);
    const cats=new Set((p.recent||[]).map(id=>itemById(id)?.category).filter(Boolean));
    const days=loadJson(localKey('streak'),{last:0,count:0}),today=Math.floor(Date.now()/86400000);
    const streak=days.last===today?days.count:days.last===today-1?days.count+1:1;
    saveJson(localKey('streak'),{last:today,count:streak});
    const earned=[opens>=10?'Played 10 games':'',cats.size>=3?'Explored 3 categories':'',streak>=7?'7-day Cosmic streak':''].filter(Boolean);
    let host=document.getElementById('cosmic-achievements');
    if(!host){host=document.createElement('section');host.id='cosmic-achievements';host.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.appendChild(host);}
    host.innerHTML='<h3>✦ Achievements & Milestones</h3><div class="cosmic-stat">'+(earned.length?earned.map(x=>'🏆 '+safe(x)).join('<br>'):'Play more to unlock local milestones.')+'</div>';
  }

  function exportImport(){
    let host=document.getElementById('cosmic-portability');
    if(!host){host=document.createElement('section');host.id='cosmic-portability';host.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.appendChild(host);}
    host.innerHTML='<h3>✦ Favorites & Settings</h3><div class="cosmic-stat"><button id="cosmic-export">Export Backup</button> <button id="cosmic-import">Import Backup</button><input id="cosmic-import-file" type="file" accept="application/json" hidden></div>';
    host.querySelector('#cosmic-export').onclick=()=>{const payload={version:1,user:currentUser(),profile:profile(),settings:Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('cosmic-')).map(k=>[k,localStorage.getItem(k)]))};const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));a.download='cosmic-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};
    host.querySelector('#cosmic-import').onclick=()=>host.querySelector('#cosmic-import-file').click();
    host.querySelector('#cosmic-import-file').onchange=e=>{const f=e.target.files?.[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{try{const d=JSON.parse(rd.result);if(d.profile)writeProfile(d.profile);if(d.settings&&typeof d.settings==='object')Object.entries(d.settings).forEach(([k,v])=>{if(String(k).startsWith('cosmic-'))localStorage.setItem(k,String(v));});alert('Cosmic backup imported. Reloading…');location.reload();}catch(_){alert('That backup file could not be imported.');}};rd.readAsText(f);};
  }

  function telemetry(){
    let host=document.getElementById('cosmic-telemetry');
    if(!host){host=document.createElement('section');host.id='cosmic-telemetry';host.className='cosmic-section';const tools=document.getElementById('cosmic-hub-tools');tools?.appendChild(host);}
    const nav=performance.getEntriesByType('navigation')[0],sw=navigator.serviceWorker?.controller;
    const lowPower=('getBattery' in navigator)?'Battery API available (browser may expose power state)':'Power state unavailable';
    host.innerHTML='<h3>✦ Local Diagnostics</h3><div class="cosmic-stat"><b>Load:</b> '+Math.round(nav?.loadEventEnd||performance.now())+' ms<br><b>Service worker:</b> '+(sw?'active':'not controlling this page')+'<br><b>Device:</b> '+safe(navigator.hardwareConcurrency||'unknown')+' CPU threads<br><b>Power:</b> '+lowPower+'<br><small>Diagnostics stay in this browser and are not uploaded.</small></div>';
  }

  function mission(){
    const renderers=[
      ['daily quest',dailyQuest],
      ['smart pick',smartPickUI],
      ['category carousel',categoryCarousel],
      ['achievements',achievements],
      ['backup controls',exportImport],
      ['diagnostics',telemetry]
    ];
    renderers.forEach(([name,render])=>{try{render();}catch(error){console.warn('Cosmic Hub '+name+' did not render:',error);}});
  }

  function filters(){const form=isGames?document.getElementById('gamesearchform'):document.querySelector('.toolbar');if(!form)return;let box=document.getElementById('cosmic-filters');if(box)return;box=document.createElement('div');box.id='cosmic-filters';box.className='cosmic-filters';['All','Arcade','Multiplayer','Puzzle','Utility','AI','New'].forEach(c=>{const b=document.createElement('button');b.className='cosmic-filter'+(c==='All'?' active':'');b.textContent=c;b.onclick=()=>{box.querySelectorAll('button').forEach(x=>x.classList.remove('active'));b.classList.add('active');filterCards(c);};box.appendChild(b);});form.insertAdjacentElement('afterend',box);}
  function filterCards(category){
    const index=isGames?gameItemsByName:appItemsByName;
    document.querySelectorAll(isGames?'.game-card':'.app-card').forEach(card=>{
      const name=String(card.dataset.cosmicItemName||card.querySelector('.game-title,.app-title')?.textContent||'').trim().toLowerCase();
      const item=index.get(name);
      card.style.display=!item||category==='All'||item.category===category?'':'none';
    });
  }
  function developerExtraCommands(){return window.CosmicDevTools?.isDeveloper?.() ? window.CosmicDevTools.getHubCommands() : [];}
  const isDeveloper = () => String(currentUser()).trim().toLowerCase() === ADMIN_NAME.toLowerCase();
  async function developerSession(){const password=window.prompt('Developer password:');if(!password)return null;try{const r=await fetch(apiBase+'/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:ADMIN_NAME,password})});const d=await r.json().catch(()=>({}));if(!r.ok||!d.ok){alert('Developer authentication failed.');return null;}return d.token;}catch(_){alert('Could not reach the Cosmic developer service.');return null;}}
  async function developerAccounts(){if(!isDeveloper())return;const token=await developerSession();if(!token)return;const m=openModal('cosmic-developer','Cosmic Developer • Accounts','<p>Loading accounts…</p>');try{const r=await fetch(apiBase+'/api/admin/accounts',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Request failed');const cards=d.accounts.map(a=>`<button class="cosmic-dev-card" data-user="${safe(a.username)}"><b>👤 ${safe(a.username)}</b><small>${Number(a.total_opens)||0} game/app opens${a.last_opened?' • last active '+new Date(a.last_opened).toLocaleString():''}</small></button>`).join('');m.querySelector('[data-body]').innerHTML=`<div class="cosmic-stat"><b>${d.account_count}</b> account(s) registered globally</div><div class="cosmic-grid cosmic-dev-grid">${cards||'<p>No accounts yet.</p>'}</div>`;m.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>developerAccountDetail(token,b.dataset.user));}catch(e){m.querySelector('[data-body]').innerHTML=`<p>Developer data unavailable: ${safe(e.message||e)}</p>`;}}
  async function developerAccountDetail(token,username){const m=openModal('cosmic-developer-detail','Account • '+safe(username),'<p>Loading activity…</p>');try{const r=await fetch(apiBase+'/api/admin/account?username='+encodeURIComponent(username),{headers:{Authorization:'Bearer '+token},cache:'no-store'});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'Request failed');const games=d.account.games||[];m.querySelector('[data-body]').innerHTML=`<div class="cosmic-stat"><b>👤 ${safe(d.account.username)}</b><br><small>Created ${new Date(d.account.created_at).toLocaleString()}</small></div><h3>Played / opened</h3>${games.length?'<div class="cosmic-grid">'+games.map(g=>`<div class="cosmic-dev-card static"><b>🎮 ${safe(g.game_name)}</b><small>${Number(g.opens)||0} open(s) • ${new Date(g.last_opened).toLocaleString()}</small></div>`).join('')+'</div>':'<p>No recorded game activity yet.</p>'}`;}catch(e){m.querySelector('[data-body]').innerHTML=`<p>Could not load this account: ${safe(e.message||e)}</p>`;}}
  async function developerStatus(){if(!isDeveloper())return;const m=openModal('cosmic-developer-status','Cosmic Developer • System Status','<p>Checking…</p>');try{const r=await fetch(apiBase+'/api/deployment-status?developer=1',{cache:'no-store'});const d=await r.json();m.querySelector('[data-body]').innerHTML=`<div class="cosmic-grid"><div class="cosmic-stat"><b>Worker</b><br>${safe(d.service||'Unknown')}</div><div class="cosmic-stat"><b>Hub</b><br>${safe(d.hub_release||'Unknown')}</div><div class="cosmic-stat"><b>Deployment</b><br><code>${safe(d.source_commit||'Unknown')}</code></div><div class="cosmic-stat"><b>Service Worker cache</b><br>${safe(d.service_worker_cache||'Unknown')}</div></div>`;}catch(e){m.querySelector('[data-body]').innerHTML='<p>Could not read deployment status.</p>';}}
  function developerCommands(){if(!isDeveloper())return [];return [['Developer • Accounts',developerAccounts],['Developer • System status',developerStatus],['Developer • Registry health',healthModal],['Developer • Reload Hub',()=>location.reload()],['Developer • Clear local Hub cache',()=>{try{localStorage.removeItem(STORE);sessionStorage.clear();}catch(_){}location.reload();}]];}
  function commandPalette(){const m=openModal('cosmic-palette','Command Palette',`<input id="cosmic-cmd-input" placeholder="Search commands, games, and apps..." autofocus><div id="cosmic-cmd-results"></div>`),input=m.querySelector('#cosmic-cmd-input'),out=m.querySelector('#cosmic-cmd-results'),commands=[['Open account',accountModal],['Choose theme',themeModal],['Keyboard/gamepad help',helpModal],['Collections',collectionsModal],['Registry health check',healthModal],['Report broken app',feedbackBroken],...developerCommands(),...developerExtraCommands()];function draw(){const q=input.value.toLowerCase();out.innerHTML='';const rows=[...commands.map(x=>({name:x[0],run:x[1]})),...allItems.filter(x=>x.name.toLowerCase().includes(q)).slice(0,12).map(x=>({name:`${x.kind==='game'?'🎮':'🧩'} ${x.name}`,run:()=>{recordOpen(x);location.href=launchTarget(x);}}))];rows.filter(x=>x.name.toLowerCase().includes(q)||!q).slice(0,18).forEach(x=>{const b=document.createElement('div');b.className='cosmic-result';b.textContent=x.name;b.onclick=()=>{m.style.display='none';x.run();};out.appendChild(b);});}input.addEventListener('input',draw);input.addEventListener('keydown',e=>{if(e.key==='Escape')m.style.display='none';if(e.key==='Enter')out.querySelector('.cosmic-result')?.click();});draw();setTimeout(()=>input.focus(),0);}
  function themeModal(){const p=profile();const m=openModal('cosmic-theme','Cosmic Themes',`<label>Theme<select id="ct-theme"><option value="nebula">Nebula</option><option value="deep-space">Deep Space</option><option value="solar-flare">Solar Flare</option><option value="synthwave">Synthwave</option></select></label><label>Animation intensity<select id="ct-motion"><option value="0">Off</option><option value="0.5">Low</option><option value="1">Normal</option></select></label><button class="cosmic-primary" id="ct-save">Apply</button>`);m.querySelector('#ct-theme').value=p.theme||'nebula';m.querySelector('#ct-motion').value=String(p.motion??1);m.querySelector('#ct-save').onclick=()=>{const q=profile();q.theme=m.querySelector('#ct-theme').value;q.motion=Number(m.querySelector('#ct-motion').value);writeProfile(q);applyTheme();m.style.display='none';};}
  function helpModal(){openModal('cosmic-help','Controls & Help',`<div class="cosmic-help"><b>Universal:</b><br><kbd>/</kbd> Focus search • <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> Command Palette • <kbd>?</kbd> Help<br><br><b>Gamepad:</b><br>${navigator.getGamepads?'Gamepad API is supported in this browser. Connect a controller and launch a game to use its native controls.':'Gamepad API is unavailable in this browser.'}<br><br>Game-specific controls are shown when a game exposes them; Cosmic never changes the game's own controls.</div>`);}
  function collectionsModal(){const defs=collections.length?collections:[{name:'5-minute games',category:'Arcade'},{name:'Best keyboard games',tags:['keyboard']},{name:'Chill apps',kind:'app'},{name:'Multiplayer night',category:'Multiplayer'}];const body=defs.map(c=>`<button class="cosmic-tool" data-collection="${safe(c.name)}">${safe(c.name)}</button>`).join('');const m=openModal('cosmic-collections','Cosmic Collections',body);m.querySelectorAll('[data-collection]').forEach(b=>b.onclick=()=>{const c=defs.find(x=>x.name===b.dataset.collection);const list=allItems.filter(x=>(!c.kind||x.kind===c.kind)&&(!c.category||x.category===c.category)&&(!c.tags||c.tags.some(t=>(x.tags||[]).includes(t))));m.querySelector('[data-body]').innerHTML=`<p>${list.length} item(s)</p><div class="cosmic-grid">${list.slice(0,24).map(x=>`<button class="cosmic-tool">${safe(x.name)}</button>`).join('')}</div>`;m.querySelectorAll('.cosmic-grid button').forEach((q,i)=>q.onclick=()=>{const x=list.slice(0,24)[i];recordOpen(x);location.href=launchTarget(x);});});}
  // A full registry scan can consume thousands of Worker requests in one
  // click. Start with a bounded, evenly distributed sample and make the
  // expensive remainder explicit and cancellable.
  let healthScanGeneration=0,healthScanController=null;
  function healthModal(){
    const m=openModal('cosmic-health','Registry Health Check','<p id="ch-status" role="status"></p><button id="ch-full" type="button" disabled>Check remaining entries</button><button id="ch-stop" type="button">Stop</button><div id="ch-results"></div>');
    const out=m.querySelector('#ch-results'),status=m.querySelector('#ch-status'),full=m.querySelector('#ch-full'),stop=m.querySelector('#ch-stop');
    const items=allItems.slice(),count=Math.min(25,items.length);
    const sample=Array.from({length:count},(_,i)=>items[Math.floor(i*items.length/count)]);
    const sampled=new Set(sample),remaining=items.filter(item=>!sampled.has(item)),results=[];
    const generation=++healthScanGeneration;
    healthScanController?.abort();healthScanController=null;
    const render=()=>{
      const bad=results.filter(([,value])=>!/^(OK|External)/.test(value));
      out.innerHTML=`<p><b>${results.length}</b> of ${items.length} checked • <b>${bad.length}</b> issue(s)</p>${results.map(([x,value])=>`<div class="cosmic-stat"><b>${safe(x.name)}</b> — ${safe(value)}</div>`).join('')}`;
    };
    async function scan(list,label){
      full.disabled=true;stop.disabled=false;
      for(const item of list){
        if(generation!==healthScanGeneration||m.style.display==='none')break;
        status.textContent=`${label}: ${results.length} of ${items.length} checked…`;
        let url='';try{url=item.kind==='game'?new URL(base+item.path.replace(/^.*?pages\/lessons\//,'pages/lessons/')+'index.html',location.origin).href:new URL(item.path+(item.entry||''),location.href).href;}catch(_){results.push([item,'Invalid URL']);continue;}
        const controller=new AbortController();healthScanController=controller;
        const timer=setTimeout(()=>controller.abort(),8000);
        try{const r=await fetch(url,{method:'HEAD',cache:'no-store',signal:controller.signal});if(generation!==healthScanGeneration||m.style.display==='none')break;results.push([item,r.ok?`OK ${r.status}`:`Broken ${r.status}`]);}
        catch(_){if(generation!==healthScanGeneration||m.style.display==='none')break;results.push([item,item.kind==='app'&&/^https?:\/\//.test(item.path)?'External / browser-restricted':'Request failed']);}
        finally{clearTimeout(timer);if(healthScanController===controller)healthScanController=null;}
      }
      if(generation!==healthScanGeneration)return;
      render();stop.disabled=true;
      if(m.style.display==='none')return;
      status.textContent=label==='Sample'&&remaining.length?`Sample complete. Checking the remaining ${remaining.length} entries can use up to ${remaining.length} additional requests.`:'Registry check complete.';
      full.disabled=label!=='Sample'||remaining.length===0;
    }
    stop.onclick=()=>{++healthScanGeneration;healthScanController?.abort();healthScanController=null;stop.disabled=true;full.disabled=true;status.textContent='Check stopped.';render();};
    full.onclick=()=>{if(!confirm(`Checking the remaining ${remaining.length} entries may use up to ${remaining.length} additional Worker requests. Continue?`))return;void scan(remaining,'Full check');};
    void scan(sample,'Sample');
  }
  function studioUrl(source, gameName='') {
    const path=location.pathname||'';
    const lessonsIndex=path.indexOf('/pages/lessons/');
    const appsIndex=path.indexOf('/apps/');
    let root='';
    if(lessonsIndex>=0) root=path.slice(0,lessonsIndex+1);
    else if(appsIndex>=0) root=path.slice(0,appsIndex+1);
    if(!root) root=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
    const url=new URL(root+'cosmic-studio.html',location.origin);
    url.searchParams.set('source',source);
    if(gameName) url.searchParams.set('game',String(gameName).trim().slice(0,100));
    return url;
  }
  function openStudioFeedback(source, gameName='') {
    const target=studioUrl(source,gameName);
    const tab=window.open(target.href,'_blank');
    if(!tab){location.assign(target.href);return;}
    try{tab.opener=null;}catch(_){}
  }
  function currentDetailName(){
    return document.querySelector('#cosmic-detail .cosmic-stat b')?.textContent?.trim().slice(0,100)||'';
  }
  function suggestGame(){openStudioFeedback('game-suggestion');}
  function feedbackBroken(){openStudioFeedback('game-report',currentDetailName());}
  function feedbackForm(title,placeholder,type){openStudioFeedback(type==='broken'?'game-report':'game-suggestion',currentDetailName());}
  function addTools(){
    const main=document.querySelector('main');
    if(!main||document.getElementById('cosmic-hub-tools'))return;
    const host=document.createElement('div');
    host.id='cosmic-hub-tools';
    const tools=document.createElement('div');
    tools.className='cosmic-filters';
    tools.innerHTML='<button class="cosmic-tool" id="cosmic-cmd">⌘ Command</button><button class="cosmic-tool" id="cosmic-theme-btn">Themes</button><button class="cosmic-tool" id="cosmic-help-btn">?</button><button class="cosmic-tool" id="cosmic-collections-btn">Collections</button>';
    host.appendChild(tools);
    main.insertBefore(host,main.firstChild);
    document.getElementById('cosmic-cmd').onclick=commandPalette;
    document.getElementById('cosmic-theme-btn').onclick=themeModal;
    document.getElementById('cosmic-help-btn').onclick=helpModal;
    document.getElementById('cosmic-collections-btn').onclick=collectionsModal;
  }
  function rebuildCardItemIndexes(){
    gameItemsByName=new Map();
    appItemsByName=new Map();
    allItems=[];
    const addItem=(raw,kind,index)=>{
      const item=normalize({...raw,kind});
      allItems.push(item);
      const name=String(item.name||'').trim().toLowerCase();
      if(name&&!index.has(name))index.set(name,item);
    };
    games.forEach(raw=>addItem(raw,'game',gameItemsByName));
    apps.forEach(raw=>addItem(raw,'app',appItemsByName));
  }
  function refreshFromPageCatalog(){if(!isGames||!Array.isArray(window.__COSMIC_GAME_CATALOG__)||!window.__COSMIC_GAME_CATALOG__.length)return;games=window.__COSMIC_GAME_CATALOG__.filter(x=>x&&typeof x.name==='string'&&typeof x.path==='string');rebuildCardItemIndexes();try{renderHubSections();mission();wireExistingCards();}catch(error){console.warn('Cosmic favorite stars could not refresh from the full game catalog:',error);}}
  function wireExistingCards(root=document){const index=isGames?gameItemsByName:appItemsByName;const selector=isGames?'.game-card:not([data-cosmic-enhanced])':'.app-card:not([data-cosmic-enhanced])';const cards=[];if(root?.nodeType===1&&root.matches?.(selector))cards.push(root);root?.querySelectorAll?.(selector).forEach(card=>cards.push(card));cards.forEach(card=>{const name=String(card.dataset.cosmicItemName||card.querySelector('.game-title,.app-title')?.textContent||'').trim().toLowerCase();const item=index.get(name);if(item)decorateCard(card,item,launchTarget(item));});}
  window.addEventListener('cosmic-game-catalog-ready',refreshFromPageCatalog);
  function installShortcuts(){document.addEventListener('keydown',e=>{const tag=(e.target?.tagName||'').toLowerCase();if(e.key==='Escape'){document.querySelectorAll('.cosmic-modal').forEach(x=>x.style.display='none');return;}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();commandPalette();return;}if(e.key==='/'&&!['input','textarea'].includes(tag)){e.preventDefault();const s=document.querySelector('#gamesearchinput,#search');if(s){s.focus();s.select();}else commandPalette();}if(e.key==='?'&&!['input','textarea'].includes(tag)){e.preventDefault();helpModal();}});}

  function initDiscoveryEngine() {
    const laneSelect=document.getElementById('discovery-lane');
    const refreshBtn=document.getElementById('discovery-refresh');
    const resultsDiv=document.getElementById('discovery-results');
    if(!laneSelect||!refreshBtn||!resultsDiv)return;
    const dismissedKey='cosmicDiscoveryDismissedV1:'+encodeURIComponent(String(currentUser()).toLowerCase());
    function renderLane(laneId){
      const p=profile(),favorites=p.favorites||[],recent=p.recent||[],backlog=p.backlog||{};
      const seenCategories=new Set([...favorites,...recent].map(id=>itemById(id)?.category).filter(Boolean));
      let candidates=allItems.filter(x=>x.kind==='game');
      if(laneId==='because-you-played'){
        if(seenCategories.size)candidates=candidates.filter(x=>seenCategories.has(x.category));
        candidates=candidates.filter(x=>!favorites.includes(itemId(x))&&!recent.includes(itemId(x)));
      }else if(laneId==='something-new'){
        candidates=candidates.filter(x=>!seenCategories.has(x.category));
      }else if(laneId==='quick-picks'){
        candidates=candidates.filter(x=>(x.tags||[]).includes('short-session')||x.category==='Arcade');
      }else if(laneId==='play-with-friends'){
        candidates=candidates.filter(x=>(x.tags||[]).includes('multiplayer'));
      }else if(laneId==='backlog-picks'){
        const wanted=new Set(Object.entries(backlog).filter(([,value])=>{
          const state=String(value?.status||'').toLowerCase().replace(/[\s_-]/g,'');
          return state==='wanttoplay'||state==='paused';
        }).map(([id])=>id));
        candidates=candidates.filter(x=>wanted.has(itemId(x)));
      }
      const dismissed=load(dismissedKey,[]);
      candidates=candidates.filter(x=>!dismissed.includes(itemId(x))).sort(()=>Math.random()-.5).slice(0,12);
      resultsDiv.replaceChildren();
      if(!candidates.length){
        const empty=document.createElement('p');empty.className='muted';
        empty.textContent='No suggestions in this lane yet. Explore more games or try another lane.';
        resultsDiv.appendChild(empty);return;
      }
      for(const item of candidates){
        const card=document.createElement('article');card.className='game-card';
        card.dataset.cosmicItemName=item.name;const title=document.createElement('div');title.className='game-title';title.textContent=window.CosmicPokiCatalog?.displayName(item)||item.name;
        const reason=document.createElement('small');reason.style.color='var(--muted)';
        reason.textContent=(laneSelect.selectedOptions[0]?.textContent||'Recommended')+' · '+String(item.category||'Game');
        const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:8px';
        const open=document.createElement('button');open.type='button';open.className='play-btn';open.textContent='Open game';
        open.addEventListener('click',()=>{recordOpen(item);location.href=launchTarget(item);});
        const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Not interested';
        dismiss.addEventListener('click',()=>{
          const next=load(dismissedKey,[]);
          if(!next.includes(itemId(item)))next.push(itemId(item));
          save(dismissedKey,next.slice(-300));renderLane(laneSelect.value);
        });
        actions.append(open,dismiss);card.append(title,reason,actions);resultsDiv.appendChild(card);
      }
    }
    refreshBtn.onclick=()=>renderLane(laneSelect.value);
    laneSelect.onchange=()=>renderLane(laneSelect.value);
    renderLane(laneSelect.value);
  }

  function initPlaytimeInsights() {
    const periodSelect=document.getElementById('playtime-period');
    const refreshBtn=document.getElementById('playtime-refresh');
    const summaryDiv=document.getElementById('playtime-summary');
    if(!summaryDiv)return;
    function renderSummary(){
      const days=periodSelect?.value==='monthly'?30:7;
      const cutoff=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
      const stats=profile().stats||{};
      const games=[];
      let totalMs=0,totalSessions=0;
      const categoryTotals={};
      for(const [id,stat] of Object.entries(stats)){
        if(!id.startsWith('game:'))continue;
        const daily=stat.playtimeByDay&&typeof stat.playtimeByDay==='object'?stat.playtimeByDay:{};
        const sessionsDaily=stat.sessionsByDay&&typeof stat.sessionsByDay==='object'?stat.sessionsByDay:{};
        let ms=0,sessions=0;
        for(const [day,value] of Object.entries(daily))if(day>=cutoff)ms+=Math.max(0,Number(value)||0);
        for(const [day,value] of Object.entries(sessionsDaily))if(day>=cutoff)sessions+=Math.max(0,Number(value)||0);
        if(ms>0||sessions>0){
          const item=itemById(id);
          const name=item?.name||id.slice(5);
          games.push({id,name,ms,sessions});
          totalMs+=ms;totalSessions+=sessions;
          const category=item?.category||'Other';
          categoryTotals[category]=(categoryTotals[category]||0)+ms;
        }
      }
      games.sort((a,b)=>b.ms-a.ms);
      const topGames=games.slice(0,5).map(game=>'<li>'+safe(game.name)+' · '+Math.round(game.ms/60000)+' min · '+game.sessions+' sessions</li>').join('');
      const topCategories=Object.entries(categoryTotals).sort((a,b)=>b[1]-a[1]).slice(0,3)
        .map(([category,ms])=>'<span class="pill">'+safe(category)+': '+Math.round(ms/60000)+'m</span>').join(' ');
      const minutes=Math.round(totalMs/60000);
      summaryDiv.innerHTML='<div class="playtime-summary-grid"><strong>'+Math.floor(minutes/60)+'h '+(minutes%60)+'m</strong><span>estimated active time</span><strong>'+totalSessions+'</strong><span>sessions</span><strong>'+games.length+'</strong><span>games</span></div>'+
        (topGames?'<h4>Most played games</h4><ol>'+topGames+'</ol>':'<p class="muted">Your weekly and monthly summaries will start filling in as you play. Older sessions without daily records are not estimated into these totals.</p>')+
        (topCategories?'<h4>Top categories</h4><div class="row">'+topCategories+'</div>':'')+
        '<p class="muted">Only focused, visible tab time is counted. These totals are estimates.</p>';
    }
    if(refreshBtn)refreshBtn.onclick=renderSummary;
    if(periodSelect)periodSelect.onchange=renderSummary;
    renderSummary();
  }

  function questIdentity(){
    const username=currentUser();
    const accounts=load(ACCOUNTS,{});
    const saved=accounts[String(username).toLowerCase()]||{};
    const cloud=load('cosmicCloudAccountV1',null)||{};
    const token=saved.accountToken||saved.account_token||cloud.account_token||cloud.accountToken;
    const accountName=cloud.username||saved.username||username;
    return accountName&&accountName!=='Guest'&&token?{username:accountName,account_token:token}:null;
  }
  function questApi(){
    return location.hostname.endsWith('.github.io')?GAME_ORIGIN+'/api/cosmic-features':'/api/cosmic-features';
  }
  async function questRequest(action,extra={}){
    const identity=questIdentity();
    if(!identity)throw new Error('Sign in to sync weekly quest progress.');
    const response=await fetch(questApi(),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,...extra,...identity})});
    const data=await response.json().catch(()=>({ok:false,error:'invalid-response'}));
    if(!response.ok||!data.ok)throw new Error(data.error||'Cosmic Cloud request failed.');
    return data;
  }
  function questClaimStorage(){
    const identity=questIdentity();
    return 'cosmicQuestClaimsV1:'+String(identity?.username||'guest').toLowerCase()+':'+Math.floor(Date.now()/604800000);
  }
  async function recordQuestProgress(objectiveId,claimId){
    const key=questClaimStorage(),claims=load(key,{});
    if(claims[claimId])return;
    try{
      const result=await questRequest('quest-board-update',{objective_id:objectiveId,increment:1});
      if(result.ok){claims[claimId]=true;save(key,claims);void initQuestBoard();}
    }catch(error){console.warn('Cosmic Quest progress could not sync:',error);}
  }
  async function initQuestBoard(){
    const listDiv=document.getElementById('quest-board-list');
    if(!listDiv)return;
    try{
      const data=await questRequest('quest-board-get'),quest=data.quest||{};
      let objectives=quest.objectives||[];
      if(typeof objectives==='string'){try{objectives=JSON.parse(objectives)}catch(_){objectives=[]}}
      const progress=quest.progress||{};
      listDiv.replaceChildren();
      if(!Array.isArray(objectives)||!objectives.length){listDiv.textContent='No weekly objectives are available right now.';return;}
      objectives.forEach(objective=>{
        const currentEntry=progress[objective.id]||{};
        const current=Math.max(0,Number(currentEntry.current)||0),target=Math.max(1,Number(objective.target)||1);
        const item=document.createElement('article');item.className='quest-entry';
        const title=document.createElement('strong');title.textContent=objective.title||objective.id;
        const description=document.createElement('p');description.textContent=objective.desc||'Complete this weekly objective.';
        const bar=document.createElement('progress');bar.max=target;bar.value=Math.min(target,current);
        const label=document.createElement('small');label.textContent=current>=target?'Complete':current+' / '+target;
        item.append(title,description,bar,label);listDiv.appendChild(item);
      });
    }catch(error){listDiv.textContent=error.message||'Could not load weekly quests.';}
  }
  async function boot(){
    if (bootStarted) return;
    isApps = isApps || !!document.getElementById('appsgrid');
    isGames = isGames || !!document.getElementById('gamesgrid');
    if(!isGames&&!isApps){
      if (!bootRetry) bootRetry=setTimeout(()=>{bootRetry=null;boot();},800);
      return;
    }
    bootStarted=true;
    // Render core controls before registering an optional browser service worker.
    try{applyTheme();}catch(_){}
    try{addAccountButton();}catch(_){}
    try{addTools();}catch(_){}
    try{filters();}catch(_){}
    try{installShortcuts();}catch(_){}
    try{registerPwa();}catch(_){try{updateOffline();}catch(__){}}
    const data=await Promise.all([
      getJson(base+'pages/lessons/games.json',[]),
      getJson(base+'apps/apps.json',[]),
      getJson(base+'collections.json',[])
    ]);
    games=Array.isArray(data[0])?data[0]:[];
    apps=Array.isArray(data[1])?data[1]:[];
    collections=Array.isArray(data[2])?data[2]:[];
    if(isGames&&Array.isArray(window.__COSMIC_GAME_CATALOG__)&&window.__COSMIC_GAME_CATALOG__.length)games=window.__COSMIC_GAME_CATALOG__.filter(x=>x&&typeof x.name==='string'&&typeof x.path==='string');
    try{rebuildCardItemIndexes();}catch(_){allItems=[];gameItemsByName=new Map();appItemsByName=new Map();}
    try{mission();}catch(error){console.warn('Cosmic Hub cards could not render:',error);}
    try{renderHubSections();}catch(error){console.warn('Cosmic Hub pinned/recent cards could not render:',error);}
    // Initialize new feature UI components
    if (isGames) {
      try{initDiscoveryEngine();}catch(error){console.warn('Discovery Engine could not render:',error);}
      try{initPlaytimeInsights();}catch(error){console.warn('Playtime Insights could not render:',error);}
      try{initQuestBoard();}catch(error){console.warn('Quest Board could not render:',error);}
    }
    const cardRoot=document.getElementById(isGames?'gamesgrid':'appsgrid');
    if(cardRoot){
      const observer=new MutationObserver(records=>{
        for(const record of records)for(const node of record.addedNodes||[]){
          if(node.nodeType===1){try{wireExistingCards(node);}catch(_){}}
        }
      });
      observer.observe(cardRoot,{childList:true,subtree:true});
    }
    try{wireExistingCards(cardRoot||document);}catch(error){console.warn('Cosmic game-card enhancements could not render:',error);}
    window.addEventListener('message',e=>{
      if(e.data?.type!=='cosmic-score')return;
      const name=e.data.name||document.title,id=`game:${name}`,p=profile();
      p.stats[id]=p.stats[id]||{};
      p.stats[id].lastScore=String(e.data.score??'').slice(0,40);
      const n=Number(e.data.score);
      if(Number.isFinite(n)&&(!Number.isFinite(Number(p.stats[id].highScore))||n>Number(p.stats[id].highScore)))p.stats[id].highScore=String(n);
      persistActivity(p,id);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
