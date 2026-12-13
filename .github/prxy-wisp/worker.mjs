// Deploy separately from Cosmic with shell assets only. The session prefix is
// random and does not carry the destination or member token.
export default {async fetch(request, env) {
  const url = new URL(request.url);
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  let parent;
  try {
    parent = new URL(env.COSMIC_PARENT_ORIGIN);
    if (parent.protocol !== 'https:' || parent.hostname === url.hostname || parent.origin !== env.COSMIC_PARENT_ORIGIN) throw new Error();
  } catch { return new Response('Isolated runtime not configured',{status:503}); }
  const staticFile = url.pathname.match(/^\/session\/[a-f0-9-]{36}\/(shell\.html|sw\.js|wasm\.js)$/)?.[1];
  if (!staticFile && !/^\/(?:shell\.js|uv\.config\.js|vendor\/[a-z0-9.-]+)$/.test(url.pathname)) return new Response(null,{status:404});
  if (staticFile) url.pathname = staticFile === 'wasm.js' ? '/vendor/scramjet.wasm.wasm' : '/' + staticFile;
  url.search = '';
  const response = await env.ASSETS.fetch(new Request(url,{method:request.method}));
  const headers = new Headers(response.headers);
  headers.set('Cache-Control','no-store');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('Referrer-Policy','no-referrer');
  if (staticFile === 'shell.html') headers.set('Content-Security-Policy', `default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; frame-src 'self'; worker-src 'self'; connect-src 'self'; frame-ancestors ${parent.origin}; base-uri 'none'; form-action 'none'`);
  return new Response(response.body,{status:response.status,headers});
}};
