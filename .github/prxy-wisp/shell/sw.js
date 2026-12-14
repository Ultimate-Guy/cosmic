importScripts('/vendor/controller.sw.js','/proxy-port.js','/vendor/uv.bundle.js','/uv.config.js','/vendor/uv.sw.js');
const scope = new URL(self.registration.scope).pathname;
let engine, progress, framePrefix;

// The reference Controller SW owns install/activate and claims this shell.
// A scope is random and serves just one navigation attempt.
self.addEventListener('message', event => {
  if (event.source?.url !== location.origin + scope + 'shell.html' || event.data?.type !== 'configure' || progress) return;
  const {engine: choice, prefix} = event.data;
  if (choice === 'scramjet' && typeof prefix === 'string' && prefix.startsWith(`${scope}site/`) && event.ports.length === 1) {
    framePrefix = prefix;
    engine = $scramjetController;
    progress = event.ports[0];
  } else if (choice === 'ultraviolet' && event.ports.length === 2) {
    self.cosmicProxyClient = cosmicPortTransport(event.ports[0]);
    framePrefix = `${scope}site/`;
    engine = new UVServiceWorker();
    progress = event.ports[1];
  } else return;
  progress.postMessage('ready');
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(`${scope}site/`)) return;
  event.respondWith((async () => {
    const document = event.request.destination === 'iframe' || event.request.destination === 'document';
    try {
      if (!engine || !url.pathname.startsWith(framePrefix)) throw new Error('Inactive session');
      const response = engine === $scramjetController
        ? (engine.shouldRoute(event) ? await engine.route(event) : Response.error())
        : await engine.fetch(event);
      if (!response.status || (document && response.status >= 400)) throw new Error('Navigation failed');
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
