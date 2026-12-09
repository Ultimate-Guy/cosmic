(() => {
  'use strict';
  // A Cosmic cloak's immediate iframe is the visible app. Ordinary embedded
  // games remain silent to avoid duplicate notifications from nested frames.
  let cloakChild=false;
  try { cloakChild=window.parent===window.top && ['cosmic-frame','cosmic-entry-frame'].includes(window.frameElement?.id); } catch (_) {}
  if ((window.top !== window.self && !cloakChild) || window.__COSMIC_NOTIFICATION_TOASTS_V2__) return;
  if(document.documentElement.dataset.cosmicNotificationScope==='blocked')return;
  window.__COSMIC_NOTIFICATION_TOASTS_V2__ = true;

  const pages = location.hostname.endsWith('.github.io');
  const root = pages ? '/cosmic/' : '/';
  const featureApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features' : location.origin + '/api/cosmic-features';
  const siteApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/site-state' : '/api/site-state';
  const accountKey = 'cosmicCloudAccountV1';
  const seenPrefix = 'cosmicSiteNotificationSeenV1:';
  const publicSeenKey = 'cosmicSitePublicNotificationSeenV1';
  // Fewer idle requests: visible tabs refresh account and public notices every
  // two minutes. User-triggered actions still refresh their own views directly.
  const POLL_EVERY_MS = 120000;
  const PUBLIC_POLL_EVERY_MS = 120000;
  const NOTIFICATION_DISPLAY_VERSION='x-dismiss-v2';
  let host, accountBusy = false, publicBusy = false, lastPublicPoll = 0, lastAccountPoll = 0, lastAccountIdentity = '';
  const openedAt = Math.floor(window.performance?.timeOrigin || Date.now());
  const gateIds=['password-gate','admin-password-gate','cosmic-required-account','cosmic-private-identity-prompt'];
  const coverIds=['cosmic-permanent-site-ban','calculus-study-sheet'];
  function blockedSurface(){
    if(window.__COSMIC_SITE_BANNED__||coverIds.some(id=>document.getElementById(id)))return true;
    return gateIds.some(id=>{
      const gate=document.getElementById(id);
      if(!gate||gate.hidden)return false;
      const style=getComputedStyle(gate);
      return style.display!=='none'&&style.visibility!=='hidden';
    });
  }
  const active = () => document.visibilityState === 'visible' && !blockedSurface();
  async function fetchSharedCosmicSiteState(url) {
    const cache=window.__COSMIC_SITE_STATE_REQUEST_CACHE__||
      (window.__COSMIC_SITE_STATE_REQUEST_CACHE__={data:null,updatedAt:0,inFlight:null});
    if(cache.inFlight)return cache.inFlight;
    if(cache.data&&Date.now()-cache.updatedAt<115000)return cache.data;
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
  const tabId = 'toast-tab-' + (window.crypto?.randomUUID?.() || (Date.now() + '-' + Math.random().toString(36).slice(2)));
  const activeToasts = new Map();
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
    fetch(featureApi,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',keepalive:true,body:JSON.stringify({action:'notification_read',username:a.username,account_token:a.account_token,id})}).catch(()=>{});
  }
  const seenKey=username=>seenPrefix+encodeURIComponent(String(username||'').toLowerCase());
  function claimShared(storeKey,claimId) {
    const now=Date.now(),store=readStore(storeKey)||{},claims={...(store.claims||{})};
    for(const [id,claim] of Object.entries(claims))if(Number(claim?.expires_at||0)<=now)delete claims[id];
    const existing=claims[claimId];
    if(existing&&existing.owner!==tabId&&Number(existing.expires_at)>now){writeStore(storeKey,{...store,claims});return false;}
    claims[claimId]={owner:tabId,expires_at:now+43200000};
    writeStore(storeKey,{...store,claims});
    return true;
  }
  function releaseShared(storeKey,claimId) {
    if(!storeKey||!claimId)return;
    const store=readStore(storeKey)||{},claims={...(store.claims||{})};
    if(claims[claimId]?.owner!==tabId)return;
    delete claims[claimId];writeStore(storeKey,{...store,claims});
  }
  function completeAccountRequestToasts(requestId,status) {
    if(!requestId||!status)return;
    const label=status==='approved'?'Approved':status==='blocked'?'Blocked':status==='cancelled'?'Cancelled':'Unavailable';
    for(const entry of activeToasts.values()){
      if(String(entry.requestId||'')!==String(requestId))continue;
      const body=entry.card.querySelector('.cosmic-site-toast-body');
      if(body)body.textContent=[body.textContent,'Request '+String(status)+'.','Click × to dismiss this notification.'].filter(Boolean).join('\n').slice(0,640);
      for(const control of entry.card.querySelectorAll('button[data-toast-action]')){control.disabled=true;control.textContent=label;}
    }
  }
  function finishToast(key,card) {
    const entry=activeToasts.get(key);
    if(entry&&entry.card===card){releaseShared(entry.storeKey,entry.claimId);activeToasts.delete(key);}
    card.remove();
  }
  function clearTransientToasts() {
    for(const [key,entry] of activeToasts){releaseShared(entry.storeKey,entry.claimId);entry.card.remove();activeToasts.delete(key);}
  }
  function showRelayedDevToast(message) {
    if (!active()) return;
    const text = String(message || '').trim().slice(0, 640);
    if (!text) return;
    let toast = document.getElementById('cosmic-dev-toast-relay');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'cosmic-dev-toast-relay';
      toast.setAttribute('role','status');
      toast.setAttribute('aria-live','polite');
      toast.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;box-sizing:border-box;width:max-content;max-width:min(560px,92vw);padding:11px 16px;border:1px solid #2dccff;border-radius:12px;background:rgba(5,12,18,.98);color:#f2f7fa;font:700 13px/1.45 system-ui,sans-serif;text-align:center;box-shadow:0 14px 50px rgba(0,0,0,.65);opacity:0;transition:opacity .18s ease;pointer-events:none';
      (document.body || document.documentElement).appendChild(toast);
    }
    toast.textContent = text;
    toast.style.opacity = '1';
    clearTimeout(toast.__hide);
    toast.__hide = setTimeout(() => { toast.style.opacity = '0'; }, 3600);
  }
  function show(options) {
    if(!active())return null;
    const key=String(options.key||options.id||('toast-'+Date.now()));
    if(activeToasts.has(key))return activeToasts.get(key).card;
    const container=buildHost();
    if(container.children.length>=4)return null;
    const card=document.createElement('section');card.className='cosmic-site-toast';card.setAttribute('role','status');card.dataset.notificationKey=key;
    const glyph=document.createElement('span');glyph.className='cosmic-site-toast-icon';glyph.setAttribute('aria-hidden','true');glyph.textContent=options.icon||icon(options.kind);
    const copy=document.createElement('div');copy.className='cosmic-site-toast-copy';
    const kicker=document.createElement('div');kicker.className='cosmic-site-toast-kicker';kicker.textContent=options.label||label(options.kind);
    const title=document.createElement('h2');title.className='cosmic-site-toast-title';title.textContent=String(options.title||'Cosmic notification').slice(0,140);
    const body=document.createElement('p');body.className='cosmic-site-toast-body';body.textContent=String(options.body||'').slice(0,640);
    copy.append(kicker,title);if(body.textContent)copy.appendChild(body);
    const actions=document.createElement('div');actions.className='cosmic-site-toast-actions';
    const open=document.createElement('a');open.className='cosmic-site-toast-open';open.href=localHref(options.href,options.fallback);open.textContent='Open';
    // The Open link only navigates. The notification remains unread; × is the only dismissal control.
    for(const action of (options.actions||[])){
      const control=document.createElement('button');control.className='cosmic-site-toast-open';control.type='button';control.textContent=String(action.label||'Continue').slice(0,48);
      control.dataset.toastAction='1';
      control.addEventListener('click',async()=>{
        control.disabled=true;
        try{
          const result=await action.onClick?.();
          if(result===false){control.disabled=false;return;}
          for(const peer of actions.querySelectorAll('button[data-toast-action]')){
            peer.disabled=true;
            if(peer!==control)peer.textContent='Unavailable';
          }
          control.textContent=String(action.successLabel||'Completed').slice(0,48);
          const resultStatus=String(result?.status||'').toLowerCase();
          body.textContent=[body.textContent,resultStatus?'Request '+resultStatus+'.':'Action completed.','Click × to dismiss this notification.'].filter(Boolean).join('\n').slice(0,640);
          options.onActionComplete?.(result,action);
        }catch(error){
          body.textContent=String(error?.message||'The action could not be completed.').slice(0,360);
          control.disabled=false;
        }
      });
      actions.appendChild(control);
    }
    actions.appendChild(open);copy.appendChild(actions);
    const close=document.createElement('button');close.className='cosmic-site-toast-close';close.type='button';close.textContent='×';close.setAttribute('aria-label','Dismiss notification');
    close.addEventListener('click',()=>{try{options.onDismiss?.();}finally{finishToast(key,card);}});
    card.append(glyph,copy,close);container.appendChild(card);
    card.dataset.requestId=String(options.requestId||'');
    activeToasts.set(key,{card,storeKey:options.claimStoreKey||'',claimId:options.claimId||'',requestId:String(options.requestId||'')});
    return card;
  }
  function handleAccountNotification(id,a) {
    if(!id||!a)return;
    const key=seenKey(a.username),store=readStore(key)||{},handled=new Set((store.handledIds||[]).map(String));
    handled.add(String(id));
    writeStore(key,{...store,handledIds:Array.from(handled).slice(-300),username:a.username});
  }
  async function decideAccountRequest(item,a,decision){
    const requestId=String(item?.details?.request_id||'');
    if(!requestId)throw new Error('This account request is missing its request ID.');
    const response=await fetch(featureApi,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'account_request_decide',request_id:requestId,notification_id:item.id,decision,username:a.username,account_token:a.account_token})});
    let result;try{result=await response.json()}catch(_){throw new Error('Cosmic Cloud returned an invalid response.')}
    if(!response.ok||result?.ok===false){
      const messages={
        'request-in-progress':'This request is already being reviewed. Refresh notifications before trying again.',
        'request-cancelled':'This request was cancelled and can no longer be reviewed.',
        'request-not-found':'This account request no longer exists.',
        'request-not-actionable':'This account request is no longer actionable. Refresh the owner queue.',
        'request-already-approved':'This account is already approved and verified.',
        'account-not-verified':'This older request no longer has its original signup credentials. Ask the applicant to submit a fresh signup request.',
        'taken':'That username is already in use. The request remains available for review.',
        'account-write-failed':'Cosmic could not save the account. The approval was rolled back and the request remains available for retry.',
        'account-verification-failed':'Cosmic could not verify the saved account. The approval was rolled back and the request remains available for retry.',
        'account-credential-mismatch':'An account with that username already exists, but the saved credentials do not match this request.'
      };
      throw new Error(messages[result?.error]||result?.message||result?.error||'The account request could not be reviewed.');
    }
    if(decision==='allow'&&result.account_verified!==true)throw new Error('Cosmic did not verify that the account and its login credentials were saved. The request remains available for retry.');
    if(decision==='block'&&result.status!=='blocked')throw new Error('Cosmic did not verify that this request was blocked.');
    return result;
  }
  // Global notices are a dedicated full-width banner, independent of the
  // small-toast queue and cross-tab claims. Dismissal is stored per notice.
  function positionToastHost() {
    if(!host)return;
    const banner=document.getElementById('cosmic-global-notice-banner');
    const top=banner?Math.ceil(banner.getBoundingClientRect().bottom+10):14;
    host.style.top=top+'px';host.style.maxHeight=`max(0px, calc(100vh - ${top+14}px))`;
  }
  let latestNoticeState=null, noticeGeneration=0;
  const localNoticeDismissals=new Map();
  function renderGlobalNotice(site=latestNoticeState) {
    latestNoticeState=site;
    const announcement=site?.announcement;
    const text=typeof announcement?.text==='string'?announcement.text.trim():'';
    const publishedAt=Number(announcement?.created_at);
    // Announcements are live-only. A later navigation must not replay them.
    const live=text && Number.isFinite(publishedAt) && publishedAt>=openedAt
      ? {key:'announcement',title:'Live Announcement',body:text,signature:JSON.stringify([publishedAt,text])}
      : null;
    const persistent=globals(site).find(item=>item.key==='global_notice');
    const dismissed=readStore(publicSeenKey)?.global||{};
    const items=blockedSurface()?[]:[live,persistent].filter(candidate=>candidate&&dismissed[candidate.key]!==candidate.signature&&localNoticeDismissals.get(candidate.key)!==candidate.signature);
    let banner=document.getElementById('cosmic-global-notice-banner');
    if(!items.length){banner?.__noticeObserver?.disconnect();banner?.remove();positionToastHost();return;}
    if(!banner){
      banner=document.createElement('section');banner.id='cosmic-global-notice-banner';
      banner.setAttribute('aria-label','Site-wide notices');
      banner.style.cssText='position:fixed;top:14px;left:14px;right:14px;max-height:calc(100vh - 28px);overflow:auto;z-index:2147483647;box-sizing:border-box;display:grid;gap:8px;pointer-events:none;';
      (document.body||document.documentElement).appendChild(banner);
      if(typeof ResizeObserver==='function'){banner.__noticeObserver=new ResizeObserver(positionToastHost);banner.__noticeObserver.observe(banner);}
    }
    const signature=JSON.stringify(items.map(item=>[item.key,item.signature]));
    if(banner.__cosmicSignature===signature)return;
    banner.__cosmicSignature=signature;
    banner.replaceChildren(...items.map(item=>{
      const row=document.createElement('article');row.dataset.noticeKind=item.key;
      row.style.cssText='display:flex;align-items:flex-start;gap:14px;padding:15px 18px;border:1px solid #41d4ff;border-radius:14px;background:#071b29;color:#f2faff;box-shadow:0 15px 45px #0009;font:600 14px/1.5 system-ui,sans-serif;pointer-events:auto;';
      const content=document.createElement('div');content.style.cssText='flex:1;min-width:0';content.setAttribute('role','status');
      const heading=document.createElement('strong');heading.className='cosmic-global-notice-heading';heading.textContent=item.title;heading.style.cssText='display:block;color:#69dcff;font-size:12px;text-transform:uppercase;letter-spacing:.08em;margin-bottom:3px';
      const message=document.createElement('div');message.className='cosmic-global-notice-text';message.textContent=item.body;message.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';content.append(heading,message);
      const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label',item.key==='announcement'?'Dismiss live announcement':'Dismiss global notice');close.style.cssText='flex:none;width:32px;height:32px;border:0;border-radius:8px;background:transparent;color:#d6f5ff;font:24px/1 system-ui;cursor:pointer';
      close.addEventListener('click',()=>{localNoticeDismissals.set(item.key,item.signature);handlePublicGlobal(item);renderGlobalNotice();});
      row.append(content,close);return row;
    }));
    positionToastHost();
  }
  function handlePublicGlobal(item) {
    const store=readStore(publicSeenKey)||{};
    writeStore(publicSeenKey,{...store,global:{...(store.global||{}),[item.key]:item.signature}});
  }
  function handlePublicUpdate(item) {
    const store=readStore(publicSeenKey)||{},updates=new Set(store.updates||[]);
    updates.add(item.id);writeStore(publicSeenKey,{...store,updates:Array.from(updates).slice(0,220)});
  }
  async function pollAccount() {
    if(accountBusy||!active())return;
    const a=account();if(!a){lastAccountIdentity='';return;}
    const identity=a.username+'\0'+a.account_token;
    if(identity===lastAccountIdentity&&Date.now()-lastAccountPoll<POLL_EVERY_MS-1000)return;
    accountBusy=true;lastAccountIdentity=identity;lastAccountPoll=Date.now();
    const key=seenKey(a.username);
    try{
      const response=await fetch(featureApi,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action:'notifications_list',username:a.username,account_token:a.account_token})});
      if(!response.ok)return;
      const result=await response.json();if(result?.ok===false)return;
      const items=Array.isArray(result.notifications)?result.notifications:[];
      let store=readStore(key);
      if(!store||store.notificationDisplayVersion!==NOTIFICATION_DISPLAY_VERSION){
        // Previous runtimes hid old unread notifications behind a first-visit
        // baseline. Re-baseline only after explicit read/X dismissal: every
        // server-unread item must now be surfaced to avoid missed requests.
        store={
          ...(store||{}),
          notificationDisplayVersion:NOTIFICATION_DISPLAY_VERSION,
          baselineIds:[],
          handledIds:Array.isArray(store?.handledIds)?store.handledIds:[],
          claims:store?.claims||{},
          username:a.username
        };
        writeStore(key,store);
      }
      const baseline=new Set((store.baselineIds||[]).map(String)),handled=new Set((store.handledIds||[]).map(String));
      const fresh=items.filter(n=>n.id&&!Number(n.read_at||0)&&!baseline.has(String(n.id))&&!handled.has(String(n.id)));
      const display=item=>{
        const id=String(item.id),claimId=id,toastKey='account:'+a.username+':'+id;
        if(activeToasts.has(toastKey)){claimShared(key,claimId);return;}
        if(!claimShared(key,claimId))return;
        const isOwner=String(a.username||'').toLowerCase()==='thedevilangel';
        const isRequest=isOwner&&item.type==='account_signup_request'&&item.details?.request_id;
        const requestId=isRequest?String(item.details.request_id):'';
        const requestStatus=isRequest?String(item.details?.request_status||'missing').toLowerCase():'';
        const actions=isRequest&&requestStatus==='pending'?[
          {label:'Allow account creation',successLabel:'Approved',onClick:()=>decideAccountRequest(item,a,'allow')},
          {label:'Block account creation',successLabel:'Blocked',onClick:()=>decideAccountRequest(item,a,'block')}
        ]:[];
        const statusText={approving:'Review is already in progress; actions are temporarily unavailable.',approved:'This account request was approved.',blocked:'This account request was blocked.',cancelled:'This account request was cancelled and cannot be reviewed.',missing:'This request no longer exists and cannot be reviewed.'};
        const requestDetails=isRequest?[
          item.details?.username?'Username: @'+String(item.details.username).replace(/^@/,''):'',
          Number(item.details?.request_created_at||item.created_at)?'Requested: '+new Date(Number(item.details?.request_created_at||item.created_at)).toLocaleString():'',
          item.details?.request_message?'Message: '+String(item.details.request_message):'',
          requestStatus!=='pending'?(statusText[requestStatus]||'This account request is no longer actionable.'):'',
          item.details?.request_status_message||''
        ].filter(Boolean).join('\n'):'';
        const body=[item.body,requestDetails].filter(Boolean).join('\n');
        const card=show({key:toastKey,claimStoreKey:key,claimId,id,account:a,kind:item.type,title:item.title,body,href:item.href,fallback:'cosmic-features.html#notifications',requestId,actions,onActionComplete:result=>completeAccountRequestToasts(requestId,result?.status),onDismiss:()=>{handleAccountNotification(id,a);markRead(id,a);}});
        if(!card)releaseShared(key,claimId);
      };
      fresh.slice(0,3).reverse().forEach(display);
      const overflow=fresh.slice(3);
      if(overflow.length){
        const overflowIds=overflow.map(item=>String(item.id)),claimId='overflow:'+overflowIds.slice(0,12).join(','),toastKey='account:'+a.username+':'+claimId;
        if(activeToasts.has(toastKey))claimShared(key,claimId);
        else if(claimShared(key,claimId)){
          const handleOverflow=()=>{const latest=readStore(key)||{},done=new Set((latest.handledIds||[]).map(String));overflowIds.forEach(id=>done.add(id));writeStore(key,{...latest,handledIds:Array.from(done).slice(-300),username:a.username});};
          const card=show({key:toastKey,claimStoreKey:key,claimId,kind:'notifications',title:overflow.length+' more unread notifications',body:'Open the Feature Center to review the remaining notifications. Click × to dismiss this summary.',href:'cosmic-features.html#notifications',onDismiss:handleOverflow});
          if(!card)releaseShared(key,claimId);
        }
      }
    }catch(_){}finally{accountBusy=false;}
  }
  function globals(site) {
    const g=site&&site.global&&typeof site.global==='object'?site.global:{};
    return [
      // Live announcements are handled separately from persistent global notices.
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
      const body=[...node.querySelectorAll('p, li')].map(part=>part.textContent.trim()).filter(Boolean).join(' · ');
      const date=(node.querySelector('.update-date')?.textContent||'').trim();
      return {id:[title,date,body].join('|').slice(0,900),title,body,date,index};
    }).filter(n=>n.title||n.body);
  }
  let queuedPublicSiteState=null;
  async function pollPublic(siteOverride=null) {
    if(publicBusy||!active()){
      if(publicBusy&&siteOverride?.ok===true)queuedPublicSiteState=siteOverride;
      return;
    }
    publicBusy=true;lastPublicPoll=Date.now();
    const generation=noticeGeneration;
    try{
      // Global notices are independent of the optional Update News HTML feed.
      const site=siteOverride?.ok===true?siteOverride:await fetchSharedCosmicSiteState(siteApi);
      if(!site||site.ok!==true)throw new Error('site-state-unavailable');
      if(!active())return;

      const currentGlobals=globals(site);
      if(!queuedPublicSiteState&&generation===noticeGeneration)renderGlobalNotice(site);
      let previous=readStore(publicSeenKey);
      const hadUpdateBaseline=Array.isArray(previous?.updates);
      const previousGlobal=previous?.global&&typeof previous.global==='object'?previous.global:{};
      previous={
        ...(previous&&typeof previous==='object'?previous:{}),
        global:previousGlobal,
        updates:hadUpdateBaseline?previous.updates:[],
        claims:previous?.claims||{}
      };

      // Deliver persistent notices before attempting the separate news request.
      currentGlobals.forEach(item=>{
        if(item.key==='global_notice')return;
        if(previous.global[item.key]===item.signature)return;
        const claimId='global:'+item.key+':'+item.signature,toastKey='public:'+claimId;
        if(activeToasts.has(toastKey)){claimShared(publicSeenKey,claimId);return;}
        if(!claimShared(publicSeenKey,claimId))return;
        const card=show({
          key:toastKey,claimStoreKey:publicSeenKey,claimId,kind:'global_notice',
          title:item.title,body:item.body,href:'cosmic-features.html#notifications',
          onDismiss:()=>handlePublicGlobal(item)
        });
        if(!card)releaseShared(publicSeenKey,claimId);
      });

      // Update News is best-effort; its failure cannot hide global notices.
      try{
        const news=await updates();
        const currentUpdates=news.map(n=>n.id);
        if(!hadUpdateBaseline){
          // Baseline historical Update News for new visitors, but show current notices.
          previous.updates=currentUpdates.slice(0,220);
          writeStore(publicSeenKey,{...(readStore(publicSeenKey)||previous),updates:previous.updates});
        }else{
          const oldUpdates=new Set(previous.updates||[]);
          const fresh=news.filter(item=>!oldUpdates.has(item.id));
          fresh.slice(0,3).reverse().forEach(item=>{
            const claimId='update:'+item.id,toastKey='public:'+claimId;
            if(activeToasts.has(toastKey)){claimShared(publicSeenKey,claimId);return;}
            if(!claimShared(publicSeenKey,claimId))return;
            const card=show({
              key:toastKey,claimStoreKey:publicSeenKey,claimId,kind:'update_news',
              title:item.title,body:[item.date,item.body].filter(Boolean).join(' · '),
              href:'pages/lessons/updates.html',onDismiss:()=>handlePublicUpdate(item)
            });
            if(!card)releaseShared(publicSeenKey,claimId);
          });
          const overflow=fresh.slice(3);
          if(overflow.length){
            const ids=overflow.map(item=>item.id),claimId='updates-overflow:'+ids.slice(0,12).join(','),toastKey='public:'+claimId;
            if(activeToasts.has(toastKey))claimShared(publicSeenKey,claimId);
            else if(claimShared(publicSeenKey,claimId)){
              const handleOverflow=()=>{
                const latest=readStore(publicSeenKey)||{},remembered=new Set(latest.updates||[]);
                ids.forEach(id=>remembered.add(id));
                writeStore(publicSeenKey,{...latest,updates:Array.from(remembered).slice(0,220)});
              };
              const card=show({
                key:toastKey,claimStoreKey:publicSeenKey,claimId,kind:'update_news',
                title:overflow.length+' more Cosmic updates',body:'Open Updates to review the rest.',
                href:'pages/lessons/updates.html',onDismiss:handleOverflow
              });
              if(!card)releaseShared(publicSeenKey,claimId);
            }
          }
        }
      }catch(_){
        // Leave the Update News baseline untouched until that feed is available.
        // Do not overwrite newer dismissals or claims while news is loading.
      }
    }catch(_){}finally{
      publicBusy=false;
      const queued=queuedPublicSiteState;
      queuedPublicSiteState=null;
      if(queued?.ok===true&&active())void pollPublic(queued);
    }
  }
  async function pollAll() {
    if(!active())return;
    // A slow account request must not delay public notices.
    await Promise.allSettled([pollAccount(),Date.now()-lastPublicPoll>=PUBLIC_POLL_EVERY_MS?pollPublic():Promise.resolve()]);
  }
  function start() {
    if(!document.body){document.addEventListener('DOMContentLoaded',start,{once:true});return;}
    buildHost();
    function syncSurface(){
      const blocked=blockedSurface();
      if(host)host.style.display=blocked?'none':'';
      if(blocked)document.getElementById('cosmic-dev-toast-relay')?.remove();
      renderGlobalNotice();
      if(active())pollAll().catch(()=>{});
    }
    const gateObserver=new MutationObserver(syncSurface);
    const watchGate=gate=>gateObserver.observe(gate,{attributes:true,attributeFilter:['hidden','style','class']});
    for(const id of gateIds){
      const gate=document.getElementById(id);
      if(gate)watchGate(gate);
    }
    // The worksheet, account dialog and ban panel can replace the UI after
    // boot. Watch their mounts/removals, not mutations throughout the app.
    new MutationObserver(records=>{
      let changed=false;
      for(const record of records){
        for(const node of record.addedNodes){
          if(gateIds.includes(node.id)){watchGate(node);changed=true;}
          if(coverIds.includes(node.id))changed=true;
        }
        for(const node of record.removedNodes){
          if(gateIds.includes(node.id)||coverIds.includes(node.id))changed=true;
        }
      }
      if(changed)syncSurface();
    }).observe(document.body,{childList:true});
    if(typeof BroadcastChannel==='function'){
      try{
        const channel=new BroadcastChannel('cosmic-public-notices-v1');
        channel.addEventListener('message',event=>{
          const {announcement,notice}=event.data||{};
          if(blockedSurface()||!Object.hasOwn(event.data||{},'announcement')||!Object.hasOwn(event.data||{},'notice'))return;
          noticeGeneration++;
          queuedPublicSiteState=null;
          renderGlobalNotice({ok:true,announcement,global:{global_notice:notice}});
          const cache=window.__COSMIC_SITE_STATE_REQUEST_CACHE__;
          if(cache)cache.updatedAt=0;
        });
      }catch(_){}
    }
    if(blockedSurface()&&host)host.style.display='none';
    setTimeout(()=>pollAll().catch(()=>{}),900);
    setInterval(()=>pollAll().catch(()=>{}),POLL_EVERY_MS);
    window.addEventListener('cosmic-site-state-updated',event=>{
      if(!active())return;
      const snapshot=event?.detail;
      if(!snapshot||snapshot.ok!==true||!snapshot.global||typeof snapshot.global!=='object')return;
      noticeGeneration++;
      window.__COSMIC_SITE_STATE_REQUEST_CACHE__={data:snapshot,updatedAt:Date.now(),inFlight:null};
      lastPublicPoll=0;
      renderGlobalNotice(snapshot);
      pollPublic(snapshot).catch(()=>{});
    });
    // Accept immediate updates from same-origin Cosmic pages running in frames.
    window.addEventListener('message',event=>{
      if(!active()||event.source===window||event.origin!==location.origin)return;
      const message=event.data;
      if(message?.type==='cosmic-dev-toast'){
        showRelayedDevToast(message.message);
        return;
      }
      if(message?.type!=='cosmic-site-state-updated')return;
      const snapshot=message.detail;
      if(!snapshot||snapshot.ok!==true||!snapshot.global||typeof snapshot.global!=='object')return;
      noticeGeneration++;
      window.__COSMIC_SITE_STATE_REQUEST_CACHE__={data:snapshot,updatedAt:Date.now(),inFlight:null};
      lastPublicPoll=0;
      renderGlobalNotice(snapshot);
      pollPublic(snapshot).catch(()=>{});
    });

    window.addEventListener('resize',positionToastHost);
    window.addEventListener('focus',()=>pollAll().catch(()=>{}));
    window.addEventListener('cosmic-account-changed',()=>setTimeout(()=>pollAll().catch(()=>{}),100));
    window.addEventListener('cosmic-account-authenticated',()=>setTimeout(()=>pollAll().catch(()=>{}),100));
    document.addEventListener('visibilitychange',()=>{
      if(active())pollAll().catch(()=>{});
    });
    window.addEventListener('pagehide',clearTransientToasts);
    window.addEventListener('storage',event=>{if(event.key===publicSeenKey&&latestNoticeState?.ok)renderGlobalNotice();if(event.key===accountKey&&active())pollAll().catch(()=>{});});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
  // Expose the real toast function so early dev-tool calls can flush into it.
  window.showRealToast = showRelayedDevToast;
  // Flush any early developer/global notices that were shown before this script loaded.
  if (typeof window.flushEarlyDevToasts === 'function') window.flushEarlyDevToasts();
  window.showGlobalToast = showRelayedDevToast;
})();