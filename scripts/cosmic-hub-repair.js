(() => {
  'use strict';
  if (window.__COSMIC_HUB_REPAIR__) return;
  window.__COSMIC_HUB_REPAIR__ = true;

  const path = location.pathname || '';
  const isGames = /\/pages\/lessons\/lessons\.html$/i.test(path);
  const isApps = /\/apps\/apps\.html$/i.test(path);
  if (!isGames && !isApps) return;

  const rootBase = location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  const scriptBase = isGames ? rootBase + 'scripts/' : rootBase + 'scripts/';
  const currentHubUrl = scriptBase + 'cosmic-hub.js?repair=' + Date.now();

  const hasCurrentHub = () => !!document.getElementById('cosmic-account');

  function loadCurrentHub() {
    if (hasCurrentHub()) return Promise.resolve();
    try { delete window.__COSMIC_HUB_V1__; } catch (_) { window.__COSMIC_HUB_V1__ = undefined; }
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = currentHubUrl;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => resolve();
      document.head.appendChild(s);
    });
  }

  function getItems() {
    return fetch(rootBase + 'pages/lessons/games.json?repair=' + Date.now(), { cache: 'no-store' })
      .then(r => r.ok ? r.json() : [])
      .catch(() => []);
  }

  function addRepairTools() {
    if (!isGames) return;
    const main = document.querySelector('main');
    if (!main || document.getElementById('cosmic-repair-tools')) return;

    const wrap = document.createElement('div');
    wrap.id = 'cosmic-repair-tools';
    wrap.style.cssText = 'max-width:1400px;margin:0 auto;padding:0 40px 8px;display:flex;gap:8px;flex-wrap:wrap;position:relative;z-index:20';

    const daily = document.createElement('button');
    daily.type = 'button'; daily.style.cssText = style; daily.textContent = '✦ Daily Special Game';
    daily.onclick = async () => {
      const items = await getItems();
      if (!Array.isArray(items) || !items.length) return;
      const item = items[Math.floor(Date.now() / 86400000) % items.length];
      const rawPath = String(item.path || '');
      const remote = /^https:\/\//i.test(rawPath);
      let pathPart = rawPath.replace(/^\.?\//, '');
      const entry = String(item.entry || '');
      if (!remote && !entry && pathPart.endsWith('/')) pathPart += 'index.html';
      else if (!remote && !entry && !pathPart.endsWith('.html')) pathPart += '/index.html';
      const target = (remote ? rawPath : rootBase + pathPart) + entry;
      const shell = rootBase + 'pages/lessons/game-shell.html?game=' + encodeURIComponent(new URL(target, location.origin).href) + '&shell=cosmic-loader-v11-recovery-rearm&name=' + encodeURIComponent(item.name || 'Cosmic Game');
      window.location.href = shell;
    };

    // Suggestions and issue reports live in Cosmic Studio. Keep only the independent
    // Daily Special Game action on the lessons page.
    wrap.append(daily);
    main.insertBefore(wrap, main.firstChild);

    const missionTitle = document.querySelector('#cosmic-mission h3');
    if (missionTitle) missionTitle.textContent = '✦ Daily Special Game';
  }

  async function repair() {
    await loadCurrentHub();
    setTimeout(addRepairTools, 150);
    setTimeout(addRepairTools, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', repair, { once: true });
  else repair();
})();
