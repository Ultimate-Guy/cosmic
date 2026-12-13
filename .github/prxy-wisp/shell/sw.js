importScripts('/vendor/scramjet.all.js','/vendor/uv.bundle.js','/uv.config.js','/vendor/uv.sw.js');
const scope = new URL(self.registration.scope).pathname;
let engine, progress;
self.cosmicRedirects = new Map();
self.cosmicReferrers = new Map();
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

// A shell gets one port. A navigation scoped to a different attempt cannot
// silently reuse it, even if a Service Worker restarts or another tab opens.
self.addEventListener('message', event => {
  if (event.source?.url !== location.origin + scope + 'shell.html' || event.data?.type !== 'configure' || event.ports.length !== 2 || progress) return;
  const [transport, status] = event.ports;
  progress = status;
  event.waitUntil((async () => {
    try {
      self.cosmicProxyClient = {
        async fetch(input, options = {}) {
          const url = new URL(input), headers = Object.fromEntries(new Headers(options.headers));
          const body = options.body == null ? null : await new Response(options.body).arrayBuffer();
          const remote = await new Promise((resolve, reject) => {
            const channel = new MessageChannel();
            const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Transport timeout')); }, 9000);
            channel.port1.onmessage = ({data}) => { clearTimeout(timer); channel.port1.close(); data ? resolve(data) : reject(new Error('Transport failed')); };
            transport.postMessage({url:url.href, method:options.method || 'GET', headers, body},[channel.port2,...(body ? [body] : [])]);
          });
          const rawHeaders = remote.rawHeaders;
          const responseHeaders = new Headers();
          for (const [name, values] of Object.entries(rawHeaders)) for (const value of [].concat(values)) responseHeaders.append(name,value);
          const response = new Response([101,204,205,304].includes(remote.status) ? null : remote.body, {status:remote.status,statusText:remote.statusText,headers:responseHeaders});
          return Object.assign(response,{rawHeaders,finalURL:url.href});
        },
      };
      if (event.data.engine === 'scramjet') {
        self.cosmicScramjetConfig = event.data.scramjetConfig;
        const {ScramjetServiceWorker} = $scramjetLoadWorker();
        engine = new ScramjetServiceWorker();
        await engine.loadConfig();
      } else if (event.data.engine === 'ultraviolet') {
        engine = new UVServiceWorker();
      }
      if (!engine) throw new Error('Missing rewriter');
      progress.postMessage('ready');
    } catch { progress.postMessage('failed'); }
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname === `${scope}wasm.js` && engine?.config?.files?.wasm === url.pathname) {
    event.respondWith(engine.fetch(event));
    return;
  }
  if (!url.pathname.startsWith(`${scope}site/`)) return;
  event.respondWith((async () => {
    const document = event.request.destination === 'iframe' || event.request.destination === 'document';
    try {
      if (!engine) throw new Error('Inactive session');
      const response = await engine.fetch(event);
      if (document && response.status >= 400) throw new Error('Navigation failed');
      const headers = new Headers(response.headers);
      headers.set('Cache-Control','no-store');
      headers.set('Referrer-Policy','no-referrer');
      headers.set('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self' blob:; form-action 'self'; object-src 'none'; base-uri 'self'");
      if (document && response.ok) progress.postMessage('document');
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    } catch {
      if (document) progress?.postMessage('failed');
      return new Response('Proxy request failed',{status:502,headers:{'Cache-Control':'no-store'}});
    }
  })());
});
