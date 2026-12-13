// Publish the pinned frontend only. No auth/API routes or streaming proxies.
const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const track=/^\/track\/tracks\/(?:\d{1,25}|x:[A-Za-z0-9_-]{1,128})$/;
const search=/^\/search\/[^/]{1,1440}$/;
export default {async fetch(request,env) {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const url=new URL(request.url);
  if (url.pathname==='/__cosmic_revision') return Response.json({source:'music',commit:env.SOURCE_COMMIT,release:env.SOURCE_RELEASE,features:['listening-panel-v1']},{headers:{'Cache-Control':'no-store'}});
  const panel=url.searchParams.get('cosmic')==='panel' && (url.pathname==='/' || track.test(url.pathname) || search.test(url.pathname));
  const response=await env.ASSETS.fetch(panel ? new Request(new URL('/',url),{method:request.method}) : request);
  const headers=new Headers(response.headers);
  headers.set('X-Cosmic-Source-Commit',env.SOURCE_COMMIT);
  headers.set('X-Robots-Tag','noindex');
  headers.set('Referrer-Policy','no-referrer');
  if (!panel) {
    headers.set('X-Frame-Options','DENY');
    return new Response(response.body,{status:response.status,headers});
  }
  headers.delete('X-Frame-Options');
  headers.set('Content-Security-Policy',`frame-ancestors 'self' ${cosmic}; object-src 'none'`);
  headers.set('Cache-Control','no-store');
  headers.delete('Content-Length');
  const page=new Response(response.body,{status:response.status,headers});
  if (!response.ok || request.method==='HEAD') return page;
  // Vite's relative bundle paths otherwise resolve under /track/tracks/.
  // Compact chrome is only applied in the panel, not on the standalone host.
  return new HTMLRewriter().on('head',{
    element(head) {
      head.prepend('<base href="/"><style>.sidebar,.sidebar-toggle,.sidebar-logo,#sidebar-overlay{display:none!important}.main-content{margin-inline:0!important;min-width:0!important}.now-playing-bar{max-width:100vw}</style>',{html:true});
    }
  }).transform(page);
}};
