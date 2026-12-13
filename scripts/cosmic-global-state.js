(() => {
  'use strict';
  if (window.__COSMIC_GLOBAL_STATE__) return;
  const globalScript = document.currentScript?.src;
  window.__COSMIC_GLOBAL_STATE__ = true;
  function installPanicKey(){
    if(window.__COSMIC_PANIC_GLOBAL__) return;
    window.__COSMIC_PANIC_GLOBAL__=true;
    window.addEventListener('keydown',e=>{
      if(window.__COSMIC_QUICK_EXIT__ || window.CosmicPanic)return;
      let key='',url='';
      try{key=localStorage.getItem('cosmic-panic-key')||'';url=localStorage.getItem('cosmic-panic-url')||'';}catch(_){}
      if(!key||!url||e.key!==key)return;
      const t=e.target;
      if(t&&(t.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(t.tagName)))return;
      e.preventDefault();e.stopImmediatePropagation();
      try{sessionStorage.removeItem('cosmicCloakSessionV1');sessionStorage.removeItem('cosmicAutoCloakSkipSessionV1');}catch(_){}
      try{if(window.top&&window.top!==window){window.top.sessionStorage.removeItem('cosmicCloakSessionV1');window.top.sessionStorage.removeItem('cosmicAutoCloakSkipSessionV1');}}catch(_){}
      try{localStorage.setItem('cosmicLastPanicAt',String(Date.now()));}catch(_){}
      try{window.top.location.assign(url);}catch(_){try{location.assign(url);}catch(__){}}
    },true);
  }
  installPanicKey();
  // Auto Privacy Cover was removed; discard its retired preference so older
  // cached settings cannot re-enable it after the runtime is refreshed.
  try{localStorage.removeItem('cosmic-auto-privacy-cover-v1');}catch(_){}
  const API = location.hostname.endsWith('.github.io') ? 'https://cosmicv2.v75ultimate.workers.dev' : location.origin;
  async function fetchSharedCosmicSiteState(url) {
    const cache=window.__COSMIC_SITE_STATE_REQUEST_CACHE__||
      (window.__COSMIC_SITE_STATE_REQUEST_CACHE__={data:null,updatedAt:0,inFlight:null});
    if(cache.inFlight)return cache.inFlight;
    if(cache.data&&Date.now()-cache.updatedAt<295000)return cache.data;
    cache.inFlight=(async()=>{
      const response=await fetch(url,{cache:'no-store'});
      if(!response.ok)throw new Error('site-state-unavailable');
      const data=await response.json();
      cache.data=data;
      cache.updatedAt=Date.now();
      return data;
    })();
    try{return await cache.inFlight;}finally{cache.inFlight=null;}
  }
  window.addEventListener('cosmic-site-state-updated',event=>{
    const data=event?.detail;
    if(!data||data.ok!==true)return;
    renderExtras(data);
  });
  function renderExtras(data){
    const global=data?.global||{};
    let badge=document.getElementById('cosmic-global-badge');
    if(global.global_badge?.text){badge=badge||document.createElement('div');badge.id='cosmic-global-badge';badge.textContent=global.global_badge.text;badge.style.cssText='position:fixed;right:14px;bottom:14px;z-index:2147483645;padding:7px 11px;border:1px solid #2dccff;border-radius:999px;background:rgba(5,12,18,.94);color:#2dccff;font:800 12px system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4);';if(!badge.parentNode)document.body.appendChild(badge);}else badge?.remove();
    let countdown=document.getElementById('cosmic-global-countdown');
    if(global.countdown?.target&&Number(global.countdown.target)>Date.now()){countdown=countdown||document.createElement('div');countdown.id='cosmic-global-countdown';countdown.style.cssText='position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483644;padding:8px 12px;border:1px solid #2dccff;border-radius:10px;background:rgba(5,12,18,.96);color:#f2f7fa;font:800 12px system-ui,sans-serif;';if(!countdown.parentNode)document.body.appendChild(countdown);clearInterval(countdown.__timer);countdown.__timer=setInterval(()=>{const ms=Math.max(0,Number(global.countdown.target)-Date.now());const s=Math.floor(ms/1000);countdown.textContent=(global.countdown.label||'Countdown')+' • '+Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0');if(ms<=0){clearInterval(countdown.__timer);countdown.remove();}},1000);}else countdown?.remove();
  }
  let syncInFlight=null,lastSyncAt=0;
  async function sync(force=false){
    if(document.visibilityState==='hidden')return;
    if(syncInFlight)return syncInFlight;
    const now=Date.now();
    if(!force&&now-lastSyncAt<15000)return;
    lastSyncAt=now;
    syncInFlight=(async()=>{
      try{
        const data=await fetchSharedCosmicSiteState(API+'/api/site-state');
        if(!data)return;
        renderExtras(data);
      }catch(_){}
    })();
    try{return await syncInFlight;}finally{syncInFlight=null;}
  }
  function boot(){
    if(!document.body){document.addEventListener('DOMContentLoaded',boot,{once:true});return;}
    if (globalScript && !document.querySelector('script[data-cosmic-site-exit]')) {
      const warning=document.createElement('script');
      warning.setAttribute('data-cosmic-site-exit','');
      warning.src=new URL('cosmic-site-exit.js?v=1',globalScript);
      document.head.append(warning);
    }
    if (globalScript && !document.querySelector('script[data-cosmic-site-music]')) {
      try {
        if (sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1') {
          const music = document.createElement('script');
          music.src = new URL('cosmic-music-popup.js?v=4',globalScript);
          document.head.append(music);
        }
      } catch (_) {}
    }
    void sync(true);
    window.setInterval(()=>void sync(),300000);
    window.addEventListener('focus',()=>void sync());
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void sync();});
  }
  boot();
})();