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
