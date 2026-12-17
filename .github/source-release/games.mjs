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
const geometryPlayPath='/play/v5';
const geometryPlaybackVersion='5';
const lfs='files/eaglercraft-26.2-r46-music.html';
// This port boots Emscripten on an isolated origin, before any Cosmic shell
// can catch a gamepad Permissions Policy exception. Keep native controls when
// allowed and treat denied access exactly like an unplugged controller.
function geometryDashPlayback() {
  const policy=typeof document==='undefined'?null:(document.permissionsPolicy||document.featurePolicy);
  let denied=false;
  try { denied=policy?.allowsFeature('gamepad')===false; } catch (_) {}
  for (const key of ['getGamepads','webkitGetGamepads']) {
    const prototype=Navigator.prototype;
    const receiver=typeof navigator==='undefined'?null:navigator;
    const native=receiver?.[key]??prototype[key];
    if (typeof native!=='function') continue;
    // Method syntax keeps Wrangler from injecting its Worker-only __name
    // helper into a function that is serialized into the browser document.
    const guarded={poll(){
        if(denied)return [];
        try { return Reflect.apply(native,this,arguments); }
        catch(error) {
          if(error?.name==='SecurityError'||error?.name==='NotAllowedError')return [];
          throw error;
        }
    }}.poll;
    for(const target of [prototype,receiver]) {
      if(!target) continue;
      try { Object.defineProperty(target,key,{configurable:true,writable:true,value:guarded}); } catch (_) {}
    }
  }
}

// Mute the port's mixer output, not the AudioContext clock or other tabs.
function geometryDashMute() {
  const button=document.getElementById('cosmic-gd-mute');
  let output;
  let muted=false;
  button.addEventListener('click',()=>{
    if (!output) {
      const master=window.Module?.__gdAudio?.master;
      const context=master?.context;
      if (!context) return;
      const gain=context.createGain();
      master.disconnect(context.destination);
      master.connect(gain);
      gain.connect(context.destination);
      output=gain;
    }
    muted=!muted;
    output.gain.value=muted?0:1;
    button.setAttribute('aria-pressed',String(muted));
    button.textContent=muted?'Unmute game':'Mute game';
  });
}

// Bound the initial CDN request: the boot loader cannot read any game data
// until it has this manifest, and an interrupted response can otherwise stall
// the loading screen. Retry the same manifest on the port's existing mirror.
async function cosmicGeometryManifest(url) {
  const mirror=__gdToRawUrl(url);
  let failure;
  for(const target of mirror?[url,mirror]:[url]) {
    try {
      const response=await fetch(target,{cache:'no-cache',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('Asset manifest HTTP '+response.status);
      const manifest=await response.json();
      if(!manifest?.wasm?.url||!manifest.loader?.url||!Array.isArray(manifest.data?.chunks)) {
        throw new Error('Invalid game asset manifest');
      }
      return manifest;
    } catch(error) {failure=error;}
  }
  throw new Error('Could not read the game download manifest: '+(failure?.message||'unavailable'));
}

// The child only tracks the shortcut key. The parent owns the mode and URL,
// and checks the exact sender before applying its local panic settings.
const geometryPanicBridge=`(()=>{
  if(!window.parent||window.parent===window)return;
  const origin='https://cosmicv2.v75ultimate.workers.dev';
  let key='';
  window.addEventListener('message',event=>{
    if(event.origin!==origin||event.source!==window.parent||event.data?.type!=='cosmic-geometry-panic-key')return;
    key=typeof event.data.key==='string'?event.data.key:'';
  });
  window.addEventListener('keydown',event=>{
    if(!event.isTrusted||event.repeat||event.isComposing||!key||event.key!==key)return;
    const target=event.target;
    if(target?.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(target?.tagName))return;
    event.preventDefault();event.stopImmediatePropagation();
    window.parent.postMessage({type:'cosmic-geometry-panic'},origin);
  },true);
  window.parent.postMessage({type:'cosmic-geometry-ready'},origin);
})();`;

export function prepareGeometryDash(html) {
  const manifestFetch="fetch('gd_assets.json?v=' + version(), {cache: 'no-cache'})";
  const manifestReader="cosmicGeometryManifest('gd_assets.json?v=' + version())";
  const parseManifest="\n      .then(function (r) { if (!r.ok) throw new Error('Asset manifest HTTP ' + r.status); return r.json(); })";
  if(html.split(manifestFetch+parseManifest).length!==2 || !html.includes('function __gdToRawUrl(')) {
    throw new Error('Unrecognized Webport asset loader');
  }
  html=html.replace(manifestFetch+parseManifest,manifestReader);
  // Drop the pinned fork's parallel guard and mute script; Cosmic owns both.
  html=html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi,(tag,code)=>
    code.includes('function gdSafeGetGamepads()')||code.includes('window.__gdIsMuted =')?'':tag
  ).replace(/^.*'<button type="button" data-gd-mute-toggle[^\n]*\n/gm,'');
  if(/gdSafeGetGamepads|__gdIsMuted|gdMuteBtn|data-gd-mute-toggle/.test(html))throw new Error('Unexpected Webport guard or mute markup');
  const guard='<script data-cosmic-gd-playback="1">('+geometryDashPlayback.toString()+')();'+cosmicGeometryManifest.toString()+geometryPanicBridge+'</script>';
  // The port hides its existing buttons. Reserve room for them without
  // letting the canvas overflow its stage on narrow or short screens.
  const controls=`<style data-cosmic-gd-controls>
    html body #midbar{display:flex!important;opacity:1;transform:none;padding-inline:8px;background:#101015}
    html body #stage{container-type:size}
    #cosmic-gd-mute{display:none;position:fixed;z-index:39;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));padding:7px 10px;border:1px solid #aaa;border-radius:6px;background:#161622;color:#fff;font:600 12px system-ui;cursor:pointer}
    body.playing #cosmic-gd-mute{display:block}
    #cosmic-gd-mute[aria-pressed="true"]{background:#fff;color:#161622}
    html body #stage #canvas{width:min(100cqw,calc(100cqh * 16 / 9));height:min(100cqh,calc(100cqw * 9 / 16))}
  </style>`;
  const mute='<button type="button" id="cosmic-gd-mute" data-noscramble aria-pressed="false">Mute game</button><script>('+geometryDashMute.toString()+')();</script>';
  const head=/<head\b[^>]*>\s*(?:<meta\s+charset=[^>]+>)?/i;
  if(!head.test(html)||!/<\/body>/i.test(html))throw new Error('Unrecognized Webport document');
  return html
    .replace(/<\/body>/i,tag=>mute+tag)
    .replace(head,tag=>tag+guard+controls)
    // Keep the explicit fullscreen button (and audio unlock); remove only the
    // port's automatic click on that button from its first-pointer handler.
    .replace(/if\(!document\.fullscreenElement\)\{var button=document\.getElementById\('fsBtn'\);if\(button\)button\.click\(\);\}/g,'')
    .replace('Click once to go fullscreen. Hold Esc to exit.','Use the fullscreen button to expand the game. Press Esc to exit.');
}

export function prepareGeometryServiceWorker(html) {
  // Keep saved levels and the WASM/data cache. Only replace the old shell and
  // require the Cosmic playback marker before saving a new offline document.
  const replacements=[
    ["const VERSION = 'v1';",`const VERSION = 'cosmic-v${geometryPlaybackVersion}';`],
    ["const CORE = ['/', '/index.html'];",`const CORE = ['${geometryPlayPath}'];`],
    ["if (url.pathname !== '/' && url.pathname !== '/index.html') return;","if (!CORE.includes(url.pathname) && url.pathname !== '/' && url.pathname !== '/index.html') return;"],
    ["return (await caches.match('/')) ||\n    (await caches.match('/index.html')) ||", "return (await (await caches.open(CACHE)).match(CORE[0])) ||"],
    ["if (res && res.ok)",`if (res?.ok && res.headers.get('X-Cosmic-GD-Playback') === '${geometryPlaybackVersion}')`],
    ["cache.put('/', res.clone())", "cache.put(CORE[0], res.clone())"],
    ['const cached = await caches.match(req);','const cached = await (await caches.open(CACHE)).match(req);']
  ];
  for (const [from,to] of replacements) {
    if(!html.includes(from))throw new Error('Unrecognized Webport offline shell');
    html=html.replaceAll(from,to);
  }
  return html;
}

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
  if (env.SOURCE==='geometry-dash'&&(!path||url.pathname===geometryPlayPath||['/play/v3','/play/v4'].includes(url.pathname))) path='index.html';
  if (!published.has(path)) return new Response(null,{status:404});
  const endpoint=path===lfs ? 'https://media.githubusercontent.com/media/' : 'https://raw.githubusercontent.com/';
  const target=endpoint+'Ultimate-Guy/'+source.repo+'/'+env.SOURCE_COMMIT+'/'+path;
  const headers={};
  const range=request.headers.get('Range');
  const geometryHtml=env.SOURCE==='geometry-dash'&&path==='index.html';
  if (!geometryHtml && range && /^bytes=\d+-\d*$/.test(range)) headers.Range=range;
  try {
    const upstream=await fetch(target,{method:request.method,headers,redirect:'manual'});
    if (!upstream.ok) return new Response(null,{status:upstream.status===404?404:502,headers:{'X-Cosmic-Upstream-Status':String(upstream.status)}});
    const output=new Headers({'Content-Type':MIME[path.split('.').at(-1)],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Cosmic-Source-Commit':env.SOURCE_COMMIT,'Cache-Control':'public, max-age=60'});
    if (geometryHtml) {
      output.set('X-Cosmic-GD-Playback',geometryPlaybackVersion);
      output.set('Cache-Control','no-store');
      return new Response(request.method==='HEAD'?null:prepareGeometryDash(await upstream.text()),{headers:output});
    }
    if(env.SOURCE==='geometry-dash'&&path==='sw.js') {
      output.set('Cache-Control','no-cache');
      const original=request.method==='HEAD'?null:await upstream.text();
      const worker=original===null?null:prepareGeometryServiceWorker(original);
      return new Response(worker,{headers:output});
    }
    for (const name of ['Accept-Ranges','Content-Range','Content-Length']) {
      const value=upstream.headers.get(name);
      if(value!==null && (name!=='Content-Length' || !upstream.headers.has('Content-Encoding'))) output.set(name,value);
    }
    return new Response(upstream.body,{status:upstream.status,headers:output});
  } catch (error) { console.error('Pinned game fetch failed',error?.name,error?.message);return new Response(null,{status:502,headers:{'X-Cosmic-Upstream-Status':'fetch-error'}}); }
}};
