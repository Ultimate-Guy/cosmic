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
// These origins are distinct but same-site so the Studio frame and standalone
// game can use the same browser storage without sharing Cosmic credentials.
const geometryStudioOrigin='https://cosmicv2.v75ultimate.workers.dev';
const geometryOffline = {
  install:'/offline-install',
  bridgeCache:'gd-cosmic-pack-bridge-v1',
  play:'/play/v5?offline=1',
  manifest:'/__cosmic_gd_offline_manifest',
  cache:'gdwasm-assets',
  shell:'gd-shell-cosmic-v5',
  build:'9274beaaad27e3fbd46ebce7',
  pin:'4fd7c3c3176cf4063174cc467135772231c847c6',
  manifestDigest:'657840ebbcb7b1ac80548ab30849eb737d28dab4767560c1f954d39f5c7466f6',
  // The pinned distribution's WASM differs from its upstream manifest entry.
  wasmBytes:29109564,
  wasmDigest:'340d3a1aeb91120d1ff9d73688e193c25134222aba91e7c90a75d96b18929efb'
};

// Runs on the game's isolated storage origin, either from a legacy bookmark
// or in a background Studio frame. The bridge manages the download without exposing its storage to Cosmic.
function geometryInstall(config, studioOrigin) {
  const button=document.querySelector('#install'), progress=document.querySelector('progress');
  const status=document.querySelector('#status'), play=document.querySelector('#play');
  const cdn='https://cdn.jsdelivr.net/gh/Ale7208/geometry-dash-wasm@'+config.pin+'/';
  const raw='https://raw.githubusercontent.com/Ale7208/geometry-dash-wasm/'+config.pin+'/';
  const read=async(file,validate)=>{
    let failure;
    for(const root of [cdn,raw]){
      try{
        const response=await fetch(root+file,{credentials:'omit',signal:AbortSignal.timeout(45000)});
        if(!response.ok)throw new Error('HTTP '+response.status);
        const bytes=await response.arrayBuffer();
        if(!await validate(bytes))throw new Error('unexpected size or content');
        return bytes;
      }catch(error){failure=error;}
    }
    throw new Error('Could not download '+file.split('/').pop()+': '+failure.message);
  };
  const shellKey=manifest=>typeof manifest?.cosmicShell==='string' && manifest.cosmicShell.startsWith(config.play+'&release=') ? manifest.cosmicShell : config.play;
  const valid=async(cache,manifest)=>{
    if(manifest?.build!==config.build || !Array.isArray(manifest.data?.chunks))return false;
    const cached=await Promise.all([manifest.loader,manifest.wasm,...manifest.data.chunks].map(entry=>cache.match(entry.url)));
    return cached.length===79 && cached.every(Boolean) && !!await (await caches.open(config.shell)).match(shellKey(manifest));
  };
  const check=async()=>{
    const cache=await caches.open(config.cache);
    const manifest=await (await cache.match(config.manifest))?.json();
    if(await valid(cache,manifest)){
      play.hidden=false;progress.value=100;status.textContent='Installed. You can disconnect and play.';
      return {files:79,revision:manifest.cosmicRevision||'',bytes:[manifest.loader,manifest.wasm,...manifest.data.chunks].reduce((sum,e)=>sum+e.compressedSize,0)};
    }
    return null;
  };
  const notify=(state,message,percent,pack)=>{
    if(studioOrigin)parent.postMessage({type:'cosmic-geometry-install',state,message,percent,pack},studioOrigin);
  };
  const update=(state,message,percent)=>{
    status.textContent=message;
    if(Number.isFinite(percent))progress.value=percent;
    notify(state,message,percent);
  };
  if(!studioOrigin)check().catch(()=>{});
  const install=async(refresh=false)=>{
    if(button.disabled)return;
    button.disabled=true;play.hidden=true;
    update('progress','Checking storage and opening the game manifest…',0);
    try{
      if(refresh){
        const existing=await check();
        if(existing?.revision===config.revision){notify('unchanged');return;}
      }
      if(!('serviceWorker'in navigator) || typeof DecompressionStream!=='function')throw new Error('This browser cannot install this game offline.');
      try{await navigator.storage.persist();}catch(_){}
      const manifestData=await read('gd_assets.json',async bytes=>{
        const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        return Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')===config.manifestDigest;
      });
      const manifest=JSON.parse(new TextDecoder().decode(manifestData));
      const entries=[manifest.loader,manifest.wasm,...manifest.data.chunks];
      if(manifest.build!==config.build||entries.length!==79 || entries.some(e=>!/^payload\/(loader|wasm|data)-[0-9a-f]{24}\.gz$/.test(e.url)||!Number.isSafeInteger(e.compressedSize)||e.compressedSize<2))throw new Error('Unrecognized Geometry Dash build.');
      manifest.wasm.compressedSize=config.wasmBytes;
      const cache=await caches.open(config.cache);
      let bytesSaved=0,done=0;
      const total=entries.reduce((sum,e)=>sum+e.compressedSize,0);
      // Sequential writes keep memory bounded. Already saved chunks are reused
      // on retry; the manifest is not published until every write succeeds.
      for(const entry of entries){
        const file=entry.url;entry.url=cdn+file;
        const old=await cache.match(entry.url);
        if(old?.headers.get('X-Cosmic-GD-Bytes')!==String(entry.compressedSize)){
          const bytes=await read(file,async buffer=>{
            const prefix=new Uint8Array(buffer,0,Math.min(buffer.byteLength,2));
            if(prefix[0]!==31 || prefix[1]!==139 || buffer.byteLength!==entry.compressedSize)return false;
            if(entry!==manifest.wasm)return true;
            const sum=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
            return Array.from(sum,b=>b.toString(16).padStart(2,'0')).join('')===config.wasmDigest;
          });
          await cache.put(entry.url,new Response(bytes,{headers:{'Content-Type':'application/octet-stream','X-Cosmic-GD-Bytes':String(entry.compressedSize)}}));
        }
        bytesSaved+=entry.compressedSize;done++;
        update('progress',`Saving ${done} of ${entries.length} files · ${(bytesSaved/1048576).toFixed(1)} of ${(total/1048576).toFixed(1)} MiB`,95*bytesSaved/total);
      }
      update('progress','Verifying downloads and preparing offline playback…',96);
      const shell=await fetch(config.play+'&download=1',{cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!shell.ok || shell.headers.get('X-Cosmic-GD-Offline')!==config.build ||
        shell.headers.get('X-Cosmic-GD-Release')!==config.revision)throw new Error('The offline game shell is not available.');
      const shellCache=await caches.open(config.shell);
      const previous=await (await cache.match(config.manifest))?.json();
      const entry=config.play+'&release='+encodeURIComponent(config.revision);
      manifest.cosmicShell=entry;
      manifest.cosmicRevision=config.revision;
      await shellCache.put(entry,shell);
      if(!await valid(cache,manifest))throw new Error('Browser storage did not retain all the files.');
      // The existing worker may only understand the old fixed shell cache key.
      // Register a release-specific URL and require that exact worker before
      // publishing the pointer or removing the legacy shell.
      const workerUrl=new URL('/sw.js?offline='+config.build+'&bridge=1&release='+encodeURIComponent(config.revision),location.origin).href;
      const registration=await navigator.serviceWorker.register(workerUrl,{updateViaCache:'none'});
      const worker=[registration.installing,registration.waiting,registration.active].find(candidate=>candidate?.scriptURL===workerUrl);
      if(!worker)throw new Error('Updated offline worker unavailable.');
      if(worker.state!=='activated')await new Promise((resolve,reject)=>{
        const signal=AbortSignal.timeout(30000);
        signal.addEventListener('abort',()=>reject(new Error('Offline worker did not start.')),{once:true});
        worker.addEventListener('statechange',()=>{if(worker.state==='activated')resolve();if(worker.state==='redundant')reject(new Error('Offline worker install failed.'));},{signal});
        if(worker.state==='activated')resolve();
      });
      // Commit the shell and payload set together with one manifest write.
      await cache.put(config.manifest,Response.json(manifest));
      if(previous && shellKey(previous)!==entry)await shellCache.delete(shellKey(previous)).catch(()=>{});
      if(studioOrigin){
        try{
          const bridge=config.install+'?studio=1';
          const response=await fetch(bridge,{cache:'no-store',signal:AbortSignal.timeout(8000)});
          if(response.ok)await (await caches.open(config.bridgeCache)).put(bridge,response);
        }catch(_){}
      }
      const pack=await check();
      if(!pack)throw new Error('Browser storage did not retain all the files.');
      notify('installed','Real Geometry Dash is installed. Local levels can be played offline.',100,pack);
    }catch(error){
      update('error','Installation incomplete. '+(error.name==='QuotaExceededError'?'Free device storage and try again.':error.message+' Retry to resume.'));
    }finally{button.disabled=false;}
  };
  button.onclick=()=>install();
  if(studioOrigin && parent!==window){
    function start(event){
      if(event.origin!==studioOrigin || event.source!==parent)return;
      const type=event.data?.type;
      if(!['cosmic-geometry-install-start','cosmic-geometry-pack-status','cosmic-geometry-pack-remove','cosmic-geometry-pack-refresh'].includes(type))return;
      removeEventListener('message',start);
      if(type==='cosmic-geometry-install-start'||type==='cosmic-geometry-pack-refresh'){void install(type==='cosmic-geometry-pack-refresh');return;}
      void (async()=>{
        try{
          if(type==='cosmic-geometry-pack-status'){
            notify('status',undefined,undefined,await check());
            return;
          }
          const cache=await caches.open(config.cache);
          const manifest=await (await cache.match(config.manifest))?.json();
          // Remove only this pack's shell and recorded payloads, never game saves.
          for(const entry of await cache.keys()){
            if(/^https:\/\/cdn\.jsdelivr\.net\/gh\/Ale7208\/geometry-dash-wasm@[a-f0-9]{40}\/payload\/(loader|wasm|data)-[a-f0-9]{24}\.gz$/.test(entry.url))await cache.delete(entry);
          }
          await cache.delete(config.manifest);
          const shellCache=await caches.open(config.shell);
          await shellCache.delete(shellKey(manifest));
          await shellCache.delete(config.play);
          notify('removed');
        }catch(error){notify('error',error.message);}
      })();
    }
    addEventListener('message',start);
    notify('ready');
  }
}

function geometryInstallPage(studioOrigin, revision) {
  // Wrangler may preserve function names in the serialized browser code.
  // Supply its identity helper inside the script, not on the page global.
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Real Geometry Dash offline installer</title><style>body{background:#101015;color:#fff;font:16px system-ui;max-width:650px;margin:10vh auto;padding:0 18px}button,a{font:inherit}a{color:#9ee8ff}progress{display:block;width:100%;margin:18px 0}</style><h1>Real Geometry Dash</h1><p>Download the game files once, without opening the game. Allow roughly 300 MiB of storage. Offline play supports local levels; online levels and custom songs still need a connection.</p><button id="install" type="button">Install offline pack</button><progress value="0" max="100"></progress><p id="status" role="status">Keep this tab open while downloading.</p><a id="play" href="${geometryOffline.play}" hidden>Play offline</a><script>((__name)=>{(${geometryInstall.toString()})(${JSON.stringify({...geometryOffline,revision})},${JSON.stringify(studioOrigin)});})(fn=>fn);</script></html>`;
}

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
function geometryDashMute(parentOrigin) {
  const button=document.getElementById('cosmic-gd-mute');
  let output, muted=false;
  function apply(){
    if (!output) {
      const master=window.Module?.__gdAudio?.master;
      const context=master?.context;
      if (!context) return false;
      const gain=context.createGain();
      master.disconnect(context.destination);
      master.connect(gain);
      gain.connect(context.destination);
      output=gain;
    }
    output.gain.value=muted?0:1;
    return true;
  }
  function set(value){
    muted=value;
    apply();
    button.setAttribute('aria-pressed',String(muted));
    button.textContent=muted?'🔇':'🔊';
    button.title=muted?'Unmute game sound':'Mute game sound';
  }
  // The surrounding Offline Packs player owns the only toggle when embedded.
  window.addEventListener('message',event=>{
    if(parent===window||event.source!==parent||event.origin!==parentOrigin||event.data?.type!=='cosmic-game-audio')return;
    button.style.display='none';
    set(event.data.muted===true);
    parent.postMessage({type:'cosmic-game-audio-ready'},parentOrigin);
  });
  const ready=setInterval(()=>{if(apply())clearInterval(ready);},250);
  button.addEventListener('click',()=>set(!muted));
}

// Bound the initial CDN request: the boot loader cannot read any game data
// until it has this manifest, and an interrupted response can otherwise stall
// the loading screen. Retry the same manifest on the port's existing mirror.
async function cosmicGeometryManifest(url) {
  if(typeof location!=='undefined' && new URLSearchParams(location.search).get('offline')==='1') {
    const saved=await (await caches.open('gdwasm-assets')).match(new URL('/__cosmic_gd_offline_manifest',location.origin));
    if(!saved)throw new Error('Offline files are missing. Reconnect and install Real Geometry Dash in Cosmic Studio.');
    return saved.json();
  }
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

// Keep the Webport's original storage origin, database names and save format.
// Only patch the reviewed shell; never clear saves to recover from a boot error.
function prepareGeometryProgress(html) {
  const replace=(from,to)=>{
    if(html.split(from).length!==2)throw new Error('Unrecognized Geometry Dash save shell');
    html=html.replace(from,()=>to);
  };
  replace('\nclearLegacyBackupKeys();\nfunction gdProfileName', '\n// Preserve earlier local saves as well as IndexedDB backups.\nfunction gdProfileName');
  replace('window.gdLoadRestoreDone(restoreCount, restoreBytes, restoreFailed);',
    'window.__cosmicGdRestoreFailed = restoreFailed;\nwindow.gdLoadRestoreDone(restoreCount, restoreBytes, restoreFailed);');
  replace("say('[persist] restore transaction failed for ' + k + ': ' + e);", "restoreFailed = true; say('[persist] restore transaction failed for ' + k + ': ' + e);");
  replace("say('[persist] restore read ' + k + ': ' + g.error);", "restoreFailed = true; say('[persist] restore read ' + k + ': ' + g.error);");
  replace("} catch (e) { say('[persist] restore ' + k + ': ' + e); }", "} catch (e) { restoreFailed = true; say('[persist] restore ' + k + ': ' + e); }");
  // Settings-triggered reloads must not proceed after a refused or failed write.
  replace(`await Promise.all([
        Promise.resolve(gdPersist()),
        Promise.resolve(performSave())
      ]);`, `gdPersist();
      if (!await performSave()) throw new Error('The game could not confirm a save.');`);
  replace('window.__gdSavesRestored = true;', `try {
  if (!Module.FS.analyzePath('/AppData').exists) Module.FS.mkdir('/AppData');
} catch (error) {
  window.__cosmicGdRestoreFailed = true;
  console.error('Could not prepare Geometry Dash save directory:', error);
}
window.__gdSavesRestored = true;`);
  const saveStart=html.indexOf('function performSave() {');
  const scheduleStart=html.indexOf('function scheduleSave(now, allowInLevel) {');
  if(saveStart<0||scheduleStart<saveStart)throw new Error('Unrecognized Geometry Dash save scheduler');
  html=html.slice(0,saveStart)+`function performSave() {
if (window.__gdProgressMutation || !window.__gdRuntimeReady || !window.__gdSavesRestored ||
    !window.__gdGotFrame || window.__cosmicGdRestoreFailed || window.gdInLevel === true ||
    document.getElementById('errOverlay')?.classList.contains('on')) return Promise.resolve(false);
if (gdSavePromise) {
gdSavePending = true;
return gdSavePromise;
}
function runSave() {
gdSavePending = false;
gdSavePromise = Promise.resolve().then(async function () {
if (window.gdInLevel === true || window.__gdProgressMutation ||
    document.getElementById('errOverlay')?.classList.contains('on')) return false;
if (typeof Module._gd_request_save !== 'function') return false;
Module._gd_request_save();
const result = await saveAppData();
if (result) gdLastSave = Date.now();
return result;
}).catch(function (error) {
console.error('Failed to save Geometry Dash progress:', error);
return false;
}).then(function (result) {
gdSavePromise = null;
if (gdSavePending) return runSave();
return result;
});
return gdSavePromise;
}
return runSave();
}
`+html.slice(scheduleStart);
  replace('Date.now() - gdLastSave < 180000','Date.now() - gdLastSave < 25000');
  replace('if (window.gdInLevel !== true && gdDeferredLevelSave)\nscheduleSave(true, false);',
    "if (window.gdInLevel !== true && !/[?&]noauto(?:=|&|$)/.test(location.search)) scheduleSave(true, false);");
  replace('if (document.hidden) scheduleSave(true, true);','if (document.hidden) scheduleSave(true, false);');
  // Check the real write result. A partially read/failed restore must never
  // turn missing files into an instruction to delete a previous save.
  replace('var fs = Module.FS, files = [], paths = Object.create(null);','var fs = Module.FS, files = [], paths = Object.create(null), writeFailed = false;');
  replace('var signature = fileSignature(stat);',
    'var signature = fileSignature(stat);\nif (gdProfileName(normalizedKey) && !signature.size) { writeFailed = true; continue; }');
  replace('if (sameSignature(gdSaveSignatures[normalizedKey], signature)) {',
    'if (!gdProfileName(normalizedKey) && sameSignature(gdSaveSignatures[normalizedKey], signature)) {');
  replace("console.error('Failed to read saved file ' + file.key + ':', e);\ncontinue;", "console.error('Failed to read saved file ' + file.key + ':', e);\nwriteFailed = true; continue;");
  replace("console.error('Failed to save AppData file ' + file.key + ':', e);", "console.error('Failed to save AppData file ' + file.key + ':', e);\nwriteFailed = true;");
  const deletionStart=html.indexOf('for (var ki = 0; ki < savedKeys.length; ++ki) {');
  const deletionEnd=html.indexOf("say('[persist] saved '",deletionStart);
  if(deletionStart<0||deletionEnd<deletionStart)throw new Error('Unrecognized Geometry Dash storage cleanup');
  html=html.slice(0,deletionStart)+html.slice(deletionEnd);
  replace("written.join(', '));\ndb.close();", "written.join(', '));\ndb.close();\nreturn !writeFailed && gdBackupSpecs().some(function (spec) { return paths[spec.key]; });");
  replace("document.getElementById('saveBtn').addEventListener('click', function (e) {\ne.preventDefault(); e.stopPropagation();\nif (!window.__gdRuntimeReady) return;\nscheduleSave(true);\nthis.textContent = 'Save requested';\nvar button = this; setTimeout(function () { button.textContent = 'Save progress'; }, 3000);\n});",`var cosmicSaveButton = document.getElementById('saveBtn');
var cosmicSaveStatus = document.createElement('span');
cosmicSaveStatus.setAttribute('role','status');
cosmicSaveStatus.setAttribute('data-noscramble','');
cosmicSaveStatus.id = 'cosmic-gd-save-status';
cosmicSaveButton.after(cosmicSaveStatus);
var cosmicSaveOnExit = false;
async function cosmicSaveFromButton() {
if (!window.__gdGotFrame) { cosmicSaveStatus.dataset.state = 'not-ready'; cosmicSaveStatus.textContent = 'The game has not finished loading.'; return; }
if (window.gdInLevel === true) {
cosmicSaveOnExit = true;
cosmicSaveStatus.dataset.state = 'queued';
cosmicSaveStatus.textContent = 'Will save when you leave the level.';
return;
}
cosmicSaveOnExit = false;
if (gdSaveTimer) { clearTimeout(gdSaveTimer); gdSaveTimer = null; }
cosmicSaveButton.disabled = true;
cosmicSaveStatus.dataset.state = 'saving';
cosmicSaveStatus.textContent = 'Saving…';
try {
var saved = await performSave();
cosmicSaveStatus.dataset.state = saved ? 'saved' : 'failed';
cosmicSaveStatus.textContent = saved ? 'Progress saved on this device.' : 'Could not confirm a save. Try again from the main menu.';
} finally { cosmicSaveButton.disabled = false; }
}
cosmicSaveButton.addEventListener('click', function (event) {
event.preventDefault(); event.stopPropagation(); void cosmicSaveFromButton();
});
window.addEventListener('gd-inlevel', function () {
if (window.gdInLevel !== true && cosmicSaveOnExit) void cosmicSaveFromButton();
});`);
  return html;
}

export function prepareGeometryDash(html) {
  const manifestFetch="fetch('gd_assets.json?v=' + version(), {cache: 'no-cache'})";
  const manifestReader="cosmicGeometryManifest('gd_assets.json?v=' + version())";
  const parseManifest="\n      .then(function (r) { if (!r.ok) throw new Error('Asset manifest HTTP ' + r.status); return r.json(); })";
  if(html.split(manifestFetch+parseManifest).length!==2 || !html.includes('function __gdToRawUrl(')) {
    throw new Error('Unrecognized Webport asset loader');
  }
  html=html.replace(manifestFetch+parseManifest,manifestReader);
  if(html.includes('id="saveBtn"')) html=prepareGeometryProgress(html);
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
    html body #stage{container-type:size;min-width:0;min-height:0;overflow:hidden}
    #cosmic-gd-mute{display:none;position:fixed;z-index:39;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));padding:7px 10px;border:1px solid #aaa;border-radius:6px;background:#161622;color:#fff;font:600 12px system-ui;cursor:pointer}
    body.playing #cosmic-gd-mute{display:block}
    #cosmic-gd-mute[aria-pressed="true"]{background:#fff;color:#161622}
    html body #stage #canvas{display:block;flex:none;box-sizing:border-box;width:min(100cqw,calc(100cqh * 16 / 9));height:min(100cqh,calc(100cqw * 9 / 16));object-fit:contain}
    html body #stage #canvas:fullscreen{width:100%;height:100%;object-fit:contain;background:#000}
  </style>`;
  const mute='<button type="button" id="cosmic-gd-mute" data-noscramble aria-pressed="false" aria-label="Mute game sound" title="Mute game sound">🔊</button><script data-cosmic-gd-audio>((__name)=>{('+geometryDashMute.toString()+')('+JSON.stringify(geometryStudioOrigin)+');})(fn=>fn);</script>';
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
    ["if (url.pathname !== '/' && url.pathname !== '/index.html') return;",`if (!CORE.includes(url.pathname) && url.pathname !== '/' && url.pathname !== '/index.html' && !(url.pathname === ${JSON.stringify(geometryOffline.install)} && url.search === '?studio=1' && req.mode === 'navigate')) return;`],
    ["return (await caches.match('/')) ||\n    (await caches.match('/index.html')) ||", "return (await (await caches.open(CACHE)).match(CORE[0])) ||"],
    ["if (res && res.ok)",`if (res?.ok && res.headers.get('X-Cosmic-GD-Playback') === '${geometryPlaybackVersion}')`],
    ["cache.put('/', res.clone())", "cache.put(CORE[0], res.clone())"],
    ["cache.put(CORE[0], res.clone()).catch", "if (!url.searchParams.has('offline')) cache.put(CORE[0], res.clone()).catch"],
    ['const cached = await caches.match(req);','const cached = await (await caches.open(CACHE)).match(req);']
  ];
  for (const [from,to] of replacements) {
    if(!html.includes(from))throw new Error('Unrecognized Webport offline shell');
    html=html.replaceAll(from,to);
  }
  const branch="  if (req.mode === 'navigate') {";
  if(!html.includes(branch))throw new Error('Webport shell has no navigation handler');
  return html.replace(branch,`  if (req.mode === 'navigate' && url.pathname === ${JSON.stringify(geometryOffline.install)} && url.search === '?studio=1') {
    event.respondWith((async()=>{
      const cache = await caches.open(${JSON.stringify(geometryOffline.bridgeCache)});
      try {
        const response = await fetch(req, {signal:AbortSignal.timeout(6000)});
        if(response.ok) await cache.put(req, response.clone()).catch(()=>{});
        return response;
      } catch (_) {
        return (await cache.match(req)) || Response.error();
      }
    })());
    return;
  }
  if (req.mode === 'navigate' && url.pathname === ${JSON.stringify(geometryPlayPath)} && url.searchParams.get('offline') === '1' && url.searchParams.get('download') !== '1') {
    event.respondWith((async()=>{
      const base = ${JSON.stringify(geometryOffline.play)};
      const manifest = await (await (await caches.open(${JSON.stringify(geometryOffline.cache)})).match(${JSON.stringify(geometryOffline.manifest)}))?.json().catch(()=>null);
      const key = typeof manifest?.cosmicShell==='string' && manifest.cosmicShell.startsWith(base+'&release=') ? manifest.cosmicShell : base;
      const saved = await (await caches.open(CACHE)).match(key);
      if(saved && manifest)return saved;
      if(self.navigator.onLine)return new Response(null,{status:302,headers:{Location:${JSON.stringify(geometryStudioOrigin+'/cosmic-studio.html?pack=geometry-dash#offline')}}});
      return new Response('Real Geometry Dash is not installed. Reconnect and install the offline pack first.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    })());
    return;
  }
  ${branch}`);
}

export default {async fetch(request,env) {
  const source=sources[env.SOURCE];
  const url=new URL(request.url);
  if (!['GET','HEAD'].includes(request.method) || !Object.hasOwn(sources,env.SOURCE) || !/^[0-9a-f]{40}$/.test(env.SOURCE_COMMIT)) return new Response(null,{status:404});
  let published;
  try {published=new Set(JSON.parse(env.SOURCE_PATHS).filter(path=>source.paths.has(path)));}
  catch {return new Response(null,{status:503});}
  if (env.SOURCE==='geometry-dash' && url.pathname===geometryOffline.install && published.has('index.html') && published.has('sw.js')) {
    const studioOrigin=url.searchParams.get('studio')==='1'?geometryStudioOrigin:null;
    return new Response(request.method==='HEAD'?null:geometryInstallPage(studioOrigin,env.SOURCE_RELEASE||env.SOURCE_COMMIT),{headers:{'Content-Type':MIME.html,'Cache-Control':'no-store','Content-Security-Policy':"frame-ancestors "+(studioOrigin||"'none'"),'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
  }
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
      if(url.pathname===geometryPlayPath && url.searchParams.get('offline')==='1'){
        output.set('X-Cosmic-GD-Offline',geometryOffline.build);
        output.set('X-Cosmic-GD-Release',env.SOURCE_RELEASE||env.SOURCE_COMMIT);
      }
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
