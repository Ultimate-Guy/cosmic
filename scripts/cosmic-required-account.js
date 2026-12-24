(() => {
  'use strict';
  if (window.__COSMIC_REQUIRED_ACCOUNT_GATE__) return;
  // This public launcher hands off to Cosmic Apps, which owns sign-in.
  if (document.querySelector('#appframe[data-cosmic-dogehub]')) return;
  window.__COSMIC_REQUIRED_ACCOUNT_GATE__ = true;
  function ensureCosmicNotificationToastRuntime() {
    if (document.querySelector('script[data-cosmic-notification-toasts-loader]')) return;
    const script = document.createElement('script');
    const base = location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
    script.src = base + 'scripts/cosmic-notification-toasts.js?v=cosmic-notification-toasts-v15-public-surfaces';
    script.async = true;
    script.setAttribute('data-cosmic-notification-toasts-loader', '');
    (document.head || document.documentElement).appendChild(script);
  }
  ensureCosmicNotificationToastRuntime();

  const ACCOUNT_KEY = 'cosmicCloudAccountV1';
  const LOCAL_ACCOUNTS_KEY = 'cosmicAccountsV1';
  const CURRENT_USER_KEY = 'cosmicCurrentUserV1';
  const LEGACY_GUEST_KEY = 'cosmicGuestModeV1';
  const PENDING_DESTINATION_KEY = 'cosmicPendingProtectedDestinationV1';
  function canonicalEntryUrl() {
    const base=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
    return new URL(base+'pages/lessons/lessons.html',location.origin).href;
  }
  function sendToEntry(returnTo) {
    try {
      const destination=new URL(returnTo||location.href,location.href);
      const trimTrailingSlashes=value=>{let path=String(value||'');while(path.endsWith('/'))path=path.slice(0,-1);return path;};
      const destinationPath=trimTrailingSlashes(destination.pathname);
      const entryPath=trimTrailingSlashes(new URL(canonicalEntryUrl()).pathname);
      const bareEntryPath=entryPath.endsWith('.html')?entryPath.slice(0,-5):entryPath;
      if(destination.origin===location.origin &&
         destinationPath!==entryPath &&
         destinationPath!==bareEntryPath) {
        sessionStorage.setItem(PENDING_DESTINATION_KEY,destination.href);
      }
    } catch (_) {}
    const target=canonicalEntryUrl();
    if(location.href!==target) location.replace(target);
  }

  const API = 'https://cosmicv2.v75ultimate.workers.dev';
  const DEVICE_KEY='cosmicDeviceIdV1';
  const DEVICE_COOKIE_KEY='cosmic_client_device_id';
  function readCookieDeviceId(){
    try{
      const hit=String(document.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(DEVICE_COOKIE_KEY+'='));
      const val=hit?hit.slice(DEVICE_COOKIE_KEY.length+1).trim().toLowerCase():'';
      return /^[a-f0-9]{32}$/.test(val)?val:'';
    }catch(_){return '';}
  }
  function writeCookieDeviceId(id){
    try{
      if(!/^[a-f0-9]{32}$/.test(id))return;
      const secure=location.protocol==='https:'?'; Secure':'';
      document.cookie=DEVICE_COOKIE_KEY+'='+id+'; Path=/; Max-Age=63072000; SameSite=Lax'+secure;
    }catch(_){}
  }
  function getCosmicDeviceId(){
    try{
      let id=String(localStorage.getItem(DEVICE_KEY)||'').trim().toLowerCase();
      if(!/^[a-f0-9]{32}$/.test(id))id=readCookieDeviceId();
      if(!/^[a-f0-9]{32}$/.test(id)){
        id=Array.from(crypto.getRandomValues(new Uint8Array(16))).map(n=>n.toString(16).padStart(2,'0')).join('');
      }
      localStorage.setItem(DEVICE_KEY,id);
      writeCookieDeviceId(id);
      return id;
    }catch(_){return '';}
  }
  const COSMIC_DEVICE_ID=getCosmicDeviceId();
  window.__COSMIC_DEVICE_ID__=COSMIC_DEVICE_ID;
  function cosmicDeviceHeaders(extra){
    const headers=new Headers(extra||{});
    if(COSMIC_DEVICE_ID)headers.set('X-Cosmic-Device',COSMIC_DEVICE_ID);
    return headers;
  }
  const isEntryPage = /\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(location.pathname);
  const isCommandCenterPage = /^\/(?:cosmic\/)?(?:index\.html|offline-packs(?:\.html)?)?$/i.test(location.pathname);
  const isLocalOfflineShell = () => isCommandCenterPage && (document.documentElement?.dataset?.cosmicCachedOffline === '1' || (typeof navigator !== 'undefined' && navigator.onLine === false));
  const hasEntry = () => {
    try { return sessionStorage.getItem('cosmicGamesUnlocked') === '1'; } catch (_) { return false; }
  };
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (_) { return fallback; }
  };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} };
  const safe = value => String(value || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let mounted = false;
  let authGeneration = 0;
  let entryReady = false;
  let siteBanPromise = null;
  let privateIdentityPromptOpen = false;
  let privateIdentityCheckPending = false;

  function showPermanentSiteBan(data) {
    if(document.getElementById('cosmic-permanent-site-ban'))return;
    window.__COSMIC_SITE_BANNED__=true;
    const panel=document.createElement('section');
    panel.id='cosmic-permanent-site-ban';
    panel.setAttribute('role','alertdialog');
    panel.setAttribute('aria-modal','true');
    panel.style.cssText='position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;overflow:auto;padding:20px;background:#070912;color:#f5f6ff;font-family:system-ui,sans-serif';
    const card=document.createElement('div');
    card.style.cssText='box-sizing:border-box;width:min(560px,100%);padding:28px;border:1px solid #773b57;border-radius:18px;background:#151523;box-shadow:0 24px 90px #000b';
    const warning=document.createElement('div');warning.textContent='⚠️';warning.setAttribute('role','img');warning.setAttribute('aria-label','Warning');warning.style.cssText='font-size:64px;line-height:1;margin:0 0 18px;color:#ff839b';
    const eyebrow=document.createElement('p');eyebrow.textContent='COSMIC ACCESS RESTRICTED';eyebrow.style.cssText='color:#ff839b;font-weight:800;font-size:12px;letter-spacing:.12em';
    const title=document.createElement('h1');title.textContent='Access to Cosmic has been blocked';title.style.cssText='font-size:clamp(24px,4vw,34px);line-height:1.15';
    const reason=document.createElement('p');reason.textContent='Reason: '+(data?.reason||'No reason was supplied.');reason.style.cssText='line-height:1.65;overflow-wrap:anywhere';
    const explanation=document.createElement('p');explanation.textContent='This account, known browser profile, or exclusive network identifier has been permanently blocked. No other Cosmic pages, account actions, or site features are available.';
    explanation.style.cssText='line-height:1.65;color:#c3c5d7;font-size:14px';
    card.append(warning,eyebrow,title,reason,explanation);
    const appealSection=document.createElement('section');
    appealSection.style.cssText='margin-top:22px;padding-top:18px;border-top:1px solid #453344';
    const appealTitle=document.createElement('h2');appealTitle.textContent='Request a review';appealTitle.style.cssText='font-size:19px;margin:0 0 8px;color:#ffd9e2';
    const appealCopy=document.createElement('p');appealCopy.textContent='You can submit one appeal for this permanent restriction. An appeal is reviewed by the Cosmic owner and does not restore access automatically.';appealCopy.style.cssText='font-size:13px;line-height:1.6;color:#c3c5d7';
    const appealStatus=document.createElement('p');appealStatus.setAttribute('role','status');appealStatus.setAttribute('aria-live','polite');appealStatus.style.cssText='min-height:22px;font-size:13px;line-height:1.5;color:#d9e7f0';
    const appealInput=document.createElement('textarea');appealInput.maxLength=1800;appealInput.rows=5;appealInput.placeholder='Explain why you believe the restriction should be reviewed (at least 30 characters).';appealInput.style.cssText='box-sizing:border-box;width:100%;min-height:120px;margin:8px 0;padding:11px;border:1px solid #76505f;border-radius:10px;background:#0d111d;color:#f5f6ff;font:14px/1.5 system-ui,sans-serif;resize:vertical';
    const appealActions=document.createElement('div');appealActions.style.cssText='display:flex;gap:9px;flex-wrap:wrap;margin-top:8px';
    const appealSubmit=document.createElement('button');appealSubmit.type='button';appealSubmit.textContent='Submit appeal';appealSubmit.style.cssText='border:0;border-radius:9px;padding:10px 14px;background:#ff9aaf;color:#24111a;font-weight:800;cursor:pointer';
    const appealRefresh=document.createElement('button');appealRefresh.type='button';appealRefresh.textContent='Check appeal status';appealRefresh.style.cssText='border:1px solid #76505f;border-radius:9px;padding:10px 14px;background:#251b29;color:#f5d9e2;font-weight:700;cursor:pointer';
    const appealAccount=read(ACCOUNT_KEY,{});
    const appealToken=String(appealAccount?.account_token||appealAccount?.accountToken||'');
    const appealUsername=String(appealAccount?.username||'');
    if(!appealUsername||!appealToken){
      appealStatus.textContent='To appeal, open Cosmic with the same browser profile that holds your signed-in Cosmic Cloud account. The account session is required to verify ownership.';
      appealInput.disabled=true;appealSubmit.disabled=true;appealRefresh.disabled=true;
    }else{
      const appealRequest=payload=>request('/site-ban-appeals',{...payload,username:appealUsername,account_token:appealToken});
      const showAppealState=appeal=>{
        if(!appeal){appealStatus.textContent='No appeal has been submitted for this restriction. Write your explanation and choose Submit appeal.';appealSubmit.disabled=false;return;}
        appealStatus.textContent='Appeal status: '+String(appeal.status||'unknown')+'. Submitted '+(appeal.created_at?new Date(Number(appeal.created_at)).toLocaleString():'')+(appeal.review_note?' · Review note: '+appeal.review_note:'');
        appealSubmit.disabled=true;
        appealInput.disabled=true;
      };
      const refreshAppeal=async()=>{
        appealRefresh.disabled=true;
        try{
          const result=await appealRequest({action:'status'});
          showAppealState(result.appeal||null);
        }catch(error){appealStatus.textContent='Could not check appeal status: '+String(error?.message||'Cosmic account service unavailable.');}
        finally{appealRefresh.disabled=false;}
      };
      appealRefresh.addEventListener('click',refreshAppeal);
      appealSubmit.addEventListener('click',async()=>{
        const explanationText=appealInput.value.trim();
        if(explanationText.length<30){appealStatus.textContent='Please provide at least 30 characters so the owner can understand your request.';appealInput.focus();return;}
        appealSubmit.disabled=true;appealStatus.textContent='Submitting your appeal…';
        try{
          const result=await appealRequest({action:'submit',reason:explanationText});
          showAppealState(result.appeal||{status:'pending',created_at:Date.now()});
          appealStatus.textContent='Your appeal was submitted. Access remains restricted while it is reviewed.';
        }catch(error){
          appealStatus.textContent='Appeal was not submitted: '+String(error?.message||'Cosmic account service unavailable.');
          appealSubmit.disabled=false;
        }
      });
      refreshAppeal();
    }
    appealActions.append(appealSubmit,appealRefresh);
    appealSection.append(appealTitle,appealCopy,appealInput,appealActions,appealStatus);
    card.appendChild(appealSection);panel.appendChild(card);
    document.documentElement.style.overflow='hidden';
    if(document.body)document.body.replaceChildren(panel);else document.documentElement.appendChild(panel);
  }
  window.__COSMIC_SHOW_SITE_BAN__=showPermanentSiteBan;

  async function enforcePermanentSiteBan() {
    const account=read(ACCOUNT_KEY,{});
    const username=String(account?.username||'').trim();
    const query=username?'?username='+encodeURIComponent(username):'';
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),3000);
    try{
      const response=await fetch(API+'/api/site-ban-check'+query,{method:'GET',headers:cosmicDeviceHeaders(),cache:'no-store',credentials:'include',signal:controller.signal});
      if(!response.ok)return false;
      const data=await response.json();
      if(data?.banned){showPermanentSiteBan(data);return true;}
      return false;
    }catch(_){return false;}
    finally{clearTimeout(timer);}
  }

  async function request(path, body, extraHeaders={}) {
    let response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      response = await fetch(API + path, {
        method: body ? 'POST' : 'GET',
        headers: cosmicDeviceHeaders({...extraHeaders,...(body ? {'Content-Type':'application/json'} : {})}),
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        credentials:'include',
        signal: controller.signal
      });
    } catch (cause) {
      const timedOut = cause && cause.name === 'AbortError';
      const error = new Error(timedOut ? 'account-request-timeout' : 'account-service-unavailable');
      error.status = timedOut ? 408 : 0;
      throw error;
    } finally {
      clearTimeout(timer);
    }
    const type = (response.headers.get('content-type') || '').toLowerCase();
    let data = {};
    if (type.includes('application/json')) {
      try { data = await response.json(); }
      catch (_) {
        const error = new Error('invalid-api-response');
        error.status = response.status;
        throw error;
      }
    } else if (response.ok) {
      const error = new Error('invalid-api-response');
      error.status = response.status;
      throw error;
    }
    if (!response.ok || data.ok === false) {
      if(data.error==='site-banned'||data.banned===true)showPermanentSiteBan(data);
      const error = new Error(data.error || 'account-service-unavailable');
      error.status = response.status;
      throw error;
    }
    return data;
  }

  // Keep the identity bound to the username/token pair accepted by Cloud.
  // Cached Offline Packs access and verification pending are not proof of identity.
  let verifiedAccount = null;
  function verifiedUsername() {
    if (!verifiedAccount || window.__COSMIC_ACCOUNT_AUTHENTICATED__ !== true ||
        window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ === true) return '';
    const current = read(ACCOUNT_KEY, {});
    return current?.username === verifiedAccount.username && savedAccountToken(current) === verifiedAccount.token
      ? verifiedAccount.username : '';
  }
  function grantNonEntryAccess() {
    if (!isEntryPage && hasEntry()) {
      try { sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'); } catch (_) {}
    }
  }
  function activateVerifiedAccount(account) {
    verifiedAccount = {username: account.username, token: savedAccountToken(account)};
    window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ = false;
    setActive(account);
  }

  const accountVerificationCache=new Map();
  const ACCOUNT_VERIFICATION_CACHE_MS=15000;
  function savedAccountToken(account) {
    return String(account?.account_token||account?.accountToken||'').trim();
  }
  function isTransientAccountVerificationFailure(error) {
    const status=Number(error?.status)||0;
    return status===0||status===408||status===429||status>=500||
      ['account-service-unavailable','account-request-timeout','moderation-check-unavailable','cosmic-cloud-unavailable'].includes(String(error?.message||''));
  }
  async function verify(account,options={}) {
    const username=String(account?.username||'').trim();
    const token=savedAccountToken(account);
    if(!username||!token)return false;
    const cacheKey=username.toLowerCase()+'\\n'+token;
    if(options.force)accountVerificationCache.delete(cacheKey);
    const cached=accountVerificationCache.get(cacheKey);
    if(cached&&cached.expiresAt>Date.now())return cached.promise;
    const entry={expiresAt:Date.now()+ACCOUNT_VERIFICATION_CACHE_MS,promise:null};
    entry.promise=(async()=>{
      try{
        await request('/api/cosmic-profile?username='+encodeURIComponent(username),undefined,{Authorization:'Bearer '+token});
        return true;
      }catch(error){
        return isTransientAccountVerificationFailure(error)?null:false;
      }
    })();
    accountVerificationCache.set(cacheKey,entry);
    const result=await entry.promise;
    if(result===false){
      if(accountVerificationCache.get(cacheKey)===entry)accountVerificationCache.delete(cacheKey);
    }else{
      entry.expiresAt=Date.now()+(result===true?ACCOUNT_VERIFICATION_CACHE_MS:5000);
    }
    return result;
  }

  async function maybePromptPrivateIdentity(account) {
    const accountToken=savedAccountToken(account);
    if(!isEntryPage||!hasEntry()||!account?.username||!accountToken||window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__||privateIdentityPromptOpen||privateIdentityCheckPending||document.getElementById('cosmic-private-identity-prompt'))return;
    privateIdentityCheckPending=true;
    try{
      const query='?username='+encodeURIComponent(account.username);
      const response=await fetch(API+'/api/private-identity'+query,{method:'GET',headers:cosmicDeviceHeaders({Authorization:'Bearer '+accountToken}),credentials:'include',cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.ok||data.preferred_name||data.prompt_dismissed)return;
      privateIdentityPromptOpen=true;
      const overlay=document.createElement('section');
      overlay.id='cosmic-private-identity-prompt';
      overlay.setAttribute('role','dialog');
      overlay.setAttribute('aria-modal','true');
      overlay.setAttribute('aria-labelledby','cosmic-private-identity-title');
      overlay.style.cssText='position:fixed;inset:0;z-index:2147483500;display:grid;place-items:center;padding:18px;background:rgba(2,7,12,.94);font-family:system-ui,sans-serif;color:#edfaff';
      overlay.innerHTML='<div style="box-sizing:border-box;width:min(480px,96vw);max-height:90vh;overflow:auto;padding:26px;border:1px solid rgba(45,204,255,.55);border-radius:20px;background:linear-gradient(145deg,#0c1b25,#050b11);box-shadow:0 28px 100px #000b"><div style="font-size:11px;letter-spacing:3px;color:#2dccff;font-weight:900">OPTIONAL · PRIVATE TO THE OWNER</div><h2 id="cosmic-private-identity-title" style="margin:12px 0 8px;font-size:25px">What name or nickname should the owner know you by?</h2><p style="color:#b7cbd5;line-height:1.55">Only the Cosmic owner can view this in the private developer Accounts area. It will not appear on your profile, in chat, or to other users. A nickname or first name is enough; please do not enter your full legal name.</p><label style="display:block;margin:16px 0 8px;color:#d7e8ee;font-size:13px">Name or nickname<input data-private-name maxlength="60" autocomplete="nickname" placeholder="A name you are comfortable sharing" style="display:block;width:100%;margin-top:7px;padding:12px;border:1px solid #234654;border-radius:10px;background:#02070b;color:#fff;font:inherit"></label><p data-private-message role="status" aria-live="polite" style="min-height:20px;color:#ffbf8d;font-size:13px"></p><div style="display:flex;gap:9px;justify-content:flex-end;flex-wrap:wrap"><button type="button" data-private-skip style="padding:10px 14px;border:1px solid #36515e;border-radius:10px;background:transparent;color:#c2d8e2;font-weight:700;cursor:pointer">Not now</button><button type="button" data-private-save style="padding:10px 15px;border:1px solid #2dccff;border-radius:10px;background:#2dccff;color:#031721;font-weight:800;cursor:pointer">Save privately</button></div></div>';
      document.body.appendChild(overlay);
      const input=overlay.querySelector('[data-private-name]'),message=overlay.querySelector('[data-private-message]');
      const save=overlay.querySelector('[data-private-save]'),skip=overlay.querySelector('[data-private-skip]');
      const finish=()=>{overlay.remove();privateIdentityPromptOpen=false;};
      save.addEventListener('click',async()=>{
        const preferredName=input.value.normalize('NFC').trim();
        if(!preferredName){message.textContent='Enter a name or nickname, or choose Not now.';return;}
        if(Array.from(preferredName).length>60||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(preferredName)){message.textContent='Use up to 60 characters without control characters.';return;}
        save.disabled=skip.disabled=true;message.textContent='Saving privately…';
        try{await request('/api/private-identity',{action:'save',username:account.username,account_token:accountToken,preferred_name:preferredName});finish();}
        catch(_){message.textContent='Could not save that right now. Please try again.';save.disabled=skip.disabled=false;}
      });
      skip.addEventListener('click',async()=>{
        save.disabled=skip.disabled=true;message.textContent='Saving your choice…';
        try{await request('/api/private-identity',{action:'dismiss',username:account.username,account_token:accountToken});finish();}
        catch(_){message.textContent='Could not save your choice. Please try again.';save.disabled=skip.disabled=false;}
      });
      input.focus();
    }catch(_){}
    finally{privateIdentityCheckPending=false;}
  }

  function setActive(account) {
    const token=savedAccountToken(account);
    if(!account?.username||!token)return;
    write(ACCOUNT_KEY, {username:account.username, account_token:token});
    try { localStorage.setItem(CURRENT_USER_KEY, account.username); } catch (_) {}
    try {
      const accounts = read(LOCAL_ACCOUNTS_KEY, {});
      const key = account.username.toLowerCase();
      const previous=Object.prototype.hasOwnProperty.call(accounts,key)?accounts[key]:{};
      Object.defineProperty(accounts,key,{value:{...previous,username:account.username,
        accountToken:token,account_token:token},
        configurable:true,enumerable:true,writable:true});
      write(LOCAL_ACCOUNTS_KEY, accounts);
    } catch (_) {}
    try { window.dispatchEvent(new Event('cosmic-account-changed')); } catch (_) {}
  }

  async function passwordHash(password, salt) {
    const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:100000,hash:'SHA-256'}, material, 256);
    return Array.from(new Uint8Array(bits)).map(n=>n.toString(16).padStart(2,'0')).join('');
  }

  function clearEntrySession() {
    verifiedAccount = null;
    window.__COSMIC_ENTRY_ACCEPTED__ = false;
    window.__COSMIC_ACCOUNT_AUTHENTICATED__ = false;
    window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ = false;
    hideAccountVerificationPending();
    try {
      sessionStorage.removeItem('cosmicGamesUnlocked');
      sessionStorage.removeItem('cosmicReturnFromGame');
      sessionStorage.removeItem(LEGACY_GUEST_KEY);
      sessionStorage.removeItem('cosmicGamesAccessGrantedV1');
    } catch (_) {}
  }

  function hideAccountVerificationPending() {
    document.getElementById('cosmic-account-verification-pending')?.remove();
  }
  function showAccountVerificationPending() {
    if(document.getElementById('cosmic-account-verification-pending'))return;
    const notice=document.createElement('aside');
    notice.id='cosmic-account-verification-pending';
    notice.setAttribute('role','status');
    notice.setAttribute('aria-live','polite');
    notice.style.cssText='position:fixed;left:16px;right:16px;bottom:16px;z-index:2147482999;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;max-width:760px;margin:0 auto;padding:14px 16px;border:1px solid rgba(45,204,255,.55);border-radius:14px;background:rgba(5,15,23,.97);box-shadow:0 14px 45px #0009;color:#eaf8ff;font:13px/1.5 system-ui,sans-serif';
    const copy=document.createElement('div');
    const heading=document.createElement('strong');
    heading.textContent='Your saved Cosmic sign-in is being kept';
    heading.style.cssText='display:block;color:#56d8ff;font-size:14px;margin-bottom:3px';
    const description=document.createElement('span');
    description.textContent='Cosmic Cloud is temporarily unavailable, so your session cannot be checked right now. You have not been signed out. Some online features may be unavailable until Cloud recovers.';
    description.style.cssText='display:block;color:#c4d7e2';
    copy.append(heading,description);
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent='Retry verification';
    retry.style.cssText='flex:0 0 auto;padding:9px 12px;border:1px solid #2dccff;border-radius:9px;background:#0b2632;color:#56d8ff;font:700 13px system-ui,sans-serif;cursor:pointer';
    retry.addEventListener('click',()=>{
      retry.disabled=true;
      retry.textContent='Checking…';
      void start({forceVerify:true}).finally(()=>{
        if(notice.isConnected&&window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__){
          retry.disabled=false;
          retry.textContent='Retry verification';
        }
      });
    });
    notice.append(copy,retry);
    document.body.appendChild(notice);
  }
  function dismissOverlay(overlay) {
    const target = overlay || document.getElementById('cosmic-required-account');
    if (target) target.remove();
    mounted = !!document.getElementById('cosmic-required-account');
  }

  async function ensureCloudProfile() {
    if(window.CosmicCloudProfile?.sync)return window.CosmicCloudProfile;
    const base=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=base+'scripts/cosmic-cloud-profile.js?build=profile-sync-v7';
      script.async=true;
      script.onload=resolve;
      script.onerror=()=>reject(new Error('save-sync-unavailable'));
      (document.head||document.documentElement).appendChild(script);
    });
    if(!window.CosmicCloudProfile?.sync)throw new Error('save-sync-unavailable');
    return window.CosmicCloudProfile;
  }

  // Most Cosmic tools already load Cloud Profile themselves. For protected
  // first-party pages that do not, start the same synchronizer once their
  // account has been verified, without adding another login flow.
  window.addEventListener('cosmic-account-authenticated',()=>{
    const enable=()=>{
      if(window.__COSMIC_ACCOUNT_AUTHENTICATED__!==true||window.__COSMIC_ENTRY_CLOAK_HANDLED__||window.CosmicCloudProfile)return;
      void ensureCloudProfile().catch(()=>{});
    };
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',enable,{once:true});
    else enable();
  });

  async function logout() {
    const account=read(ACCOUNT_KEY,{});
    const token=String(account?.account_token||account?.accountToken||'');
    if(account?.username&&token){
      const cloud=await ensureCloudProfile();
      const result=await cloud.sync();
      if(result?.direction==='conflict'){
        try{window.dispatchEvent(new CustomEvent('cosmic-account-logout-sync-conflict',{detail:{updatedAt:Number(result.updatedAt)||0}}));}catch(_){}
      }
    }
    try {
      localStorage.removeItem(ACCOUNT_KEY);
      localStorage.removeItem(CURRENT_USER_KEY);
    } catch (_) {}
    await fetch('/apps/cosmic-pr-xy/session-check.html',{method:'POST',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(2500)}).catch(()=>{});
    clearEntrySession();
    try { window.dispatchEvent(new Event('cosmic-account-logged-out')); } catch (_) {}
    try { window.dispatchEvent(new Event('cosmic-account-changed')); } catch (_) {}
    return true;
  }

  // Use the existing saved account session only for the same-origin API.
  // The cross-origin app receives the resulting short-lived ticket, not the token.
  async function requestPrxyTicket(nonce, signal) {
    const account=read(ACCOUNT_KEY, {});
    const token=savedAccountToken(account);
    if (!account?.username || !token) return null;
    const response=await fetch('/api/cosmic-pr-xy/session', {
      method:'POST', credentials:'same-origin', mode:'same-origin', redirect:'error', cache:'no-store', signal,
      headers: cosmicDeviceHeaders({'Content-Type':'application/json',Authorization:'Bearer '+token}),
      body: JSON.stringify({username:account.username,nonce})
    });
    if (!response.ok) return null;
    const reply=await response.json();
    const current=read(ACCOUNT_KEY, {});
    return current?.username===account.username && savedAccountToken(current)===token ? reply : null;
  }

  window.CosmicAccount = Object.freeze({
    logout,
    requestPrxyTicket,
    verifiedUsername,
    isSignedIn: () => {
      const account = read(ACCOUNT_KEY, {});
      return !!(account.username && (account.account_token || account.accountToken));
    }
  });

  function mount() {
    if (!document.body) return;
    document.getElementById('cc-boot-status')?.remove();
    const gateStatus = document.getElementById('cosmic-gate-status');
    if (gateStatus) gateStatus.style.display = 'none';
    if (document.getElementById('cosmic-required-account')) {
      mounted = true;
      return;
    }
    mounted = true;
    // The wrapper marks this frame only after matching the pinned app URL.
    const loginOnly = !!document.querySelector('#appframe[data-cosmic-prxy]');
    let style = document.getElementById('cosmic-required-account-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'cosmic-required-account-style';
      style.textContent = `
      #cosmic-required-account{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:18px;background:radial-gradient(ellipse at 50% 0%,rgba(45,204,255,.18),transparent 48%),rgba(2,7,12,.98);font-family:system-ui,sans-serif;color:#edfaff}
      #cosmic-required-account *{box-sizing:border-box}
      #cosmic-required-account .cra-card{width:min(460px,96vw);max-height:92vh;overflow:auto;padding:clamp(22px,5vw,36px);border:1px solid rgba(45,204,255,.55);border-radius:24px;background:linear-gradient(145deg,#0c1b25,#050b11);box-shadow:0 28px 100px #000b}
      #cosmic-required-account .cra-mark{font-size:12px;letter-spacing:4px;color:#2dccff;font-weight:900}
      #cosmic-required-account h1{font-size:clamp(25px,5vw,34px);margin:12px 0 8px}
      #cosmic-required-account p{color:#b7cbd5;line-height:1.5}
      #cosmic-required-account label{display:block;font-size:13px;color:#b7cbd5;margin:13px 0}
      #cosmic-required-account input{display:block;width:100%;margin-top:6px;padding:12px;border:1px solid #234654;border-radius:10px;background:#02070b;color:#fff;font:inherit;outline-color:#2dccff}
      #cosmic-required-account button{padding:11px 14px;border:1px solid #2dccff;border-radius:10px;background:#0b202b;color:#2dccff;font-weight:800;cursor:pointer}
      #cosmic-required-account button.cra-primary{background:#2dccff;color:#031721;width:100%;margin-top:10px}
      #cosmic-required-account button:disabled{opacity:.55;cursor:wait}
      #cosmic-required-account .cra-switch{display:flex;gap:8px;margin:18px 0 8px}
      #cosmic-required-account .cra-switch button{flex:1}
      #cosmic-required-account .cra-switch button[aria-pressed=true]{background:#163847}
      #cosmic-required-account .cra-recovery-panel{margin:12px 0;padding:13px;border:1px solid rgba(45,204,255,.35);border-radius:13px;background:rgba(2,11,17,.72)}
      #cosmic-required-account .cra-recovery-panel p{font-size:12px;margin:0 0 10px}
      #cosmic-required-account .cra-recovery-panel button{width:100%;margin:4px 0}
      #cosmic-required-account [data-message]{min-height:24px;font-size:13px;color:#ffbf8d;overflow-wrap:anywhere}
      `;
      document.head.appendChild(style);
    }
    const overlay = document.createElement('section');
    overlay.id = 'cosmic-required-account';
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-labelledby','cra-title');
    overlay.innerHTML = `<div class="cra-card">
      <div class="cra-mark">COSMIC ACCOUNT</div>
      <h1 id="cra-title">${loginOnly?'Login with your Cosmic account':'One account. Your Cosmic.'}</h1>
      <p>${loginOnly?'Log in to open Cosmic Pr-xy. Account creation and recovery are handled in Cosmic.':'Create an account or log in to continue to the rest of Cosmic. Your account is checked by Cosmic Cloud.'}</p>
      <div class="cra-switch"><button type="button" data-mode="create" aria-pressed="false">Create account</button><button type="button" data-mode="login" aria-pressed="true">Log in</button></div>
      <form novalidate>
        <label>Username<input name="username" autocomplete="username" required placeholder="Choose any username"></label>
        <label data-private-name-label>Optional private name or nickname
          <input name="private_name" type="text" maxlength="60" autocomplete="nickname" placeholder="A name you are comfortable sharing">
          <small style="display:block;margin-top:6px;color:#91aeba;line-height:1.45">Only the Cosmic owner can view this in private developer Accounts. It is not shown on your profile or to other users. A nickname or first name is enough; please do not enter your full legal name.</small>
        </label>
        <label data-request-message-label hidden>Optional message to the Cosmic owner
          <textarea name="request_message" rows="3" maxlength="280" placeholder="Add a short note with your account request (280 characters max)." style="display:block;width:100%;box-sizing:border-box;margin-top:7px;padding:11px;border:1px solid #234654;border-radius:10px;background:#02070b;color:#fff;font:inherit;resize:vertical"></textarea>
        </label>
        <label data-password-label>Password<input name="password" type="password" autocomplete="new-password" required placeholder="Choose a password"></label>
        <label data-confirm-label>Confirm password<input name="confirm" type="password" autocomplete="new-password" required placeholder="Enter it again"></label>
        <label data-backup-label hidden>Backup code<input name="backup_code" type="text" autocomplete="one-time-code" placeholder="Single-use backup code"></label>
        <button type="button" data-backup-toggle hidden>Use a backup code instead</button>
        <button type="button" data-recovery-toggle hidden>Forgot password? Recover with admin password</button>
        <div data-recovery-panel hidden class="cra-recovery-panel">
          <p class="settings-help">Ask the Cosmic owner to enter the admin password and choose a new password for this account. A successful reset signs out all existing sessions and invalidates its backup codes.</p>
          <label>Owner/admin password<input name="recovery_admin_password" type="password" autocomplete="current-password" placeholder="Cosmic admin password"></label>
          <label>New account password<input name="recovery_new_password" type="password" autocomplete="new-password" minlength="8" maxlength="256" placeholder="At least 8 characters"></label>
          <label>Confirm new password<input name="recovery_confirm_password" type="password" autocomplete="new-password" minlength="8" maxlength="256" placeholder="Enter the new password again"></label>
          <button type="button" data-recovery-cancel>Back to login</button>
        </div>
        <p data-message role="status" aria-live="polite"></p>
        <button class="cra-primary" type="submit">Create account and continue</button>
      </form>
    </div>`;
    document.body.appendChild(overlay);
    const form = overlay.querySelector('form');
    const modeButtons = [...overlay.querySelectorAll('[data-mode]')];
    const password = form.elements.password;
    const privateNameInput=form.elements.private_name;
    const privateNameLabel=overlay.querySelector('[data-private-name-label]');
    const requestMessageInput=form.elements.request_message;
    const requestMessageLabel=overlay.querySelector('[data-request-message-label]');
    const confirm = form.elements.confirm;
    const backupCodeInput = form.elements.backup_code;
    const backupToggle = overlay.querySelector('[data-backup-toggle]');
    const recoveryToggle = overlay.querySelector('[data-recovery-toggle]');
    const recoveryPanel = overlay.querySelector('[data-recovery-panel]');
    const recoveryAdminPassword = form.elements.recovery_admin_password;
    const recoveryNewPassword = form.elements.recovery_new_password;
    const recoveryConfirmPassword = form.elements.recovery_confirm_password;
    const recoveryCancel = overlay.querySelector('[data-recovery-cancel]');
    let useBackupCode = false;
    let recoveryMode = false;
    const submit = form.querySelector('[type=submit]');
    const message = overlay.querySelector('[data-message]');
    const PENDING_SIGNUP_KEY='cosmicAccountSignupPendingV1';
    const PENDING_DEVICE_LOGIN_KEY='cosmicDeviceLoginPendingV1';
    let pendingRequest=null,pendingPollTimer=0,pendingPollBusy=false;
    const savePendingRequest=value=>{
      pendingRequest=value;
      try{if(value)sessionStorage.setItem(PENDING_SIGNUP_KEY,JSON.stringify(value));else sessionStorage.removeItem(PENDING_SIGNUP_KEY);}catch(_){}
      if(!value&&pendingPollTimer){clearInterval(pendingPollTimer);pendingPollTimer=0;}
      submit.disabled=(mode==='create'&&!!pendingRequest)||!!pendingDeviceLogin;
      if(mode==='create')submit.textContent=pendingRequest?'Request pending':'Send request for approval';
    };
    let pendingDeviceLogin=null,pendingDevicePollTimer=0,pendingDevicePollBusy=false;
    try{
      const savedPendingDevice=JSON.parse(sessionStorage.getItem(PENDING_DEVICE_LOGIN_KEY)||'null');
      if(savedPendingDevice?.request_id&&savedPendingDevice?.request_token&&savedPendingDevice?.username&&(!savedPendingDevice.expires_at||Number(savedPendingDevice.expires_at)>Date.now())){
        pendingDeviceLogin={
          request_id:String(savedPendingDevice.request_id),
          request_token:String(savedPendingDevice.request_token),
          username:String(savedPendingDevice.username),
          expires_at:Number(savedPendingDevice.expires_at)||0,
          needsPasswordPrompt:true
        };
      }else{
        sessionStorage.removeItem(PENDING_DEVICE_LOGIN_KEY);
      }
    }catch(_){}
    const persistPendingDeviceLogin=(value)=>{
      pendingDeviceLogin=value;
      try{
        if(value&&value.request_id&&value.request_token){
          sessionStorage.setItem(PENDING_DEVICE_LOGIN_KEY,JSON.stringify({
            request_id:value.request_id,
            request_token:value.request_token,
            username:value.username,
            expires_at:value.expires_at||0
          }));
        }else{
          sessionStorage.removeItem(PENDING_DEVICE_LOGIN_KEY);
        }
      }catch(_){}
    };
    const clearPendingDeviceLogin=()=>{
      persistPendingDeviceLogin(null);
      if(pendingDevicePollTimer){clearInterval(pendingDevicePollTimer);pendingDevicePollTimer=0;}
    };
    const finishAuthenticatedLogin=async(account)=>{
      if(!account?.account_token||!(await verify(account)))throw new Error('account-verification-failed');
      activateVerifiedAccount(account);
      grantNonEntryAccess();
      dismissOverlay(overlay);
      window.__COSMIC_ACCOUNT_AUTHENTICATED__=true;
      try{window.dispatchEvent(new Event('cosmic-account-authenticated'));}catch(_){}
      if(mode==='login'&&isEntryPage&&hasEntry())void maybePromptPrivateIdentity(account);
    };
    const pollPendingDeviceLogin=async()=>{
      if(!pendingDeviceLogin||pendingDevicePollBusy)return;
      pendingDevicePollBusy=true;
      const pending=pendingDeviceLogin;
      try{
        const result=await request('/api/cosmic-features',{
          action:'device_login_request_status',
          request_id:pending.request_id,
          request_token:pending.request_token
        });
        if(result.status==='approved'){
          if(pending.needsPasswordPrompt||(!pending.password&&!pending.backupCode)){
            const approvedUsername=result.username||pending.username;
            clearPendingDeviceLogin();
            if(!form.elements.username.value.trim())form.elements.username.value=approvedUsername;
            submit.disabled=false;
            submit.textContent='Log in and continue';
            message.textContent='Your browser was approved! Enter your password and press Log in to sign in.';
            return;
          }
          message.textContent='Your new-device request was approved. Completing your login…';
          const loginData=await request('/api/accounts/login',pending.useBackupCode
            ?{username:pending.username,backup_code:pending.backupCode}
            :{username:pending.username,password:pending.password});
          if(loginData.pending)throw new Error('device-login-still-pending');
          await finishAuthenticatedLogin({username:loginData.username||pending.username,account_token:loginData.account_token});
          clearPendingDeviceLogin();
          return;
        }
        if(['blocked','expired','superseded'].includes(result.status)){
          clearPendingDeviceLogin();
          password.value='';
          backupCodeInput.value='';
          submit.disabled=false;
          submit.textContent='Log in and continue';
          message.textContent=result.status==='blocked'
            ?'The Cosmic owner did not approve this device. You can ask them to review a new login request.'
            :result.status==='expired'
              ?'This device login request expired. Enter your account password and try again.'
              :'A newer login request replaced this one. Sign in again to create a fresh request.';
        }else{
          message.textContent='Your new-device login request is waiting for the Cosmic owner. Cosmic will check for the decision automatically.';
        }
      }catch(error){
        if(['invalid-request','device-login-request-failed'].includes(String(error?.message||''))){
          clearPendingDeviceLogin();
          submit.disabled=false;
          submit.textContent='Log in and continue';
          message.textContent='Cosmic could not find this login request. Enter your credentials and try again.';
        }else{
          // Keep the request and retry after transient network/API failures.
          message.textContent='Your approval request is saved. Cosmic is temporarily unable to check its status; it will retry automatically.';
        }
      }finally{
        pendingDevicePollBusy=false;
        if(pendingDeviceLogin){
          submit.disabled=true;
          submit.textContent='Waiting for approval…';
        }
      }
    };
    const pollPendingRequest=async()=>{
      if(!pendingRequest||pendingPollBusy)return;
      pendingPollBusy=true;
      try{
        const result=await request('/api/cosmic-features',{action:'account_request_status',request_id:pendingRequest.request_id,request_token:pendingRequest.request_token});
        if(result.status==='approved'){
          const approvedUsername=result.username||pendingRequest.username;
          savePendingRequest(null);form.elements.username.value=approvedUsername;password.value='';confirm.value='';
          modeButtons.find(button=>button.dataset.mode==='login')?.click();
          message.textContent='Your account request was approved. Enter your password and log in.';
        }else if(result.status==='blocked'){
          savePendingRequest(null);password.value='';confirm.value='';
          message.textContent='The owner did not approve this account request. You may send a new request if needed.';
        }else if(result.status==='approving')message.textContent='The owner is processing your account request…';
      }catch(error){if(error?.message==='invalid-request'){savePendingRequest(null);message.textContent='This account request could not be found. You can submit a new request.';}}
      finally{pendingPollBusy=false;if(pendingRequest&&mode==='create'){submit.disabled=true;submit.textContent='Request pending';}}
    };
    const firstAccountSetup = !loginOnly && window.__COSMIC_FIRST_ACCOUNT_SETUP__ === true && !Object.keys(read(LOCAL_ACCOUNTS_KEY, {})).length && !savedAccountToken(read(ACCOUNT_KEY, null));
    window.__COSMIC_FIRST_ACCOUNT_SETUP__ = false;
    let mode = firstAccountSetup ? 'create' : 'login';
    modeButtons.forEach(button => button.addEventListener('click', () => {
      if (loginOnly && button.dataset.mode !== 'login') return;
      mode = button.dataset.mode;
      recoveryMode = false;
      recoveryPanel.hidden = true;
      recoveryAdminPassword.required = false;
      recoveryNewPassword.required = false;
      recoveryConfirmPassword.required = false;
      recoveryAdminPassword.value = recoveryNewPassword.value = recoveryConfirmPassword.value = '';
      modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
      overlay.querySelector('[data-confirm-label]').hidden = mode !== 'create';
      privateNameLabel.hidden = mode !== 'create';
      requestMessageLabel.hidden = mode !== 'create';
      confirm.required = mode === 'create';
      useBackupCode = false;
      overlay.querySelector('[data-password-label]').hidden = false;
      overlay.querySelector('[data-confirm-label]').hidden = mode !== 'create';
      backupCodeInput.closest('[data-backup-label]').hidden = true;
      backupCodeInput.required = false;
      password.required = true;
      backupToggle.hidden = mode !== 'login';
      recoveryToggle.hidden = mode !== 'login';
      backupToggle.textContent = 'Use a backup code instead';
      password.autocomplete = mode === 'create' ? 'new-password' : 'current-password';
      submit.textContent = mode === 'create' ? (pendingRequest?'Request pending':'Send request for approval') : 'Log in and continue';
      submit.disabled=(mode==='create'&&!!pendingRequest)||!!pendingDeviceLogin;
      message.textContent = pendingRequest?'Your account request is waiting for the Cosmic owner.':pendingDeviceLogin?'Your new-device login request is waiting for the Cosmic owner.':'';
    }));
    recoveryToggle.addEventListener('click',()=>{
      if(loginOnly||mode!=='login'||recoveryMode||pendingDeviceLogin)return;
      recoveryMode=true;
      useBackupCode=false;
      password.value='';
      backupCodeInput.value='';
      overlay.querySelector('[data-password-label]').hidden=true;
      backupCodeInput.closest('[data-backup-label]').hidden=true;
      backupCodeInput.required=false;
      password.required=false;
      backupToggle.hidden=true;
      recoveryToggle.hidden=true;
      recoveryPanel.hidden=false;
      recoveryAdminPassword.required=true;
      recoveryNewPassword.required=true;
      recoveryConfirmPassword.required=true;
      submit.disabled=false;
      submit.textContent='Reset account password';
      message.textContent='Enter the username above, then have the Cosmic owner enter the admin password.';
      recoveryAdminPassword.focus();
    });
    recoveryCancel.addEventListener('click',()=>{
      recoveryMode=false;
      recoveryPanel.hidden=true;
      recoveryAdminPassword.required=false;
      recoveryNewPassword.required=false;
      recoveryConfirmPassword.required=false;
      recoveryAdminPassword.value=recoveryNewPassword.value=recoveryConfirmPassword.value='';
      overlay.querySelector('[data-password-label]').hidden=false;
      password.required=true;
      backupToggle.hidden=false;
      recoveryToggle.hidden=false;
      submit.disabled=!!pendingDeviceLogin;
      submit.textContent='Log in and continue';
      message.textContent='';
      password.focus();
    });
    backupToggle.addEventListener('click',()=>{
      if(loginOnly||mode!=='login'||recoveryMode)return;
      useBackupCode=!useBackupCode;
      overlay.querySelector('[data-password-label]').hidden=useBackupCode;
      backupCodeInput.closest('[data-backup-label]').hidden=!useBackupCode;
      backupCodeInput.required=useBackupCode;
      password.required=!useBackupCode;
      backupToggle.textContent=useBackupCode?'Use password instead':'Use a backup code instead';
      submit.textContent=useBackupCode?'Log in with backup code':'Log in and continue';
      message.textContent='';
    });
    modeButtons.find(button => button.dataset.mode === mode)?.click();
    if (loginOnly) {
      overlay.querySelector('.cra-switch').remove();
      for (const control of [privateNameLabel, requestMessageLabel, confirm.closest('label'),
        backupCodeInput.closest('label'), backupToggle, recoveryToggle, recoveryPanel]) control.remove();
      form.elements.username.placeholder='Enter your username';
      password.placeholder='Enter your password';
      submit.textContent='Log in';
      if (!pendingDeviceLogin) message.textContent='';
    }
    if(pendingDeviceLogin&&mode==='login'){
      if(!form.elements.username.value.trim())form.elements.username.value=pendingDeviceLogin.username;
      submit.disabled=true;
      submit.textContent='Waiting for approval…';
      message.textContent='Your new-device login request for @'+pendingDeviceLogin.username+' is waiting for the Cosmic owner. Cosmic will check automatically.';
      void pollPendingDeviceLogin();
      pendingDevicePollTimer=window.setInterval(()=>{if(document.visibilityState==='visible')void pollPendingDeviceLogin();},10000);
    }
    if(!loginOnly&&pendingRequest){
      message.textContent='Your account request is waiting for the Cosmic owner.';
      void pollPendingRequest();
      pendingPollTimer=window.setInterval(()=>{if(document.visibilityState==='visible')void pollPendingRequest();},60000);
    }
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (loginOnly && pendingDeviceLogin) return;
      const username = form.elements.username.value.normalize('NFC').trim();
      if(recoveryMode){
        const adminPassword=recoveryAdminPassword.value;
        const newPassword=recoveryNewPassword.value;
        const confirmation=recoveryConfirmPassword.value;
        if(!username||Array.from(username).length>128){
          message.textContent='Enter the Cosmic username for the account being recovered.';
          return;
        }
        if(!adminPassword){message.textContent='The Cosmic owner must enter the admin password.';return;}
        if(newPassword.length<8||newPassword.length>256){message.textContent='Choose a new password between 8 and 256 characters.';return;}
        if(newPassword!==confirmation){message.textContent='The new passwords do not match.';return;}
        submit.disabled=true;
        submit.textContent='Resetting password…';
        message.textContent='Verifying the owner password and resetting the account…';
        try{
          const result=await request('/api/accounts/password-recovery',{
            username,
            new_password:newPassword,
            admin_password:adminPassword
          });
          if(result.sessions_revoked!==true)throw new Error('recovery-incomplete');
          recoveryNewPassword.value=recoveryConfirmPassword.value='';
          password.value='';
          useBackupCode=false;
          recoveryMode=false;
          recoveryPanel.hidden=true;
          recoveryAdminPassword.required=false;
          recoveryNewPassword.required=false;
          recoveryConfirmPassword.required=false;
          recoveryAdminPassword.value='';
          overlay.querySelector('[data-password-label]').hidden=false;
          backupToggle.hidden=false;
          recoveryToggle.hidden=false;
          password.required=true;
          submit.textContent='Log in and continue';
          message.textContent='Password reset completed. All existing sessions and backup codes were invalidated. Log in with the new password.';
        }catch(error){
          const recoveryErrors={
            'invalid-admin-password':'The admin password was not accepted. Ask the Cosmic owner to enter the correct password.',
            'account-not-found':'No Cosmic account was found with that username.',
            'weak-password':'Choose a new password between 8 and 256 characters.',
            'invalid-fields':'Enter a valid username and a new password between 8 and 256 characters.',
            'unauthorized':'Password recovery authorization failed. Please retry from the Cosmic login popup.',
            'cosmic-cloud-unavailable':'Cosmic Cloud is temporarily unavailable. Please try again.',
            'recovery-incomplete':'The reset could not be confirmed. Please check the account and try again.',
            'account-request-timeout':'Password recovery timed out. Please retry.'
          };
          message.textContent=recoveryErrors[error.message]||'Password recovery failed. Ask the Cosmic owner to check the admin password and try again.';
        }finally{
          recoveryAdminPassword.value='';
          if(recoveryMode){
            submit.disabled=false;
            submit.textContent='Reset account password';
          }else{
            submit.disabled=!!pendingDeviceLogin;
          }
        }
        return;
      }
      const pass = password.value;
      const privateName=mode==='create'?privateNameInput.value.normalize('NFC').trim():'';
      const requestMessage=mode==='create'?requestMessageInput.value.normalize('NFC').trim():'';
      if(requestMessage&&(Array.from(requestMessage).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(requestMessage))){message.textContent='Use up to 280 characters without control characters for your optional message.';return;}
      if(privateName&&(Array.from(privateName).length>60||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(privateName))){
        message.textContent='Use up to 60 characters without control characters for the optional private name.';
        return;
      }
      if (!username || Array.from(username).length > 128 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(username)) {
        message.textContent = 'Enter a username without control characters. Spaces, symbols, and non-English characters are allowed.';
        return;
      }
      if (useBackupCode && !backupCodeInput.value.trim()) { message.textContent = 'Enter a backup code.'; return; }
      if (!useBackupCode && !pass) { message.textContent = 'Enter your password.'; return; }
      if (mode === 'create' && pass !== confirm.value) { message.textContent = 'Passwords do not match.'; return; }
      submit.disabled = true;
      message.textContent = mode === 'create' ? 'Sending your request…' : 'Checking your login…';
      if(mode==='login') window.CosmicAutoCloak?.reserveForLogin(event);
      try {
        let account;
        if (!loginOnly && mode === 'create') {
          // The request enters the owner's queue for review and approval.
          const data=await request('/api/usernames/reserve',{username,password:pass,private_name:privateName,request_message:requestMessage});
          if(!data.pending||!data.request_id||!data.request_token)throw new Error('invalid-api-response');
          savePendingRequest({username:data.username||username,request_id:data.request_id,request_token:data.request_token});
          password.value='';confirm.value='';requestMessageInput.value='';
          // Owner approval for a new browser happens at the study-page entry
          // gate. The account request still needs its separate owner review.
          message.textContent='Your account request was submitted and is waiting for the Cosmic owner to approve it.';
          void pollPendingRequest();return;
        } else {
          try {
            const data = await request('/api/accounts/login', useBackupCode?{username,backup_code:backupCodeInput.value.trim()}:{username,password:pass});
            if(data.pending===true){
              if(!data.request_id||!data.request_token)throw new Error('invalid-api-response');
              persistPendingDeviceLogin({
                request_id:String(data.request_id),
                request_token:String(data.request_token),
                username:String(data.username||username),
                expires_at:Number(data.expires_at)||0,
                password:pass,
                backupCode:backupCodeInput.value.trim(),
                useBackupCode
              });
              submit.disabled=true;
              submit.textContent='Waiting for approval…';
              message.textContent='Cosmic sent your new-device login request to the owner. You will be signed in automatically after it is approved.';
              void pollPendingDeviceLogin();
              pendingDevicePollTimer=window.setInterval(()=>{
                if(document.visibilityState==='visible')void pollPendingDeviceLogin();
              },10000);
              return;
            }
            account = {username:data.username || username, account_token:data.account_token};
          } catch (cloudError) {
            if(loginOnly||useBackupCode||String(cloudError?.message||'').startsWith('device-login-'))throw cloudError;
            // Keep same-device legacy accounts usable if they already have a cloud token.
            const accountCache = read(LOCAL_ACCOUNTS_KEY, {});
            const accountKey = username.toLowerCase();
            const legacy = Object.prototype.hasOwnProperty.call(accountCache, accountKey) ? accountCache[accountKey] : null;
            if (!legacy?.salt || !legacy?.hash || !legacy?.accountToken) throw cloudError;
            if (await passwordHash(pass, legacy.salt) !== legacy.hash) throw cloudError;
            account = {username:legacy.username || username, account_token:legacy.accountToken};
          }
        }
        await finishAuthenticatedLogin(account);
      } catch (error) {
        const errors = {
          taken:'That username is already taken.',
          'request-pending':'A request for that username is already waiting for the owner to review.',
          'signup-blocked':'The owner blocked account creation for this username. Contact the Cosmic owner if you think this was a mistake.',
          'invalid-request-message':'Keep your optional message under 280 characters and remove control characters.',
          'rate-limited':'Too many account requests were sent from this browser or network. Please try again later.',
          'invalid-credentials':'Username or password is incorrect.',
          'device-id-required':'Cosmic could not identify this browser. Refresh the page and try again.',
          'device-login-request-unavailable':'Cosmic could not save your device login request. Check your connection and try again.',
          'device-login-still-pending':'Your device approval is still pending. Cosmic will retry your login automatically.',
          'rate-limited':'Too many attempts were made. Wait a little while, then try again.',
          'invalid-backup-code':'That backup code is invalid or has already been used.',
          'site-banned':'This account or known network has been permanently blocked from Cosmic. Reason: '+(error.payload?.reason||'not provided')+'.',
          'cloud-login-not-enabled':'This older account has no Cloud password yet. Log in on the device where it was created, then set a Cloud password in account settings.',
          'account-verification-failed':'Cosmic Cloud could not verify the new account. Please try again.',
          'invalid-api-response':'Cosmic Cloud returned an unexpected response. Please try again.',
          'invalid-username':'Enter a username without control characters. Spaces, symbols, and non-English characters are allowed.',
      'invalid-private-name':'Use a nickname or first name up to 60 characters without control characters.',
          'weak-password':'Choose a password.',
          'cosmic-profile-worker-error':'Cosmic Cloud could not verify the account right now. Please try again.',
          'account-storage-unavailable':'Cosmic Cloud could not save this account yet. Please retry; if the create request already completed, try logging in with the same details.',
          'account-storage-read-unavailable':'Cosmic Cloud could not read account records. Please retry in a moment.',
          'account-storage-write-unavailable':'Cosmic Cloud could not save account records. Please retry in a moment; if an account may already have been created, try logging in.',
          'account-crypto-unavailable':'Cosmic Cloud could not process the password securely. Please retry in a moment.',
          'cosmic-cloud-unavailable':'Cosmic Cloud hit a temporary server/storage error. Please retry; if account creation may have completed, try logging in with the same details first.',
          'account-service-unavailable':'Cosmic Cloud could not be reached. Check your connection and try again; if account creation may have completed, try logging in first.',
          'account-request-timeout':'Cosmic Cloud took too long to respond. Please retry; if a signup request may have been sent, wait for owner review before resubmitting.'
        };
        message.textContent = errors[error.message] || (error.message === 'account-service-unavailable' ? errors[error.message] : 'Could not complete account authentication. Please try again.');
      } finally {submit.disabled=(loginOnly&&!!pendingDeviceLogin)||(mode==='create'&&!!pendingRequest);if(mode==='create'&&pendingRequest)submit.textContent='Request pending';window.CosmicAutoCloak?.releaseReservation();}
    });
    password.focus();
  }

  async function start(options = {}) {
    if (window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) return;
    const generation = ++authGeneration;
    const forceEntry = options.forceEntry === true || entryReady;
    const siteBanned=await (siteBanPromise || (siteBanPromise=enforcePermanentSiteBan()));
    if(siteBanned||generation!==authGeneration)return;
    // A protected Cosmic route cannot be opened until the current tab has
    // completed Entry. Preserve its same-origin destination and send the user
    // through Entry + account verification instead of rendering the page.
    try { sessionStorage.removeItem(LEGACY_GUEST_KEY); } catch (_) {}
    if (isLocalOfflineShell()) {
      const saved = read(ACCOUNT_KEY, {});
      if (saved?.username && savedAccountToken(saved)) {
        verifiedAccount = null;
        setActive({ ...saved, account_token: savedAccountToken(saved) });
        window.__COSMIC_OFFLINE_MODE__ = true;
        window.__COSMIC_ACCOUNT_AUTHENTICATED__ = false;
        dismissOverlay();
        hideAccountVerificationPending();
        try { window.dispatchEvent(new Event('cosmic-offline-command-center-ready')); } catch (_) {}
        return;
      }
    }
    if (!isEntryPage && !hasEntry()) {
      sendToEntry(location.href);
      return;
    }
    // Restore the account form immediately while a stored token is checked.
    // A slow profile endpoint must not leave the Games page on an empty screen.
    if (isEntryPage && hasEntry() && !forceEntry) mount();
    if (isEntryPage && !hasEntry() && !forceEntry) return;
    const existing = read(ACCOUNT_KEY, {});
    const existingToken=savedAccountToken(existing);
    const verified = await verify(existing,{force:options.forceVerify===true});
    if (generation !== authGeneration) return;
    const latest = read(ACCOUNT_KEY, {});
    const latestToken = savedAccountToken(latest);
    const sameStoredAccount = !!existing?.username && existing.username === latest?.username &&
      !!existingToken && existingToken === latestToken;
    if(verified===null&&sameStoredAccount){
      verifiedAccount = null;
      setActive({...existing,account_token:existingToken});
      window.__COSMIC_ACCOUNT_AUTHENTICATED__=false;
      window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__=true;
      dismissOverlay();
      showAccountVerificationPending();
      try{window.dispatchEvent(new Event('cosmic-account-verification-pending'));}catch(_){}
      return;
    }
    window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__=false;
    hideAccountVerificationPending();
    if (verified && sameStoredAccount) {
      const activeAccount={...existing,account_token:existingToken};
      activateVerifiedAccount(activeAccount);
      grantNonEntryAccess();
      dismissOverlay();
      window.__COSMIC_ACCOUNT_AUTHENTICATED__ = true;
      try { window.dispatchEvent(new Event('cosmic-account-authenticated')); } catch (_) {}
      if(isEntryPage&&hasEntry())void maybePromptPrivateIdentity(activeAccount);
      return;
    }
    verifiedAccount = null;
    window.__COSMIC_ACCOUNT_AUTHENTICATED__ = false;
    if (generation === authGeneration) mount();
  }

  function handleEntryReady() {
    entryReady = true;
    window.__COSMIC_ENTRY_ACCEPTED__ = true;
    // Display the account form immediately while checking any saved session so
    // a successful Entry password can never leave the page as an empty black screen.
    mount();
    start({forceEntry:true});
  }

  function handleLoggedOut() {
    authGeneration += 1;
    entryReady = false;
    clearEntrySession();
    if (!isEntryPage) {
      sendToEntry(location.href);
      return;
    }
    mount();
  }

  window.addEventListener('cosmic-account-authenticated',()=>{
    window.__COSMIC_OFFLINE_MODE__=false;
    const account=read(ACCOUNT_KEY,{});
    if(isEntryPage&&hasEntry()&&account?.username&&account?.account_token)void maybePromptPrivateIdentity(account);
  });
  window.addEventListener('online',async()=>{
    if(!isCommandCenterPage||!window.__COSMIC_OFFLINE_MODE__)return;
    const saved=read(ACCOUNT_KEY,{});
    const token=savedAccountToken(saved);
    if(!saved?.username||!token)return;
    const verified=await verify(saved,{force:true});
    const current=read(ACCOUNT_KEY,{});
    if(verified===true&&current?.username===saved.username&&savedAccountToken(current)===token){
      activateVerifiedAccount({...saved,account_token:token});
      if(document.documentElement?.dataset)delete document.documentElement.dataset.cosmicCachedOffline;
      window.__COSMIC_OFFLINE_MODE__=false;
      window.__COSMIC_ACCOUNT_AUTHENTICATED__=true;
      window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__=false;
      try{window.dispatchEvent(new Event('cosmic-account-authenticated'));}catch(_){}
    }
  });
  window.addEventListener('cosmic-account-logged-out', handleLoggedOut);
  window.addEventListener('cosmic-entry-ready', handleEntryReady);
  // The Worker checks each HTML navigation before serving it. Avoid repeating
  // the same Durable Object lookup immediately from the page's account script.
  const workerCheckedNavigation=location.hostname==='cosmicv2.v75ultimate.workers.dev';
  siteBanPromise=workerCheckedNavigation?Promise.resolve(false):enforcePermanentSiteBan();
  if (!isEntryPage || hasEntry()) start();
  window.addEventListener('storage', event => {
    if ((event.key === ACCOUNT_KEY && !event.newValue) || event.key === null) {
      handleLoggedOut();
      return;
    }
    if (event.key === ACCOUNT_KEY || event.key === CURRENT_USER_KEY) start();
  });
})();
