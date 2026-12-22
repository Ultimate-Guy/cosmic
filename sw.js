importScripts('./scripts/cosmic-game-audio.js', './scripts/cosmic-offline-packs.js');

const CACHE = 'cosmic-shell-v19';
const COMMAND_CENTER_CACHE = 'cosmic-command-center-v1';
const PACK_CACHE = 'cosmic-offline-packs-v1';
const OFFLINE_URL = './offline.html';
const STATIC_ASSETS = [OFFLINE_URL];
const COMMAND_CENTER_PRECACHE = [
  './',
  './index.html',
  './offline-packs.html',
  './imgs/cosmic.png',
  './settings/color-mode.js?v=3',
  './settings/settings-light.css?v=4',
  './scripts/cosmic-panic.js',
  './scripts/cosmic-site-exit.js',
  './scripts/cosmic-quick-exit.js',
  './scripts/cosmic-entry-cloak.js',
  './scripts/cosmic-required-account.js',
  './scripts/cosmic-cloud-profile.js',
  './scripts/cosmic-command-center.js',
  './scripts/cosmic-dev-tools.js',
  './scripts/calculus-learning.js',
  './scripts/cosmic-global-state.js',
  './scripts/cosmic-site-tour.js',
  './scripts/cosmic-offline-packs-tour.js',
  './scripts/cosmic-notification-toasts.js',
  './scripts/cosmic-offline-packs.js',
  './scripts/cosmic-game-audio.js',
  './scripts/cosmic-offline-reports.js',
  './scripts/cosmic-offline-music.js',
  './scripts/cosmic-music-popup.js',
  './scripts/cosmic-music-player.js',
  './music/mini-player.css',
  './pages/lessons/games.json',
  './apps/apps.json'
];
const COMMAND_CENTER_ASSET_PATHS = new Set([
  '/',
  '/index.html',
  '/offline-packs.html',
  '/cosmic/',
  '/cosmic/index.html',
  '/imgs/cosmic.png',
  '/settings/color-mode.js',
  '/settings/settings-light.css',
  '/scripts/cosmic-panic.js',
  '/scripts/cosmic-site-exit.js',
  '/scripts/cosmic-quick-exit.js',
  '/scripts/cosmic-entry-cloak.js',
  '/scripts/cosmic-required-account.js',
  '/scripts/cosmic-cloud-profile.js',
  '/scripts/cosmic-command-center.js',
  '/scripts/cosmic-dev-tools.js',
  '/scripts/calculus-learning.js',
  '/scripts/cosmic-global-state.js',
  '/scripts/cosmic-site-tour.js',
  '/scripts/cosmic-offline-packs-tour.js',
  '/scripts/cosmic-notification-toasts.js',
  '/scripts/cosmic-offline-packs.js',
  '/scripts/cosmic-game-audio.js',
  '/scripts/cosmic-offline-reports.js',
  '/scripts/cosmic-offline-music.js',
  '/scripts/cosmic-music-popup.js',
  '/scripts/cosmic-music-player.js',
  '/music/mini-player.css',
  '/pages/lessons/games.json',
  '/pages/lessons/games-search-index.json',
  '/apps/apps.json'
]);

function normalizeCommandCenterPath(pathname) {
  const raw = String(pathname || '/');
  const path = raw.startsWith('/cosmic/') ? raw.slice('/cosmic'.length) : raw;
  // Workers Static Assets redirects offline-packs.html to this canonical URL.
  return path === '/offline-packs' ? '/offline-packs.html' : path;
}

function isCommandCenterNav(url) {
  const path = normalizeCommandCenterPath(url.pathname);
  return path === '/' || path === '/index.html' || path === '/offline-packs.html';
}

// navigator.onLine can remain true when Wi-Fi is connected but the Internet
// is unreachable. Mark only a cached shell actually returned after a failed
// navigation, never a live response or an access denial.
async function offlineShellResponse(response) {
  const html = await response.text();
  const headers = new Headers(response.headers);
  for (const name of ['Content-Length','Content-Encoding','ETag','Content-MD5']) headers.delete(name);
  headers.set('Cache-Control', 'no-store');
  return new Response(html.replace(/<html\b/i, '<html data-cosmic-cached-offline="1"'), {headers});
}

function isCommandCenterAsset(url) {
  const path = normalizeCommandCenterPath(url.pathname);
  return COMMAND_CENTER_ASSET_PATHS.has(path) || COMMAND_CENTER_ASSET_PATHS.has(url.pathname);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const shellCache = await caches.open(CACHE);
    await shellCache.addAll(STATIC_ASSETS);
    try {
      const ccCache = await caches.open(COMMAND_CENTER_CACHE);
      await Promise.allSettled(COMMAND_CENTER_PRECACHE.map(async asset => {
        try {
          const response = await fetch(asset, { cache: 'no-cache' });
          if (response.ok && response.type === 'basic' && response.headers.get('X-Cosmic-Study-Page') !== '1') {
            await ccCache.put(new URL(asset, self.location.href).href, response);
          }
        } catch (_) {}
      }));
    } catch (_) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cosmic-shell-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; }
    catch (_) { try { payload = { body: event.data?.text() || '' }; } catch (_) {} }
    const requested = String(payload.href || '/cosmic-features.html');
    let destination;
    try {
      destination = new URL(requested, self.location.origin);
      if (destination.origin !== self.location.origin) destination = new URL('/cosmic-features.html', self.location.origin);
    } catch (_) {
      destination = new URL('/cosmic-features.html', self.location.origin);
    }
    await self.registration.showNotification(String(payload.title || 'Cosmic notification').slice(0, 100), {
      body: String(payload.body || 'Open Cosmic to view your update.').slice(0, 180),
      icon: '/imgs/cosmic.png',
      badge: '/imgs/cosmic.png',
      tag: 'cosmic-' + String(payload.type || 'notification').replace(/[^a-z0-9_-]/gi, '').slice(0, 40),
      renotify: false,
      data: { href: destination.href }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let destination;
    try {
      destination = new URL(String(event.notification.data?.href || '/cosmic-features.html'), self.location.origin);
      if (destination.origin !== self.location.origin) destination = new URL('/cosmic-features.html', self.location.origin);
    } catch (_) {
      destination = new URL('/cosmic-features.html', self.location.origin);
    }
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        try {
          if ('navigate' in client) await client.navigate(destination.href);
          return await client.focus();
        } catch (_) {}
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(destination.href);
  })());
});

async function offlinePackNavigation(hit) {
  if (!/^text\/html\b/i.test(hit.headers.get('Content-Type') || '')) return hit;
  // Older installed packs get the early input guard without being re-downloaded.
  const headers = new Headers(hit.headers);
  headers.delete('Content-Length');
  headers.delete('Content-Encoding');
  return new Response(self.CosmicGameAudio.inject(self.CosmicOfflinePacks.addOfflineInputGuard(await hit.text())), {headers});
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // This server-configured launcher is never an offline shell or cached pack.
  if (/^\/apps\/cosmic-pr-xy\/(?:embed|launch)$/.test(url.pathname)) return;

  // The compact catalog filename is immutable within a build. Keep one
  // versioned Cache Storage entry so repeat visits avoid re-downloading JSON.
  if (url.pathname.endsWith('/pages/lessons/games-search-index.json') && /^[a-f0-9]{12}$/i.test(url.searchParams.get('build') || '')) {
    event.respondWith((async () => {
      const cache = await caches.open('cosmic-game-catalog-v1').catch(() => null);
      if (!cache) return fetch(event.request);
      const cached = await cache.match(event.request).catch(() => null);
      const verified = cached?.headers.get('X-Cosmic-Verified-Catalog') === '1';
      const bypass = event.request.cache === 'reload' || event.request.cache === 'no-store';
      if (verified && !bypass) return cached;
      if (cached && !verified) await cache.delete(event.request).catch(() => {});
      let response;
      try { response = await fetch(event.request); }
      catch (_) { return Response.error(); }
      if (response.ok && response.type === 'basic' && /application\/json/i.test(response.headers.get('Content-Type') || '') &&
          !/\bno-store\b/i.test(response.headers.get('Cache-Control') || '')) {
        try {
          const body = await response.clone().text();
          const index = JSON.parse(body);
          if (index?.schemaVersion === 1 && Array.isArray(index.games) && index.games.length > 0 &&
              index.games.length === Number(index.localCount) + Number(index.importedCount) &&
              index.games.every(game => game && typeof game.id === 'string' && game.id && typeof game.name === 'string' && game.name.trim() && typeof game.path === 'string' && game.path.trim())) {
            const headers = new Headers(response.headers);
            headers.set('X-Cosmic-Verified-Catalog','1');
            headers.delete('Content-Encoding');
            headers.delete('Content-Length');
            await cache.put(event.request, new Response(body, {headers}));
            const entries = await cache.keys();
            await Promise.all(entries.filter(entry => {
              const cachedUrl = new URL(entry.url);
              return cachedUrl.pathname === url.pathname && cachedUrl.searchParams.get('build') !== url.searchParams.get('build');
            }).map(entry => cache.delete(entry)));
          }
        } catch (_) {} // A malformed response or cache failure must not prevent retry.
      }
      return response;
    })());
    return;
  }

  // Native offline pack binary/asset entries (/.../ __cosmic_offline_pack__/...)
  if (url.pathname.includes('/__cosmic_offline_pack__/')) {
    event.respondWith((async () => {
      const packCache = await caches.open(PACK_CACHE);
      const hit = await packCache.match(event.request) ||
        await packCache.match(event.request, { ignoreSearch: true });
      if (hit) return hit;
      return new Response('Offline pack asset missing', { status: 404, statusText: 'Not Found' });
    })());
    return;
  }

  // Explicit offline pack launch (?cosmicOfflinePack=1) serves straight from PACK_CACHE
  // so installed packs play identically online, offline, or when hosted from synthetic paths.
  if (url.searchParams.get('cosmicOfflinePack') === '1') {
    event.respondWith((async () => {
      const packCache = await caches.open(PACK_CACHE);
      const entry = new URL(url);
      entry.searchParams.delete('cosmicOfflinePack');
      const hit = await packCache.match(entry.href) ||
        (!entry.searchParams.has('cosmicPackGeneration') && await packCache.match(entry.href, {ignoreSearch:true}));
      if (hit?.ok) return event.request.mode === 'navigate' ? offlinePackNavigation(hit) : hit;
      // A live page here would hide an incomplete install and stop working
      // as soon as the player disconnects. Explicit pack URLs are cache-only.
      if (event.request.mode === 'navigate') {
        return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Offline pack missing</title><h1>Offline pack missing</h1><p>Reconnect and reopen the pack to repair it, or reinstall it in Cosmic Studio.</p>', {
          status:503, headers:{'Content-Type':'text/html; charset=UTF-8'}
        });
      }
      return new Response('Offline pack asset missing', {status:404});
    })());
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      (isCommandCenterNav(url) ? fetch(event.request, { cache: 'no-cache' }) : fetch(event.request))
        .then(async response => {
          if (response.status === 401 || response.status === 403) {
            // Never replace a live access denial with an older cached page.
            if (isCommandCenterNav(url)) {
              try {
                const ccCache = await caches.open(COMMAND_CENTER_CACHE);
                await Promise.all(['./','./index.html','./offline-packs.html','./offline-packs'].map(path=>ccCache.delete(new URL(path,self.location.href).href,{ignoreSearch:true})));
              } catch (_) {}
            }
            return response;
          }
          if (isCommandCenterNav(url) && response.ok && response.type === 'basic' && response.headers.get('X-Cosmic-Study-Page') !== '1') {
            try {
              const ccCache = await caches.open(COMMAND_CENTER_CACHE);
              await ccCache.put(url.origin + url.pathname, response.clone());
            } catch (_) {}
            return response;
          }
          if (!response.ok && !isCommandCenterNav(url)) {
            const packCache = await caches.open(PACK_CACHE);
            const cachedPack = await packCache.match(event.request) ||
              await packCache.match(event.request, { ignoreSearch: true });
            if (cachedPack) return offlinePackNavigation(cachedPack);
          }
          return response;
        })
        .catch(async () => {
          // Only the Command Center and Offline Packs shells may reopen
          // without the network, plus explicitly installed games.
          if (isCommandCenterNav(url)) {
            const ccCache = await caches.open(COMMAND_CENTER_CACHE);
            const isPacks = normalizeCommandCenterPath(url.pathname) === '/offline-packs.html';
            const aliases = isPacks ? ['./offline-packs.html', './offline-packs'] : ['./index.html', './'];
            let cachedRoot = await ccCache.match(event.request, { ignoreSearch: true });
            for (const alias of aliases) {
              if (cachedRoot) break;
              cachedRoot = await ccCache.match(new URL(alias, self.location.href), { ignoreSearch: true });
            }
            if (cachedRoot) return offlineShellResponse(cachedRoot);
          } else {
            const packCache = await caches.open(PACK_CACHE);
            const cachedPack = await packCache.match(event.request) ||
              await packCache.match(event.request, { ignoreSearch: true });
            if (cachedPack) return offlinePackNavigation(cachedPack);
          }
          return caches.match(OFFLINE_URL);
        })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(async response => {
        if (isCommandCenterAsset(url) && response.ok && response.type === 'basic') {
          try {
            const ccCache = await caches.open(COMMAND_CENTER_CACHE);
            await ccCache.put(url.origin + url.pathname, response.clone());
          } catch (_) {}
          return response;
        }
        if (!response.ok) {
          const packCache = await caches.open(PACK_CACHE);
          const packHit = await packCache.match(event.request) ||
            await packCache.match(event.request, { ignoreSearch: true });
          if (packHit) return packHit;
        }
        return response;
      })
      .catch(async () => {
        const packCache = await caches.open(PACK_CACHE);
        const packHit = await packCache.match(event.request) ||
          await packCache.match(event.request, { ignoreSearch: true });
        if (packHit) return packHit;
        if (isCommandCenterAsset(url)) {
          const ccCache = await caches.open(COMMAND_CENTER_CACHE);
          const ccHit = await ccCache.match(event.request, { ignoreSearch: true });
          if (ccHit) return ccHit;
        }
        return caches.match(event.request).then(cached => cached || Response.error());
      })
  );
});
