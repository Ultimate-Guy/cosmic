(() => {
  'use strict';
  if (window !== window.top) return;

  const form = document.querySelector('form');
  const status = document.getElementById('login-status');
  const submit = form.querySelector('button');
  const returnValues = new URLSearchParams(location.search).getAll('return');
  // Fixed return policy; a slow or unavailable status/config request must not
  // change an approved destination. Keep the public return-config in sync.
  const dogeHub = 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2';
  const pages = 'https://ultimate-guy.github.io/dogehub-staticv2/';
  const pinnedCdn = `${dogeHub}@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg`;
  const mainCdn = `${dogeHub}@main/index.svg`;
  const allowedCdnReturns = new Set([
    pinnedCdn,
    `${dogeHub}@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg`,
    `${dogeHub}@c1709d73b3d13e352e222bac4e98dc0486dad839/index.svg`,
    `${dogeHub}@0b0da010966226a94147d6fcb54f6577d7a4c0eb/index.svg`,
    mainCdn,
    `${dogeHub}@cca11018c097d5dc4aa0ea4a080262618c96e580/index.svg`,
  ]);
  const allowedReturns = new Set([
    ...allowedCdnReturns, pages, `${pages}index.html`, `${pages}index.svg`
  ]);
  const returnKey = 'cosmicDogeHubLauncherReturnV1';
  const retryLauncher = '/apps/app.html?' + new URLSearchParams({url:mainCdn,name:'Cosmic Pr-xy'});
  function verifiedLauncher(raw, expectedTarget) {
    try {
      const url = new URL(raw);
      const names = url.searchParams.getAll('name');
      const targets = url.searchParams.getAll('url');
      if (url.origin === location.origin && !url.username && !url.password && !url.hash &&
          /^\/apps\/app(?:\.html)?$/.test(url.pathname) && url.searchParams.size === 2 &&
          targets.length === 1 && allowedCdnReturns.has(targets[0]) && (!expectedTarget || targets[0] === expectedTarget) && names.length === 1 && names[0]) return url.href;
    } catch (_) {}
    return null;
  }
  function isCurrentLauncher(raw) {
    const exact=verifiedLauncher(raw);
    if(!exact) return false;
    const params=new URL(exact).searchParams;
    return params.get('name')==='Cosmic Pr-xy' && [mainCdn,pinnedCdn].includes(params.get('url'));
  }
  const reportVerified=destination=>{
    if(destination && returnValues.length===1 && destination!==returnValues[0]) {
      const loginUrl=new URL(location.href);
      loginUrl.searchParams.set('return',destination);
      history.replaceState(null,'',loginUrl.href);
    }
    return destination;
  };
  async function resolveDestination() {
    if(returnValues.length>1) return null;
    try {
      const candidate=returnValues.length ? new URL(returnValues[0]).href : null;
      let remembered=null, fromCdn=false;
      try { remembered=sessionStorage.getItem(returnKey); } catch (_) {}
      try { fromCdn=new URL(document.referrer).origin===new URL(mainCdn).origin; } catch (_) {}
      // Never trust a URL from sessionStorage as an external destination.
      // Only the exact server-configured Worker can be selected here.
      const useCurrent=!candidate || candidate===mainCdn || isCurrentLauncher(candidate) ||
        (fromCdn && candidate===pinnedCdn && isCurrentLauncher(remembered));
      if(useCurrent || (!allowedReturns.has(candidate) && !verifiedLauncher(candidate))) {
        let configured=null;
        try {
          const response=await fetch('/api/cosmic-pr-xy/return-config',{cache:'no-store',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(3500)});
          const value=response.ok && (await response.json()).workerUrl;
          const url=new URL(value);
          if(url.protocol==='https:' && !url.username && !url.password && !url.hash && !url.port && url.origin!==location.origin) configured=url.href;
        } catch (_) {}
        if(configured && (useCurrent || candidate===configured)) return reportVerified(configured);
        if(!candidate) return new URL(retryLauncher,location.href).href;
      }
      // Previous exact CDN versions and their same-origin launchers remain
      // valid for rollback. A remembered launcher is used only for the same
      // approved CDN URL and never changes an unrelated return link.
      if(allowedCdnReturns.has(candidate) && fromCdn && remembered) {
        const destination=verifiedLauncher(remembered,candidate);
        return reportVerified(destination);
      }
      return verifiedLauncher(candidate) || (allowedReturns.has(candidate) ? candidate : null);
    } catch (_) { return null; }
  }
  const destinationReady=resolveDestination();
  function showReturnRetry() {
    status.textContent = 'The return link could not be verified.';
    const retry = document.createElement('a');
    retry.href = retryLauncher;
    retry.textContent = 'Retry DogeHub launcher';
    status.append(' ', retry);
  }
  void destinationReady.then(destination=>{ if (!destination && !submit.disabled) showReturnRetry(); });

  function deviceId() {
    const key = 'cosmicDeviceIdV1';
    let id = String(localStorage.getItem(key) || '').trim().toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(id)) {
      const cookie = document.cookie.match(/(?:^|;\s*)cosmic_client_device_id=([a-f0-9]{32})(?:;|$)/i);
      id = cookie?.[1]?.toLowerCase() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2,'0')).join('');
      localStorage.setItem(key, id);
    }
    return id;
  }

  const unreachable = 'Could not reach Cosmic. Check your connection and try again.';
  async function readJson(response) {
    try {
      const value = await response.json();
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch (_) { return null; }
  }

  function retryMessage(response, data) {
    const header = response.headers.get('Retry-After')?.trim();
    let seconds;
    if (header && /^\d+$/.test(header)) seconds = Number(header);
    else if (header) seconds = (Date.parse(header) - Date.now()) / 1000;
    if (!Number.isFinite(seconds) || seconds < 0) {
      if (typeof data?.retry_after_ms === 'number' && data.retry_after_ms >= 0) seconds = data.retry_after_ms / 1000;
      else if (typeof data?.retry_after === 'number' && data.retry_after >= 0) seconds = data.retry_after;
    }
    if (!Number.isFinite(seconds) || seconds <= 0) return 'Too many attempts. Wait and try again.';
    const amount = Math.ceil(seconds >= 60 ? seconds / 60 : seconds);
    const unit = seconds >= 60 ? 'minute' : 'second';
    return `Too many attempts. Try again in ${amount} ${unit}${amount === 1 ? '' : 's'}.`;
  }

  async function restoreLegacyPassword(username, password, options, headers) {
    // Some older accounts verified passwords on the original browser. Never
    // enroll a password from an unauthenticated form submission on its own.
    if (password.length < 8 || password.length > 256) return false;
    let legacy;
    try {
      const accounts = JSON.parse(localStorage.getItem('cosmicAccountsV1') || '{}');
      const key = username.toLowerCase();
      legacy = accounts && Object.hasOwn(accounts, key) ? accounts[key] : null;
    } catch (_) { return false; }
    if (typeof legacy?.salt !== 'string' || !legacy.salt || !/^[a-f0-9]{64}$/.test(legacy.hash) ||
        typeof legacy.accountToken !== 'string' || !legacy.accountToken) return false;
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(legacy.salt),iterations:100000,hash:'SHA-256'}, key, 256);
    const hash = Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2,'0')).join('');
    if (hash !== legacy.hash) return false;
    const response = await fetch('/api/accounts/password', {...options, method:'POST', headers,
      signal:AbortSignal.timeout(8000), body:JSON.stringify({username,password,account_token:legacy.accountToken,setup_only:true})});
    return response.ok && (await readJson(response))?.ok === true;
  }

  function loginFailure(response, data) {
    if (response.status === 429 || data?.error === 'rate-limited') return retryMessage(response, data);
    if (response.status >= 500 || response.status === 408 || data?.error === 'cosmic-cloud-unavailable') return unreachable;
    switch (data?.error) {
      case 'invalid-credentials': return 'Username or password is incorrect.';
      case 'site-banned': return 'This account is blocked from Cosmic.';
      case 'cloud-login-not-enabled': return 'Cosmic could not verify this password here. Try the browser where you originally signed in, or ask the Cosmic owner to help recover the account.';
      case 'device-id-required': return 'Cosmic could not identify this browser. Reload the page and try again.';
      case 'missing-fields': return 'Enter a valid Cosmic username and password.';
      case 'invalid-json': return 'Cosmic could not read your sign-in request. Reload the page and try again.';
      default: return response.status === 401 ? 'Username or password is incorrect.' : 'Cosmic returned an unexpected sign-in response. Try again.';
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const username = form.elements.username.value.normalize('NFC').trim();
    const password = form.elements.password.value;
    if (!username || !password) return;
    form.elements.password.value = '';
    submit.disabled = true;
    status.textContent = 'Checking your login…';
    try {
      const device = deviceId();
      const options = {credentials:'same-origin', mode:'same-origin', redirect:'error', cache:'no-store'};
      const headers = {'Content-Type':'application/json','X-Cosmic-Device':device};
      const signIn = () => fetch('/api/accounts/login', {...options, method:'POST', headers,
        signal:AbortSignal.timeout(15000), body:JSON.stringify({username,password})});
      let login, data;
      try {
        login = await signIn();
        data = await readJson(login);
        if (login.status === 409 && data?.error === 'cloud-login-not-enabled' &&
            await restoreLegacyPassword(username, password, options, headers)) {
          // A successful repair is not a login. Run the usual server checks.
          login = await signIn();
          data = await readJson(login);
        }
      } catch (_) {
        status.textContent = unreachable;
        return;
      }
      if (login.status === 202 && data?.pending === true) {
        status.textContent = 'This browser is waiting for owner approval. Log in again after it is approved.';
        return;
      }
      if (!login.ok || data?.ok !== true || typeof data.username !== 'string' || !data.username || typeof data.account_token !== 'string' || !data.account_token) {
        status.textContent = loginFailure(login, data);
        return;
      }
      let verify;
      try {
        verify = await fetch('/api/cosmic-profile?username='+encodeURIComponent(data.username), {...options,
          signal:AbortSignal.timeout(8000), headers:{Authorization:'Bearer '+data.account_token,'X-Cosmic-Device':device}});
      } catch (_) {
        status.textContent = unreachable;
        return;
      }
      if (!verify.ok) {
        status.textContent = verify.status >= 500 ? unreachable
          : verify.status === 429 ? retryMessage(verify,await readJson(verify))
          : 'Cosmic could not verify your account session. Log in again to continue.';
        return;
      }
      localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({username:data.username,account_token:data.account_token}));
      localStorage.setItem('cosmicCurrentUserV1', data.username);
      // Account sign-in never grants Entry. Only the Worker can validate the
      // existing signed Entry cookie; a failed check must not navigate.
      let entry = null;
      try {
        const response = await fetch('/api/entry-auth', {...options, signal:AbortSignal.timeout(8000)});
        if (response.ok) entry = await response.json();
      } catch (_) {}
      if (entry?.ok === true && entry.authenticated === true) {
        const destination=await destinationReady;
        if (!destination) {
          form.hidden = true;
          showReturnRetry();
          return;
        }
        try { sessionStorage.removeItem(returnKey); sessionStorage.removeItem('cosmicDogeHubWorkerReturnV1'); } catch (_) {}
        location.replace(destination);
        return;
      }
      form.hidden = true;
      status.textContent = entry?.ok === true && entry.authenticated === false
        ? "You're signed in, but Cosmic Entry is required to open Cosmic Pr-xy."
        : "You're signed in, but Cosmic Entry could not be verified. Open Cosmic Entry to continue.";
      document.getElementById('entry-link').hidden = false;
    } catch (_) {
      status.textContent = 'Could not complete Cosmic sign-in. Please try again.';
    } finally { submit.disabled = false; }
  });
  form.hidden = false;
})();
