// Separate public origin: never bind Cosmic assets, accounts, or secrets here.
const sources = {
  'geometry-dash': {repo:'Geometry-Dash-Webport', paths:new Set(['index.html','sw.js'])},
  dicestack: {repo:'dicestack', paths:new Set([
    'files/ebclient.html','files/eaglercraft-26.2-r46-music.html','files/Stratus_U2.html',
    'files/Reflex-0.0.2-1.8_WASM-GC_Offline_Download.html','files/astraclient.html',
    'files/Eaglercraft_1.14.4_WASM-GC_Offline_Download.html','files/EaglercraftX_1.16_WASM-GC_Offline_Download.html',
    'files/1.20.6-wasm.html','files/1.21.11-wasm.html','files/26.2.html','files/26.3.html',
    'files/PrecisionOffline.html','ChromiumClient/ChromiumLauncher.html','ChromiumClient/chromium-packs.js',
    'ChromiumClient/presets-info.js','ChromiumClient/Chromium-Client-performance.html',
    'ChromiumClient/Chromium-Client-shaders.html','ChromiumClient/Chromium-Client-vanilla.html',
    'files/liquid-glass-wallpaper.png','liquid-glass.css','liquid-glass.js','minimal-glass.css',
    'glass-mode.js','styles.css','theme.js','visitor-stats.js'
  ])},
};
const MIME={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png'};
const lfs='files/eaglercraft-26.2-r46-music.html';
export default {async fetch(request,env) {
  const source=sources[env.SOURCE];
  const url=new URL(request.url);
  if (!['GET','HEAD'].includes(request.method) || !Object.hasOwn(sources,env.SOURCE) || !/^[0-9a-f]{40}$/.test(env.SOURCE_COMMIT)) return new Response(null,{status:404});
  let published;
  try {published=new Set(JSON.parse(env.SOURCE_PATHS).filter(path=>source.paths.has(path)));}
  catch {return new Response(null,{status:503});}
  if (url.pathname==='/__cosmic_revision') return Response.json({source:env.SOURCE,commit:env.SOURCE_COMMIT,release:env.SOURCE_RELEASE,paths:[...published]},{headers:{'Cache-Control':'no-store'}});
  let path;
  try { path=decodeURIComponent(url.pathname.slice(1)); } catch { return new Response(null,{status:400}); }
  if (!path && env.SOURCE==='geometry-dash') path='index.html';
  if (!published.has(path)) return new Response(null,{status:404});
  const endpoint=path===lfs ? 'https://media.githubusercontent.com/media/' : 'https://raw.githubusercontent.com/';
  const target=endpoint+'Ultimate-Guy/'+source.repo+'/'+env.SOURCE_COMMIT+'/'+path;
  const headers={};
  const range=request.headers.get('Range');
  if (range && /^bytes=\d+-\d*$/.test(range)) headers.Range=range;
  try {
    const upstream=await fetch(target,{method:request.method,headers,redirect:'manual'});
    if (!upstream.ok) return new Response(null,{status:upstream.status===404?404:502,headers:{'X-Cosmic-Upstream-Status':String(upstream.status)}});
    const output=new Headers({'Content-Type':MIME[path.split('.').at(-1)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Cosmic-Source-Commit':env.SOURCE_COMMIT,'Cache-Control':'public, max-age=60'});
    for (const name of ['Accept-Ranges','Content-Range','Content-Length']) {
      const value=upstream.headers.get(name);
      if(value!==null && (name!=='Content-Length' || !upstream.headers.has('Content-Encoding'))) output.set(name,value);
    }
    return new Response(upstream.body,{status:upstream.status,headers:output});
  } catch (error) { console.error('Pinned game fetch failed',error?.name,error?.message);return new Response(null,{status:502,headers:{'X-Cosmic-Upstream-Status':'fetch-error'}}); }
}};
