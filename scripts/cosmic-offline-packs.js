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
  const IGNORABLE_ONLINE_SCRIPT_RE = /(?:\/scripts\/(?:cosmic-notification-toasts|cosmic-entry-cloak|calculus-learning|cosmic-devtools-guard|cosmic-word-filter|game-guard|cosmic-wrapper-controls|cosmic-global-state|cosmic-dev-tools)\.js|\/storage\/js\/cloak\.js|^\/cloak\.js$|coi-serviceworker|poki-sdk|crazygames-sdk|adinplay|analytics|gtag\/js|adsbygoogle|ima3\.js|gstatic\.com\/firebasejs\/)/i;
  const DYNAMIC_ASSET_PATTERN = /["']([^"'\s<>\\]+\.(?:js|mjs|cjs|css|png|jpe?g|webp|gif|svg|ico|bmp|json|webmanifest|mp3|ogg|wav|m4a|aac|flac|webm|mp4|woff2?|ttf|otf|wasm|unityweb|mem|bin|pak|bundle|glb|gltf|obj|mtl|atlas|fnt|xml|csv|txt|data|pck|br|gz|swf|waf|nes|gb|gba|nds|n64|smc|sfc|md|iso|rom|zip|7z|unity3d|assets|resource)(?:\.part\d+)?(?:[?#][^"']*)?)["']/gi;
  const GET_PARTS_PATTERN = /getParts\(\s*["']([^"']+)["']\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
  const ES_MODULE_IMPORT_PATTERN = /(?:import|export)\s+(?:[^"';()]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/gi;
  const CSS_URL_OR_IMPORT_PATTERN = /@import\s+(?:url\(\s*['"]?([^'")]+)['"]?\s*\)|['"]([^'"]+)['"])\s*;|url\(\s*(['"]?)([^'")]+)\3\s*\)/gi;

  function isPlausibleDynamicAsset(candidate) {
    if (typeof candidate !== 'string') return false;
    const s = candidate.trim();
    if (!s || s.length > 260) return false;
    if (/[\s{}$*`<>|\\]/.test(s)) return false;
    if (s.startsWith('.') && !s.startsWith('./') && !s.startsWith('../')) return false;
    const clean = s.split(/[?#]/)[0];
    if (!clean || clean.endsWith('/')) return false;
    const baseName = clean.split('/').pop() || '';
    const dotIdx = baseName.lastIndexOf('.');
    if (dotIdx <= 0) return false;
    const stem = baseName.slice(0, dotIdx);
    const ext = baseName.slice(dotIdx + 1).toLowerCase();
    // Skip ultra-short minified JS string noise like "a.js", "e.txt", "0.json" unless explicitly pathed
    if (!clean.includes('/') && stem.length <= 2 && /^(?:js|css|txt|bin|data|json|xml|csv|png)$/i.test(ext)) return false;
    if (/(?:example\.com|node_modules\/|w3\.org|schemas\.|openxmlformats|localhost\b|127\.0\.0\.1)/i.test(s)) return false;
    return true;
  }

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
    '\\brivals\\b|' +
    '\\bsmash\\s*karts?\\b|\\bsmashkarts(?:working)?\\b|' +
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
    '\\b(?:basket|kart|football|soccer|wrestle)\\s*bros\\b|\\b(?:basket|kart|football|soccer|wrestle)bros\\b|' +
    '\\b(?:cleanup|dash|doomz|ducklings|growden|harvest|hole|konkr|meow|pixelbattlegrounds|rocketgoal|snowball|stackball|state|tall|territorial|waterpool|yohoho)io\\b|' +
    '\\bteam\\s*fortress\\s*2\\b|' +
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

  // Only entries actually routed to the owner's repositories (or checked-in
  // Cosmic game pages) qualify. A name match or a Poki URL is not provenance.
  function isOwnedGameEntry(rawPath) {
    const raw=String(rawPath||'').trim();
    if (!raw || raw.startsWith('//') || /[\\]/.test(raw)) return false;
    try {
      const absolute=/^[a-z][a-z0-9+.-]*:/i.test(raw);
      const u=new URL(raw,'https://cosmicv2.v75ultimate.workers.dev/');
      if(u.protocol!=='https:' || u.username || u.password || u.port) return false;
      const worker=u.hostname==='cosmicv2.v75ultimate.workers.dev';
      const pages=u.hostname==='ultimate-guy.github.io';
      const cdn=u.hostname==='cdn.jsdelivr.net';
      if(absolute && !worker && !pages && !cdn) return false;
      const path=decodeURIComponent(u.pathname);
      if(path.includes('\\') || path.split('/').some(part=>part==='..'||part==='.') || /[\u0000-\u001f]/.test(path)) return false;
      if((!absolute||worker||pages) && /^\/(?:cosmic\/)?pages\/lessons\/[^/]+\/.+\.html$/i.test(path) && !/poki-shell\.html/i.test(path)) return true;
      if((!absolute||worker) && /^\/ugs\/[^/]+\.html$/i.test(path)) return true;
      if((!absolute||worker) && /^\/ugs-repo\/(?:main|[a-f0-9]{40})\/UGS-Files\/.+/i.test(path)) return true;
      const assetPath=cdn?path:path.replace(/^\/ugs-cdn(?=\/)/i,'');
      if(!cdn && !(!absolute||worker)) return false;
      if(!cdn && !/^\/ugs-cdn\//i.test(path)) return false;
      return /^\/gh\/Ultimate-Guy\/(?:cosmicgames|cosmicgames2|Games-lib|AntimatterDimensions)@[a-f0-9]{40}\/.+/i.test(assetPath);
    } catch (_) { return false; }
  }

  const GEOMETRY_OFFLINE = Object.freeze({
    catalog: 'https://gd-webport.pages.dev/',
    install: 'https://cosmic-source-geometry-dash.v75ultimate.workers.dev/offline-install?studio=1',
    play: 'https://cosmic-source-geometry-dash.v75ultimate.workers.dev/play/v5?offline=1'
  });

  function geometryPackBridge(operation, onProgress) {
    const command={install:'cosmic-geometry-install-start',status:'cosmic-geometry-pack-status',refresh:'cosmic-geometry-pack-refresh',remove:'cosmic-geometry-pack-remove'}[operation];
    return new Promise((resolve, reject) => {
      const url = new URL(GEOMETRY_OFFLINE.install);
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.title = 'Geometry Dash offline storage';
      frame.referrerPolicy = 'no-referrer';
      let timer;
      let started = false;
      function finish(error, result) {
        clearTimeout(timer);
        window.removeEventListener('message', receive);
        frame.remove();
        if (error) reject(new Error(error)); else resolve(result);
      }
      function armTimeout(ms) {
        clearTimeout(timer);
        timer = setTimeout(() => finish('Geometry Dash offline storage did not respond. Reconnect and try again.'), ms);
      }
      function receive(event) {
        if (event.source !== frame.contentWindow || event.origin !== url.origin) return;
        const data = event.data;
        if (data?.type !== 'cosmic-geometry-install') return;
        if (data.state === 'ready' && !started) {
          started = true;
          armTimeout(['install','refresh'].includes(operation)?110000:10000);
          frame.contentWindow.postMessage({type:command}, url.origin);
        } else if (started && data.state === 'progress') {
          armTimeout(110000);
          onProgress?.(data.message, Math.max(0, Math.min(99, Number(data.percent) || 0)));
        } else if (started && operation==='refresh' && data.state==='unchanged') {
          finish(null,null);
        } else if (started && data.state === {refresh:'installed',install:'installed',status:'status',remove:'removed'}[operation]) {
          if(operation==='remove' || (operation==='status' && data.pack===null))finish(null, null);
          else if(data.pack?.files===79 && Number.isSafeInteger(data.pack.bytes) && data.pack.bytes>0)finish(null, data.pack);
          else finish('The game did not report a complete offline pack. Reconnect and try again.');
        } else if (started && data.state === 'error') {
          finish(data.message || 'Geometry Dash installation could not finish.');
        }
      }
      window.addEventListener('message', receive);
      armTimeout(15000);
      frame.src = url.href;
      document.body.appendChild(frame);
    });
  }

  function geometryPackRecord(stats, game = {}) {
    return {id:GEOMETRY_OFFLINE.catalog,path:GEOMETRY_OFFLINE.catalog,name:'Real Geometry Dash',
      source:game.source||'Cosmic Local',category:game.category||'Arcade',url:GEOMETRY_OFFLINE.play,
      bytes:stats.bytes,files:stats.files,packVersion:PACK_VERSION,installedAt:new Date().toISOString()};
  }

  async function discoverGeometryOfflinePack() {
    if (navigator.onLine===false) return;
    await ManifestStore.hydrate();
    if (ManifestStore.findSync({path:GEOMETRY_OFFLINE.catalog})) return;
    const stats=await geometryPackBridge('status');
    if (stats && !ManifestStore.findSync({path:GEOMETRY_OFFLINE.catalog})) {
      await ManifestStore.upsert(geometryPackRecord(stats));
    }
  }

  function isOfflinePackSupported(game) {
    if (game?.path === GEOMETRY_OFFLINE.catalog && game.name === 'Real Geometry Dash') return true;
    if (!game || !game.name || !game.path || !isOwnedGameEntry(game.path)) return false;
    const name = String(game.name).trim();
    const lowerName = name.toLowerCase();
    const category = String(game.category || '').trim().toLowerCase();
    const tags = Array.isArray(game.tags) ? game.tags.map((t) => String(t || '').toLowerCase()) : [];
    if (category === 'multiplayer' || tags.includes('multiplayer') || tags.includes('online-only')) return false;
    if (EXTERNAL_ONLY_LOCAL_NAMES.has(lowerName)) return false;
    if (ONLINE_MULTIPLAYER_TITLE_RE.test(name)) return false;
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
      if (g?.path && (/^pages\/lessons\//.test(g.path) || g.path === GEOMETRY_OFFLINE.catalog)) addEntry(g, 'Cosmic Local');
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
      if (IGNORABLE_ONLINE_SCRIPT_RE.test(u.hostname + u.pathname + u.search)) return true;
    } catch (_) {}
    return false;
  }

  // Installed games must tolerate a browser or embedding page withholding
  // gamepad access. Keep the native behavior whenever the API is allowed.
  function offlineInputGuard() {
    if (typeof navigator === 'undefined') return;
    for (const key of ['getGamepads', 'webkitGetGamepads']) {
      try {
        const poll = navigator[key];
        if (typeof poll !== 'function') continue;
        Object.defineProperty(navigator, key, {
          configurable: true,
          writable: true,
          value: function () {
            try { return Reflect.apply(poll, this, arguments); }
            catch (error) {
              if (error?.name === 'SecurityError' || error?.name === 'NotAllowedError') return [];
              throw error;
            }
          }
        });
      } catch (_) {}
    }
  }
  const INPUT_GUARD_ATTR = 'data-cosmic-offline-input="1"';
  const INPUT_GUARD_CODE = '(' + offlineInputGuard.toString() + ')();';
  function hasOfflineInputGuard(html) {
    return html.slice(0, 4096).includes('<script ' + INPUT_GUARD_ATTR + '>');
  }
  function addOfflineInputGuard(html) {
    if (hasOfflineInputGuard(html)) return html;
    const tag = '<script ' + INPUT_GUARD_ATTR + '>' + INPUT_GUARD_CODE + '</script>';
    // Keep legacy packs in standards mode, including ones with omitted <head>.
    const doctype = html.match(/^\s*<!doctype[^>]*>/i);
    const offset = doctype ? doctype[0].length : 0;
    const head = html.match(/<head\b[^>]*>/i);
    const firstScript = html.search(/<script\b/i);
    if (head && (firstScript < 0 || head.index < firstScript)) {
      const end = head.index + head[0].length;
      return html.slice(0, end) + tag + html.slice(end);
    }
    return html.slice(0, offset) + tag + html.slice(offset);
  }
  async function offlinePlaybackBlob(blob) {
    const html=addOfflineInputGuard(await blob.text());
    return new Blob([globalScope.CosmicGameAudio?.inject(html)||html], {type:'text/html; charset=UTF-8'});
  }

  function buildOfflineAssetShim(assetMapEntries, options = {}) {
    const entries = assetMapEntries || {};
    const rawKeys = Object.keys(entries);
    const hasAssets = rawKeys.length > 0;
    const stubPokiSdk = options.stubPokiSdk === true;
    const stubFirebase = options.stubFirebase === true;
    const stubGtag = options.stubGtag === true;
    if (!hasAssets && !stubPokiSdk && !stubFirebase && !stubGtag) return '';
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
  try{if(typeof window!=='undefined'){window.__COSMIC_OFFLINE_PACK_ACTIVE__=true;window.__COSMIC_OFFLINE_RUNTIME_VERSION__=4;}}catch(_){}
  var POOL=${poolPayload};
  var INDEX=${indexPayload};
  var BASE_HREF=${baseHrefJson};
  var PACK_CACHE_NAME='cosmic-offline-packs-v1';
  var BLOB_CACHE=Object.create(null);
  var IGNORABLE_HOST_RE=new RegExp(${ignorableHostRegexSrc},'i');
  function lookupIdx(k){
    return Object.prototype.hasOwnProperty.call(INDEX,k)?POOL[INDEX[k]]:null;
  }
  function isWasmUrl(u){
    return /\\.wasm(?:[?#]|$)/i.test(String(u||''));
  }
  function isPackCacheUrl(v){
    return typeof v==='string'&&v.indexOf('__cosmic_offline_pack__/')>=0;
  }
  function isIgnorableOfflineUrl(raw){
    try{
      var s=String(raw||'');
      var u=new URL(s,BASE_HREF||(typeof location!=='undefined'?location.href:'https://localhost/'));
      return IGNORABLE_HOST_RE.test(u.hostname)||/poki-sdk|\\/firebasejs\\//i.test(u.pathname+u.search);
    }catch(_){return false;}
  }
  // Unity's GameDistribution plugin can request this SDK through a relative
  // URL with the real SDK URL in its query. Supply the offline lifecycle instead.
  var GD_JS_BLOB=null;
  function getOfflineGdScript(raw){
    if(!/(?:^|[?=])(?:https?:)?\\/\\/html5\\.api\\.gamedistribution\\.com\\/main\\.min\\.js(?:[?#&]|$)/i.test(raw))return null;
    if(!GD_JS_BLOB){
      var gdCode=function(){
        var resume=function(){
          try{if(window.GD_OPTIONS&&typeof window.GD_OPTIONS.onEvent==='function')window.GD_OPTIONS.onEvent({name:'SDK_GAME_START'});}catch(_){}
        };
        window.gdsdk=window.gdsdk||{
          AdType:{Interstitial:'interstitial',Rewarded:'rewarded'},
          preloadAd:function(){return Promise.reject(new Error('Ads unavailable offline'));},
          showAd:function(type){
            resume();
            return type==='rewarded'?Promise.reject(new Error('Ads unavailable offline')):Promise.resolve();
          }
        };
        setTimeout(resume,0);
      };
      GD_JS_BLOB=URL.createObjectURL(new Blob(['('+gdCode.toString()+')();'],{type:'application/javascript'}));
    }
    return GD_JS_BLOB;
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
    if(isPackCacheUrl(dataUrl))return dataUrl;
    var parsedMime=overrideMime||(isWasmUrl(urlHint)?'application/wasm':'');
    var cacheKey=parsedMime+'|'+dataUrl.slice(0,96)+'|'+dataUrl.length;
    if(BLOB_CACHE[cacheKey])return BLOB_CACHE[cacheKey];
    var parsed=dataUrlToBytes(dataUrl,urlHint);
    var blob=new Blob([parsed.bytes],{type:parsedMime||parsed.mime});
    var u=URL.createObjectURL(blob);
    BLOB_CACHE[cacheKey]=u;
    return u;
  }
  function hasActiveSw(){
    try{return typeof location!=='undefined'&&location.protocol!=='blob:'&&typeof navigator!=='undefined'&&navigator.serviceWorker&&Boolean(navigator.serviceWorker.controller);}catch(_){return false;}
  }
  function readFromParentCache(hitUrl){
    return new Promise(function(resolve){
      try{
        if(typeof window==='undefined'||typeof location==='undefined'||location.protocol!=='blob:'||!window.parent||window.parent===window||typeof MessageChannel==='undefined'){
          return resolve(null);
        }
        var ch=new MessageChannel();
        var done=false;
        var timer=setTimeout(function(){if(!done){done=true;resolve(null);}},3500);
        ch.port1.onmessage=function(ev){
          if(done)return;
          done=true;
          clearTimeout(timer);
          var d=ev&&ev.data;
          if(d&&d.ok&&d.buffer){
            resolve(new Response(d.buffer,{status:200,headers:{'Content-Type':d.type||'application/octet-stream'}}));
          }else{
            resolve(null);
          }
        };
        window.parent.postMessage({type:'__COSMIC_OFFLINE_ASSET_REQ__',url:hitUrl},'*',[ch.port2]);
      }catch(_){resolve(null);}
    });
  }
  function readFromPackCache(hitUrl,fallbackFetch){
    try{
      if(typeof caches!=='undefined'&&caches&&typeof caches.open==='function'){
        return caches.open(PACK_CACHE_NAME).then(function(cache){
          return cache.match(hitUrl).then(function(res){
            if(res)return res;
            return cache.match(hitUrl,{ignoreSearch:true}).then(function(res2){
              if(res2)return res2;
              return readFromParentCache(hitUrl).then(function(pRes){
                if(pRes)return pRes;
                return fallbackFetch?fallbackFetch(hitUrl):null;
              });
            });
          });
        }).catch(function(){
          return readFromParentCache(hitUrl).then(function(pRes){
            if(pRes)return pRes;
            return fallbackFetch?fallbackFetch(hitUrl):null;
          });
        });
      }
    }catch(_){}
    return readFromParentCache(hitUrl).then(function(pRes){
      if(pRes)return pRes;
      return fallbackFetch?Promise.resolve(fallbackFetch(hitUrl)).catch(function(){return null;}):Promise.resolve(null);
    });
  }
  function getPackBlobUrl(hitUrl,overrideMime,urlHint){
    var key=(overrideMime||'')+'|'+hitUrl;
    if(BLOB_CACHE[key])return Promise.resolve(BLOB_CACHE[key]);
    return readFromPackCache(hitUrl,origFetch).then(function(res){
      if(!res)return hitUrl;
      return res.blob().then(function(b){
        var mime=overrideMime||(isWasmUrl(urlHint)?'application/wasm':b.type)||'application/octet-stream';
        var u=URL.createObjectURL(mime&&b.type!==mime?new Blob([b],{type:mime}):b);
        BLOB_CACHE[key]=u;
        return u;
      });
    }).catch(function(){return hitUrl;});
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
        if(isPackCacheUrl(hit)){
          return readFromPackCache(hit,origFetch).then(function(res){
            if(!res)return origFetch(input,init);
            if(method==='HEAD'){
              return new Response(null,{status:res.status||200,statusText:res.statusText||'OK',headers:res.headers});
            }
            return res;
          });
        }
        var parsed=dataUrlToBytes(hit,reqUrl);
        var resp=new Response(method==='HEAD'?null:parsed.bytes,{status:200,statusText:'OK',headers:{'Content-Type':parsed.mime,'Content-Length':String(parsed.bytes.length)}});
        try{Object.defineProperty(resp,'url',{configurable:true,get:function(){return resolveHitUrl(reqUrl)}});}catch(_){}
        return Promise.resolve(resp);
      }
      if(isIgnorableOfflineUrl(reqUrl)){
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
      this.__cosmicOfflineMethod=String(method||'GET').toUpperCase();
      this.__cosmicOfflineUrl=String(url||'');
      this.__cosmicOfflineHit=resolveKey(this.__cosmicOfflineUrl);
      this.__cosmicOfflineIgnorable=!this.__cosmicOfflineHit&&isIgnorableOfflineUrl(this.__cosmicOfflineUrl);
      this.__cosmicOfflineAsync=asyncFlag!==false;
      if(this.__cosmicOfflineHit||this.__cosmicOfflineIgnorable){
        try{return origOpen.apply(this,arguments);}catch(_){return;}
      }
      return origOpen.apply(this,arguments);
    };
    OrigXHR.prototype.send=function(body){
      if(this.__cosmicOfflineHit||this.__cosmicOfflineIgnorable){
        var self=this;
        var fulfillBytes=function(bytes,mime){
          var outBytes=self.__cosmicOfflineMethod==='HEAD'?new Uint8Array(0):bytes;
          var totalLen=bytes.length;
          var buf=outBytes.buffer.slice(outBytes.byteOffset,outBytes.byteOffset+outBytes.byteLength);
          try{
            Object.defineProperty(self,'readyState',{configurable:true,get:function(){return 4}});
            Object.defineProperty(self,'status',{configurable:true,get:function(){return 200}});
            Object.defineProperty(self,'statusText',{configurable:true,get:function(){return 'OK'}});
            Object.defineProperty(self,'responseURL',{configurable:true,get:function(){return resolveHitUrl(self.__cosmicOfflineUrl)}});
            self.getResponseHeader=function(name){
              var n=String(name||'').toLowerCase();
              if(n==='content-type')return mime;
              if(n==='content-length')return String(totalLen);
              return null;
            };
            self.getAllResponseHeaders=function(){
              return 'content-type: '+mime+'\\r\\ncontent-length: '+totalLen+'\\r\\n';
            };
            if(self.responseType==='arraybuffer'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return buf}});
            }else if(self.responseType==='blob'){
              Object.defineProperty(self,'response',{configurable:true,get:function(){return new Blob([buf],{type:mime})}});
            }else{
              var txt=self.__cosmicOfflineMethod==='HEAD'?'':new TextDecoder().decode(outBytes);
              if(self.responseType==='json'){
                var j=null;try{j=txt?JSON.parse(txt):null}catch(_){}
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
          var isNativeTarget=typeof EventTarget!=='undefined'&&(self instanceof EventTarget);
          try{if(typeof Event==='function')self.dispatchEvent(new Event('readystatechange'));}catch(_){}
          if(!isNativeTarget&&typeof self.onreadystatechange==='function')try{self.onreadystatechange();}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('progress',{lengthComputable:true,loaded:totalLen,total:totalLen}));}catch(_){}
          if(!isNativeTarget&&typeof self.onprogress==='function')try{self.onprogress({lengthComputable:true,loaded:totalLen,total:totalLen});}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('load',{lengthComputable:true,loaded:totalLen,total:totalLen}));}catch(_){}
          if(!isNativeTarget&&typeof self.onload==='function')try{self.onload();}catch(_){}
          try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('loadend',{lengthComputable:true,loaded:totalLen,total:totalLen}));}catch(_){}
          if(!isNativeTarget&&typeof self.onloadend==='function')try{self.onloadend();}catch(_){}
        };
        if(this.__cosmicOfflineIgnorable){
          var emptyBytes=new Uint8Array(0);
          if(self.__cosmicOfflineAsync===false)fulfillBytes(emptyBytes,'application/javascript');
          else setTimeout(function(){fulfillBytes(emptyBytes,'application/javascript');},0);
          return;
        }
        var hit=this.__cosmicOfflineHit;
        if(isPackCacheUrl(hit)){
          readFromPackCache(hit,origFetch).then(function(res){
            if(!res)throw new Error('Missing cached offline asset');
            var hdrMime=(res.headers&&res.headers.get&&res.headers.get('content-type'))||'application/octet-stream';
            var mime=self.__cosmicOfflineMime||(isWasmUrl(self.__cosmicOfflineUrl)?'application/wasm':hdrMime);
            return res.arrayBuffer().then(function(ab){
              fulfillBytes(new Uint8Array(ab),mime);
            });
          }).catch(function(){
            try{origSend.apply(self,arguments);}catch(_){fulfillBytes(new Uint8Array(0),'application/octet-stream');}
          });
          return;
        }
        var parsed=dataUrlToBytes(hit,this.__cosmicOfflineUrl);
        var mime=this.__cosmicOfflineMime||parsed.mime;
        if(self.__cosmicOfflineAsync===false){
          fulfillBytes(parsed.bytes,mime);
        }else{
          setTimeout(function(){fulfillBytes(parsed.bytes,mime);},0);
        }
        return;
      }
      return origSend.apply(this,arguments);
    };
  }
  function assignSrcValue(el,setter,hit,asBlobMime,rawStr){
    if(isPackCacheUrl(hit)){
      var cacheKey=(asBlobMime||'')+'|'+hit;
      if(BLOB_CACHE[cacheKey])return setter.call(el,BLOB_CACHE[cacheKey]);
      getPackBlobUrl(hit,asBlobMime,rawStr).then(function(u){
        try{setter.call(el,u);}catch(_){}
      });
      return;
    }
    return setter.call(el,asBlobMime?toBlobUrl(hit,asBlobMime,rawStr):hit);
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
        if(!val&&typeof this.getAttribute==='function'){
          var orig=this.getAttribute('data-cosmic-offline-src');
          if(orig)return resolveHitUrl(orig);
        }
        return val;
      },
      set:function(v){
        var rawStr=String(v||'');
        var hit=resolveKey(rawStr);
        if(hit){
          if(typeof this.setAttribute==='function'){
            try{this.setAttribute('data-cosmic-offline-src',resolveHitUrl(rawStr));}catch(_){}
          }
          return assignSrcValue(this,desc.set,hit,asBlobMime,rawStr);
        }
        if(proto===HTMLScriptElement.prototype){
          var gdScript=getOfflineGdScript(rawStr);
          if(gdScript||isIgnorableOfflineUrl(rawStr))return desc.set.call(this,gdScript||getEmptyJsBlobUrl());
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
          if(hit){
            if(isPackCacheUrl(hit)){
              var ck='|'+hit;
              if(BLOB_CACHE[ck])return new OrigAudio(BLOB_CACHE[ck]);
              var au=new OrigAudio();
              getPackBlobUrl(hit,null,String(src)).then(function(u){try{au.src=u;}catch(_){}});
              return au;
            }
            return new OrigAudio(toBlobUrl(hit,null,String(src)));
          }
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
            try{origSetAttr.call(this,'data-cosmic-offline-src',resolveHitUrl(rawStr));}catch(_){}
            if(isPackCacheUrl(hit)){
              var ck=(mime||'')+'|'+hit;
              if(BLOB_CACHE[ck])return origSetAttr.call(this,name,BLOB_CACHE[ck]);
              var el=this;
              getPackBlobUrl(hit,mime,rawStr).then(function(u){try{origSetAttr.call(el,name,u);}catch(_){}});
              return;
            }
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
    if(typeof document!=='undefined'&&typeof document.write==='function'){
      var origDocWrite=document.write.bind(document);
      var origDocWriteln=typeof document.writeln==='function'?document.writeln.bind(document):null;
      var rewriteWrittenHtml=function(htmlChunk){
        if(typeof htmlChunk!=='string'||!/<(?:script|link|img|base)\b/i.test(htmlChunk))return htmlChunk;
        var out=htmlChunk.replace(/<base\\b[^>]*>/gi,'');
        out=out.replace(/(<(?:script|img)\\b[^>]*?\\bsrc=)(["'])([^"']+)\\2/gi,function(m,pre,q,val){
          var h=resolveKey(val);
          if(h){
            var target=isPackCacheUrl(h)?h:(/^<script/i.test(pre)?toBlobUrl(h,'application/javascript',val):h);
            return pre+q+target+q;
          }
          if(/^<script/i.test(pre)&&isIgnorableOfflineUrl(val))return pre+q+getEmptyJsBlobUrl()+q;
          return m;
        });
        out=out.replace(/(<link\\b[^>]*?\\bhref=)(["'])([^"']+)\\2/gi,function(m,pre,q,val){
          var h=resolveKey(val);
          if(h)return pre+q+(isPackCacheUrl(h)?h:toBlobUrl(h,'text/css',val))+q;
          if(isIgnorableOfflineUrl(val))return '';
          return m;
        });
        return out;
      };
      document.write=function(){
        var args=[];
        for(var i=0;i<arguments.length;i++)args.push(rewriteWrittenHtml(arguments[i]));
        return origDocWrite.apply(document,args);
      };
      if(origDocWriteln){
        document.writeln=function(){
          var args=[];
          for(var i=0;i<arguments.length;i++)args.push(rewriteWrittenHtml(arguments[i]));
          return origDocWriteln.apply(document,args);
        };
      }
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
      if(hit&&!isPackCacheUrl(hit)){
        var parsed=dataUrlToBytes(hit,String(scriptUrl||''));
        var workerCode=new TextDecoder().decode(parsed.bytes);
        var workerPreamble='var POOL='+poolPayload+';var INDEX='+indexPayload+';var BASE_HREF='+baseHrefJson+';var PACK_CACHE_NAME="cosmic-offline-packs-v1";var IGNORABLE_HOST_RE=new RegExp('+ignorableHostRegexSrc+',"i");var BLOB_CACHE=Object.create(null);'+lookupIdx.toString()+';'+isWasmUrl.toString()+';'+isPackCacheUrl.toString()+';'+isIgnorableOfflineUrl.toString()+';'+resolveKey.toString()+';'+resolveHitUrl.toString()+';'+dataUrlToBytes.toString()+';'+toBlobUrl.toString()+';'+readFromPackCache.toString()+';var origWFetch=typeof fetch==="function"?fetch.bind(self):null;if(origWFetch){self.fetch=function(input,init){var u=typeof input==="string"?input:(input&&(input.href||input.url)||"");var h=resolveKey(u);if(h){if(isPackCacheUrl(h))return readFromPackCache(h,origWFetch).then(function(r){return r||origWFetch(input,init);});var p=dataUrlToBytes(h,u);return Promise.resolve(new Response(p.bytes,{status:200,headers:{"Content-Type":p.mime}}));}return origWFetch(input,init);};}if(typeof importScripts==="function"){var origImp=importScripts;self.importScripts=function(){var args=[];for(var i=0;i<arguments.length;i++){var a=String(arguments[i]||"");var h=resolveKey(a);args.push(h?toBlobUrl(h,"application/javascript",a):a);}return origImp.apply(self,args);};}\\n';
        var blobUrl=URL.createObjectURL(new Blob([workerPreamble+workerCode],{type:'application/javascript'}));
        return new OrigWorker(blobUrl,opts);
      }
      return new OrigWorker(scriptUrl,opts);
    };
    window.Worker.prototype=OrigWorker.prototype;
  }
  ${stubGtag ? `try{
    if(typeof window!=='undefined'){
      window.dataLayer=window.dataLayer||[];
      if(typeof window.gtag!=='function')window.gtag=function(){window.dataLayer.push(arguments);};
      if(!window.aiptag)window.aiptag={cmd:{display:[],player:[]}};
    }
  }catch(_){}` : ''}
  ${stubFirebase ? `try{
    if(typeof window!=='undefined'&&!window.firebase){
      var fbSnap=function(){return {exists:false,val:function(){return null;},data:function(){return {};},forEach:function(){}};};
      var fbRef=function(){return {on:function(){},once:function(){return Promise.resolve(fbSnap());},off:function(){},set:function(){return Promise.resolve();},update:function(){return Promise.resolve();},remove:function(){return Promise.resolve();},child:fbRef};};
      var fbDoc=function(){return {get:function(){return Promise.resolve(fbSnap());},set:function(){return Promise.resolve();},update:function(){return Promise.resolve();},onSnapshot:function(){return function(){};}};};
      var fbCol=function(){return {doc:fbDoc,get:function(){return Promise.resolve({empty:true,docs:[],forEach:function(){}});}};};
      window.firebase={
        apps:[],
        initializeApp:function(cfg){var app={name:'[DEFAULT]',options:cfg||{}};window.firebase.apps.push(app);return app;},
        app:function(){return window.firebase.apps[0]||{name:'[DEFAULT]',options:{}};},
        analytics:function(){return {logEvent:function(){},setUserId:function(){},setUserProperties:function(){},setCurrentScreen:function(){}};},
        auth:function(){return {currentUser:null,onAuthStateChanged:function(cb){if(typeof cb==='function')setTimeout(function(){try{cb(null);}catch(_){}},0);return function(){};},signInAnonymously:function(){return Promise.resolve({user:null});},signOut:function(){return Promise.resolve();}};},
        database:function(){return {ref:fbRef};},
        firestore:function(){return {collection:fbCol,doc:fbDoc};}
      };
    }
  }catch(_){}` : ''}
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
    const cacheAssets = env.cacheAssets === true;
    const basePath = String(env.basePath || '/').replace(/\/?$/, '/');
    const allowedOrigins = new Set([currentOrigin, apiOrigin, new URL(entryUrl).origin]);

    const shortHash = (str) => {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0).toString(36);
    };
    const packId = safeOfflineFilename(gameInfo.name || 'game').replace(/-offline\.html$/, '') + '-' + shortHash(String(entryUrl)) + (env.generation ? '-' + env.generation : '');
    const packCacheEntries = new Map();
    const cache = new Map();
    const skippedExternal = new Set();
    const unavailableSources = new Set();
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
      const mapCdnFallback = (rawUrl) => {
        try {
          const parsed = new URL(rawUrl);
          if (parsed.hostname === 'cdn.jsdelivr.net' && parsed.pathname.startsWith('/gh/')) {
            return new URL('/ugs-cdn' + parsed.pathname + parsed.search, apiOrigin).href;
          }
          if (parsed.hostname === 'raw.githubusercontent.com' && /^\/Ultimate-Guy\/cosmicgames\/([^/]+)\/(.+)$/i.test(parsed.pathname)) {
            const m = parsed.pathname.match(/^\/Ultimate-Guy\/cosmicgames\/([^/]+)\/(.+)$/i);
            return new URL('/ugs-repo/' + m[1] + '/' + m[2] + parsed.search, apiOrigin).href;
          }
        } catch (_) {}
        return '';
      };
      // Retry real startup dependencies, not the speculative discovery list.
      // Keep the timeout armed through body reading so a stalled transfer fails too.
      async function download(address) {
        const attempts = isOptional ? 1 : 2;
        for (let attempt = 0; attempt < attempts; attempt++) {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), isOptional ? 8000 : 30000);
          try {
            const u = new URL(address);
            const mode = u.origin === currentOrigin ? 'same-origin' : 'cors';
            const response = await fetchFn(u.href, {cache:'no-store', mode, signal:controller.signal});
            if (!response?.ok) {
              if (!response || [408, 429].includes(response.status) || response.status >= 500) continue;
              return null;
            }
            if (expectedKind === 'html' && (response.headers.get('X-Cosmic-Pack-Entry') === '1' || response.headers.get('X-Cosmic-Study-Page') === '1')) {
              throw new Error('Could not fetch the original game document. Check your connection and Cosmic Entry, then retry.');
            }
            const blob = await response.blob();
            const contentType = String(response.headers.get('content-type') || blob.type || mimeFromUrl(urlStr));
            if (!blob.size) continue;
            if (expectedKind !== 'html') {
              const prefix = await blob.slice(0, 256).text();
              if (/(?:text\/html|application\/xhtml\+xml)/i.test(contentType) || /^\s*(?:<!doctype html|<html[\s>]|<head[\s>]|<body[\s>]|<Error[\s>])/i.test(prefix)) return null;
              if (expectedKind === 'json') {
                try { JSON.parse(await blob.text()); } catch (_) { return null; }
              }
            } else if (!/text\/html/i.test(contentType)) {
              throw new Error('Game entry is not HTML (' + contentType + ').');
            }
            return {blob, contentType, sourceRevision:response.headers.get('X-Cosmic-Pack-Source-Revision')||''};
          } catch (error) {
            if (expectedKind === 'html' && /original game document|Game entry is not HTML/.test(error?.message || '')) throw error;
            // Retry transient connectivity failures and incomplete responses.
          } finally {
            clearTimeout(timer);
          }
        }
        return null;
      }
      let downloaded = await download(urlStr);
      if (!downloaded) {
        const proxyUrl = mapCdnFallback(urlStr);
        if (proxyUrl && proxyUrl !== urlStr) downloaded = await download(proxyUrl);
      }
      if (!downloaded) {
        unavailableSources.add(urlStr);
        if (!isOptional) skippedExternal.add(urlStr);
        return null;
      }
      const {blob, contentType} = downloaded;
      if (totalBytes + blob.size > maxBytes) {
        throw new Error('Game pack exceeds the ' + Math.round(maxBytes / (1024 * 1024)) + ' MB offline bundle limit. Choose a smaller game.');
      }
      totalBytes += blob.size;
      let cachedDataUrl = null;
      let cachedVirtualUrl = null;
      const record = {
        url: urlStr,
        blob,
        contentType,
        sourceRevision:downloaded.sourceRevision,
        inlinedInDom: false,
        getDataUrl: async () => {
          if (!cachedDataUrl) cachedDataUrl = await blobToDataUrl(blob, urlStr);
          return cachedDataUrl;
        },
        getRuntimeValue: async (forceInline = false) => {
          const cleanUrl = urlStr.split(/[?#]/)[0].toLowerCase();
          const isSmallTextAsset = /\.(?:js|mjs|cjs|css|json|webmanifest|xml|txt|svg)$/i.test(cleanUrl) && blob.size < 512 * 1024;
          const isWorkerHint = /\.worker\.js(?:[?#]|$)/i.test(urlStr);
          if (!cacheAssets || forceInline || isWorkerHint || isSmallTextAsset || blob.size < 65536) {
            return await record.getDataUrl();
          }
          if (!cachedVirtualUrl) {
            let relPart = 'asset';
            try {
              const u = new URL(urlStr);
              relPart = (u.pathname.replace(/^\/+/, '') || 'asset').replace(/[^a-zA-Z0-9._/-]/g, '_');
            } catch (_) {}
            cachedVirtualUrl = new URL(
              basePath + '__cosmic_offline_pack__/' + packId + '/' + shortHash(urlStr) + '/' + relPart.slice(-120),
              currentOrigin
            ).href;
            packCacheEntries.set(cachedVirtualUrl, {
              url: cachedVirtualUrl,
              blob,
              contentType: mimeFromUrl(urlStr) === 'application/wasm' ? 'application/wasm' : contentType
            });
          }
          return cachedVirtualUrl;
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
      // Follow minimal JS/meta redirect stubs (e.g. Basket Random) up to 2 hops
      if (depth < 2 && rawHtml.length < 4000 && !/<(?:canvas|iframe)\b/i.test(rawHtml) && !/UnityLoader|createUnityInstance/i.test(rawHtml)) {
        const redirMatch =
          rawHtml.match(/window\.location\.(?:replace|assign)\(\s*["']([^"']+)["']\s*\)/i) ||
          rawHtml.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i) ||
          rawHtml.match(/<meta\b[^>]*http-equiv=["']refresh["'][^>]*content=["'][^"']*url=([^"'\s>]+)/i);
        if (redirMatch && redirMatch[1]) {
          let redirUrl = '';
          try {
            redirUrl = new URL(redirMatch[1], docUrl).href;
          } catch (_) {}
          if (redirUrl && redirUrl !== docUrl && canFetchUrl(redirUrl, allowedOrigins)) {
            return await bundleDocument(redirUrl, depth + 1);
          }
        }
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
      const addDiscoveredBase = (uStr, treatAsDir = false) => {
        if (!uStr || typeof uStr !== 'string' || discoveredBases.size >= 8) return;
        try {
          const u = new URL(uStr, assetBaseUrl);
          if (isIgnorableOnlineOnlyUrl(u.href) || !canFetchUrl(u.href, allowedOrigins)) return;
          const cleanHref = u.href.split(/[?#]/)[0];
          const dirBase = treatAsDir
            ? (cleanHref.endsWith('/') ? cleanHref : cleanHref + '/')
            : (cleanHref.endsWith('/') ? cleanHref : cleanHref.replace(/[^/]*$/, ''));
          if (dirBase && discoveredBases.size < 8) discoveredBases.add(dirBase);
        } catch (_) {}
      };
      let hasExternalEmbed = false;
      let needsPokiSdkStub = false;
      let needsFirebaseStub = /firebase|gstatic\.com\/firebasejs/i.test(rawHtml);
      let needsGtagStub = /\bgtag\s*\(|\baiptag\b|googletagmanager\.com/i.test(rawHtml);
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
            registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, await preAsset.getRuntimeValue(false), null, Array.from(discoveredBases));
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
          const text = scriptEl.textContent || '';
          if (text.includes('__CF$cv$params') && text.includes('/cdn-cgi/challenge-platform/')) {
            // A copied live-site challenge cannot be used by a downloaded game.
            scriptEl.remove();
            continue;
          }
          if (scriptEl.textContent) {
            if (/PokiSDK\b/.test(scriptEl.textContent)) needsPokiSdkStub = true;
            if (/firebase\b/i.test(scriptEl.textContent)) needsFirebaseStub = true;
            if (/\bgtag\s*\(|\baiptag\b/i.test(scriptEl.textContent)) needsGtagStub = true;
            jsSourcesToScan.push({ text: scriptEl.textContent, baseUrl: assetBaseUrl, isModule });
            if (/document\.write/i.test(scriptEl.textContent) && /<(?:script|link|base|img)/i.test(scriptEl.textContent)) {
              const unescaped = scriptEl.textContent.replace(/\\\//g, '/').replace(/\\"/g, '"').replace(/\\'/g, "'");
              const dwBase = unescaped.match(/<base\b[^>]*href=["']([^"']+)["']/i);
              if (dwBase && dwBase[1]) addDiscoveredBase(dwBase[1]);
              jsSourcesToScan.push({ text: unescaped, baseUrl: (dwBase && dwBase[1]) || assetBaseUrl, isModule: false });
            }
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
          if (/firebasejs/i.test(resolved)) needsFirebaseStub = true;
          if (/gtag|googletagmanager|adinplay/i.test(resolved)) needsGtagStub = true;
          scriptEl.remove();
          continue;
        }
        const jsAsset = await loadAsset(resolved, 'js');
        if (!jsAsset) {
          throw new Error('Could not bundle required script: ' + resolved);
        }
        jsAsset.inlinedInDom = true;
        addDiscoveredBase(resolved);
        const jsText = await jsAsset.blob.text();
        if (/PokiSDK\b/.test(jsText)) needsPokiSdkStub = true;
        if (/firebase\b/i.test(jsText)) needsFirebaseStub = true;
        if (/\bgtag\s*\(|\baiptag\b/i.test(jsText)) needsGtagStub = true;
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

      // 7. Scan JS and fetched JSON/manifest sources recursively for dynamic assets (bounded to prevent hangs/404 storms)
      const scanQueue = jsSourcesToScan.slice();
      const scannedUrls = new Set();
      const triedCandidates = new Set();
      const MAX_CONST_EXTRACT_BYTES = 2 * 1024 * 1024;
      const MAX_GENERIC_SCAN_BYTES = 8 * 1024 * 1024;
      const MAX_MANIFEST_SCAN_BYTES = 4 * 1024 * 1024;
      const MAX_LOADER_SCAN_BYTES = 10 * 1024 * 1024;
      const MAX_SPECULATIVE_FETCHES = 260;
      const MAX_SPECULATIVE_MISSES = 120;
      const FETCH_BATCH_SIZE = 8;
      const splitProbeBases = new Set();
      // Explicit engine dependencies are not speculative guesses: silently
      // installing a pack without these files produces a stuck loading screen.
      const requiredGameAssets = new Set();
      const triedRequired = new Set();
      const mergedUnityFiles = new Set();
      const requireGameAsset = (ref, base = assetBaseUrl) => {
        try { requiredGameAssets.add(new URL(ref, base).href); } catch (_) {}
      };
      let speculativeQueued = 0;
      let speculativeMisses = 0;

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
          if (!/\.[a-z0-9]{1,8}(?:[?#]|$)/i.test(m[1])) addDiscoveredBase(m[1], true);
        }
        for (const s of expandedStrings) {
          if (/^https?:\/\//i.test(s) && !/\.[a-z0-9]{1,8}(?:[?#]|$)/i.test(s)) addDiscoveredBase(s, true);
        }
        return { vars, expandedStrings };
      };

      while (scanQueue.length && cache.size < maxFiles) {
        const pendingUrls = [];
        const pendingByUrl = new Map();
        const queueCandidate = async (candidate, scriptBaseUrl, opts = {}) => {
          if (!candidate || candidate.length > 300) return;
          const isSpeculative = opts.speculative === true;
          if (isSpeculative) {
            if (!isPlausibleDynamicAsset(candidate)) return;
            if (speculativeQueued >= MAX_SPECULATIVE_FETCHES || speculativeMisses >= MAX_SPECULATIVE_MISSES) return;
          }
          const baseList = [];
          const seenBase = new Set();
          const pushBase = (b) => { if (b && !seenBase.has(b)) { seenBase.add(b); baseList.push(b); } };
          if (opts.exactBase) pushBase(scriptBaseUrl || assetBaseUrl);
          else { pushBase(assetBaseUrl); pushBase(scriptBaseUrl); }
          // Serialized library paths are already document-relative.
          if (!opts.exactBase && isSpeculative) {
            // Only probe discovered bases when relative path has no scheme; cap base fanout
            if (!/^https?:\/\//i.test(candidate)) {
              for (const db of discoveredBases) {
                if (baseList.length >= 4) break;
                pushBase(db);
              }
            }
          } else if (!opts.exactBase) {
            for (const db of discoveredBases) pushBase(db);
          }

          for (const base of baseList) {
            const attempts = [];
            try { attempts.push(new URL(candidate, base).href); } catch (_) {}
            if (!opts.exactBase && candidate.startsWith('/') && /^https?:\/\//i.test(base)) {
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
                  const rVal = await existing.getRuntimeValue(Boolean(opts.moduleSpecifier));
                  registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, rVal, scriptBaseUrl, Array.from(discoveredBases));
                  if (opts.moduleSpecifier) {
                    importMapEntries[opts.moduleSpecifier] = rVal;
                    importMapEntries[resolved] = rVal;
                  }
                }
                continue;
              }
              if (pendingByUrl.has(resolved)) {
                const queued = pendingByUrl.get(resolved);
                if (opts.isModule) queued.isModule = true;
                if (!isSpeculative) queued.speculative = false;
                if (opts.moduleSpecifier && !queued.moduleSpecifiers.includes(opts.moduleSpecifier)) {
                  queued.moduleSpecifiers.push(opts.moduleSpecifier);
                }
                continue;
              }
              if (!triedCandidates.has(resolved) || (!isSpeculative && requiredGameAssets.has(resolved) && !triedRequired.has(resolved))) {
                if (isSpeculative) {
                  if (speculativeQueued >= MAX_SPECULATIVE_FETCHES || speculativeMisses >= MAX_SPECULATIVE_MISSES) continue;
                  speculativeQueued++;
                }
                triedCandidates.add(resolved);
                if (requiredGameAssets.has(resolved)) triedRequired.add(resolved);
                const item = {
                  resolved,
                  scriptBaseUrl,
                  speculative: isSpeculative,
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
          const skipConstExtract = !srcEntry.isManifest && srcEntry.text.length > MAX_CONST_EXTRACT_BYTES;
          const skipGenericScan = !srcEntry.isManifest && srcEntry.text.length > MAX_GENERIC_SCAN_BYTES;
          const normalizedText = srcEntry.text.includes('\\/') ? srcEntry.text.replace(/\\\//g, '/') : srcEntry.text;
          // SDK references can live in loaders discovered after the HTML was
          // scanned (including dynamically inserted poki-sdk scripts).
          if (/\bPokiSDK\b|poki-sdk/i.test(normalizedText)) needsPokiSdkStub = true;
          // Unity configuration paths may contain spaces, which the generic
          // quoted-asset heuristic deliberately excludes to limit false hits.
          const unityBuildRe = /\bunityWebglBuildUrl\s*:\s*(["'])([^"'\r\n]+\.json(?:\?[^"'\r\n]*)?)\1/gi;
          let unityBuild;
          while ((unityBuild = unityBuildRe.exec(normalizedText)) !== null) {
            requireGameAsset(unityBuild[2]);
            await queueCandidate(unityBuild[2], srcEntry.baseUrl, { speculative: false });
          }
          const legacyUnity = /\bUnityLoader\.instantiate\(\s*["'][^"'\r\n]+["']\s*,\s*(["'])([^"'\r\n]+\.json(?:\?[^"'\r\n]*)?)\1/gi;
          let boot;
          while ((boot = legacyUnity.exec(normalizedText)) !== null) {
            requireGameAsset(boot[2]);
            await queueCandidate(boot[2], srcEntry.baseUrl, { speculative: false });
          }
          // Lime/Stencyl embeds its startup archive in a JSON string inside
          // the loader (Dadish uses lib/default.pak). Do not let heuristic
          // scanning limits turn this required download into an optional guess.
          if (normalizedText.includes('lime.utils.PackedAssetLibrary')) {
            const archives = /"libraryArgs"\s*:\s*\[\s*"([^"\r\n]+\.pak(?:\?[^"\r\n]*)?)"/gi;
            let archive;
            while ((archive = archives.exec(normalizedText)) !== null) {
              requireGameAsset(archive[1]);
              await queueCandidate(archive[1], assetBaseUrl, { exactBase: true });
            }
            // Lime's serialized manifest percent-encodes audio path separators.
            for (const match of new Set(normalizedText.match(/assets%2f(?:music|sfx)%2f[^%"'\s:]{1,100}\.(?:mp3|ogg)/gi) || [])) {
              await queueCandidate(decodeURIComponent(match), assetBaseUrl, { speculative: true, exactBase: true });
            }
          }
          const { vars, expandedStrings } = skipConstExtract
            ? { vars: Object.create(null), expandedStrings: [] }
            : extractJsConstantsAndUrls(normalizedText);
          if (!skipConstExtract && /\bcreateUnityInstance\s*\(/.test(normalizedText)) {
            const config = new Map();
            const fields = /\b(dataUrl|frameworkUrl|codeUrl)["']?\s*:\s*(?:([A-Za-z_$][\w$]*)\s*\+\s*)?(["'])([^"'\r\n]+)\3/g;
            let field;
            while ((field = fields.exec(normalizedText)) !== null) {
              const [, key, baseVar, , suffix] = field;
              const ref = baseVar ? (typeof vars[baseVar] === 'string' ? vars[baseVar] + suffix : '') : suffix;
              config.set(key, config.has(key) ? '' : ref);
            }
            if (config.size === 3 && [...config.values()].every(Boolean)) {
              for (const ref of config.values()) {
                requireGameAsset(ref);
                await queueCandidate(ref, assetBaseUrl, {exactBase:true, speculative:false});
              }
            }
          }
          if (!skipGenericScan) {
            const scanTexts = [normalizedText];
            if (expandedStrings.length) {
              scanTexts.push(expandedStrings.map((s) => JSON.stringify(s)).join('\n'));
            }
            for (const txt of scanTexts) {
              const regex = new RegExp(DYNAMIC_ASSET_PATTERN.source, 'gi');
              let match;
              while ((match = regex.exec(txt)) !== null) {
                await queueCandidate(match[1], srcEntry.baseUrl, { speculative: true });
              }
            }
          }
          // If manifest JSON has a "files" array/object (e.g. Rivals build-manifest.json), queue every file cleanly
          if (srcEntry.isManifest) {
            try {
              const parsedJson = JSON.parse(srcEntry.text);
              if (parsedJson && typeof parsedJson === 'object') {
                // Legacy Unity build manifests explicitly name the files
                // needed at startup, including absolute CDN URLs and paths
                // containing spaces. Split mergers supply those via parts.
                if (typeof parsedJson.dataUrl === 'string' &&
                    (typeof parsedJson.wasmCodeUrl === 'string' || typeof parsedJson.wasmFrameworkUrl === 'string')) {
                  for (const key of ['dataUrl', 'wasmCodeUrl', 'wasmFrameworkUrl']) {
                    const ref = parsedJson[key];
                    if (typeof ref !== 'string' || !ref.trim() || isSkippableRef(ref)) continue;
                    let resolved;
                    try { resolved = new URL(ref, srcEntry.baseUrl).href; } catch (_) { continue; }
                    if (mergedUnityFiles.has(resolved)) continue;
                    requireGameAsset(ref, srcEntry.baseUrl);
                    await queueCandidate(resolved, srcEntry.baseUrl, { exactBase: true, speculative: false });
                  }
                }
                const fileList = Array.isArray(parsedJson.files)
                  ? parsedJson.files
                  : (parsedJson.files && typeof parsedJson.files === 'object' ? Object.keys(parsedJson.files) : []);
                for (const f of fileList) {
                  if (typeof f === 'string' && f.trim()) {
                    await queueCandidate(f.trim(), srcEntry.baseUrl, { speculative: false });
                  }
                }
              }
            } catch (_) {}
          }
          // Probe Unity build-manifest.json when game uses Unity + StreamingAssets (e.g. Rivals)
          if (/StreamingAssets|build-manifest\.json/i.test(normalizedText)) {
            await queueCandidate('build-manifest.json', srcEntry.baseUrl, { speculative: false });
          }
          // Unity's compressed framework is executable and needed even when
          // data and wasm are assembled from separate files.
          const frameworkRe = /\bframeworkUrl\s*:\s*["']([^"']+\.framework\.js\.unityweb)["']/gi;
          let framework;
          while ((framework = frameworkRe.exec(normalizedText)) !== null) {
            requireGameAsset(framework[1]);
            await queueCandidate(framework[1], srcEntry.baseUrl, { speculative: false });
          }
          // Detect 3-arg getParts("file", start, end) and merge("file", start, end)
          const partsRegex = /(?:getParts|merge)\(\s*["']([^"']+)["']\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/gi;
          let partsMatch;
          while ((partsMatch = partsRegex.exec(normalizedText)) !== null) {
            const baseFile = partsMatch[1];
            const startPart = Math.max(0, parseInt(partsMatch[2], 10) || 0);
            const endPart = Math.min(startPart + 200, parseInt(partsMatch[3], 10) || 0);
            for (let p = startPart; p <= endPart; p++) {
              const partFile = baseFile + '.part' + p;
              if (/\.unityweb$/i.test(baseFile)) requireGameAsset(partFile);
              await queueCandidate(partFile, srcEntry.baseUrl, { speculative: false });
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
                await queueCandidate(baseFile + '.part' + p, srcEntry.baseUrl, { speculative: false });
                if (!baseFile.includes('/')) {
                  await queueCandidate('cc3d-merge/' + baseFile + '.part' + p, srcEntry.baseUrl, { speculative: false });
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
              try { mergedUnityFiles.add(new URL(basePath + fname, assetBaseUrl).href); } catch (_) {}
              for (let p = 1; p <= count; p++) {
                const part = basePath + fname + '.part' + p;
                requireGameAsset(part);
                await queueCandidate(part, srcEntry.baseUrl, { speculative: false });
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
                await queueCandidate('Build/' + fname, srcEntry.baseUrl, { speculative: false });
                await queueCandidate(fname, srcEntry.baseUrl, { speculative: false });
              } else {
                for (let p = 0; p < parts; p++) {
                  const suf = String(p).padStart(2, '0');
                  await queueCandidate('Build/' + fname + suf, srcEntry.baseUrl, { speculative: false });
                  await queueCandidate(fname + suf, srcEntry.baseUrl, { speculative: false });
                }
              }
            }
          }
          // Split ZIP-based Unity loaders (for example Blocky Demolition)
          // explicitly enumerate their chunks in binParts.
          const binPartsMatch = normalizedText.match(/\b(?:var|let|const)\s+binParts\s*=\s*\[([^\]]{1,5000})\]/i);
          if (binPartsMatch && /fetchAndCombineZip|unzipWebpFromExternalBins/.test(normalizedText)) {
            const partRe = /["']([^"'\r\n]+\.bin(?:\?[^"'\r\n]*)?)["']/gi;
            let partMatch;
            while ((partMatch = partRe.exec(binPartsMatch[1])) !== null) {
              requireGameAsset(partMatch[1]);
              await queueCandidate(partMatch[1], srcEntry.baseUrl, { speculative: false });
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
                await queueCandidate(baseName + suffix, srcEntry.baseUrl, { speculative: false });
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
              await queueCandidate(cleanBase + prefix + p + '.' + ext, srcEntry.baseUrl, { speculative: false });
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
                await queueCandidate(baseName + '.part' + p, srcEntry.baseUrl, { speculative: false });
              }
              await queueCandidate(baseName + '.part' + countNum, srcEntry.baseUrl, { speculative: false });
            }
          }
          // Detect Godot GODOT_CONFIG executable assets
          const godotMatch = srcEntry.text.match(/["']executable["']\s*:\s*["']([^"'\s<>\\]+)["']/i);
          if (godotMatch && godotMatch[1]) {
            const exe = godotMatch[1];
            for (const ext of ['.wasm', '.pck', '.worker.js', '.audio.worklet.js', '.side.wasm']) {
              await queueCandidate(exe + ext, srcEntry.baseUrl, { speculative: false });
            }
          }
          // Detect Construct 3 runtime manifest files
          if (/c3runtime|offlineclient|Construct\s*3/i.test(srcEntry.text)) {
            for (const c3File of ['offline.json', 'data.json', 'appmanifest.json', 'scripts/dispatchworker.js', 'scripts/jobworker.js', 'workermain.js']) {
              await queueCandidate(c3File, srcEntry.baseUrl, { speculative: false });
            }
          }
          // Detect ES module imports
          if (srcEntry.isModule) {
            const modRe = new RegExp(ES_MODULE_IMPORT_PATTERN.source, 'gi');
            let modMatch;
            while ((modMatch = modRe.exec(srcEntry.text)) !== null) {
              const spec = modMatch[1] || modMatch[2];
              if (spec && !isSkippableRef(spec)) {
                await queueCandidate(spec, srcEntry.baseUrl, { isModule: true, moduleSpecifier: spec, speculative: false });
              }
            }
          }
        }

        pendingUrls.sort((a, b) => Number(requiredGameAssets.has(b.resolved)) - Number(requiredGameAssets.has(a.resolved)) || Number(a.speculative) - Number(b.speculative));
        for (let i = 0; i < pendingUrls.length && cache.size < maxFiles; i += FETCH_BATCH_SIZE) {
          const batch = pendingUrls.slice(i, i + FETCH_BATCH_SIZE);
          const fetchedBatch = await Promise.all(
            batch.map(async (item) => {
              if (item.speculative && speculativeMisses >= MAX_SPECULATIVE_MISSES) {
                return { item, fetched: null };
              }
              const required = requiredGameAssets.has(item.resolved);
              const kind = required && /\.json(?:[?#]|$)/i.test(item.resolved) ? 'json' : 'asset';
              const fetched = await loadAsset(item.resolved, kind, { optional: !required });
              if (!fetched && item.speculative) speculativeMisses++;
              return { item, fetched };
            })
          );
          for (const { item, fetched } of fetchedBatch) {
            if (!fetched) continue;
            if (!fetched.inlinedInDom) {
              const rVal = await fetched.getRuntimeValue(Boolean(item.moduleSpecifiers.length));
              registerDynamicKeys(dynamicAssets, item.resolved, assetBaseUrl, rVal, item.scriptBaseUrl, Array.from(discoveredBases));
              if (item.isModule && Array.isArray(item.moduleSpecifiers) && item.moduleSpecifiers.length) {
                for (const spec of item.moduleSpecifiers) {
                  importMapEntries[spec] = rVal;
                }
                importMapEntries[item.resolved] = rVal;
              }
            }
            const lowerUrl = item.resolved.split(/[?#]/)[0].toLowerCase();
            const isJsonManifest = /\.(?:json|webmanifest|atlas|xml|cfg)$/i.test(lowerUrl) || /json/i.test(fetched.contentType || '');
            const isJsFile = /\.(?:js|mjs|cjs)$/i.test(lowerUrl) || /javascript/i.test(fetched.contentType || '');
            const maxScanCap = isJsonManifest ? MAX_MANIFEST_SCAN_BYTES : MAX_LOADER_SCAN_BYTES;
            if (!scannedUrls.has(item.resolved) && fetched.blob.size <= maxScanCap && (isJsonManifest || isJsFile)) {
              scannedUrls.add(item.resolved);
              try {
                const nestedText = await fetched.blob.text();
                scanQueue.push({
                  text: nestedText,
                  baseUrl: item.resolved,
                  isModule: item.isModule,
                  isManifest: isJsonManifest
                });
              } catch (_) {}
            }
          }
          if (typeof setTimeout === 'function') {
            await new Promise((r) => setTimeout(r, 0));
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
                    const rVal = await fetched.getRuntimeValue(false);
                    registerDynamicKeys(dynamicAssets, resolved, assetBaseUrl, rVal, sBase, Array.from(discoveredBases));
                  }
                }
              }
              if (!foundAny) break;
            }
          }
        }
      }

      const missingGameAsset = Array.from(requiredGameAssets).find((url) => !cache.has(url));
      if (missingGameAsset) {
        let file = 'required game file';
        try { file = decodeURIComponent(new URL(missingGameAsset).pathname.split('/').pop()) || file; } catch (_) {}
        throw new Error('Could not save required game file "' + file + '". Check your connection and retry; this game cannot be installed offline without it.');
      }

      // 8. Inject offline virtual asset shim at top of <head> if any dynamic assets or SDK stubs exist
      const shimCode = buildOfflineAssetShim(dynamicAssets, {
        baseHref: assetBaseUrl,
        stubPokiSdk: needsPokiSdkStub,
        stubFirebase: needsFirebaseStub,
        stubGtag: needsGtagStub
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
        shimEl.setAttribute('data-cosmic-offline-runtime', 'v4');
        shimEl.textContent = shimCode;
        shimTarget.insertBefore(shimEl, shimTarget.firstChild);
      }

      let serialized = addOfflineInputGuard('<!doctype html>\n<!-- Cosmic Offline Game Pack: ' +
        String(gameInfo.name || 'Game').replace(/--/g, '-') +
        ' | Bundled ' + new Date().toISOString() + ' -->\n' +
        doc.documentElement.outerHTML);
      if (globalScope.CosmicGameAudio) serialized = globalScope.CosmicGameAudio.inject(serialized);
      return { serialized, hasExternalEmbed };
    }

    const result = await bundleDocument(entryUrl, 0);
    const entryRevision = await offlineEntryRevision(cache.get(entryUrl)?.blob);
    if (result.hasExternalEmbed && cache.size <= 1) {
      throw new Error((gameInfo.name || 'This game') + ' embeds an external online site and cannot be saved as an offline pack.');
    }
    const html = result.serialized;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const fileName = safeOfflineFilename(gameInfo.name);
    const cacheEntries = Array.from(packCacheEntries.values());
    const cachedAssetBytes = cacheEntries.reduce((acc, item) => acc + (item.blob ? item.blob.size : 0), 0);
    return {
      html,
      blob,
      cacheEntries,
      entryRevision,
      sourceRevision:cache.get(entryUrl)?.sourceRevision||'',
      fileName,
      totalBytes: blob.size + cachedAssetBytes,
      htmlBytes: blob.size,
      sourceBytes: totalBytes,
      fileCount: cache.size,
      cachedUrls: Array.from(cache.keys()),
      unavailableSources: Array.from(unavailableSources).filter(url=>!cache.has(url)),
      skippedExternal: Array.from(skippedExternal),
      hasExternalEmbed: result.hasExternalEmbed
    };
  }

  async function offlineEntryRevision(blob) {
    if (!blob || !globalScope.crypto?.subtle) return '';
    const hash = await globalScope.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function revisionLaunchUrl(url, generation) {
    const parsed = new URL(url);
    if (generation) parsed.searchParams.set('cosmicPackGeneration', generation);
    return parsed.href;
  }

  function patchLegacyOfflinePackHtml(rawHtml) {
    if (typeof rawHtml !== 'string' || !rawHtml) return rawHtml;
    if (rawHtml.includes('data-cosmic-offline-runtime="v4"')) return rawHtml;
    let html = rawHtml;
    // Strip any previously injected Cosmic online runtime loader (Dev Commands, game-guard, etc.)
    html = html.replace(/<script\b[^>]*\bid=["']cosmic-game-runtime-loader["'][^>]*>[\s\S]*?<\/script>/gi, '');
    // Fix legacy double-firing XHR callbacks in older offline shims
    html = html
      .replace(
        /try\{if\(typeof Event==='function'\)self\.dispatchEvent\(new Event\('readystatechange'\)\);\}catch\(_\)\{\}\s*if\(typeof self\.onreadystatechange==='function'\)try\{self\.onreadystatechange\(\);\}catch\(_\)\{\}/g,
        "var __isNT=typeof EventTarget!=='undefined'&&(self instanceof EventTarget);try{if(typeof Event==='function')self.dispatchEvent(new Event('readystatechange'));}catch(_){}if(!__isNT&&typeof self.onreadystatechange==='function')try{self.onreadystatechange();}catch(_){}"
      )
      .replace(
        /try\{if\(typeof ProgressEvent==='function'\)self\.dispatchEvent\(new ProgressEvent\('progress',\{lengthComputable:true,loaded:parsed\.bytes\.length,total:parsed\.bytes\.length\}\)\);\}catch\(_\)\{\}\s*if\(typeof self\.onprogress==='function'\)try\{self\.onprogress\(\{lengthComputable:true,loaded:parsed\.bytes\.length,total:parsed\.bytes\.length\}\);\}catch\(_\)\{\}/g,
        "try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('progress',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}if(!__isNT&&typeof self.onprogress==='function')try{self.onprogress({lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length});}catch(_){}"
      )
      .replace(
        /try\{if\(typeof ProgressEvent==='function'\)self\.dispatchEvent\(new ProgressEvent\('load',\{lengthComputable:true,loaded:parsed\.bytes\.length,total:parsed\.bytes\.length\}\)\);\}catch\(_\)\{\}\s*if\(typeof self\.onload==='function'\)try\{self\.onload\(\);\}catch\(_\)\{\}/g,
        "try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('load',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}if(!__isNT&&typeof self.onload==='function')try{self.onload();}catch(_){}"
      )
      .replace(
        /try\{if\(typeof ProgressEvent==='function'\)self\.dispatchEvent\(new ProgressEvent\('loadend',\{lengthComputable:true,loaded:parsed\.bytes\.length,total:parsed\.bytes\.length\}\)\);\}catch\(_\)\{\}\s*if\(typeof self\.onloadend==='function'\)try\{self\.onloadend\(\);\}catch\(_\)\{\}/g,
        "try{if(typeof ProgressEvent==='function')self.dispatchEvent(new ProgressEvent('loadend',{lengthComputable:true,loaded:parsed.bytes.length,total:parsed.bytes.length}));}catch(_){}if(!__isNT&&typeof self.onloadend==='function')try{self.onloadend();}catch(_){}"
      )
      .replace(/if\(typeof navigator!=='undefined'&&navigator\.onLine===false&&isIgnorableOfflineUrl\(reqUrl\)\)/g, 'if(isIgnorableOfflineUrl(reqUrl))');

    const repairCode = buildOfflineAssetShim({}, {
      baseHref: '',
      stubPokiSdk: true,
      stubFirebase: /firebase/i.test(html),
      stubGtag: true
    });
    const repairTag = '<script data-cosmic-offline-repair="v4" data-cosmic-offline-runtime="v4">' + repairCode + '</script>';
    if (/<head\b[^>]*>/i.test(html)) {
      return html.replace(/<head\b[^>]*>/i, (m) => m + repairTag);
    }
    return repairTag + html;
  }

  const PACK_VERSION = 7;
  function needsDependencyRefresh(path, version) {
    try {
      const name = decodeURIComponent(new URL(path, 'https://cosmic.invalid').pathname);
      return (/\/Snow Rider 3D\/index\.html$/i.test(name) && Number(version || 0) < 7) ||
        (/\/ugs\/cldadish\.html$/i.test(name) && Number(version || 0) < 5);
    } catch (_) { return false; }
  }

  async function findMissingPackAsset(cache, urls) {
    const payloads = [...new Set((urls || []).filter(url => typeof url === 'string' && url.includes('/__cosmic_offline_pack__/')))];
    for (let i = 0; i < payloads.length; i += 16) {
      const missing = await Promise.all(payloads.slice(i, i + 16).map(async url => {
        const response = await cache.match(url);
        return response?.ok && response.headers.get('Content-Length') !== '0' ? '' : url;
      }));
      const first = missing.find(Boolean);
      if (first) return first;
    }
    return '';
  }

  function waitForPackController(container, timeout = 5000) {
    if (!container || container.controller) return Promise.resolve(Boolean(container?.controller));
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        container.removeEventListener('controllerchange', controlled);
        resolve(Boolean(container.controller));
      };
      const controlled = () => { if (container.controller) done(); };
      const timer = setTimeout(done, timeout);
      container.addEventListener('controllerchange', controlled);
      controlled();
    });
  }

  async function saveOfflinePackCache(cache, pack, urls, onProgress = () => {}) {
    const targets = [...new Set(urls.filter(Boolean))];
    if (!targets.length || !pack.blob?.size) throw new Error('The offline pack has no game document.');
    const assets = pack.cacheEntries || [];
    const writes = [];
    async function write(url, blob, headers) {
      if (!url || !blob?.size) throw new Error('The offline pack has a missing download.');
      const previous = await cache.match(url);
      await cache.put(url, new Response(blob, { headers }));
      writes.push({url, previous});
      const saved = await cache.match(url);
      if (!saved?.ok || saved.headers.get('Content-Length') !== String(blob.size)) throw new Error('Could not verify the saved offline download.');
    }
    try {
      // Do not publish the new HTML until all of its cache-backed assets exist.
      for (let i = 0; i < assets.length; i++) {
        const {url, blob, contentType} = assets[i];
        await write(url, blob, {'Content-Type':contentType || 'application/octet-stream','Content-Length':String(blob?.size || 0)});
        onProgress(i + 1, assets.length);
      }
      const entryHeaders = {'Content-Type':'text/html; charset=UTF-8','X-Cosmic-Pack-Entry':'1','Content-Length':String(pack.blob.size)};
      if (hasOfflineInputGuard(pack.html || '')) entryHeaders['X-Cosmic-Pack-Input'] = '1';
      for (const url of targets) await write(url, pack.blob, entryHeaders);
      return [...new Set([...targets, ...assets.map(asset => asset.url)])];
    } catch (error) {
      for (const {url, previous} of writes.reverse()) {
        try { if (previous) await cache.put(url, previous); else await cache.delete(url); } catch (_) {}
      }
      throw error;
    }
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
        assets: Array.isArray(raw.assets) ? raw.assets.slice() : [],
        sourceAssets: Array.isArray(raw.sourceAssets) ? raw.sourceAssets.slice() : [],
        packVersion: Number(raw.packVersion) || 0,
        upgradedAt: String(raw.upgradedAt || ''),
        entryRevision: String(raw.entryRevision || ''),
        sourceRevision: String(raw.sourceRevision || ''),
        folderRevision: String(raw.folderRevision || ''),
        generation: String(raw.generation || ''),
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

    // Unlike startup hydration, a reload must not merge deleted in-memory rows
    // back into IndexedDB when another tab has updated or removed a pack.
    async function reload() {
      await hydrate();
      const db = await openDb();
      list = db ? (await idbGetAll(db)).map(normalizeRecord).filter(Boolean) : readLegacyLocal();
      list.sort((a,b) => b.installedAt.localeCompare(a.installedAt));
      rebuildIndexes();
      return list;
    }

    async function publishUpdate(rawRecord, previous) {
      const rec = normalizeRecord(rawRecord), db = await openDb();
      if (!rec || !db) throw new Error('Pack update storage unavailable');
      await new Promise((resolve, reject) => {
        const tx = db.transaction(MANIFEST_STORE_NAME, 'readwrite');
        const store = tx.objectStore(MANIFEST_STORE_NAME);
        const req = store.get(rec.path);
        req.onsuccess = () => {
          const current = normalizeRecord(req.result);
          if (!current || current.installedAt !== previous.installedAt ||
              current.upgradedAt !== previous.upgradedAt || current.generation !== previous.generation) tx.abort();
          else store.put(rec);
        };
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = () => reject(tx.error || new Error('Pack changed during update'));
      });
      await reload();
      syncCompactMirror();
      return rec;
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
      reload,
      publishUpdate,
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

  const offlinePackLock = path => 'cosmic-offline-pack:' + path;

  function resolveInstalledLaunchUrl(pack, base='/') {
    const raw = String(pack.url || '').trim();
    if (raw) {
      try {
        const url = new URL(raw, location.origin);
        if (url.origin === location.origin) return url.href;
      } catch (_) {}
    }
    return pack.sameOriginUrl || raw || new URL(base + String(pack.path || '').replace(/^\/+/, ''), location.origin).href;
  }

  // Run on foreground Cosmic pages, not in the service worker: bundling uses
  // DOMParser, and the browser keeps the old cache usable if the tab closes.
  let automaticUpdateCheck;
  function startAutomaticUpdates({base='/', onChange=()=>{}, isPlaying=()=>false}={}) {
    if (automaticUpdateCheck) return automaticUpdateCheck;
    let packUpdateRun;
    let checkAgain = false;
    const packUpdateAttempts = new Map();
    const PACK_CHECK_INTERVAL = 15 * 60 * 1000;

    function checkOfflinePackUpdates(reconnected = false) {
      const packs = globalScope.CosmicOfflinePacks, store = ManifestStore;
      if (reconnected) packUpdateAttempts.clear();
      if (navigator.onLine === false || !navigator.locks) return;
      if (packUpdateRun) { checkAgain = true; return; }
      packUpdateRun = (async () => {
        const installed = await store.reload();
        if (!installed.length) return;
        const apiOrigin = location.hostname.endsWith('.github.io') ? 'https://cosmicv2.v75ultimate.workers.dev' : location.origin;
        let revisions = {};
        try {
          const response = await fetch(base + 'offline-pack-revisions.json', {cache:'no-store', signal:AbortSignal.timeout(8000)});
          if (response.ok && response.headers.get('Content-Type')?.includes('json')) revisions = await response.json() || {};
        } catch (_) {}
        const cache = await caches.open('cosmic-offline-packs-v1');
        if (!cache) return;
        for (const previous of installed) {
          if (navigator.onLine === false) break;
          if (isPlaying(previous.path) || Date.now() - (packUpdateAttempts.get(previous.path) || 0) < PACK_CHECK_INTERVAL) continue;
          packUpdateAttempts.set(previous.path, Date.now());
          // Coalesce downloads across tabs, but don't make a player wait for a download.
          await navigator.locks.request(offlinePackLock(previous.path) + ':update', {ifAvailable:true}, async lock => {
            if (!lock) return;
            if (previous.path === packs.GEOMETRY_OFFLINE.catalog) {
              await navigator.locks.request(offlinePackLock(previous.path), {ifAvailable:true}, async idle => {
                if (!idle) { packUpdateAttempts.delete(previous.path); return; }
                const updated = await packs.refreshGeometryOfflinePack(previous);
                if (updated) await store.publishUpdate(updated, previous);
              });
              return;
            }
            if (!packs.isOfflinePackSupported(previous) || !navigator.serviceWorker?.controller) {
              packUpdateAttempts.delete(previous.path);
              return;
            }
            const launch = resolveInstalledLaunchUrl(previous,base);
            const source = packs.resolveOfflineGameUrl(previous.path, {origin:location.origin,base,apiOrigin});
            const folder = new URL(source).pathname.match(/\/pages\/lessons\/([^/]+)\//)?.[1];
            const revision = folder ? revisions[decodeURIComponent(folder)] : '';
            const folderRevision = typeof revision === 'string' && /^[0-9a-f]{64}$/.test(revision) ? revision : '';
            if (folderRevision && folderRevision === previous.folderRevision && previous.packVersion === packs.PACK_VERSION) return;
            // Without a deployed folder revision (e.g. a CDN pack), compare the
            // fetched game document itself. Reject the service worker's offline fallback.
            let entryRevision = '', sourceRevision = '';
            if (!folderRevision || !previous.folderRevision) {
              const response = await fetch(source, {cache:'no-store',signal:AbortSignal.timeout(20000)});
              if (!response.ok || !/^text\/html/i.test(response.headers.get('Content-Type') || '') ||
                  response.headers.get('X-Cosmic-Pack-Entry') === '1' || response.headers.get('X-Cosmic-Study-Page') === '1') return;
              sourceRevision = response.headers.get('X-Cosmic-Pack-Source-Revision') || '';
              entryRevision = await packs.offlineEntryRevision(await response.blob());
            }
            if (entryRevision && previous.entryRevision === entryRevision && sourceRevision === previous.sourceRevision &&
                (!folderRevision || !previous.folderRevision) && previous.packVersion === packs.PACK_VERSION) {
              if (folderRevision) await store.publishUpdate({...previous,folderRevision},previous);
              return;
            }
            const generation = crypto.randomUUID();
            const bundle = await packs.buildStandaloneOfflinePack(source, previous, {origin:location.origin,apiOrigin,basePath:base,cacheAssets:true,generation});
            const priorSources = new Set(previous.sourceAssets);
            // Older manifests only recorded the virtual URL, which ends with a
            // sanitized source pathname. Guard previously bundled dependencies in
            // those installs too, even if discovery classified a fetch as optional.
            const oldVirtual = previous.sourceAssets.length ? [] : previous.assets.filter(url=>url.includes('/__cosmic_offline_pack__/'));
            const lostDependency = bundle.unavailableSources.some(url=>{
              if (priorSources.has(url)) return true;
              const suffix = new URL(url).pathname.replace(/^\/+/, '').replace(/[^a-zA-Z0-9._/-]/g,'_').slice(-120);
              return oldVirtual.some(asset=>asset.endsWith('/'+suffix));
            });
            if (lostDependency || bundle.skippedExternal.length || (entryRevision && (bundle.entryRevision !== entryRevision || bundle.sourceRevision !== sourceRevision))) return;
            const targets = [launch,previous.url,previous.sameOriginUrl].filter(Boolean).map(url=>packs.revisionLaunchUrl(url,generation));
            const staged = await packs.saveOfflinePackCache(cache,bundle,targets);
            let published = false;
            try {
              await navigator.locks.request(offlinePackLock(previous.path), {ifAvailable:true}, async idle => {
                if (!idle) { packUpdateAttempts.delete(previous.path); return; }
                await store.publishUpdate({...previous,generation,folderRevision:folderRevision||previous.folderRevision,
                  entryRevision:bundle.entryRevision,sourceRevision:bundle.sourceRevision,sourceAssets:bundle.cachedUrls,packVersion:packs.PACK_VERSION,assets:staged,files:bundle.fileCount,
                  bytes:bundle.totalBytes,upgradedAt:new Date().toISOString()}, previous);
                published = true;
                const referenced = new Set(store.getAllSync().flatMap(pack=>pack.generation ? pack.assets : [pack.url,pack.sameOriginUrl,...pack.assets]));
                const retired = previous.generation ? previous.assets : [previous.url,previous.sameOriginUrl,...previous.assets];
                for (const url of retired.filter(Boolean)) if (!referenced.has(url)) await cache.delete(url).catch(()=>{});
              });
            } finally {
              if (!published) for (const url of staged) await cache.delete(url).catch(()=>{});
            }
          }).catch(()=>{}); // Keep the working pack and retry in a later pass.
        }
        onChange();
      })().catch(()=>{}).finally(()=>{
        packUpdateRun = null;
        if (checkAgain) { checkAgain = false; checkOfflinePackUpdates(); }
      });
    }

    automaticUpdateCheck = checkOfflinePackUpdates;
    globalScope.addEventListener('online', () => checkOfflinePackUpdates(true));
    navigator.serviceWorker?.addEventListener('controllerchange', () => checkOfflinePackUpdates());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkOfflinePackUpdates();
    });
    setInterval(() => { if (document.visibilityState === 'visible') checkOfflinePackUpdates(); }, PACK_CHECK_INTERVAL);
    checkOfflinePackUpdates();
    return checkOfflinePackUpdates;
  }

  globalScope.CosmicOfflinePacks = {
    MAX_PACK_FILES,
    MAX_PACK_BYTES,
    isOfflinePackSupported,
    isOwnedGameEntry,
    safeOfflineFilename,
    resolveOfflineGameUrl,
    buildOfflinePackCatalog,
    filterOfflinePackCatalog,
    escapeInlineScript,
    rewriteCssForOffline,
    buildOfflineAssetShim,
    buildStandaloneOfflinePack,
    saveOfflinePackCache,
    offlineEntryRevision,
    revisionLaunchUrl,
    resolveInstalledLaunchUrl,
    startAutomaticUpdates,
    findMissingPackAsset,
    waitForPackController,
    addOfflineInputGuard,
    offlinePlaybackBlob,
    needsDependencyRefresh,
    PACK_VERSION,
    GEOMETRY_OFFLINE,
    installGeometryOfflinePack: async (game, onProgress) => geometryPackRecord(await geometryPackBridge('install', onProgress), game),
    refreshGeometryOfflinePack: async previous => {
      const stats = await geometryPackBridge('refresh');
      if (!stats) return null;
      return {...previous,bytes:stats.bytes,files:stats.files,packVersion:PACK_VERSION,upgradedAt:new Date().toISOString()};
    },
    removeGeometryOfflinePack: () => geometryPackBridge('remove'),
    discoverGeometryOfflinePack,
    patchLegacyOfflinePackHtml,
    createOfflinePackManifestStore,
    ManifestStore
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = globalScope.CosmicOfflinePacks;
  }
})(typeof window !== 'undefined' ? window : globalThis);
