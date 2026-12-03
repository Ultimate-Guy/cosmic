((globalScope) => {
  'use strict';

  const MAX_PACK_FILES = 2000;
  const MAX_PACK_BYTES = 180 * 1024 * 1024;
  const CORS_FRIENDLY_HOSTS = new Set([
    'cdn.jsdelivr.net',
    'raw.githubusercontent.com',
    'rawcdn.githack.com',
    'cdn.statically.io',
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'ajax.googleapis.com',
    'code.jquery.com',
    'unpkg.com',
    'cdnjs.cloudflare.com',
    'esm.sh',
    's3.amazonaws.com',
    'cosmicv2.v75ultimate.workers.dev'
  ]);
  const IGNORABLE_ONLINE_HOST_RE = /(?:^|\.)(?:googletagmanager\.com|google-analytics\.com|googlesyndication\.com|doubleclick\.net|adservice\.google\.com|pagead2\.googlesyndication\.com|game-cdn\.poki\.com|poki\.com|poki-gdn\.com|sdk\.crazygames\.com|api\.crazygames\.com|adinplay\.com|yandex\.ru|mc\.yandex\.ru|connect\.facebook\.net|sentry\.io|cloudflareinsights\.com|imasdk\.googleapis\.com|s0\.2mdn\.net|gameanalytics\.com)$/i;
  const IGNORABLE_ONLINE_SCRIPT_RE = /(?:\/scripts\/(?:cosmic-notification-toasts|cosmic-entry-cloak|calculus-learning|cosmic-devtools-guard|cosmic-word-filter|game-guard|cosmic-wrapper-controls|cosmic-global-state|cosmic-dev-tools)\.js|\/storage\/js\/cloak\.js|^\/cloak\.js$|coi-serviceworker|poki-sdk|crazygames-sdk|adinplay|analytics|gtag\/js|adsbygoogle|ima3\.js)/i;
  const DYNAMIC_ASSET_PATTERN = /["']([^"'\s<>\\]+\.(?:js|mjs|cjs|css|png|jpe?g|webp|gif|svg|ico|bmp|json|webmanifest|mp3|ogg|wav|m4a|aac|flac|webm|mp4|woff2?|ttf|otf|wasm|unityweb|mem|bin|bundle|glb|gltf|obj|mtl|atlas|fnt|xml|csv|txt|data|pck|br|gz|swf|waf|nes|gb|gba|nds|n64|smc|sfc|md|iso|rom|zip|7z|unity3d|assets|resource)(?:\.part\d+)?(?:[?#][^"']*)?)["']/gi;
  const GET_PARTS_PATTERN = /getParts\(\s*["']([^"']+)["']\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
  const ES_MODULE_IMPORT_PATTERN = /(?:import|export)\s+(?:[^"';()]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/gi;
  const CSS_URL_OR_IMPORT_PATTERN = /@import\s+(?:url\(\s*['"]?([^'")]+)['"]?\s*\)|['"]([^'"]+)['"])\s*;|url\(\s*(['"]?)([^'")]+)\3\s*\)/gi;

  function safeOfflineFilename(name) {
    const slug = String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return (slug || 'cosmic-game') + '-offline.html';
  }

  function resolveOfflineGameUrl(rawPath, options = {}) {
    const path = String(rawPath || '').trim();
    if (!path) return '';
    const origin = options.origin || (typeof location !== 'undefined' ? location.origin : 'https://cosmicv2.v75ultimate.workers.dev');
    const base = options.base || '/';
    const apiOrigin = options.apiOrigin || origin;
    if (/^https?:\/\//i.test(path)) {
      try {
        const parsed = new URL(path);
        if (parsed.hostname === 'cosmicv2.v75ultimate.workers.dev') {
          return new URL(parsed.pathname + parsed.search + parsed.hash, apiOrigin).href;
        }
        return parsed.href;
      } catch (_) {
        return '';
      }
    }
    if (/^(?:ugs-cdn|ugs-repo|ugs|gfiles|deadplate-assets)\//i.test(path) || /^\/(?:ugs-cdn|ugs-repo|ugs|gfiles|deadplate-assets)\//i.test(path)) {
      const normalized = path.startsWith('/') ? path : '/' + path;
      return new URL(normalized, apiOrigin).href;
    }
    const baseUrl = new URL(base, origin).href;
    return new URL(path, baseUrl).href;
  }

  const ONLINE_MULTIPLAYER_TITLE_RE = new RegExp(
    '(?:' +
    '\\.io\\b|' +
    '\\b(?:io|multiplayer)\\b|' +
    'multiplayer|' +
    'smash\\s*karts|' +
    '\\brivals\\b|' +
    '\\b1v1\\.?lol\\b|' +
    '\\bamong\\s*us\\b|' +
    '\\bkrunker\\b|' +
    '\\bshell\\s*shockers?\\b|' +
    '\\bkour\\s*io\\b|\\bkourio\\b|' +
    '\\bvenge\\b|' +
    '\\bbloxd\\b|' +
    '\\bkirka\\b|' +
    '\\bdeadshot\\b|' +
    '\\bvoxiom\\b|' +
    '\\bzombs\\s*royale\\b|' +
    '\\bslither\\s*io\\b|\\bslitherio\\b|' +
    '\\bagar\\s*io\\b|\\bagario\\b|' +
    '\\bdiep\\.?io\\b|' +
    '\\bpaper\\s*io\\b|\\bpaperio\\b|' +
    '\\bbrawl\\s*stars\\b|\\bbrawl\\s*guys\\b|' +
    '\\bbattle\\s*karts\\b|' +
    '\\bbasket\\s*bros\\b|\\bbasketbros\\b|' +
    '\\broblox\\b|\\bfortnite\\b|\\bfall\\s*guys\\b|\\bfallguys\\b|' +
    '\\bmmo\\b|\\bbattle\\s*royale\\b|' +
    'online\\b' +
    ')',
    'i'
  );

  // Local entries that are thin external-site iframe wrappers (Google Drive, external web apps, live daily trivia)
  const EXTERNAL_ONLY_LOCAL_NAMES = new Set([
    'a small world cup',
    'ant art tycoon',
    'apes vs. helium',
    'arcade volley',
    'archery world tour',
    'archesspelago',
    'are we there yet',
    'arsonate',
    'arthur’s nightmare',
    "arthur's nightmare",
    'as duty demands',
    'ascent',
    'assessment examination',
    'asteroids',
    'aviamasters',
    'scratch'
  ]);

  function isOfflinePackSupported(game) {
    if (!game || !game.name || !game.path) return false;
    const name = String(game.name).trim();
    const lowerName = name.toLowerCase();
    const category = String(game.category || '').trim().toLowerCase();
    const tags = Array.isArray(game.tags) ? game.tags.map((t) => String(t || '').toLowerCase()) : [];
    if (category === 'multiplayer' || tags.includes('multiplayer')) return false;
    if (EXTERNAL_ONLY_LOCAL_NAMES.has(lowerName)) return false;
    if (ONLINE_MULTIPLAYER_TITLE_RE.test(name)) return false;
    const rawPath = String(game.path || '').trim();
    if (/^https?:\/\//i.test(rawPath)) {
      try {
        const parsed = new URL(rawPath);
        if (parsed.hostname !== 'cosmicv2.v75ultimate.workers.dev' && parsed.hostname !== 'cdn.jsdelivr.net') {
          return false;
        }
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  function buildOfflinePackCatalog(localGames, ugsGames, options = {}) {
    const seen = new Set();
    const out = [];
    const addEntry = (game, defaultSource) => {
      if (!isOfflinePackSupported(game)) return;
      const launchUrl = resolveOfflineGameUrl(game.path, options);
      if (!launchUrl) return;
      const key = launchUrl.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const source = String(game.source || defaultSource || 'Cosmic Local').trim();
      out.push({
        id: game.path,
        name: String(game.name).trim(),
        path: String(game.path).trim(),
        launchUrl,
        category: String(game.category || 'Arcade').trim(),
        source,
        isLocal: source === 'Cosmic Local'
      });
    };

    for (const g of Array.isArray(localGames) ? localGames : []) {
      if (g?.path && /^pages\/lessons\//.test(g.path)) addEntry(g, 'Cosmic Local');
    }
    for (const g of Array.isArray(ugsGames) ? ugsGames : []) {
      addEntry(g, g?.source || 'UGS');
    }

    out.sort((a, b) => {
      if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    return out;
  }

  function filterOfflinePackCatalog(catalog, query = '', sourceFilter = 'all') {
    const list = Array.isArray(catalog) ? catalog : [];
    const q = String(query || '').trim().toLowerCase();
    const src = String(sourceFilter || 'all').trim().toLowerCase();
    return list.filter((entry) => {
      if (src !== 'all') {
        if (src === 'local' && !entry.isLocal) return false;
        if (src !== 'local' && entry.source.toLowerCase() !== src) return false;
      }
      if (!q) return true;
      return entry.name.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.source.toLowerCase().includes(q) ||
        entry.path.toLowerCase().includes(q);
    });
  }

  function escapeInlineScript(jsText) {
    return String(jsText || '').replace(/<\/script/gi, '<\\/script');
  }

  function mimeFromUrl(url, fallback = 'application/octet-stream') {
    const clean = String(url || '').split(/[?#]/)[0].toLowerCase();
    const map = {
      '.html': 'text/html',
      '.htm': 'text/html',
      '.js': 'application/javascript',
      '.mjs': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.ico': 'image/x-icon',
      '.mp3': 'audio/mpeg',
      '.ogg': 'audio/ogg',
      '.wav': 'audio/wav',
      '.m4a': 'audio/mp4',
      '.aac': 'audio/aac',
      '.flac': 'audio/flac',
      '.webm': 'video/webm',
      '.mp4': 'video/mp4',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.otf': 'font/otf',
      '.bmp': 'image/bmp',
      '.wasm': 'application/wasm',
      '.unityweb': 'application/octet-stream',
      '.bin': 'application/octet-stream',
      '.glb': 'model/gltf-binary',
      '.gltf': 'model/gltf+json',
      '.xml': 'application/xml',
      '.txt': 'text/plain',
      '.csv': 'text/csv'
    };
    for (const ext of Object.keys(map)) {
      if (clean.endsWith(ext)) return map[ext];
    }
    return fallback;
  }

  async function blobToDataUrl(blob, urlHint = '') {
    const fallbackMime = mimeFromUrl(urlHint, 'application/octet-stream');
    const rawType = String(blob?.type || '').split(';')[0].trim();
    const mime = rawType && rawType !== 'application/octet-stream' ? rawType : fallbackMime;
    if (typeof FileReader !== 'undefined') {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('Could not encode asset'));
        reader.readAsDataURL(blob);
      });
      if (mime && dataUrl.startsWith('data:application/octet-stream;')) {
        return 'data:' + mime + dataUrl.slice('data:application/octet-stream'.length);
      }
      return dataUrl;
    }
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return 'data:' + mime + ';base64,' + btoa(bin);
  }

  function isSkippableRef(raw) {
    const val = String(raw || '').trim();
    return !val || val.startsWith('#') || /^(?:data:|blob:|javascript:|mailto:|tel:|about:)/i.test(val);
  }

  function canFetchUrl(urlStr, allowedOrigins) {
    try {
      const u = new URL(urlStr);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      if (allowedOrigins.has(u.origin)) return true;
      if (CORS_FRIENDLY_HOSTS.has(u.hostname.toLowerCase())) return true;
      return u.protocol === 'https:';
    } catch (_) {
      return false;
    }
  }

  async function rewriteCssForOffline(cssText, cssUrl, loadAssetFn, depth = 0) {
    if (!cssText || depth > 4) return String(cssText || '');
    const replacements = [];
    const regex = new RegExp(CSS_URL_OR_IMPORT_PATTERN.source, 'gi');
    let match;
    while ((match = regex.exec(cssText)) !== null) {
      const fullMatch = match[0];
      const importRef = match[1] || match[2];
      const urlRef = match[4];
      const rawRef = importRef || urlRef;
      if (isSkippableRef(rawRef)) continue;
      let resolved;
      try {
        resolved = new URL(rawRef, cssUrl).href;
      } catch (_) {
        continue;
      }
      replacements.push({
        start: match.index,
        end: match.index + fullMatch.length,
        isImport: !!importRef,
        resolved,
        fullMatch
      });
    }
    if (!replacements.length) return cssText;

    let out = '';
    let cursor = 0;
    for (const item of replacements) {
      out += cssText.slice(cursor, item.start);
      cursor = item.end;
      const asset = await loadAssetFn(item.resolved, item.isImport ? 'css' : 'asset');
      if (!asset) {
        out += item.fullMatch;
        continue;
      }
      if (item.isImport) {
        const importedCss = await asset.blob.text();
        out += await rewriteCssForOffline(importedCss, item.resolved, loadAssetFn, depth + 1);
      } else {
        const dataUrl = await asset.getDataUrl();
        out += 'url("' + dataUrl + '")';
      }
    }
    out += cssText.slice(cursor);
    return out;
  }

  function isIgnorableOnlineOnlyUrl(urlStr) {
    try {
      const u = new URL(String(urlStr || ''));
      if (IGNORABLE_ONLINE_HOST_RE.test(u.hostname)) return true;
      if (IGNORABLE_ONLINE_SCRIPT_RE.test(u.pathname + u.search)) return true;
    } catch (_) {}
    return false;
  }

  function buildOfflineAssetShim(assetMapEntries, options = {}) {
    const entries = assetMapEntries || {};
    const rawKeys = Object.keys(entries);
    const hasAssets = rawKeys.length > 0;
    const stubPokiSdk = options.stubPokiSdk === true;
    if (!hasAssets && !stubPokiSdk) return '';
    const pool = [];
    const poolIdxByData = new Map();
    const index = Object.create(null);
    for (const k of rawKeys) {
      const val = entries[k];
      if (typeof val !== 'string' || !val) continue;
      let idx = poolIdxByData.get(val);
      if (idx === undefined) {
        idx = pool.length;
        pool.push(val);
        poolIdxByData.set(val, idx);
      }
      index[k] = idx;
    }
    const poolPayload = JSON.stringify(pool).replace(/<\/script/gi, '<\\/script');
    const indexPayload = JSON.stringify(index).replace(/<\/script/gi, '<\\/script');
    const baseHrefJson = JSON.stringify(String(options.baseHref || '')).replace(/<\/script/gi, '<\\/script');
    const ignorableHostRegexSrc = JSON.stringify(IGNORABLE_ONLINE_HOST_RE.source);
    return `(function(){
  try{if(typeof window!=='undefined')window.__COSMIC_OFFLINE_PACK_ACTIVE__=true;}catch(_){}
  var POOL=${poolPayload};
  var INDEX=${indexPayload};
  var BASE_HREF=${baseHrefJson};
  var BLOB_CACHE=Object.create(null);
  var IGNORABLE_HOST_RE=new RegExp(${ignorableHostRegexSrc},'i');
  function lookupIdx(k){
    return Object.prototype.hasOwnProperty.call(INDEX,k)?POOL[INDEX[k]]:null;
  }
  function isWasmUrl(u){
    return /\\.wasm(?:[?#]|$)/i.test(String(u||''));
  }
  function isIgnorableOfflineUrl(raw){
    try{
      var s=String(raw||'');
      var u=new URL(s,BASE_HREF||(typeof location!=='undefined'?location.href:'https://localhost/'));
      return IGNORABLE_HOST_RE.test(u.hostname)||/poki-sdk/i.test(u.pathname+u.search);
    }catch(_){return false;}
  }
  var EMPTY_JS_BLOB=null;
  function getEmptyJsBlobUrl(){
    if(!EMPTY_JS_BLOB)EMPTY_JS_BLOB=URL.createObjectURL(new Blob([''],{type:'application/javascript'}));
    return EMPTY_JS_BLOB;
  }
  function resolveKey(raw){
    if(typeof raw!=='string'||!raw||/^(?:data:|javascript:)/i.test(raw))return null;
    raw=raw.replace(/\\\\\\//g,'/');
    if(raw.indexOf('blob:')===0){
      var bm=raw.match(/^blob:https?:\\/\\/[^/]+(?:\\/[0-9a-f-]+)?\\/(.+)$/i);
      if(!bm||!bm[1])return null;
      raw=bm[1];
    }
    var hit=lookupIdx(raw);
    if(hit)return hit;
    var clean=raw.replace(/^\\.\\//,'');
    hit=lookupIdx(clean);
    if(hit)return hit;
    var locHref=typeof location!=='undefined'?location.href:'';
    var locPath=typeof location!=='undefined'?String(location.pathname||''):'';
    var locOrigin=typeof location!=='undefined'?String(location.origin||''):'';
    var locDir=locPath.replace(/[^/]*$/,'');
    var tailCandidate=clean.split(/[?#]/)[0];
    var bases=[BASE_HREF,locHref].filter(Boolean);
    for(var b=0;b<bases.length;b++){
      try{
        var u=new URL(raw,bases[b]);
        hit=lookupIdx(u.href);
        if(hit)return hit;
        hit=lookupIdx(u.pathname);
        if(hit)return hit;
        var noSlash=u.pathname.replace(/^\\/+/, '');
        hit=lookupIdx(noSlash);
        if(hit)return hit;
        try{
          var dec=decodeURIComponent(noSlash);
          hit=lookupIdx(dec);
          if(hit)return hit;
        }catch(_){}
        if(locOrigin&&u.origin===locOrigin&&locDir&&u.pathname.indexOf(locDir)===0){
          var relFromLoc=u.pathname.slice(locDir.length).replace(/^\\.\\//,'');
          if(relFromLoc){
            hit=lookupIdx(relFromLoc);
            if(hit)return hit;
            try{
              var relDec=decodeURIComponent(relFromLoc);
              hit=lookupIdx(relDec);
              if(hit)return hit;
            }catch(_){}
            tailCandidate=relFromLoc;
          }
        }
      }catch(_){}
    }
    var noQuery=String(tailCandidate||clean.split(/[?#]/)[0]).replace(/^\\/+/, '');
    hit=lookupIdx(noQuery);
    if(hit)return hit;
    try{
      var decNoQuery=decodeURIComponent(noQuery);
      hit=lookupIdx(decNoQuery);
      if(hit)return hit;
    }catch(_){}
    if(noQuery&&noQuery.indexOf('://')<0){
      var keys=Object.keys(INDEX);
      for(var i=0;i<keys.length;i++){
        var k=keys[i];
        if(k.length>=noQuery.length&&k.endsWith('/'+noQuery))return POOL[INDEX[k]];
      }
    }
    return null;
  }
  function resolveHitUrl(raw){
    if(typeof raw!=='string')return BASE_HREF||'';
    try{
      return new URL(raw,BASE_HREF||(typeof location!=='undefined'?location.href:'https://localhost/')).href;
    }catch(_){return raw;}
  }
  function dataUrlToBytes(dataUrl,urlHint){
    var idx=dataUrl.indexOf(',');
    var meta=dataUrl.slice(5,idx);
    var mime=(meta.split(';')[0])||'application/octet-stream';
    if(isWasmUrl(urlHint))mime='application/wasm';
    var body=dataUrl.slice(idx+1);
    if(/;base64/i.test(meta)){
      var bin=atob(body);
      var bytes=new Uint8Array(bin.length);
      for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
      return {bytes:bytes,mime:mime};
    }
    var text=decodeURIComponent(body);
    var enc=new TextEncoder().encode(text);
    return {bytes:enc,mime:mime};
  }
  function toBlobUrl(dataUrl,overrideMime,urlHint){
    var parsedMime=overrideMime||(isWasmUrl(urlHint)?'application/wasm':'');
    var cacheKey=parsedMime+'|'+dataUrl.slice(0,96)+'|'+dataUrl.length;
    if(BLOB_CACHE[cacheKey])return BLOB_CACHE[cacheKey];
    var parsed=dataUrlToBytes(dataUrl,urlHint);
    var blob=new Blob([parsed.bytes],{type:parsedMime||parsed.mime});
    var u=URL.createObjectURL(blob);
    BLOB_CACHE[cacheKey]=u;
    return u;
  }
  if(typeof window!=='undefined'&&typeof window.Request==='function'&&typeof location!=='undefined'&&location.protocol==='blob:'&&BASE_HREF){
    var OrigRequest=window.Request;
    window.Request=function(input,init){
      if(typeof input==='string'&&!/^(?:[a-z][a-z0-9+.-]*:|\\/\\/)/i.test(input)){
        try{return new OrigRequest(new URL(input,BASE_HREF).href,init);}catch(_){}
      }
      return new OrigRequest(input,init);
    };
    window.Request.prototype=OrigRequest.prototype;
  }
  if(typeof window!=='undefined'&&typeof window.history!=='undefined'&&typeof location!=='undefined'&&location.protocol==='blob:'){
    try{
      var origReplaceState=window.history.replaceState;
      var origPushState=window.history.pushState;
      if(typeof origReplaceState==='function'){
        window.history.replaceState=function(){try{return origReplaceState.apply(this,arguments);}catch(_){}};
      }
      if(typeof origPushState==='function'){
        window.history.pushState=function(){try{return origPushState.apply(this,arguments);}catch(_){}};
      }
    }catch(_){}
  }
  var origFetch=typeof window!=='undefined'&&typeof window.fetch==='function'?window.fetch.bind(window):null;
  if(origFetch){
    window.fetch=function(input,init){
      var reqUrl=typeof input==='string'?input:(input&&typeof input.href==='string'?input.href:(input&&typeof input.url==='string'?input.url:String(input||'')));
      var method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
      var hit=resolveKey(reqUrl);
      if(hit){
        var parsed=dataUrlToBytes(hit,reqUrl);
        var resp=new Response(method==='HEAD'?null:parsed.bytes,{status:200,statusText:'OK',headers:{'Content-Type':parsed.mime,'Content-Length':String(parsed.bytes.length)}});
        try{Object.defineProperty(resp,'url',{configurable:true,get:function(){return resolveHitUrl(reqUrl)}});}catch(_){}
        return Promise.resolve(resp);
      }
      if(typeof navigator!=='undefined'&&navigator.onLine===false&&isIgnorableOfflineUrl(reqUrl)){
        return Promise.resolve(new Response(method==='HEAD'?null:'',{status:200,statusText:'OK',headers:{'Content-Type':'application/javascript'}}));
      }
      return origFetch(input,init);
    };
  }
  if(typeof XMLHttpRequest!=='undefined'){
    var OrigXHR=XMLHttpRequest;
    var origOpen=OrigXHR.prototype.open;
    var origSend=OrigXHR.prototype.send;
    var origOverride=OrigXHR.prototype.overrideMimeType;
    OrigXHR.prototype.overrideMimeType=function(mime){
      this.__cosmicOfflineMime=String(mime||'');
      try{return origOverride.apply(this,arguments);}catch(_){}
    };
    OrigXHR.prototype.open=function(method,url,asyncFlag){
      this.__cosmicOfflineHit=resolveKey(String(url||''));
      this.__cosmicOfflineUrl=String(url||'');
      this.__cosmicOfflineAsync=asyncFlag!==false;
      if(this.__cosmicOfflineHit){
        try{return origOpen.apply(this,arguments);}catch(_){return;}
      }
      return origOpen.apply(this,arguments);
    };
    OrigXHR.prototype.send=function(body){
      if(this.__cosmicOfflineHit){
        var self=this;
        var parsed=dataUrlToBytes(this.__cosmicOfflineHit,this.__cosmicOfflineUrl);
        var mime=this.__cosmicOfflineMime||parsed.mime;
        var buf=parsed.bytes.buffer.slice(parsed.bytes.byteOffset,parsed.bytes.byteOffset+parsed.bytes.byteLength);
        var fulfill=function(){
          try{
            Object.defineProperty(self,'readyState',{configurable:true,get:function(){return 4}});
            Object.defineProperty(self,'status',{configurable:true,get:function(){return 200}});
            Object.defineProperty(self,'statusText',{configurable:true,get:function(){return 'OK'}});
            Object.defineProperty(self,'responseURL',{configurable:true,get:function(){return resolveHitUrl(self.__cosmicOfflineUrl)}});
            self.getResponseHeader=function(name){
              var n=String(name||'').toLowerCase();
              if(n==='content-type')return mime;
              if(n==='content-length')return String(parsed.bytes.length);
              return null;
            };
            self.getAllResponseHeaders=function(){
              return 'content-type: '+mime+'\\r\\ncontent-length: '+parsed.bytes.length+'\\r\\n';
            };
            if(self.responseType==='arraybuffer'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return buf}});
            }else if(self.responseType==='blob'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return new Blob([buf],{type:mime})}});
            }else{
              var txt=new TextDecoder().decode(parsed.bytes);
              if(self.responseType==='json'){
                var j=null;try{j=JSON.parse(txt)}catch(_){}
                Object.defineProperty(self,'response',{configurable:true,get:function(){return j}});
              }else if(self.responseType==='document'&&typeof DOMParser!=='undefined'){
                var doc=null;try{doc=new DOMParser().parseFromString(txt,mime.indexOf('xml')>=0?'text/xml':'text/html')}catch(_){}
                Object.defineProperty(self,'response',{configurable:true,get:function(){return doc}});
              }else{
                Object.defineProperty(self,'response',{configurable:true,get:function(){return txt}});
              }
              Object.defineProperty(self,'responseText',{configurable:true,get:function(){return txt}});
            }
          }catch(_){}
          try{if(typeof Event==='function')self.dispatchEvent(new Event('readystatechange'));}catch(_){}
          if(typeof self.onreadystatechange==='function')try{self.onreadystatechange();}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('progress',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}
          if(typeof self.onprogress==='function')try{self.onprogress({lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length});}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('load',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}
          if(typeof self.onload==='function')try{self.onload();}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('loadend',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}
          if(typeof self.onloadend==='function')try{self.onloadend();}catch(_){}
        };
        if(self.__cosmicOfflineAsync===false){
          fulfill();
        }else{
          setTimeout(fulfill,0);
        }
        return;
      }
      return origSend.apply(this,arguments);
    };
  }
  function patchAttrProp(proto,prop,asBlobMime){
    if(!proto)return;
    var desc=Object.getOwnPropertyDescriptor(proto,prop);
    if(!desc||!desc.set)return;
    Object.defineProperty(proto,prop,{
      configurable:true,
      enumerable:desc.enumerable,
      get:function(){
        var val=desc.get?desc.get.call(this):'';
        if(!val&&prop==='src'&&proto===HTMLScriptElement.prototype&&typeof this.getAttribute==='function'){
          var orig=this.getAttribute('data-cosmic-offline-src');
          if(orig)return resolveHitUrl(orig);
        }
        return val;
      },
      set:function(v){
        var rawStr=String(v||'');
        var hit=resolveKey(rawStr);
        if(hit){
          if(proto===HTMLScriptElement.prototype&&typeof this.setAttribute==='function'){
            try{this.setAttribute('data-cosmic-offline-src',resolveHitUrl(rawStr));}catch(_){}
          }
          return desc.set.call(this,asBlobMime?toBlobUrl(hit,asBlobMime,rawStr):hit);
        }
        if(proto===HTMLScriptElement.prototype&&isIgnorableOfflineUrl(rawStr)){
          return desc.set.call(this,getEmptyJsBlobUrl());
        }
        return desc.set.call(this,v);
      }
    });
  }
  try{patchAttrProp(HTMLImageElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLAudioElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLVideoElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLEmbedElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLObjectElement.prototype,'data',null)}catch(_){}
  try{patchAttrProp(HTMLTrackElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLSourceElement.prototype,'src',null)}catch(_){}
  try{patchAttrProp(HTMLScriptElement.prototype,'src','application/javascript')}catch(_){}
  try{patchAttrProp(HTMLLinkElement.prototype,'href','text/css')}catch(_){}
  try{
    if(typeof window!=='undefined'&&typeof window.Audio==='function'){
      var OrigAudio=window.Audio;
      window.Audio=function(src){
        if(src!==undefined&&src!==null){
          var hit=resolveKey(String(src));
          if(hit)return new OrigAudio(toBlobUrl(hit,null,String(src)));
        }
        return src===undefined?new OrigAudio():new OrigAudio(src);
      };
      window.Audio.prototype=OrigAudio.prototype;
    }
  }catch(_){}
  try{
    if(typeof Element!=='undefined'&&Element.prototype&&typeof Element.prototype.setAttribute==='function'){
      var origSetAttr=Element.prototype.setAttribute;
      Element.prototype.setAttribute=function(name,value){
        var lower=String(name||'').toLowerCase();
        var tag=String(this.tagName||'').toUpperCase();
        if((lower==='src'&&(tag==='IMG'||tag==='AUDIO'||tag==='VIDEO'||tag==='EMBED'||tag==='SOURCE'||tag==='TRACK'||tag==='SCRIPT'))||(lower==='href'&&tag==='LINK')||(lower==='data'&&tag==='OBJECT')){
          var rawStr=String(value||'');
          var hit=resolveKey(rawStr);
          if(hit){
            var mime=tag==='SCRIPT'?'application/javascript':(tag==='LINK'?'text/css':null);
            if(tag==='SCRIPT')try{origSetAttr.call(this,'data-cosmic-offline-src',resolveHitUrl(rawStr));}catch(_){}
            return origSetAttr.call(this,name,mime?toBlobUrl(hit,mime,rawStr):hit);
          }
          if(tag==='SCRIPT'&&isIgnorableOfflineUrl(rawStr)){
            return origSetAttr.call(this,name,getEmptyJsBlobUrl());
          }
        }
        return origSetAttr.apply(this,arguments);
      };
    }
  }catch(_){}
  try{
    if(typeof navigator!=='undefined'&&navigator.serviceWorker&&typeof navigator.serviceWorker.register==='function'){
      var stubSwReg=function(){
        var noopSw=function(){return Promise.resolve();};
        return Promise.resolve({scope:BASE_HREF||'./',active:null,installing:null,waiting:null,update:noopSw,unregister:function(){return Promise.resolve(true);},addEventListener:function(){},removeEventListener:function(){}});
      };
      try{
        Object.defineProperty(navigator.serviceWorker,'register',{configurable:true,writable:true,value:stubSwReg});
      }catch(_){
        try{
          if(typeof ServiceWorkerContainer!=='undefined'&&ServiceWorkerContainer.prototype){
            ServiceWorkerContainer.prototype.register=stubSwReg;
          }
        }catch(__){}
      }
    }
  }catch(_){}
  if(typeof window!=='undefined'&&typeof window.Worker==='function'){
    var OrigWorker=window.Worker;
    window.Worker=function(scriptUrl,opts){
      var hit=resolveKey(String(scriptUrl||''));
      if(hit){
        var parsed=dataUrlToBytes(hit,String(scriptUrl||''));
        var workerCode=new TextDecoder().decode(parsed.bytes);
        var workerPreamble='var POOL='+poolPayload+';var INDEX='+indexPayload+';var BASE_HREF='+baseHrefJson+';var IGNORABLE_HOST_RE=new RegExp('+ignorableHostRegexSrc+',"i");var BLOB_CACHE=Object.create(null);'+lookupIdx.toString()+';'+isWasmUrl.toString()+';'+isIgnorableOfflineUrl.toString()+';'+resolveKey.toString()+';'+resolveHitUrl.toString()+';'+dataUrlToBytes.toString()+';'+toBlobUrl.toString()+';var origWFetch=typeof fetch==="function"?fetch.bind(self):null;if(origWFetch){self.fetch=function(input,init){var u=typeof input==="string"?input:(input&&(input.href||input.url)||"");var h=resolveKey(u);if(h){var p=dataUrlToBytes(h,u);return Promise.resolve(new Response(p.bytes,{status:200,headers:{"Content-Type":p.mime}}));}return origWFetch(input,init);};}if(typeof importScripts==="function"){var origImp=importScripts;self.importScripts=function(){var args=[];for(var i=0;i<arguments.length;i++){var a=String(arguments[i]||"");var h=resolveKey(a);args.push(h?toBlobUrl(h,"application/javascript",a):a);}return origImp.apply(self,args);};}\\n';
        var blobUrl=URL.createObjectURL(new Blob([workerPreamble+workerCode],{type:'application/javascript'}));
        return new OrigWorker(blobUrl,opts);
      }
      return new OrigWorker(scriptUrl,opts);
    };
    window.Worker.prototype=OrigWorker.prototype;
  }
  ${stubPokiSdk ? `if(!window.PokiSDK){
    var pOk=function(){return Promise.resolve();};
    var pFalse=function(){return Promise.resolve(false);};
    var pNoop=function(){};
    window.PokiSDK={init:pOk,initWithVideoHB:pFalse,gameLoadingStart:pNoop,gameLoadingFinished:pNoop,gameLoadingProgress:pNoop,gameInteractive:pNoop,gameplayStart:pNoop,gameplayStop:pNoop,commercialBreak:pOk,rewardedBreak:function(){return Promise.resolve(true);},displayAd:pFalse,destroyAd:pNoop,happyTime:pNoop,setDebug:pNoop,customEvent:pNoop,measure:pNoop,roundStart:pNoop,roundEnd:pNoop,captureError:pNoop,sendCase:pNoop,disableProgrammatic:pNoop,muteAd:pNoop,setPlayerAge:pNoop,togglePlayerAdvertisingConsent:pNoop,toggleNonPersonalized:pNoop,logError:pNoop,sendHighscore:pNoop,setDebugTouchOverlayController:pNoop,isAdBlocked:function(){return true;},getLanguage:function(){return (typeof navigator!=='undefined'&&navigator.language?navigator.language:'en').split('-')[0];},shareableURL:function(){return Promise.resolve(typeof location!=='undefined'?location.href:'');},getSharableURL:function(){return Promise.reject();},getLeaderboard:function(){return Promise.resolve([]);},getURLParam:function(){return '';}};
  }` : ''}
})();`;
  }

  function registerDynamicKeys(map, resolvedUrl, assetBaseUrl, dataUrl, scriptBaseUrl, extraBases = []) {
    if (!resolvedUrl || !dataUrl) return;
    map[resolvedUrl] = dataUrl;
    const refBases = [assetBaseUrl, scriptBaseUrl, ...extraBases].filter(Boolean);
    for (const refBase of refBases) {
      try {
        const u = new URL(resolvedUrl);
        const base = new URL(refBase);
        map[u.pathname] = dataUrl;
        if (u.origin === base.origin) {
          const baseDir = base.pathname.replace(/[^/]*$/, '');
          if (u.pathname.startsWith(baseDir)) {
            const rel = u.pathname.slice(baseDir.length);
            if (rel) {
              map[rel] = dataUrl;
              map['./' + rel] = dataUrl;
              map['/' + rel] = dataUrl;
            }
          }
        }
      } catch (_) {}
    }
  }

  async function buildStandaloneOfflinePack(entryUrl, gameInfo = {}, env = {}) {
    const fetchFn = env.fetch || (typeof fetch !== 'undefined' ? fetch.bind(globalScope) : null);
    if (!fetchFn) throw new Error('Fetch API is unavailable.');
    const parseHtml = env.parseHtml || ((html) => {
      if (typeof DOMParser === 'undefined') throw new Error('DOMParser is unavailable.');
      return new DOMParser().parseFromString(html, 'text/html');
    });
    const maxFiles = env.maxFiles || MAX_PACK_FILES;
    const maxBytes = env.maxBytes || MAX_PACK_BYTES;
    const onProgress = typeof env.onProgress === 'function' ? env.onProgress : () => {};
    const currentOrigin = env.origin || (typeof location !== 'undefined' ? location.origin : new URL(entryUrl).origin);
    const apiOrigin = env.apiOrigin || currentOrigin;
    const allowedOrigins = new Set([currentOrigin, apiOrigin, new URL(entryUrl).origin]);

    const cache = new Map();
    const skippedExternal = new Set();
    let totalBytes = 0;

    async function loadAsset(urlStr, expectedKind = 'asset', options = {}) {
      if (cache.has(urlStr)) return cache.get(urlStr);
      if (cache.size >= maxFiles) return null;
      if (isIgnorableOnlineOnlyUrl(urlStr)) return null;
      const isOptional = options && options.optional === true;
      if (!canFetchUrl(urlStr, allowedOrigins)) {
        if (!isOptional) skippedExternal.add(urlStr);
        return null;
      }
      let response;
      try {
        const u = new URL(urlStr);
        const mode = u.origin === currentOrigin ? 'same-origin' : 'cors';
        response = await fetchFn(u.href, { cache: 'no-store', mode });
      } catch (_) {
        if (!isOptional) skippedExternal.add(urlStr);
        return null;
      }
      if (!response || !response.ok) {
        if (!isOptional) skippedExternal.add(urlStr);
        return null;
      }
      const blob = await response.blob();
      if (totalBytes + blob.size > maxBytes) {
        throw new Error('Game pack exceeds the ' + Math.round(maxBytes / (1024 * 1024)) + ' MB offline bundle limit. Choose a smaller game.');
      }
      totalBytes += blob.size;
      const contentType = String(response.headers?.get?.('content-type') || blob.type || mimeFromUrl(urlStr));
      if (expectedKind === 'html' && !contentType.toLowerCase().includes('text/html')) {
        throw new Error('Game entry is not HTML (' + contentType + ').');
      }
      let cachedDataUrl = null;
      const record = {
        url: urlStr,
        blob,
        contentType,
        inlinedInDom: false,
        getDataUrl: async () => {
          if (!cachedDataUrl) cachedDataUrl = await blobToDataUrl(blob, urlStr);
          return cachedDataUrl;
        }
      };
      cache.set(urlStr, record);
      onProgress({ files: cache.size, bytes: totalBytes });
      return record;
    }

    async function bundleDocument(docUrl, depth = 0) {
      const entryAsset = await loadAsset(docUrl, 'html');
      if (!entryAsset) throw new Error('Could not fetch the selected game HTML.');
      entryAsset.inlinedInDom = true;
      let rawHtml = await entryAsset.blob.text();
      // Unwrap Google Gadget XML (<Module><Content type="html"><![CDATA[...]]></Content></Module>)
      const gadgetMatch = rawHtml.match(/<Content\b[^>]*type=["']html["'][^>]*>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/Content>/i);
      if (gadgetMatch && gadgetMatch[1]) {
        rawHtml = gadgetMatch[1];
      }
      const doc = parseHtml(rawHtml);

      const baseEl = doc.querySelector('base[href]');
      let assetBaseUrl = docUrl;
      if (baseEl) {
        try {
          assetBaseUrl = new URL(baseEl.getAttribute('href'), docUrl).href;
          allowedOrigins.add(new URL(assetBaseUrl).origin);
        } catch (_) {}
      }
      doc.querySelectorAll('base').forEach((el) => el.remove());

      const jsSourcesToScan = [];
      const discoveredBases = new Set([assetBaseUrl]);
      const importMapEntries = Object.create(null);
      const addDiscoveredBase = (uStr) => {
        if (!uStr || typeof uStr !== 'string') return;
        try {
          const u = new URL(uStr, assetBaseUrl);
          if (isIgnorableOnlineOnlyUrl(u.href) || !canFetchUrl(u.href, allowedOrigins)) return;
          const cleanHref = u.href.split(/[?#]/)[0];
          discoveredBases.add(cleanHref.endsWith('/') ? cleanHref : cleanHref + '/');
          discoveredBases.add(cleanHref.replace(/[^/]*$/, ''));
        } catch (_) {}
      };
      let hasExternalEmbed = false;
      let needsPokiSdkStub = false;
      const dynamicAssets = {};

      // 1. Inline external stylesheets and rewrite CSS url()/@import
      const links = Array.from(doc.querySelectorAll('link[href]'));
      for (const link of links) {
        const rel = String(link.getAttribute('rel') || '').toLowerCase();
        const relTokens = rel.split(/\s+/);
        const rawHref = link.getAttribute('href');
        if (isSkippableRef(rawHref)) continue;
        let resolved;
        try { resolved = new URL(rawHref, assetBaseUrl).href; } catch (_) { continue; }
        if (isIgnorableOnlineOnlyUrl(resolved)) {
          link.remove();
          continue;
        }
        if (relTokens.includes('stylesheet')) {
          const cssAsset = await loadAsset(resolved, 'css');
          if (!cssAsset) continue;
          cssAsset.inlinedInDom = true;
          addDiscoveredBase(resolved);
          const cssText = await cssAsset.blob.text();
          const rewritten = await rewriteCssForOffline(cssText, resolved, loadAsset);
          const styleEl = doc.createElement('style');
          styleEl.setAttribute('data-cosmic-offline-src', rawHref);
          styleEl.textContent = rewritten;
          link.replaceWith(styleEl);
        } else if (/(?:icon|shortcut|apple-touch-icon)/i.test(rel)) {
          const iconAsset = await loadAsset(resolved, 'asset', { optional: true });
          if (iconAsset) {
            iconAsset.inlinedInDom = true;
            link.setAttribute('href', await iconAsset.getDataUrl());
          }
        } else if (relTokens.includes('preload') || relTokens.includes('modulepreload') || relTokens.includes('manifest')) {
          const preAsset = await loadAsset(resolved, 'asset', { optional: true });
          if (preAsset && !preAsset.inlinedInDom) {
            addDiscoveredBase(resolved);
            registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, await preAsset.getDataUrl(), null, Array.from(discoveredBases));
            if (relTokens.includes('manifest') && /\.json$|\.webmanifest$/i.test(resolved.split(/[?#]/)[0])) {
              try {
                jsSourcesToScan.push({ text: await preAsset.blob.text(), baseUrl: resolved, isModule: false });
              } catch (_) {}
            }
          }
        }
      }

      // 2. Rewrite inline <style> blocks
      for (const styleEl of Array.from(doc.querySelectorAll('style'))) {
        if (styleEl.hasAttribute('data-cosmic-offline-src')) continue;
        styleEl.textContent = await rewriteCssForOffline(styleEl.textContent || '', assetBaseUrl, loadAsset);
      }

      // 3. Inline external <script src="..."> (preserving defer/async order at end of body)
      const deferredHeadScripts = [];
      for (const scriptEl of Array.from(doc.querySelectorAll('script'))) {
        if (scriptEl.getAttribute('id') === 'cosmic-game-runtime-loader' ||
            scriptEl.hasAttribute('data-cosmic-notification-toasts-loader') ||
            scriptEl.hasAttribute('data-cosmic-ad-suppressor-loader') ||
            scriptEl.hasAttribute('data-calculus-learning') ||
            scriptEl.hasAttribute('data-cosmic-site-loader')) {
          scriptEl.remove();
          continue;
        }
        const typeAttr = String(scriptEl.getAttribute('type') || '').trim().toLowerCase();
        if (typeAttr && !['text/javascript', 'application/javascript', 'module', 'text/ecmascript'].includes(typeAttr)) {
          continue;
        }
        const isModule = typeAttr === 'module';
        if (!scriptEl.hasAttribute('src')) {
          if (scriptEl.textContent) {
            if (/PokiSDK\b/.test(scriptEl.textContent)) needsPokiSdkStub = true;
            jsSourcesToScan.push({ text: scriptEl.textContent, baseUrl: assetBaseUrl, isModule });
          }
          continue;
        }
        const rawSrc = scriptEl.getAttribute('src');
        if (!String(rawSrc || '').trim()) {
          scriptEl.remove();
          continue;
        }
        if (isSkippableRef(rawSrc)) continue;
        let resolved;
        try { resolved = new URL(rawSrc, assetBaseUrl).href; } catch (_) { continue; }
        if (isIgnorableOnlineOnlyUrl(resolved)) {
          if (/poki-sdk/i.test(resolved)) needsPokiSdkStub = true;
          scriptEl.remove();
          continue;
        }
        const jsAsset = await loadAsset(resolved, 'js');
        if (!jsAsset) continue;
        jsAsset.inlinedInDom = true;
        addDiscoveredBase(resolved);
        const jsText = await jsAsset.blob.text();
        if (/PokiSDK\b/.test(jsText)) needsPokiSdkStub = true;
        jsSourcesToScan.push({ text: jsText, baseUrl: resolved, isModule });

        const hadDefer = scriptEl.hasAttribute('defer') || scriptEl.hasAttribute('async');
        const inHead = Boolean(doc.head && doc.head.contains(scriptEl));
        scriptEl.removeAttribute('src');
        scriptEl.removeAttribute('integrity');
        scriptEl.removeAttribute('crossorigin');
        scriptEl.removeAttribute('defer');
        scriptEl.removeAttribute('async');
        scriptEl.setAttribute('data-cosmic-offline-src', resolved);
        scriptEl.textContent = escapeInlineScript(jsText);

        if (hadDefer && inHead && doc.body) {
          deferredHeadScripts.push(scriptEl);
        }
      }
      for (const s of deferredHeadScripts) {
        doc.body.appendChild(s);
      }

      // 4. Inline media/image/track/embed elements
      const mediaAttrs = [
        ['img', ['src']],
        ['input[type="image"]', ['src']],
        ['audio', ['src']],
        ['video', ['src', 'poster']],
        ['source', ['src']],
        ['track', ['src']],
        ['embed', ['src']],
        ['object', ['data']],
        ['image', ['href', 'xlink:href']]
      ];
      for (const [selector, attrs] of mediaAttrs) {
        for (const el of Array.from(doc.querySelectorAll(selector))) {
          for (const attr of attrs) {
            const raw = el.getAttribute(attr);
            if (isSkippableRef(raw)) continue;
            let resolved;
            try { resolved = new URL(raw, assetBaseUrl).href; } catch (_) { continue; }
            const asset = await loadAsset(resolved, 'asset');
            if (!asset) continue;
            asset.inlinedInDom = true;
            el.setAttribute(attr, await asset.getDataUrl());
            if (attr === 'src' && el.hasAttribute('srcset')) el.removeAttribute('srcset');
          }
        }
      }

      // 5. Rewrite inline style="..." url(...)
      for (const styled of Array.from(doc.querySelectorAll('[style]'))) {
        const inlineStyle = styled.getAttribute('style') || '';
        if (/url\(/i.test(inlineStyle)) {
          styled.setAttribute('style', await rewriteCssForOffline(inlineStyle, assetBaseUrl, loadAsset));
        }
      }

      // 6. Recursively inline local/fetchable <iframe src="..."> via srcdoc
      for (const frame of Array.from(doc.querySelectorAll('iframe[src]'))) {
        const rawSrc = frame.getAttribute('src');
        if (isSkippableRef(rawSrc)) continue;
        let resolved;
        try { resolved = new URL(rawSrc, assetBaseUrl).href; } catch (_) { continue; }
        if (depth < 1 && canFetchUrl(resolved, allowedOrigins)) {
          try {
            const childResult = await bundleDocument(resolved, depth + 1);
            frame.setAttribute('srcdoc', childResult.serialized);
            frame.removeAttribute('src');
            if (childResult.hasExternalEmbed) hasExternalEmbed = true;
            continue;
          } catch (_) {}
        }
        hasExternalEmbed = true;
        skippedExternal.add(resolved);
      }

      // 7. Scan JS and fetched JSON/manifest sources recursively for dynamic assets
      const scanQueue = jsSourcesToScan.slice();
      const scannedUrls = new Set();
      const triedCandidates = new Set();
      const MAX_NESTED_TEXT_BYTES = 12 * 1024 * 1024;
      const FETCH_BATCH_SIZE = 8;
      const splitProbeBases = new Set();

      const extractJsConstantsAndUrls = (code) => {
        const vars = Object.create(null);
        const constRe = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:(["'])([^"'\r\n]{1,260})\2|(\d{1,4}))\s*[;,\n]/g;
        let m;
        while ((m = constRe.exec(code)) !== null) {
          vars[m[1]] = m[3] !== undefined ? m[3] : m[4];
        }
        const tplRe = /`([^`\r\n]{1,320})`/g;
        const expandedStrings = [];
        while ((m = tplRe.exec(code)) !== null) {
          const rawTpl = m[1];
          if (!rawTpl.includes('${')) continue;
          const resolvedTpl = rawTpl.replace(/\$\{\s*([A-Za-z_$][\w$]*)\s*\}/g, (_, k) =>
            Object.prototype.hasOwnProperty.call(vars, k) ? vars[k] : '${' + k + '}'
          );
          if (!resolvedTpl.includes('${')) expandedStrings.push(resolvedTpl);
        }
        const concatRe = /([A-Za-z_$][\w$]*)\s*\+\s*(["'])([^"'\r\n]{1,200})\2/g;
        while ((m = concatRe.exec(code)) !== null) {
          if (Object.prototype.hasOwnProperty.call(vars, m[1])) {
            expandedStrings.push(String(vars[m[1]]) + m[3]);
          }
        }
        const absBaseRe = /["'](https?:\/\/[^"'\s<>\\]{8,240})["']/gi;
        while ((m = absBaseRe.exec(code)) !== null) {
          if (!/\.[a-z0-9]{1,8}(?:[?#]|$)/i.test(m[1])) addDiscoveredBase(m[1]);
        }
        for (const s of expandedStrings) {
          if (/^https?:\/\//i.test(s) && !/\.[a-z0-9]{1,8}(?:[?#]|$)/i.test(s)) addDiscoveredBase(s);
        }
        return { vars, expandedStrings };
      };

      while (scanQueue.length && cache.size < maxFiles) {
        const pendingUrls = [];
        const pendingByUrl = new Map();
        const queueCandidate = async (candidate, scriptBaseUrl, opts = {}) => {
          if (!candidate || candidate.length > 300) return;
          const baseList = [];
          const seenBase = new Set();
          const pushBase = (b) => { if (b && !seenBase.has(b)) { seenBase.add(b); baseList.push(b); } };
          pushBase(assetBaseUrl);
          if (scriptBaseUrl) pushBase(scriptBaseUrl);
          for (const db of discoveredBases) pushBase(db);

          for (const base of baseList) {
            const attempts = [];
            try { attempts.push(new URL(candidate, base).href); } catch (_) {}
            if (candidate.startsWith('/') && /^https?:\/\//i.test(base)) {
              try {
                const bClean = base.replace(/[?#].*$/, '').replace(/\/+$/, '');
                attempts.push(new URL(bClean + candidate).href);
              } catch (_) {}
            }
            for (const resolved of attempts) {
              if (isIgnorableOnlineOnlyUrl(resolved) || !canFetchUrl(resolved, allowedOrigins)) continue;
              if (cache.has(resolved)) {
                const existing = cache.get(resolved);
                if (!existing.inlinedInDom) {
                  const dUrl = await existing.getDataUrl();
                  registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, dUrl, scriptBaseUrl, Array.from(discoveredBases));
                  if (opts.moduleSpecifier) {
                    importMapEntries[opts.moduleSpecifier] = dUrl;
                    importMapEntries[resolved] = dUrl;
                  }
                }
                continue;
              }
              if (pendingByUrl.has(resolved)) {
                const queued = pendingByUrl.get(resolved);
                if (opts.isModule) queued.isModule = true;
                if (opts.moduleSpecifier && !queued.moduleSpecifiers.includes(opts.moduleSpecifier)) {
                  queued.moduleSpecifiers.push(opts.moduleSpecifier);
                }
                continue;
              }
              if (!triedCandidates.has(resolved)) {
                triedCandidates.add(resolved);
                const item = {
                  resolved,
                  scriptBaseUrl,
                  isModule: Boolean(opts.isModule),
                  moduleSpecifiers: opts.moduleSpecifier ? [opts.moduleSpecifier] : []
                };
                pendingByUrl.set(resolved, item);
                pendingUrls.push(item);
              }
            }
          }
        };

        while (scanQueue.length) {
          const srcEntry = scanQueue.shift();
          const normalizedText = srcEntry.text.includes('\\/') ? srcEntry.text.replace(/\\\//g, '/') : srcEntry.text;
          const { vars, expandedStrings } = extractJsConstantsAndUrls(normalizedText);
          const scanTexts = [normalizedText];
          if (expandedStrings.length) {
            scanTexts.push(expandedStrings.map((s) => JSON.stringify(s)).join('\n'));
          }
          for (const txt of scanTexts) {
            const regex = new RegExp(DYNAMIC_ASSET_PATTERN.source, 'gi');
            let match;
            while ((match = regex.exec(txt)) !== null) {
              await queueCandidate(match[1], srcEntry.baseUrl);
            }
          }
          // Detect 3-arg getParts("file", start, end) and merge("file", start, end)
          const partsRegex = /(?:getParts|merge)\(\s*["']([^"']+)["']\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
          let partsMatch;
          while ((partsMatch = partsRegex.exec(normalizedText)) !== null) {
            const baseFile = partsMatch[1];
            const startPart = Math.max(0, parseInt(partsMatch[2], 10) || 0);
            const endPart = Math.min(startPart + 200, parseInt(partsMatch[3], 10) || 0);
            for (let p = startPart; p <= endPart; p++) {
              await queueCandidate(baseFile + '.part' + p, srcEntry.baseUrl);
            }
          }
          // Detect 2-arg getParts("file", count) and mergeSplitFiles("file", count)
          const twoArgPartsRe = /(?:getParts|mergeSplitFiles)\(\s*["']([^"']+)["']\s*,\s*([A-Za-z_$][\w$]*|\d+)\s*\)/gi;
          let twoMatch;
          while ((twoMatch = twoArgPartsRe.exec(normalizedText)) !== null) {
            const baseFile = twoMatch[1];
            const rawCount = twoMatch[2];
            const countNum = /^\d+$/.test(rawCount) ? parseInt(rawCount, 10) : parseInt(vars[rawCount], 10);
            if (Number.isFinite(countNum) && countNum > 0 && countNum <= 200) {
              for (let p = 1; p <= countNum; p++) {
                await queueCandidate(baseFile + '.part' + p, srcEntry.baseUrl);
                if (!baseFile.includes('/')) {
                  await queueCandidate('cc3d-merge/' + baseFile + '.part' + p, srcEntry.baseUrl);
                }
              }
            }
          }
          // Detect window.fileMergerConfig ({ basePath, files: [{ name, parts }] })
          const mergerMatch = normalizedText.match(/fileMergerConfig\s*=\s*\{([\s\S]{1,4000}?)\}\s*;/i);
          if (mergerMatch) {
            const cfgBody = mergerMatch[1];
            const bpMatch = cfgBody.match(/basePath\s*:\s*["']([^"']*)["']/i);
            const basePath = bpMatch ? bpMatch[1] : '';
            const itemRe = /\{\s*name\s*:\s*["']([^"']+)["']\s*,\s*parts\s*:\s*(\d+)/gi;
            let itemM;
            while ((itemM = itemRe.exec(cfgBody)) !== null) {
              const fname = itemM[1];
              const count = Math.min(200, parseInt(itemM[2], 10) || 0);
              for (let p = 1; p <= count; p++) {
                await queueCandidate(basePath + fname + '.part' + p, srcEntry.baseUrl);
              }
            }
          }
          // Detect Angry Birds 2 style filesConfig ([{ name, parts }]) with padded suffixes under Build/
          const filesConfigMatch = normalizedText.match(/filesConfig\s*=\s*\[([\s\S]{1,4000}?)\]/i);
          if (filesConfigMatch) {
            const itemRe = /\{\s*name\s*:\s*["']([^"']+)["']\s*,\s*parts\s*:\s*(\d+)/gi;
            let itemM;
            while ((itemM = itemRe.exec(filesConfigMatch[1])) !== null) {
              const fname = itemM[1];
              const parts = Math.min(200, parseInt(itemM[2], 10) || 0);
              if (parts <= 1) {
                await queueCandidate('Build/' + fname, srcEntry.baseUrl);
                await queueCandidate(fname, srcEntry.baseUrl);
              } else {
                for (let p = 0; p < parts; p++) {
                  const suf = String(p).padStart(2, '0');
                  await queueCandidate('Build/' + fname + suf, srcEntry.baseUrl);
                  await queueCandidate(fname + suf, srcEntry.baseUrl);
                }
              }
            }
          }
          // Detect Ren'Py FILE_CONFIG ({ base, count, pad })
          const fileConfigMatch = normalizedText.match(/FILE_CONFIG\s*=\s*\{([\s\S]{1,2000}?)\}\s*;/i);
          if (fileConfigMatch) {
            const entryRe = /\{\s*base\s*:\s*["']([^"']+)["']\s*,\s*count\s*:\s*(\d+)\s*,\s*pad\s*:\s*(\d+)/gi;
            let eM;
            while ((eM = entryRe.exec(fileConfigMatch[1])) !== null) {
              const baseName = eM[1];
              const count = Math.min(300, parseInt(eM[2], 10) || 0);
              const pad = Math.min(6, parseInt(eM[3], 10) || 0);
              for (let p = 1; p <= count; p++) {
                const suffix = pad > 0 ? String(p).padStart(pad, '0') : String(p);
                await queueCandidate(baseName + suffix, srcEntry.baseUrl);
              }
            }
          }
          // Detect mergeUnityWebFilesWithProgress(buildUrl, prefix, count, ext)
          const unityMergeRe = /mergeUnityWebFilesWithProgress\(\s*(?:["']([^"']+)["']|([A-Za-z_$][\w$]*))\s*,\s*["']([^"']+)["']\s*,\s*(\d+)\s*,\s*["']([^"']+)["']\s*\)/gi;
          let umMatch;
          while ((umMatch = unityMergeRe.exec(normalizedText)) !== null) {
            const rawBase = umMatch[1] || vars[umMatch[2]] || '';
            const prefix = umMatch[3];
            const count = Math.min(100, parseInt(umMatch[4], 10) || 0);
            const ext = umMatch[5];
            const cleanBase = rawBase ? rawBase.replace(/\/+$/, '') + '/' : '';
            for (let p = 1; p <= count; p++) {
              await queueCandidate(cleanBase + prefix + p + '.' + ext, srcEntry.baseUrl);
            }
          }
          // Detect SPLIT_MAP = { "file.wasm": null, ... } for sequential .part1..N probing
          const splitMapMatch = normalizedText.match(/SPLIT_MAP\s*=\s*\{([\s\S]{1,2000}?)\}/i);
          if (splitMapMatch) {
            const keyRe = /["']([^"']+)["']\s*:/g;
            let kM;
            while ((kM = keyRe.exec(splitMapMatch[1])) !== null) {
              const keyName = kM[1];
              const prefix = keyName.includes('/') ? keyName : 'Build/' + keyName;
              splitProbeBases.add(JSON.stringify([prefix, srcEntry.baseUrl]));
              if (!keyName.includes('/')) splitProbeBases.add(JSON.stringify([keyName, srcEntry.baseUrl]));
            }
          }
          // Detect fetchParts("Build.data.br", countVarOrNum, ...) patterns
          const fetchPartsRe = /fetchParts\(\s*["']([^"']+)["']\s*,\s*([A-Za-z_$][\w$]*|\d+)\s*[,)]/gi;
          let fpMatch;
          while ((fpMatch = fetchPartsRe.exec(normalizedText)) !== null) {
            const baseName = fpMatch[1];
            const rawCount = fpMatch[2];
            const countNum = /^\d+$/.test(rawCount) ? parseInt(rawCount, 10) : parseInt(vars[rawCount], 10);
            if (Number.isFinite(countNum) && countNum > 0 && countNum <= 200) {
              for (let p = 0; p < countNum; p++) {
                await queueCandidate(baseName + '.part' + p, srcEntry.baseUrl);
              }
              await queueCandidate(baseName + '.part' + countNum, srcEntry.baseUrl);
            }
          }
          // Detect Godot GODOT_CONFIG executable assets
          const godotMatch = srcEntry.text.match(/["']executable["']\s*:\s*["']([^"'\s<>\\]+)["']/i);
          if (godotMatch && godotMatch[1]) {
            const exe = godotMatch[1];
            for (const ext of ['.wasm', '.pck', '.worker.js', '.audio.worklet.js', '.side.wasm']) {
              await queueCandidate(exe + ext, srcEntry.baseUrl);
            }
          }
          // Detect Construct 3 runtime manifest files
          if (/c3runtime|offlineclient|Construct\s*3/i.test(srcEntry.text)) {
            for (const c3File of ['offline.json', 'data.json', 'appmanifest.json', 'scripts/dispatchworker.js', 'scripts/jobworker.js', 'workermain.js']) {
              await queueCandidate(c3File, srcEntry.baseUrl);
            }
          }
          // Detect ES module imports
          if (srcEntry.isModule) {
            const modRe = new RegExp(ES_MODULE_IMPORT_PATTERN.source, 'gi');
            let modMatch;
            while ((modMatch = modRe.exec(srcEntry.text)) !== null) {
              const spec = modMatch[1] || modMatch[2];
              if (spec && !isSkippableRef(spec)) {
                await queueCandidate(spec, srcEntry.baseUrl, { isModule: true, moduleSpecifier: spec });
              }
            }
          }
        }

        for (let i = 0; i < pendingUrls.length && cache.size < maxFiles; i += FETCH_BATCH_SIZE) {
          const batch = pendingUrls.slice(i, i + FETCH_BATCH_SIZE);
          const fetchedBatch = await Promise.all(
            batch.map(async (item) => {
              const fetched = await loadAsset(item.resolved, 'asset', { optional: true });
              return { item, fetched };
            })
          );
          for (const { item, fetched } of fetchedBatch) {
            if (!fetched) continue;
            if (!fetched.inlinedInDom) {
              const dUrl = await fetched.getDataUrl();
              registerDynamicKeys(dynamicAssets, item.resolved, assetBaseUrl, dUrl, item.scriptBaseUrl, Array.from(discoveredBases));
              if (item.isModule && Array.isArray(item.moduleSpecifiers) && item.moduleSpecifiers.length) {
                for (const spec of item.moduleSpecifiers) {
                  importMapEntries[spec] = dUrl;
                }
                importMapEntries[item.resolved] = dUrl;
              }
            }
            const lowerUrl = item.resolved.split(/[?#]/)[0].toLowerCase();
            if (!scannedUrls.has(item.resolved) &&
              fetched.blob.size <= MAX_NESTED_TEXT_BYTES &&
              (/\.(?:json|js|mjs|cjs|atlas|xml|cfg|webmanifest)$/i.test(lowerUrl) ||
                /(?:json|javascript)/i.test(fetched.contentType || ''))) {
              scannedUrls.add(item.resolved);
              try {
                const nestedText = await fetched.blob.text();
                scanQueue.push({ text: nestedText, baseUrl: item.resolved, isModule: item.isModule });
              } catch (_) {}
            }
          }
        }

        if (splitProbeBases.size) {
          const toProbe = Array.from(splitProbeBases);
          splitProbeBases.clear();
          for (const entryJson of toProbe) {
            let prefix, sBase;
            try { [prefix, sBase] = JSON.parse(entryJson); } catch (_) { continue; }
            const candidateBases = [assetBaseUrl, sBase, ...discoveredBases].filter(Boolean);
            for (let partIdx = 1; partIdx <= 99 && cache.size < maxFiles; partIdx++) {
              let foundAny = false;
              for (const b of candidateBases) {
                let resolved;
                try { resolved = new URL(prefix + '.part' + partIdx, b).href; } catch (_) { continue; }
                if (!canFetchUrl(resolved, allowedOrigins)) continue;
                const fetched = await loadAsset(resolved, 'asset', { optional: true });
                if (fetched) {
                  foundAny = true;
                  if (!fetched.inlinedInDom) {
                    const dUrl = await fetched.getDataUrl();
                    registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, dUrl, sBase, Array.from(discoveredBases));
                  }
                }
              }
              if (!foundAny) break;
            }
          }
        }
      }

      // 8. Inject offline virtual asset shim at top of <head> if any dynamic assets or SDK stubs exist
      const shimCode = buildOfflineAssetShim(dynamicAssets, {
        baseHref: assetBaseUrl,
        stubPokiSdk: needsPokiSdkStub
      });
      const shimTarget = doc.head || doc.body || doc.documentElement;
      if (Object.keys(importMapEntries).length > 0 && shimTarget) {
        const importMapEl = doc.createElement('script');
        importMapEl.setAttribute('type', 'importmap');
        importMapEl.textContent = JSON.stringify({ imports: importMapEntries }).replace(/<\/script/gi, '<\\/script');
        shimTarget.insertBefore(importMapEl, shimTarget.firstChild);
      }
      if (shimCode && shimTarget) {
        const shimEl = doc.createElement('script');
        shimEl.setAttribute('data-cosmic-offline-shim', '1');
        shimEl.textContent = shimCode;
        shimTarget.insertBefore(shimEl, shimTarget.firstChild);
      }

      const serialized = '<!doctype html>\n<!-- Cosmic Offline Game Pack: ' +
        String(gameInfo.name || 'Game').replace(/--/g, '-') +
        ' | Bundled ' + new Date().toISOString() + ' -->\n' +
        doc.documentElement.outerHTML;
      return { serialized, hasExternalEmbed };
    }

    const result = await bundleDocument(entryUrl, 0);
    if (result.hasExternalEmbed && cache.size <= 1) {
      throw new Error((gameInfo.name || 'This game') + ' embeds an external online site and cannot be saved as an offline pack.');
    }
    const html = result.serialized;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const fileName = safeOfflineFilename(gameInfo.name);
    return {
      html,
      blob,
      fileName,
      totalBytes: blob.size,
      sourceBytes: totalBytes,
      fileCount: cache.size,
      cachedUrls: Array.from(cache.keys()),
      skippedExternal: Array.from(skippedExternal),
      hasExternalEmbed: result.hasExternalEmbed
    };
  }

  const MANIFEST_KEY = 'cosmicOfflinePackManifestV1';
  const MANIFEST_DB_NAME = 'cosmicOfflinePacksDB';
  const MANIFEST_STORE_NAME = 'packs';
  const COMPACT_LOCAL_LIMIT = 100;

  function createOfflinePackManifestStore(env = {}) {
    const ls = env.localStorage !== undefined
      ? env.localStorage
      : (typeof localStorage !== 'undefined' ? localStorage : null);
    const idbFactory = env.indexedDB !== undefined
      ? env.indexedDB
      : (typeof indexedDB !== 'undefined' ? indexedDB : null);

    let list = [];
    let hydrated = false;
    let hydratePromise = null;
    let dbPromise = null;
    const byPath = new Map();
    const byUrl = new Map();
    const byName = new Map();

    function normalizeRecord(raw) {
      if (!raw || typeof raw !== 'object') return null;
      const path = String(raw.path || '').trim();
      const name = String(raw.name || '').trim();
      if (!path || !name) return null;
      return {
        id: String(raw.id || path),
        name,
        source: String(raw.source || 'Cosmic Local'),
        category: String(raw.category || 'Arcade'),
        path,
        url: String(raw.url || ''),
        sameOriginUrl: String(raw.sameOriginUrl || ''),
        bytes: Number(raw.bytes) || 0,
        files: Number(raw.files) || 0,
        assets: Array.isArray(raw.assets) ? raw.assets.slice(0, 8) : [],
        installedAt: String(raw.installedAt || ''),
        scope: String(raw.scope || 'cosmic-internal-offline-pack')
      };
    }

    function rebuildIndexes() {
      byPath.clear();
      byUrl.clear();
      byName.clear();
      for (const pk of list) {
        byPath.set(pk.path, pk);
        if (pk.url) byUrl.set(pk.url, pk);
        if (pk.sameOriginUrl) byUrl.set(pk.sameOriginUrl, pk);
        const lower = pk.name.toLowerCase();
        if (!byName.has(lower)) byName.set(lower, pk);
      }
    }

    function readLegacyLocal() {
      if (!ls) return [];
      try {
        const parsed = JSON.parse(ls.getItem(MANIFEST_KEY) || '[]');
        if (!Array.isArray(parsed)) return [];
        const out = [];
        for (const item of parsed) {
          const rec = normalizeRecord(item);
          if (rec) out.push(rec);
        }
        return out;
      } catch (_) {
        return [];
      }
    }

    function syncCompactMirror() {
      if (!ls) return;
      try {
        if (list.length <= COMPACT_LOCAL_LIMIT) {
          ls.setItem(MANIFEST_KEY, JSON.stringify(list));
        } else {
          // Avoid synchronous localStorage bloat/quota freeze when storing hundreds or thousands of packs
          ls.setItem(MANIFEST_KEY, JSON.stringify({
            indexedDbBacked: true,
            count: list.length,
            updatedAt: Date.now()
          }));
        }
      } catch (_) {
        try {
          ls.setItem(MANIFEST_KEY, JSON.stringify({ indexedDbBacked: true, count: list.length }));
        } catch (__) {}
      }
    }

    // Seed immediately from compact localStorage when small so tick-0 render is synchronous
    list = readLegacyLocal();
    rebuildIndexes();

    function openDb() {
      if (!idbFactory || typeof idbFactory.open !== 'function') return Promise.resolve(null);
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve) => {
        try {
          const req = idbFactory.open(MANIFEST_DB_NAME, 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(MANIFEST_STORE_NAME)) {
              db.createObjectStore(MANIFEST_STORE_NAME, { keyPath: 'path' });
            }
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
      return dbPromise;
    }

    function idbGetAll(db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(MANIFEST_STORE_NAME, 'readonly');
          const store = tx.objectStore(MANIFEST_STORE_NAME);
          const req = store.getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (_) {
          resolve([]);
        }
      });
    }

    function idbPutMany(db, records) {
      if (!records.length) return Promise.resolve();
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(MANIFEST_STORE_NAME, 'readwrite');
          const store = tx.objectStore(MANIFEST_STORE_NAME);
          for (const r of records) store.put(r);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    }

    function idbDelete(db, path) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(MANIFEST_STORE_NAME, 'readwrite');
          tx.objectStore(MANIFEST_STORE_NAME).delete(path);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    }

    function idbClear(db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(MANIFEST_STORE_NAME, 'readwrite');
          tx.objectStore(MANIFEST_STORE_NAME).clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch (_) {
          resolve();
        }
      });
    }

    async function hydrate() {
      if (hydrated) return list;
      if (hydratePromise) return hydratePromise;
      hydratePromise = (async () => {
        const db = await openDb();
        if (db) {
          const rows = (await idbGetAll(db)).map(normalizeRecord).filter(Boolean);
          if (rows.length > 0) {
            // Merge any newer in-memory/local records not yet in IDB
            const merged = new Map();
            for (const r of rows) merged.set(r.path, r);
            const missingInIdb = [];
            for (const r of list) {
              if (!merged.has(r.path)) {
                merged.set(r.path, r);
                missingInIdb.push(r);
              }
            }
            if (missingInIdb.length) await idbPutMany(db, missingInIdb);
            list = Array.from(merged.values()).sort((a, b) =>
              String(b.installedAt || '').localeCompare(String(a.installedAt || ''))
            );
          } else if (list.length > 0) {
            await idbPutMany(db, list);
          }
        }
        rebuildIndexes();
        syncCompactMirror();
        hydrated = true;
        return list;
      })();
      try {
        return await hydratePromise;
      } finally {
        hydratePromise = null;
      }
    }

    function getAllSync() {
      if (!hydrated && list.length === 0) {
        const legacy = readLegacyLocal();
        if (legacy.length) {
          list = legacy;
          rebuildIndexes();
        }
      }
      return list;
    }

    function findSync({ path, url, name } = {}) {
      if (path && byPath.has(path)) return byPath.get(path);
      if (url && byUrl.has(url)) return byUrl.get(url);
      if (name) {
        const lower = String(name).trim().toLowerCase();
        if (byName.has(lower)) return byName.get(lower);
      }
      return null;
    }

    function filter(query = '', offset = 0, limit = 24) {
      const all = getAllSync();
      const q = String(query || '').trim().toLowerCase();
      const matched = q
        ? all.filter((pk) =>
            pk.name.toLowerCase().includes(q) ||
            pk.source.toLowerCase().includes(q) ||
            pk.category.toLowerCase().includes(q)
          )
        : all;
      const safeOffset = Math.max(0, Number(offset) || 0);
      const safeLimit = Math.max(1, Number(limit) || 24);
      return {
        total: matched.length,
        totalInstalled: all.length,
        items: matched.slice(safeOffset, safeOffset + safeLimit),
        hasMore: safeOffset + safeLimit < matched.length
      };
    }

    async function upsert(rawRecord) {
      const rec = normalizeRecord(rawRecord);
      if (!rec) return null;
      await hydrate();
      list = [rec, ...list.filter((x) => x.path !== rec.path)];
      rebuildIndexes();
      syncCompactMirror();
      const db = await openDb();
      if (db) await idbPutMany(db, [rec]);
      return rec;
    }

    async function remove(path) {
      const targetPath = String(path || '').trim();
      if (!targetPath) return null;
      await hydrate();
      const removed = byPath.get(targetPath) || null;
      list = list.filter((x) => x.path !== targetPath);
      rebuildIndexes();
      syncCompactMirror();
      const db = await openDb();
      if (db) await idbDelete(db, targetPath);
      return removed;
    }

    async function clear() {
      list = [];
      hydrated = true;
      rebuildIndexes();
      if (ls) {
        try { ls.setItem(MANIFEST_KEY, '[]'); } catch (_) {}
      }
      const db = await openDb();
      if (db) await idbClear(db);
    }

    return {
      MANIFEST_KEY,
      COMPACT_LOCAL_LIMIT,
      hydrate,
      getAllSync,
      countSync: () => getAllSync().length,
      findSync,
      filter,
      upsert,
      remove,
      clear
    };
  }

  const ManifestStore = createOfflinePackManifestStore();

  globalScope.CosmicOfflinePacks = {
    MAX_PACK_FILES,
    MAX_PACK_BYTES,
    isOfflinePackSupported,
    safeOfflineFilename,
    resolveOfflineGameUrl,
    buildOfflinePackCatalog,
    filterOfflinePackCatalog,
    escapeInlineScript,
    rewriteCssForOffline,
    buildOfflineAssetShim,
    buildStandaloneOfflinePack,
    createOfflinePackManifestStore,
    ManifestStore
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = globalScope.CosmicOfflinePacks;
  }
})(typeof window !== 'undefined' ? window : globalThis);
