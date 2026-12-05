// Owner-only discovery is server verified; stale or unavailable sessions fail closed.
(() => {
  'use strict';
  const accountKey = 'cosmicCloudAccountV1';
  function readAccount() {
    try {
      const account = JSON.parse(localStorage.getItem(accountKey) || 'null');
      const username = String(account?.username || '').trim();
      const token = String(account?.account_token || account?.accountToken || '').trim();
      return username.toLowerCase() === 'thedevilangel' && token ? {username, token} : null;
    } catch (_) { return null; }
  }
  async function getCloudGaming() {
    const account = readAccount();
    if (!account) return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch('/api/cosmic-features', {
        method: 'POST', cache: 'no-store', credentials: 'same-origin',
        headers: {'Content-Type':'application/json'}, signal:controller.signal,
        body: JSON.stringify({action:'owner_cloud_gaming',username:account.username,account_token:account.token})
      });
      if (!response.ok) return null;
      const data = await response.json();
      const current = readAccount();
      if (!current || current.username !== account.username || current.token !== account.token || !data.ok) return null;
      const app = data.app;
      return app?.path === 'cosmic-cloud-gaming/index.html' ? app : null;
    } catch (_) { return null; } finally { clearTimeout(timeout); }
  }
  window.CosmicOwnerApps = Object.freeze({getCloudGaming});
})();
