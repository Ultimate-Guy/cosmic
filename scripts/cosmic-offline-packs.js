((globalScope) => {
  'use strict';

  const MAX_PACK_FILES = 250;
  const MAX_PACK_BYTES = 75 * 1024 * 1024;
  const CORS_FRIENDLY_HOSTS = new Set([
    'cdn.jsdelivr.net',
    'raw.githubusercontent.com',
    'fonts.googleapis.com',
    'fonts.gstatic.com',
    'unpkg.com',
    'cdnjs.cloudflare.com',
    'esm.sh',
    'cosmicv2.v75ultimate.workers.dev'
  ]);
  const DYNAMIC_ASSET_PATTERN = /["']([^"'\s<>\\]+\.(?:js|css|png|jpe?g|webp|gif|svg|json|mp3|ogg|wav|webm|mp4|woff2?|ttf|otf|wasm|xml|csv|txt|data|pck)(?:[?#][^"']*)?)["']/gi;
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
      '.webm': 'video/webm',
      '.mp4': 'video/mp4',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.otf': 'font/otf',
      '.wasm': 'application/wasm',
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

  function buildOfflineAssetShim(assetMapEntries) {
    if (!assetMapEntries || !Object.keys(assetMapEntries).length) return '';
    const payload = JSON.stringify(assetMapEntries).replace(/<\/script/gi, '<\\/script');
    return `(function(){
  var ASSETS=${payload};
  function resolveKey(raw){
    if(typeof raw!=='string'||!raw||/^(?:data:|blob:|javascript:)/i.test(raw))return null;
    if(Object.prototype.hasOwnProperty.call(ASSETS,raw))return ASSETS[raw];
    var clean=raw.replace(/^\\.\\//,'');
    if(Object.prototype.hasOwnProperty.call(ASSETS,clean))return ASSETS[clean];
    try{
      var u=new URL(raw,location.href);
      if(Object.prototype.hasOwnProperty.call(ASSETS,u.href))return ASSETS[u.href];
      if(Object.prototype.hasOwnProperty.call(ASSETS,u.pathname))return ASSETS[u.pathname];
      var noSlash=u.pathname.replace(/^\\/+/, '');
      if(Object.prototype.hasOwnProperty.call(ASSETS,noSlash))return ASSETS[noSlash];
    }catch(_){}
    var noQuery=clean.split(/[?#]/)[0];
    if(Object.prototype.hasOwnProperty.call(ASSETS,noQuery))return ASSETS[noQuery];
    var keys=Object.keys(ASSETS);
    for(var i=0;i<keys.length;i++){
      var k=keys[i];
      if(k.length>=noQuery.length&&k.endsWith('/'+noQuery))return ASSETS[k];
    }
    return null;
  }
  function dataUrlToBytes(dataUrl){
    var idx=dataUrl.indexOf(',');
    var meta=dataUrl.slice(5,idx);
    var mime=(meta.split(';')[0])||'application/octet-stream';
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
  var origFetch=typeof window.fetch==='function'?window.fetch.bind(window):null;
  if(origFetch){
    window.fetch=function(input,init){
      var reqUrl=typeof input==='string'?input:(input&&typeof input.url==='string'?input.url:'');
      var hit=resolveKey(reqUrl);
      if(hit){
        var parsed=dataUrlToBytes(hit);
        return Promise.resolve(new Response(parsed.bytes,{status:200,headers:{'Content-Type':parsed.mime}}));
      }
      return origFetch(input,init);
    };
  }
  if(typeof XMLHttpRequest!=='undefined'){
    var OrigXHR=XMLHttpRequest;
    var origOpen=OrigXHR.prototype.open;
    var origSend=OrigXHR.prototype.send;
    OrigXHR.prototype.open=function(method,url){
      this.__cosmicOfflineHit=resolveKey(String(url||''));
      this.__cosmicOfflineUrl=String(url||'');
      return origOpen.apply(this,arguments);
    };
    OrigXHR.prototype.send=function(body){
      if(this.__cosmicOfflineHit){
        var self=this;
        var parsed=dataUrlToBytes(this.__cosmicOfflineHit);
        var buf=parsed.bytes.buffer.slice(parsed.bytes.byteOffset,parsed.bytes.byteOffset+parsed.bytes.byteLength);
        setTimeout(function(){
          try{
            Object.defineProperty(self,'readyState',{configurable:true,get:function(){return 4}});
            Object.defineProperty(self,'status',{configurable:true,get:function(){return 200}});
            Object.defineProperty(self,'statusText',{configurable:true,get:function(){return 'OK'}});
            Object.defineProperty(self,'responseURL',{configurable:true,get:function(){return self.__cosmicOfflineUrl}});
            if(self.responseType==='arraybuffer'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return buf}});
            }else if(self.responseType==='blob'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return new Blob([buf],{type:parsed.mime})}});
            }else{
              var txt=new TextDecoder().decode(parsed.bytes);
              if(self.responseType==='json'){
                var j=null;try{j=JSON.parse(txt)}catch(_){}
                Object.defineProperty(self,'response',{configurable:true,get:function(){return j}});
              }else{
                Object.defineProperty(self,'response',{configurable:true,get:function(){return txt}});
              }
              Object.defineProperty(self,'responseText',{configurable:true,get:function(){return txt}});
            }
          }catch(_){}
          if(typeof self.onreadystatechange==='function')self.onreadystatechange();
          if(typeof self.onload==='function')self.onload();
        },0);
        return;
      }
      return origSend.apply(this,arguments);
    };
  }
  function patchSrcProp(proto){
    if(!proto)return;
    var desc=Object.getOwnPropertyDescriptor(proto,'src');
    if(!desc||!desc.set)return;
    Object.defineProperty(proto,'src',{
      configurable:true,
      enumerable:desc.enumerable,
      get:desc.get,
      set:function(v){
        var hit=resolveKey(String(v||''));
        return desc.set.call(this,hit||v);
      }
    });
  }
  try{patchSrcProp(HTMLImageElement.prototype)}catch(_){}
  try{patchSrcProp(HTMLAudioElement.prototype)}catch(_){}
  try{patchSrcProp(HTMLSourceElement.prototype)}catch(_){}
})();`;
  }

  function registerDynamicKeys(map, resolvedUrl, assetBaseUrl, dataUrl) {
    if (!resolvedUrl || !dataUrl) return;
    map[resolvedUrl] = dataUrl;
    try {
      const u = new URL(resolvedUrl);
      const base = new URL(assetBaseUrl);
      map[u.pathname] = dataUrl;
      if (u.origin === base.origin) {
        const baseDir = base.pathname.replace(/[^/]*$/, '');
        if (u.pathname.startsWith(baseDir)) {
          const rel = u.pathname.slice(baseDir.length);
          if (rel) {
            map[rel] = dataUrl;
            map['./' + rel] = dataUrl;
          }
        }
      }
    } catch (_) {}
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

    async function loadAsset(urlStr, expectedKind = 'asset') {
      if (cache.has(urlStr)) return cache.get(urlStr);
      if (cache.size >= maxFiles) return null;
      if (!canFetchUrl(urlStr, allowedOrigins)) {
        skippedExternal.add(urlStr);
        return null;
      }
      let response;
      try {
        const u = new URL(urlStr);
        const mode = u.origin === currentOrigin ? 'same-origin' : 'cors';
        response = await fetchFn(u.href, { cache: 'no-store', mode });
      } catch (_) {
        skippedExternal.add(urlStr);
        return null;
      }
      if (!response || !response.ok) {
        skippedExternal.add(urlStr);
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
      const rawHtml = await entryAsset.blob.text();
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
      let hasExternalEmbed = false;

      // 1. Inline external stylesheets and rewrite CSS url()/@import
      const links = Array.from(doc.querySelectorAll('link[href]'));
      for (const link of links) {
        const rel = String(link.getAttribute('rel') || '').toLowerCase();
        const rawHref = link.getAttribute('href');
        if (isSkippableRef(rawHref)) continue;
        let resolved;
        try { resolved = new URL(rawHref, assetBaseUrl).href; } catch (_) { continue; }
        if (rel.split(/\s+/).includes('stylesheet')) {
          const cssAsset = await loadAsset(resolved, 'css');
          if (!cssAsset) continue;
          cssAsset.inlinedInDom = true;
          const cssText = await cssAsset.blob.text();
          const rewritten = await rewriteCssForOffline(cssText, resolved, loadAsset);
          const styleEl = doc.createElement('style');
          styleEl.setAttribute('data-cosmic-offline-src', rawHref);
          styleEl.textContent = rewritten;
          link.replaceWith(styleEl);
        } else if (/(?:icon|shortcut|apple-touch-icon)/i.test(rel)) {
          const iconAsset = await loadAsset(resolved, 'asset');
          if (iconAsset) {
            iconAsset.inlinedInDom = true;
            link.setAttribute('href', await iconAsset.getDataUrl());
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
        const typeAttr = String(scriptEl.getAttribute('type') || '').trim().toLowerCase();
        if (typeAttr && !['text/javascript', 'application/javascript', 'module', 'text/ecmascript'].includes(typeAttr)) {
          continue;
        }
        if (!scriptEl.hasAttribute('src')) {
          if (scriptEl.textContent) {
            jsSourcesToScan.push({ text: scriptEl.textContent, baseUrl: assetBaseUrl });
          }
          continue;
        }
        const rawSrc = scriptEl.getAttribute('src');
        if (isSkippableRef(rawSrc)) continue;
        let resolved;
        try { resolved = new URL(rawSrc, assetBaseUrl).href; } catch (_) { continue; }
        const jsAsset = await loadAsset(resolved, 'js');
        if (!jsAsset) continue;
        jsAsset.inlinedInDom = true;
        const jsText = await jsAsset.blob.text();
        jsSourcesToScan.push({ text: jsText, baseUrl: resolved });

        const hadDefer = scriptEl.hasAttribute('defer') || scriptEl.hasAttribute('async');
        const inHead = Boolean(doc.head && doc.head.contains(scriptEl));
        scriptEl.removeAttribute('src');
        scriptEl.removeAttribute('integrity');
        scriptEl.removeAttribute('crossorigin');
        scriptEl.removeAttribute('defer');
        scriptEl.removeAttribute('async');
        scriptEl.setAttribute('data-cosmic-offline-src', rawSrc);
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
        ['object', ['data']]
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

      // 7. Scan JS sources for dynamic relative/base-origin asset fetches
      const assetBaseOrigin = new URL(assetBaseUrl).origin;
      const dynamicAssets = {};
      for (const srcEntry of jsSourcesToScan) {
        const regex = new RegExp(DYNAMIC_ASSET_PATTERN.source, 'gi');
        let match;
        while ((match = regex.exec(srcEntry.text)) !== null) {
          if (cache.size >= maxFiles) break;
          const candidate = match[1];
          if (!candidate || candidate.length > 260) continue;
          let resolved;
          try {
            resolved = new URL(candidate, assetBaseUrl).href;
          } catch (_) {
            continue;
          }
          const resolvedOrigin = new URL(resolved).origin;
          if (!allowedOrigins.has(resolvedOrigin) && resolvedOrigin !== assetBaseOrigin) continue;
          if (cache.has(resolved)) {
            const existing = cache.get(resolved);
            if (!existing.inlinedInDom) {
              registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, await existing.getDataUrl());
            }
            continue;
          }
          const fetched = await loadAsset(resolved, 'asset');
          if (fetched && !fetched.inlinedInDom) {
            registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, await fetched.getDataUrl());
          }
        }
      }

      // 8. Inject offline virtual asset shim at top of <head> if any dynamic assets exist
      const shimCode = buildOfflineAssetShim(dynamicAssets);
      const shimTarget = doc.head || doc.body || doc.documentElement;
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
