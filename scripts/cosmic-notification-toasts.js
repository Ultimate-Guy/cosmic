(() => {
  'use strict';
  if (window.top !== window.self || window.__COSMIC_NOTIFICATION_TOASTS_V2__) return;
  window.__COSMIC_NOTIFICATION_TOASTS_V2__ = true;
  const pages = location.hostname.endsWith('.github.io');
  const root = pages ? '/cosmic/' : '/';
  const featureApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features' : location.origin + '/api/cosmic-features';
  const siteApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/site-state' : '/api/site-state';
  const accountKey = 'cosmicCloudAccountV1';
  const seenPrefix = 'cosmicSiteNotificationSeenV1:';
  const publicSeenKey = 'cosmicSitePublicNotificationSeenV1';
  const POLL_EVERY_MS = 4000;
  const pageStarted = Date.now();
  let host, accountBusy = false, publicBusy = false, lastPublicPoll = 0;
  const active = () => document.visibilityState === 'visible';
  const readStore = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; } };
  const writeStore = (key,value) => { try { localStorage.setItem(key,JSON.stringify(value)); } catch (_) {} };
  function account() {
    try {
      const a=JSON.parse(localStorage.getItem(accountKey)||'null');
      if(!a?.username||!(a.account_token||a.accountToken)) return null;
      return {username:String(a.username),account_token:String(a.account_token||a.accountToken)};
    } catch (_) { return null; }
  }
  function localHref(raw,fallback) {
    const safeFallback=root+(fallback||'cosmic-features.html#notifications');
    try {
      const href=String(raw||'').trim();
      const url=href ? (/^https?:\/\//i.test(href)?new URL(href):new URL(root+href.replace(/^\/+/,''),location.origin)) : new URL(safeFallback,location.origin);
      if(url.origin!==location.origin||!url.pathname.startsWith(root)) return new URL(safeFallback,location.origin).href;
      return url.href;
    } catch (_) { return new URL(safeFallback,location.origin).href; }
  }
  function icon(kind) {
    const t=String(kind||'').toLowerCase();
    if(t.includes('achievement')) return '🏆';
    if(t.includes('direct_message')||t==='dm') return '✉️';
    if(t.includes('update')||t.includes('news')) return '📰';
    if(t.includes('global')||t.includes('broadcast')||t.includes('announcement')||t.includes('banner')) return '📣';
    if(t.includes('support')||t.includes('ticket')) return '🛟';
    return '🔔';
  }
  const label = kind => String(kind||'Cosmic notification').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
  function buildHost() {
    if(host?.isConnected) return host;
    const style=document.createElement('style');
    style.id='cosmic-site-notification-toast-style';
    style.textContent=".cosmic-site-toast-host{position:fixed;top:14px;right:14px;z-index:2147483647;display:flex;flex-direction:column;gap:10px;width:min(390px,calc(100vw - 28px));max-height:calc(100vh - 28px);pointer-events:none;font:14px/1.45 system-ui,sans-serif}.cosmic-site-toast{display:grid;grid-template-columns:36px minmax(0,1fr) 24px;gap:9px;align-items:start;padding:12px;border:1px solid rgba(45,204,255,.43);border-radius:14px;background:rgba(7,19,29,.97);color:#effaff;box-shadow:0 15px 42px #0007;pointer-events:auto;backdrop-filter:blur(12px);animation:cosmic-toast-in .2s ease-out}.cosmic-site-toast-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:#2dccff20;font-size:21px}.cosmic-site-toast-copy{min-width:0}.cosmic-site-toast-kicker{color:#57d9ff;font-size:9px;font-weight:900;letter-spacing:.13em;text-transform:uppercase}.cosmic-site-toast-title{margin:3px 0;color:#fff;font-size:14px;font-weight:850;overflow-wrap:anywhere}.cosmic-site-toast-body{margin:3px 0 0;color:#bfd0dc;font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap}.cosmic-site-toast-actions{margin-top:8px}.cosmic-site-toast-open{display:inline-block;padding:5px 9px;border-radius:7px;background:#2dccff;color:#03131c;text-decoration:none;font-size:11px;font-weight:850}.cosmic-site-toast-close{width:24px;height:24px;border:0;border-radius:7px;background:transparent;color:#9eb2bf;cursor:pointer;font-size:18px}.cosmic-site-toast-close:hover{background:#ffffff18;color:white}@keyframes cosmic-toast-in{from{opacity:0;transform:translateY(-7px)}to{opacity:1;transform:translateY(0)}}@media(max-width:520px){.cosmic-site-toast-host{top:8px;right:8px;width:calc(100vw - 16px)}.cosmic-site-toast{grid-template-columns:30px minmax(0,1fr) 22px;gap:7px;padding:10px}.cosmic-site-toast-icon{width:30px;height:30px;font-size:18px}}@media(prefers-reduced-motion:reduce){.cosmic-site-toast{animation:none}}";
    (document.head||document.documentElement).appendChild(style);
    host=document.createElement('div');host.id='cosmic-site-notification-toasts';host.className='cosmic-site-toast-host';
    host.setAttribute('aria-live','polite');host.setAttribute('aria-relevant','additions');host.setAttribute('aria-label','Cosmic notifications');
    (document.body||document.documentElement).appendChild(host);
    return host;
  }
  function markRead(id,a) {
    if(!id||!a)return;
    fetch(featureApi,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'notification_read',username:a.username,account_token:a.account_token,id})}).catch(()=>{});
  }
  function show(options) {
    if(!active()) return null;
    const container=buildHost();
    while(container.children.length>=4) container.firstElementChild.remove();
    const card=document.createElement('section');card.className='cosmic-site-toast';card.setAttribute('role','status');
    const glyph=document.createElement('span');glyph.className='cosmic-site-toast-icon';glyph.setAttribute('aria-hidden','true');glyph.textContent=options.icon||icon(options.kind);
    const copy=document.createElement('div');copy.className='cosmic-site-toast-copy';
    const kicker=document.createElement('div');kicker.className='cosmic-site-toast-kicker';kicker.textContent=options.label||label(options.kind);
    const title=document.createElement('h2');title.className='cosmic-site-toast-title';title.textContent=String(options.title||'Cosmic notification').slice(0,140);
    const body=document.createElement('p');body.className='cosmic-site-toast-body';body.textContent=String(options.body||'').slice(0,360);
    copy.append(kicker,title);if(body.textContent)copy.appendChild(body);
    const actions=document.createElement('div');actions.className='cosmic-site-toast-actions';
    const open=document.createElement('a');open.className='cosmic-site-toast-open';open.href=localHref(options.href,options.fallback);open.textContent='Open';
    open.addEventListener('click',()=>markRead(options.id,options.account));actions.appendChild(open);copy.appendChild(actions);
    const close=document.createElement('button');close.className='cosmic-site-toast-close';close.type='button';close.textContent='×';close.setAttribute('aria-label','Dismiss notification');
    const timer=setTimeout(()=>card.remove(),9000);close.addEventListener('click',()=>{clearTimeout(timer);card.remove();});
    card.append(glyph,copy,close);container.appendChild(card);
    return card;
  }
  const seenKey=username=>seenPrefix+encodeURIComponent(String(username||'').toLowerCase());
  async function pollAccount() {
    if(accountBusy||!active())return;
    const a=account();if(!a)return;accountBusy=true;
    try{
      const response=await fetch(featureApi,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'notifications_list',username:a.username,account_token:a.account_token})});
      if(!response.ok)return;
      const result=await response.json();if(result?.ok===false)return;
      const items=Array.isArray(result.notifications)?result.notifications:[];
      const key=seenKey(a.username),previous=readStore(key),ids=items.map(n=>String(n.id||'')).filter(Boolean);
      if(document.visibilityState!=='visible')return;
      if(!previous||!Array.isArray(previous.seenIds)){
        const recent=items.filter(n=>n.id&&Number(n.created_at||0)>=pageStarted-5000);
        const recentIds=new Set(recent.map(n=>String(n.id)));
        const displayed=[];
        recent.slice(0,3).reverse().forEach(n=>{
          if(show({kind:n.type,title:n.title,body:n.body,href:n.href,id:n.id,account:a,fallback:'cosmic-features.html#notifications'}))displayed.push(String(n.id));
        });
        writeStore(key,{seenIds:ids.filter(id=>!recentIds.has(id)||displayed.includes(id)).slice(0,180),username:a.username});
        return;
      }
      const seen=new Set(previous.seenIds.map(String)),fresh=items.filter(n=>n.id&&!seen.has(String(n.id)));
      if(!active())return;
      const freshIds=new Set(fresh.map(n=>String(n.id))),displayed=[];
      fresh.slice(0,3).reverse().forEach(n=>{
        if(show({kind:n.type,title:n.title,body:n.body,href:n.href,id:n.id,account:a,fallback:'cosmic-features.html#notifications'}))displayed.push(String(n.id));
      });
      const summaryShown=fresh.length>3&&!!show({kind:'notifications',title:(fresh.length-3)+' more new notifications',body:'Open Cosmic Feature Center to see the rest.',href:'cosmic-features.html#notifications'});
      const consumed=summaryShown?freshIds:new Set(displayed);
      const remembered=ids.filter(id=>!freshIds.has(id)||consumed.has(id));
      writeStore(key,{seenIds:Array.from(new Set(remembered.concat(previous.seenIds))).slice(0,180),username:a.username});
    }catch(_){}finally{accountBusy=false;}
  }
  function globals(site) {
    const g=site&&site.global&&typeof site.global==='object'?site.global:{};
    return [
      ['announcement','Announcement',site&&site.announcement],
      ['site_banner','Site Banner',g.site_banner],
      ['global_notice','Global Notice',g.global_notice],
      ['global_message','Global Message',g.global_message],
      ['broadcast','Broadcast',g.broadcast]
    ].map(([key,name,value])=>{
      if(!value||typeof value!=='object')return null;
      const body=String(value.text||'').trim();if(!body)return null;
      return {key,title:name,body,signature:JSON.stringify({text:body,created_at:value.created_at||0,updated_at:value.updated_at||0})};
    }).filter(Boolean);
  }
  async function updates() {
    const response=await fetch(root+'pages/lessons/updates.html?cosmicToast='+Date.now(),{cache:'no-store'});
    if(!response.ok)throw new Error('updates-unavailable');
    const doc=new DOMParser().parseFromString(await response.text(),'text/html');
    return Array.from(doc.querySelectorAll('.update')).map((node,index)=>{
      const title=(node.querySelector('h2')?.textContent||'Cosmic update').trim();
      const body=(node.querySelector('p')?.textContent||'').trim();
      const date=(node.querySelector('.update-date')?.textContent||'').trim();
      return {id:[title,date,body].join('|').slice(0,900),title,body,date,index};
    }).filter(n=>n.title||n.body);
  }
  async function pollPublic() {
    if(publicBusy||!active())return;publicBusy=true;lastPublicPoll=Date.now();
    try{
      const [site,news]=await Promise.all([
        fetch(siteApi+'?cosmicToast='+Date.now(),{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('site-state');return r.json()}),
        updates()
      ]);
      if(!active())return;
      const currentGlobal=Object.fromEntries(globals(site).map(n=>[n.key,n.signature]));
      const currentUpdates=news.map(n=>n.id),previous=readStore(publicSeenKey);
      if(!previous||!previous.global||!Array.isArray(previous.updates)){
        writeStore(publicSeenKey,{global:currentGlobal,updates:currentUpdates.slice(0,220)});return;
      }
      const old=previous.global||{};
      globals(site).forEach(n=>{if(old[n.key]!==n.signature)show({kind:'global_notice',title:n.title,body:n.body,href:'cosmic-features.html#notifications'});});
      const oldUpdates=new Set(previous.updates);
      news.filter(n=>!oldUpdates.has(n.id)).slice(0,3).reverse().forEach(n=>show({kind:'update_news',title:n.title,body:[n.date,n.body].filter(Boolean).join(' · '),href:'pages/lessons/updates.html'}));
      writeStore(publicSeenKey,{global:currentGlobal,updates:Array.from(new Set(currentUpdates.concat(previous.updates))).slice(0,220)});
    }catch(_){}finally{publicBusy=false;}
  }
  async function pollAll() {
    if(!active())return;
    await pollAccount();
    if(Date.now()-lastPublicPoll>=35000)await pollPublic();
  }
  function start() {
    if(!document.body){document.addEventListener('DOMContentLoaded',start,{once:true});return;}
    buildHost();setTimeout(()=>pollAll().catch(()=>{}),900);
    setInterval(()=>pollAll().catch(()=>{}),POLL_EVERY_MS);
    window.addEventListener('focus',()=>pollAll().catch(()=>{}));
    window.addEventListener('cosmic-account-changed',()=>setTimeout(()=>pollAll().catch(()=>{}),100));
    window.addEventListener('cosmic-account-authenticated',()=>setTimeout(()=>pollAll().catch(()=>{}),100));
    document.addEventListener('visibilitychange',()=>{if(active())pollAll().catch(()=>{});});
    window.addEventListener('storage',event=>{if(event.key===accountKey&&active())pollAll().catch(()=>{});});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();