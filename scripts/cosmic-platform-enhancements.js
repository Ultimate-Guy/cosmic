(() => {
  'use strict';
  if (window.__COSMIC_PLATFORM_ENHANCEMENTS__) return;
  window.__COSMIC_PLATFORM_ENHANCEMENTS__ = true;
  const BASE=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
  const SESSION='cosmicCurrentUserV1';
  const profileKey=()=> 'cosmicProfile:'+(localStorage.getItem(SESSION)||'Guest');
  const load=(k,f)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??f}catch(_){return f}};
  const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
  const user=()=>{try{const acct=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');const token=String(acct?.account_token||acct?.accountToken||'').trim();if(acct?.username&&token)return String(acct.username).trim();return localStorage.getItem(SESSION)||'Guest'}catch(_){return 'Guest'}};
  const isDoctorUser=()=>String(user()).trim().toLowerCase()==='thedevilangel';
  const profile=()=>load(profileKey(),{favorites:[],recent:[],stats:{},theme:'nebula',motion:1});
  const itemId=x=>(x.kind+':'+x.name).toLowerCase();
  const safe=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  if(!(/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(location.pathname)||/\/apps\/apps\.html$/i.test(location.pathname)))return;
  let items=[],appItems=[],itemsByName=new Map();
  const isGamesSurface=/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(location.pathname);
  const json=async(u,f)=>{try{const r=await fetch(u,{cache:'no-store'});return r.ok?await r.json():f}catch(_){return f}};
  const normalize=(x,kind)=>({...x,kind});
  function itemSource(x){
    const raw=String(x?.path||'').trim(),entry=String(x?.entry||'').trim();
    if(!raw)throw new Error('Missing item path');
    if(/^https?:\/\//i.test(raw)){
      const u=new URL(raw);
      if(entry){
        const suffix=entry.replace(/^\/+/, '');
        if(u.pathname.endsWith('/'))u.pathname+=suffix;
        else if(!/\.html?$/i.test(u.pathname))u.pathname=u.pathname.replace(/\/+$/,'')+'/'+suffix;
        else u.pathname+=suffix;
      }
      return u;
    }
    let path=raw.replace(/\\/g,'/').replace(/^\/+/, '').replace(/^cosmic\//i,'');
    if(entry)path=path.replace(/\/+$/,'')+'/'+entry.replace(/^\/+/, '');
    else if(!/\.html?$/i.test(path.split(/[?#]/,1)[0]))path=path.replace(/\/+$/,'')+'/index.html';
    return new URL(BASE+path,location.origin);
  }
  const gameTarget=x=>{if(x?.pokiSlug&&window.CosmicPokiCatalog)return window.CosmicPokiCatalog.launcherUrl(x,new URL(BASE+'pages/lessons/',location.origin));const shell=new URL(BASE+'pages/lessons/game-shell.html',location.origin);shell.searchParams.set('game',itemSource(x).href);shell.searchParams.set('name',x.name||'Cosmic Game');return shell.href};
  const appTarget=x=>{const u=new URL(BASE+'apps/app.html',location.origin);u.searchParams.set('url',itemSource(x).href);u.searchParams.set('name',x.name||'Cosmic App');return u.href};
  const launch=x=>{record(x);location.href=x.kind==='game'?gameTarget(x):appTarget(x)};
  const record=x=>{const p=profile(),id=itemId(x);p.recent=[id,...p.recent.filter(v=>v!==id)].slice(0,16);p.stats[id]=p.stats[id]||{opens:0};p.stats[id].opens++;p.stats[id].lastOpened=Date.now();p.session={lastItem:id,scrollY:scrollY,lastOpened:Date.now()};save(profileKey(),p);if(Object.keys(p.stats).length>=10&&!p.starlightUnlocked){p.starlightUnlocked=true;p.theme='starlight';save(profileKey(),p);notify('✦ Starlight theme unlocked!')}};
  function notify(t){let n=document.getElementById('cosmic-enhancement-toast');if(!n){n=document.createElement('div');n.id='cosmic-enhancement-toast';n.style.cssText='position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483646;padding:9px 12px;border:1px solid #2dccff;border-radius:999px;background:rgba(4,12,18,.96);color:#a8ecff;font:700 12px system-ui,sans-serif;box-shadow:0 10px 35px rgba(0,0,0,.5)';document.body.appendChild(n)}n.textContent=t;n.hidden=false;clearTimeout(n.__timer);n.__timer=setTimeout(()=>n.hidden=true,2600)}
  function rootHost(){let h=document.getElementById('cosmic-platform-tools');if(h)return h;h=document.createElement('section');h.id='cosmic-platform-tools';h.style.cssText='max-width:1400px;margin:0 auto;padding:0 40px 14px;position:relative;z-index:25';h.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:7px"><button data-pe="continue">↻ Continue</button><button data-pe="warp">⌁ Warp Me</button><button data-pe="missions">✦ Missions</button><button data-pe="news">What\'s New</button><button data-pe="performance">⚙ Performance</button><button data-pe="profile">◉ Local Profile</button><button data-pe="doctor" style="display:none">Cosmic Doctor</button></div>';const style='border:1px solid var(--card-border,#2dccff);border-radius:999px;padding:8px 12px;background:rgba(0,0,0,.22);color:var(--accent,#2dccff);cursor:pointer;font-weight:700';h.querySelectorAll('button').forEach(b=>b.style.cssText=style);document.querySelector('main')?.insertBefore(h,document.querySelector('main').firstChild);return h}
  function action(name){const p=profile();if(name==='continue'){const x=items.find(y=>itemId(y)===p.session?.lastItem);if(x)launch(x);else notify('Nothing to continue yet.')}if(name==='warp'){const x=items[Math.floor(Math.random()*items.length)];if(x){notify('⌁ Warp target: '+x.name);setTimeout(()=>launch(x),400)}}if(name==='news'){newsModal()}if(name==='performance'){performanceModal()}if(name==='profile'){profileModal()}if(name==='missions'){missionsModal()}if(name==='doctor'&&isDoctorUser())location.href=BASE+'cosmic-doctor.html'}
  function rebuildItemIndex(gameRecords){
    const gameItems=(Array.isArray(gameRecords)?gameRecords:[]).filter(x=>x&&typeof x==='object'&&typeof x.name==='string');
    gameItems.forEach(item=>{if(!item.kind)item.kind='game';});
    items=[...gameItems,...appItems];
    itemsByName=new Map();
    for(const item of items){const key=String(item?.name||'').trim().toLowerCase();if(key&&!itemsByName.has(key))itemsByName.set(key,item);}
  }
  function detailEnhance(root=document){
    const selector='.game-card,.app-card',cards=[];
    if(root?.nodeType===1&&root.matches?.(selector))cards.push(root);
    root?.querySelectorAll?.(selector).forEach(card=>cards.push(card));
    for(const card of cards){
      if(card.dataset.peEnhanced)continue;
      const name=String(card.dataset.cosmicItemName||card.querySelector('.game-title,.app-title')?.textContent||'').trim().toLowerCase();
      const item=itemsByName.get(name);
      if(!item)continue;
      card.dataset.peEnhanced='1';
      card.addEventListener('dblclick',()=>detailModal(item));
      card.addEventListener('click',()=>record(item),{capture:true});
    }
  }
  function refreshPageCatalog(){
    if(!isGamesSurface||!Array.isArray(window.__COSMIC_GAME_CATALOG__))return;
    rebuildItemIndex(window.__COSMIC_GAME_CATALOG__);
    const grid=document.getElementById('gamesgrid');
    if(grid)detailEnhance(grid);
  }
  if(isGamesSurface)window.addEventListener('cosmic-game-catalog-ready',refreshPageCatalog);
  function detailModal(x){let m=document.getElementById('pe-detail');if(!m){m=document.createElement('div');m.id='pe-detail';m.style.cssText='position:fixed;inset:0;display:none;place-items:center;padding:18px;background:rgba(0,0,0,.78);backdrop-filter:blur(7px);z-index:2147483003';document.body.appendChild(m)}m.style.display='grid';m.innerHTML='<div style="width:min(560px,94vw);max-height:86vh;overflow:auto;padding:20px;border:1px solid #2dccff;border-radius:18px;background:#07131a;color:#eef8fb;box-shadow:0 25px 75px rgba(0,0,0,.6)"><button id="pe-close" style="float:right;border:1px solid rgba(45,204,255,.3);border-radius:8px;background:transparent;color:#2dccff;padding:5px 8px;cursor:pointer">×</button><h2 style="margin-top:0;color:#2dccff">'+safe(window.CosmicPokiCatalog?.displayName(x)||x.name)+'</h2><p style="color:#8fa7b3;font-size:.72rem">'+safe(x.kind)+' • '+safe(x.category||'Uncategorized')+'</p><p style="line-height:1.6">'+safe(x.description||'No description is listed for this item yet.')+'</p><p style="color:#829aa7;font-size:.7rem">Session length: '+(x.kind==='game'?'Usually 5–30 minutes':'Variable')+'</p><button id="pe-launch" style="border:1px solid #2dccff;border-radius:9px;padding:9px 13px;background:#2dccff;color:#031721;font-weight:800;cursor:pointer">Launch</button></div>';m.querySelector('#pe-close').onclick=()=>m.style.display='none';m.querySelector('#pe-launch').onclick=()=>launch(x)}
  function modal(id,title,body){let m=document.getElementById(id);if(!m){m=document.createElement('div');m.id=id;m.style.cssText='position:fixed;inset:0;display:none;place-items:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(7px);z-index:2147483002';m.innerHTML='<div style="width:min(620px,94vw);max-height:86vh;overflow:auto;padding:20px;border:1px solid #2dccff;border-radius:18px;background:#07131a;color:#eef8fb;box-shadow:0 25px 75px rgba(0,0,0,.6)"><button data-close style="float:right;border:1px solid rgba(45,204,255,.3);border-radius:8px;background:transparent;color:#2dccff;padding:5px 8px;cursor:pointer">×</button><h2 style="margin-top:0;color:#2dccff"></h2><div data-body></div></div>';document.body.appendChild(m);m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-close]'))m.style.display='none'})}m.querySelector('h2').textContent=title;m.querySelector('[data-body]').innerHTML=body||'';m.style.display='grid';return m}
  function newsModal(){const m=modal('pe-news','What\'s New','<p>Loading…</p>');json(BASE+'cosmic-news.json',[]).then(list=>{m.querySelector('[data-body]').innerHTML=list.map(x=>'<article style="padding:10px 0;border-bottom:1px solid rgba(45,204,255,.16)"><small style="color:#6f8794">'+safe(x.date)+' • '+safe(x.tag)+'</small><h3 style="margin:4px 0">'+safe(x.title)+'</h3><p style="margin:0;color:#a9bcc6;font-size:.78rem;line-height:1.5">'+safe(x.text)+'</p></article>').join('')||'<p>No news yet.</p>'})}
  function missionsModal(){const defs=[['3 Quick Games',['2048','3Dash','Among Us']],['Study Break',['Cosmic AI']],['Weekend Challenge',['Smash Karts','Snow Rider 3D']]];const m=modal('pe-missions','Cosmic Missions',defs.map((d,i)=>'<button data-m="'+i+'" style="width:100%;padding:10px;margin:4px 0;border:1px solid #2dccff;border-radius:10px;background:rgba(45,204,255,.06);color:#a8ebff;cursor:pointer;text-align:left"><b>'+safe(d[0])+'</b><br><small>'+safe(d[1].join(' • '))+'</small></button>').join(''));m.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const names=defs[Number(b.dataset.m)][1],seq=names.map(n=>items.find(x=>x.name.toLowerCase()===n.toLowerCase())).filter(Boolean);notify(seq.length+' mission item(s) ready');if(seq[0])launch(seq[0])})}
  function performanceModal(){const current=load('cosmicPerformanceModeV1','Balanced');const m=modal('pe-performance','Adaptive Performance',(['Low','Balanced','Full'].map(x=>'<button data-mode="'+x+'" style="width:100%;padding:10px;margin:4px 0;border:1px solid #2dccff;border-radius:10px;background:'+(x===current?'#2dccff':'rgba(45,204,255,.06)')+';color:'+(x===current?'#031721':'#a8ebff')+';cursor:pointer;text-align:left">'+x+'</button>').join('')));m.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{save('cosmicPerformanceModeV1',b.dataset.mode);applyPerformance();m.style.display='none';notify('Performance mode: '+b.dataset.mode)})}
  function applyPerformance(){const mode=load('cosmicPerformanceModeV1','Balanced');document.documentElement.style.setProperty('scroll-behavior',mode==='Low'?'auto':'smooth')}
  function profileModal(){const p=profile();const m=modal('pe-profile','Local Profile','<label style="display:block;color:#91a8b4;font-size:.72rem">Profile name<input id="pe-name" style="width:100%;margin-top:5px;padding:9px;border-radius:9px;border:1px solid #2dccff;background:#02080d;color:#fff" value="'+safe(p.localName||user())+'"></label><label style="display:block;color:#91a8b4;font-size:.72rem;margin-top:10px">Avatar color<input id="pe-color" type="color" style="margin-top:5px" value="'+safe(p.avatarColor||'#2dccff')+'"></label><button id="pe-save" style="margin-top:12px;border:1px solid #2dccff;border-radius:9px;padding:9px 13px;background:#2dccff;color:#031721;font-weight:800;cursor:pointer">Save</button>');m.querySelector('#pe-save').onclick=()=>{const q=profile();q.localName=m.querySelector('#pe-name').value.trim()||user();q.avatarColor=m.querySelector('#pe-color').value;save(profileKey(),q);m.style.display='none';notify('Local profile saved')}}
  async function boot(){
    let games=[];
    if(isGamesSurface){
      appItems=(await json(BASE+'apps/apps.json',[])).map(x=>normalize(x,'app'));
      games=Array.isArray(window.__COSMIC_GAME_CATALOG__)?window.__COSMIC_GAME_CATALOG__:[];
    }else{
      const data=await Promise.all([json(BASE+'pages/lessons/games.json',[]),json(BASE+'apps/apps.json',[])]);
      games=Array.isArray(data[0])?data[0]:[];
      appItems=(Array.isArray(data[1])?data[1]:[]).map(x=>normalize(x,'app'));
    }
    rebuildItemIndex(games);
    const host=rootHost();
    host.querySelectorAll('[data-pe]').forEach(b=>b.onclick=()=>action(b.dataset.pe));
    host.querySelector('[data-pe="doctor"]').style.display=isDoctorUser()?'inline-block':'none';
    window.addEventListener('cosmic-account-changed',()=>{try{host.querySelector('[data-pe="doctor"]').style.display=isDoctorUser()?'inline-block':'none';}catch(_){}});
    applyPerformance();
    window.addEventListener('beforeunload',()=>{const p=profile();p.session=p.session||{};p.session.scrollY=scrollY;save(profileKey(),p)});
    const p=profile();if(p.session?.scrollY)setTimeout(()=>scrollTo(0,Number(p.session.scrollY)||0),350);
    const cardRoot=document.getElementById(isGamesSurface?'gamesgrid':'appsgrid')||document.body;
    detailEnhance(cardRoot);
    const observer=new MutationObserver(records=>{
      for(const record of records)for(const node of record.addedNodes||[]){if(node.nodeType===1)detailEnhance(node);}
    });
    observer.observe(cardRoot,{childList:true,subtree:true});
  }
  boot();
})();