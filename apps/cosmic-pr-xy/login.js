(() => {
  'use strict';
  if (window !== window.top) return;

  const form = document.querySelector('form');
  const status = document.getElementById('login-status');
  const submit = form.querySelector('button');
  const fallback = '/apps/cosmic-pr-xy/';
  const returnValues = new URLSearchParams(location.search).getAll('return');
  function allowedReturn(raw) {
    try {
      const url = new URL(raw);
      if (url.username || url.password || url.search || url.hash) return null;
      if (url.origin === 'https://cdn.jsdelivr.net' &&
          /^\/gh\/Ultimate-Guy\/dogehub-staticv2@(?:main|[a-f0-9]{7,40})\/index\.svg$/.test(url.pathname)) return url.href;
      if (url.origin === 'https://ultimate-guy.github.io' &&
          ['/dogehub-staticv2/', '/dogehub-staticv2/index.html', '/dogehub-staticv2/index.svg'].includes(url.pathname)) return url.href;
    } catch (_) {}
    return null;
  }
  const destination = (returnValues.length === 1 && allowedReturn(returnValues[0])) || fallback;
  if (returnValues.length && destination === fallback) status.textContent = 'The return link is not allowed. Cosmic Pr-xy will open instead.';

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
      const login = await fetch('/api/accounts/login', {...options, method:'POST', signal:AbortSignal.timeout(15000),
        headers:{'Content-Type':'application/json','X-Cosmic-Device':device}, body:JSON.stringify({username,password})});
      const data = await login.json();
      if (login.status === 202 && data.pending === true) {
        status.textContent = 'This browser is waiting for owner approval. Log in again after it is approved.';
        return;
      }
      if (!login.ok || typeof data.username !== 'string' || !data.username || typeof data.account_token !== 'string' || !data.account_token) {
        status.textContent = ({'invalid-credentials':'Username or password is incorrect.', 'rate-limited':'Too many attempts. Wait and try again.',
          'site-banned':'This account is blocked from Cosmic.'})[data.error] || 'Could not sign in. Try again.';
        return;
      }
      const verify = await fetch('/api/cosmic-profile?username='+encodeURIComponent(data.username), {...options,
        signal:AbortSignal.timeout(8000), headers:{Authorization:'Bearer '+data.account_token,'X-Cosmic-Device':device}});
      if (!verify.ok) throw new Error('session-check-failed');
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
