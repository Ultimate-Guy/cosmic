(() => {
  'use strict';
  const base = location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  let cache = null;

  async function data(){
    if(cache)return cache;
    const get=async u=>{try{const r=await fetch(base+u,{cache:'no-store'});return r.ok?await r.json():[];}catch(_){return [];}};
    const [games,apps]=await Promise.all([get('pages/lessons/games.json'),get('apps/apps.json')]);
    cache=[...(Array.isArray(games)?games:[]).map(x=>({...x,kind:'game'})),...(Array.isArray(apps)?apps:[]).map(x=>({...x,kind:'app'}))];
    return cache;
  }

  function sourceUrl(item){
    const raw=String(item?.path||'').trim();
    const entry=String(item?.entry||'').trim();
    if(!raw)throw new Error('Missing registered item path');
    if(/^https?:\/\//i.test(raw)){
      const url=new URL(raw);
      if(entry){
        const suffix=entry.replace(/^\/+/,'');
        if(url.pathname.endsWith('/'))url.pathname+=suffix;
        else if(!/\.html?$/i.test(url.pathname))url.pathname=url.pathname.replace(/\/+$/,'')+'/'+suffix;
        else url.pathname+=suffix;
      }
      return url;
    }
    let path=raw.replace(/\\/g,'/').replace(/^\/+/, '').replace(/^cosmic\//i,'');
    if(entry)path=path.replace(/\/+$/,'')+'/'+entry.replace(/^\/+/,'');
    else if(!/\.html?$/i.test(path.split(/[?#]/,1)[0]))path=path.replace(/\/+$/,'')+'/index.html';
    return new URL(base+path,location.origin);
  }

  function target(item){
    const source=sourceUrl(item);
    if(item.kind==='app'){
      const wrapper=new URL(base+'apps/app.html',location.origin);
      wrapper.searchParams.set('url',source.href);
      wrapper.searchParams.set('name',item.name||'Cosmic App');
      return wrapper.href;
    }
    const shell=new URL(base+'pages/lessons/game-shell.html',location.origin);
    shell.searchParams.set('game',source.href);
    shell.searchParams.set('shell','cosmic-loader-v5-document-startup-watchdog');
    shell.searchParams.set('name',item.name||'Cosmic Game');
    return shell.href;
  }

  // Shared by regression checks and any future Cosmic quick-launch surface.
  window.CosmicGameLauncher=Object.freeze({sourceUrl: item=>sourceUrl(item).href,target});

  document.addEventListener('click',async e=>{
    const button=e.target.closest?.('.cosmic-mini,#cosmic-mission-go,.cosmic-grid button');
    if(!button)return;
    const name=button.querySelector('b')?.textContent?.trim()||button.textContent?.trim();if(!name)return;
    const list=await data();const item=list.find(x=>String(x.name).toLowerCase()===name.toLowerCase());if(!item)return;
    e.preventDefault();e.stopImmediatePropagation();
    try{location.href=target(item);}catch(_){}
  },true);
})();
