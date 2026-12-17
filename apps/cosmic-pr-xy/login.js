(() => {
  'use strict';
  if (window !== window.top) return;

  const form = document.querySelector('form');
  const status = document.getElementById('login-status');
  const submit = form.querySelector('button');
  const fallback = '/apps/cosmic-pr-xy/';
  const returnValues = new URLSearchParams(location.search).getAll('return');
  async function allowedReturn(raw) {
    try {
      const url = new URL(raw);
      if (url.username || url.password || url.search || url.hash) return null;
      const dogeHub = 'Ultimate-Guy/dogehub-staticv2';
      const pin = 'cca11018c097d5dc4aa0ea4a080262618c96e580';
      const copy = url.origin === 'https://cdn.jsdelivr.net' &&
        ['main',pin].some(ref=>url.pathname===`/gh/${dogeHub}@${ref}/index.svg`) && dogeHub;
      const repo = url.origin === 'https://ultimate-guy.github.io' &&
        /^\/dogehub-staticv2\/(?:index\.(?:html|svg))?$/.test(url.pathname) && 'dogehub-staticv2';
      if (!copy && !repo) return null;
      const response = await fetch('/api/cosmic-pr-xy/return-config',{mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(2500)});
      if (!response.ok) return null;
      const config = await response.json();
      if (copy && Array.isArray(config?.copies) && config.copies.includes(copy)) return url.href;
      if (repo && Array.isArray(config?.pages) && config.pages.some(page=>page.origin===url.origin && page.repo===repo)) return url.href;
    } catch (_) {}
    return null;
  }
  const destination = (returnValues.length === 1 ? allowedReturn(returnValues[0]) : Promise.resolve(null))
    .then(allowed=>{
      if (returnValues.length && !allowed) status.textContent = 'The return link is not allowed. Cosmic Pr-xy will open instead.';
      return allowed || fallback;
    });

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
        location.replace(await destination);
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
  void destination.then(()=>{ form.hidden = false; });
})();
