const CACHE = 'cosmic-shell-v10';
const OFFLINE_URL = './offline.html';
const STATIC_ASSETS = [OFFLINE_URL];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('cosmic-shell-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // The compact catalog filename is immutable within a build. Keep one
  // versioned Cache Storage entry so repeat visits avoid re-downloading JSON.
  if (url.pathname.endsWith('/pages/lessons/games-search-index.json') && /^[a-f0-9]{12}$/i.test(url.searchParams.get('build') || '')) {
    event.respondWith((async () => {
      const cache = await caches.open('cosmic-game-catalog-v1');
      const cached = await cache.match(event.request);
      if (cached) return cached;
      try {
        const response = await fetch(event.request);
        if (response.ok && response.type === 'basic') {
          await cache.put(event.request, response.clone());
          const entries = await cache.keys();
          await Promise.all(entries.filter(entry => {
            const cachedUrl = new URL(entry.url);
            return cachedUrl.pathname === url.pathname && cachedUrl.searchParams.get('build') !== url.searchParams.get('build');
          }).map(entry => cache.delete(entry)));
        }
        return response;
      } catch (_) {
        return await cache.match(event.request) || Response.error();
      }
    })());
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(event.request, { cache: 'no-store' }))
        .catch(async () => {
          // Prefer an explicitly installed offline game entry before the
          // generic offline page. This makes the Studio's opt-in pack cache
          // useful for same-origin game navigations while offline.
          const cachedEntry = await caches.match(event.request);
          return cachedEntry || caches.match(OFFLINE_URL);
        })
    );
    return;
  }

  event.respondWith(
    fetch(new Request(event.request, { cache: 'no-store' }))
      .catch(() => caches.match(event.request).then(cached => cached || Response.error()))
  );
});
