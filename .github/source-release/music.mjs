// Publish only the prebuilt frontend. No auth/API routes or streaming proxies.
export default {async fetch(request,env) {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
  const url=new URL(request.url);
  if (url.pathname==='/__cosmic_revision') return Response.json({source:'music',commit:env.SOURCE_COMMIT,release:env.SOURCE_RELEASE},{headers:{'Cache-Control':'no-store'}});
  const response=await env.ASSETS.fetch(request);
  const headers=new Headers(response.headers);
  headers.set('X-Cosmic-Source-Commit',env.SOURCE_COMMIT);
  headers.set('X-Robots-Tag','noindex');
  headers.set('Referrer-Policy','no-referrer');
  headers.set('X-Frame-Options','DENY');
  return new Response(response.body,{status:response.status,headers});
}};
