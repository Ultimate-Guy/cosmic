import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import offlinePacks from './cosmic-offline-packs.js';

const {
  isOfflinePackSupported,
  safeOfflineFilename,
  resolveOfflineGameUrl,
  buildOfflinePackCatalog,
  filterOfflinePackCatalog,
  escapeInlineScript,
  rewriteCssForOffline,
  buildOfflineAssetShim,
  buildStandaloneOfflinePack
} = offlinePacks;

const localGames = JSON.parse(fs.readFileSync('pages/lessons/games.json', 'utf8'));
const ugsGames = JSON.parse(fs.readFileSync('pages/lessons/ugs-games.json', 'utf8'));
const studioHtml = fs.readFileSync('cosmic-studio.html', 'utf8');
const workerJs = fs.readFileSync('worker.js', 'utf8');
const swJs = fs.readFileSync('sw.js', 'utf8');
const ccJs = fs.readFileSync('scripts/cosmic-command-center.js', 'utf8');

// 1. Catalog merges local + UGS/CDN games cleanly (> 3,100 games) and excludes online-only multiplayer games
const catalog = buildOfflinePackCatalog(localGames, ugsGames, {
  origin: 'https://ultimate-guy.github.io',
  base: '/cosmic/',
  apiOrigin: 'https://cosmicv2.v75ultimate.workers.dev'
});
assert.ok(catalog.length >= 3100, `Expected 3,100+ offline games, got ${catalog.length}`);
assert.ok(catalog.some((g) => g.isLocal && g.launchUrl.startsWith('https://ultimate-guy.github.io/cosmic/pages/lessons/')), 'Local games resolve under Pages base');
assert.ok(catalog.some((g) => g.source === 'UGS' && g.launchUrl.startsWith('https://cosmicv2.v75ultimate.workers.dev/ugs/')), 'UGS games resolve against Worker API origin');
assert.ok(catalog.some((g) => g.name === 'Antimatter Dimensions' && g.launchUrl.includes('/ugs-cdn/gh/Ultimate-Guy/AntimatterDimensions@')), 'Antimatter Dimensions is in offline catalog');
assert.equal(catalog.some((g) => /\bsmash\s*karts|\bsmashkarts|\brivals\b|\b1v1\.?lol|\bamong\s*us\b/i.test(g.name)), false, 'Online multiplayer games like Smash Karts and Rivals must be excluded from offline pack options');
assert.equal(catalog.some((g) => String(g.category).toLowerCase() === 'multiplayer'), false, 'Multiplayer category games must be excluded from offline pack options');

// 2. Search & source filtering
const antimatterMatches = filterOfflinePackCatalog(catalog, 'antimatter', 'all');
assert.ok(antimatterMatches.some((g) => g.name === 'Antimatter Dimensions'));
const localOnly = filterOfflinePackCatalog(catalog, '', 'local');
assert.equal(localOnly.length, localGames.filter((g) => /^pages\/lessons\//.test(g.path) && isOfflinePackSupported(g)).length);
const ugsOnly = filterOfflinePackCatalog(catalog, '2048', 'UGS');
assert.ok(ugsOnly.length >= 1 && ugsOnly.every((g) => g.source === 'UGS'));

// 3. Filenames & URLs
assert.equal(safeOfflineFilename('10 Minutes Till Dawn'), '10-minutes-till-dawn-offline.html');
assert.equal(safeOfflineFilename('***'), 'cosmic-game-offline.html');
assert.equal(
  resolveOfflineGameUrl('ugs-cdn/gh/a/b@1234567890abcdef1234567890abcdef12345678/index.html', {
    origin: 'https://ultimate-guy.github.io',
    base: '/cosmic/',
    apiOrigin: 'https://cosmicv2.v75ultimate.workers.dev'
  }),
  'https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/a/b@1234567890abcdef1234567890abcdef12345678/index.html'
);

// 4. CSS @import + url() rewriting
const cssAssets = {
  'https://cdn.example.com/css/imported.css': new Blob(['.icon{background:url("../img/dot.png")}'], { type: 'text/css' }),
  'https://cdn.example.com/img/dot.png': new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })
};
const rewrittenCss = await rewriteCssForOffline(
  '@import "imported.css"; body{color:#fff}',
  'https://cdn.example.com/css/main.css',
  async (url) => {
    const blob = cssAssets[url];
    if (!blob) return null;
    const buf = new Uint8Array(await blob.arrayBuffer());
    return {
      blob,
      getDataUrl: async () => `data:${blob.type};base64,${Buffer.from(buf).toString('base64')}`
    };
  }
);
assert.ok(!rewrittenCss.includes('@import'), 'CSS @import should be inlined');
assert.ok(rewrittenCss.includes('data:image/png;base64,'), 'CSS url() should be converted to data URI');

// 5. Script tag escaping & offline virtual asset shim execution (fetch + XHR events + BASE_HREF + PokiSDK)
assert.equal(escapeInlineScript('const x = "</script>";'), 'const x = "<\\/script>";');
const shimJs = buildOfflineAssetShim(
  {
    'levels/level1.json': 'data:application/json;base64,' + Buffer.from('{"ok":true}').toString('base64'),
    'Build/game.wasm.unityweb': 'data:application/octet-stream;base64,' + Buffer.from('wasm-bytes').toString('base64'),
    'js/worker.js': 'data:application/javascript;base64,' + Buffer.from('self.postMessage("ready");').toString('base64')
  },
  {
    baseHref: 'https://cdn.jsdelivr.net/gh/demo/game@v1/index.html',
    stubPokiSdk: true
  }
);
assert.ok(shimJs.includes('__cosmicOfflineHit') || shimJs.includes('ASSETS'), 'Offline shim should include asset resolver');
const xhrListeners = {};
class FakeXHR {
  open() {}
  send() {}
  addEventListener(type, fn) {
    xhrListeners[type] = xhrListeners[type] || [];
    xhrListeners[type].push(fn);
  }
  dispatchEvent(ev) {
    const list = xhrListeners[ev.type] || [];
    list.forEach((fn) => fn.call(this, ev));
  }
}
const shimCtx = {
  location: { href: 'blob:https://cosmic.example/12345' },
  fetch: async () => { throw new Error('network disabled offline'); },
  Response: class FakeResponse {
    constructor(body, init) { this.body = body; this.status = init.status; this.headers = init.headers; }
  },
  XMLHttpRequest: FakeXHR,
  Event: class FakeEvent { constructor(type) { this.type = type; } },
  ProgressEvent: class FakeProgressEvent { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
  Blob,
  TextEncoder,
  TextDecoder,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  URL,
  setTimeout
};
shimCtx.window = shimCtx;
vm.runInNewContext(shimJs, shimCtx);
const offlineRes = await shimCtx.fetch('levels/level1.json');
assert.equal(offlineRes.status, 200);
assert.equal(Buffer.from(offlineRes.body).toString('utf8'), '{"ok":true}');
assert.equal(typeof shimCtx.PokiSDK?.init, 'function', 'PokiSDK offline stub should be available when requested');
await shimCtx.PokiSDK.init();
const xhrResult = await new Promise((resolve) => {
  const xhr = new shimCtx.XMLHttpRequest();
  const seenEvents = [];
  xhr.responseType = 'arraybuffer';
  xhr.addEventListener('readystatechange', () => seenEvents.push('readystatechange'));
  xhr.addEventListener('progress', () => seenEvents.push('progress'));
  xhr.addEventListener('load', () => {
    seenEvents.push('load');
    resolve({
      status: xhr.status,
      len: xhr.response?.byteLength,
      ct: xhr.getResponseHeader('Content-Type'),
      seenEvents
    });
  });
  xhr.open('GET', 'Build/game.wasm.unityweb');
  xhr.send();
});
assert.equal(xhrResult.status, 200);
assert.equal(xhrResult.len, 10);
assert.equal(xhrResult.ct, 'application/octet-stream');
assert.deepEqual(xhrResult.seenEvents, ['readystatechange', 'progress', 'load']);

// 6. Full standalone HTML bundle test via minimal DOM adapter
function createMiniDom(htmlText) {
  // Minimal structured DOM supporting the exact selectors/methods used by buildStandaloneOfflinePack
  class MiniEl {
    constructor(tag, attrs = {}, text = '') {
      this.tagName = tag.toUpperCase();
      this.attrs = { ...attrs };
      this.textContent = text;
      this.children = [];
      this.parent = null;
    }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
    removeAttribute(k) { delete this.attrs[k]; }
    get firstChild() { return this.children[0] || null; }
    appendChild(child) {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.unshift(child);
      return child;
    }
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this);
      this.parent = null;
    }
    replaceWith(next) {
      if (!this.parent) return;
      const idx = this.parent.children.indexOf(this);
      next.parent = this.parent;
      if (idx >= 0) this.parent.children.splice(idx, 1, next);
    }
    contains(target) {
      if (target === this) return true;
      return this.children.some((c) => c.contains(target));
    }
    get outerHTML() {
      const attrs = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${v.replace(/"/g, '&quot;')}"`).join('');
      const lower = this.tagName.toLowerCase();
      if (['base', 'link', 'img', 'meta', 'source'].includes(lower)) return `<${lower}${attrs}>`;
      const inner = this.children.length ? this.children.map((c) => c.outerHTML).join('') : this.textContent;
      return `<${lower}${attrs}>${inner}</${lower}>`;
    }
  }
  const htmlEl = new MiniEl('html');
  const head = new MiniEl('head');
  const body = new MiniEl('body');
  htmlEl.appendChild(head);
  htmlEl.appendChild(body);
  const baseMatch = htmlText.match(/<base\s+href="([^"]+)"/i);
  if (baseMatch) head.appendChild(new MiniEl('base', { href: baseMatch[1] }));
  const linkMatch = htmlText.match(/<link\s+rel="stylesheet"\s+href="([^"]+)"/i);
  if (linkMatch) head.appendChild(new MiniEl('link', { rel: 'stylesheet', href: linkMatch[1] }));
  const scriptMatches = Array.from(htmlText.matchAll(/<script\s+(?:defer\s+)?src="([^"]+)"/gi));
  for (const m of scriptMatches) head.appendChild(new MiniEl('script', { defer: '', src: m[1] }));
  const imgMatch = htmlText.match(/<img\s+src="([^"]+)"/i);
  if (imgMatch) body.appendChild(new MiniEl('img', { src: imgMatch[1] }));

  const walk = (node, list = []) => { list.push(node); node.children.forEach((c) => walk(c, list)); return list; };
  return {
    documentElement: htmlEl,
    head,
    body,
    createElement: (tag) => new MiniEl(tag),
    querySelector: (sel) => {
      const all = walk(htmlEl);
      if (sel === 'base[href]') return all.find((n) => n.tagName === 'BASE' && n.hasAttribute('href')) || null;
      return null;
    },
    querySelectorAll: (sel) => {
      const all = walk(htmlEl);
      if (sel === 'base') return all.filter((n) => n.tagName === 'BASE');
      if (sel === 'link[href]') return all.filter((n) => n.tagName === 'LINK' && n.hasAttribute('href'));
      if (sel === 'style') return all.filter((n) => n.tagName === 'STYLE');
      if (sel === 'script') return all.filter((n) => n.tagName === 'SCRIPT');
      if (sel === 'img') return all.filter((n) => n.tagName === 'IMG');
      if (sel === '[style]') return all.filter((n) => n.hasAttribute('style'));
      if (sel === 'iframe[src]') return all.filter((n) => n.tagName === 'IFRAME' && n.hasAttribute('src'));
      return [];
    }
  };
}

const mockServer = {
  'https://cosmicv2.v75ultimate.workers.dev/ugs/demo.html': {
    type: 'text/html; charset=utf-8',
    body: '<!doctype html><html><head><base href="https://cdn.jsdelivr.net/gh/demo/game@v1/"><link rel="stylesheet" href="css/game.css"><script src="https://game-cdn.poki.com/scripts/v2/poki-sdk.js"></script><script defer src="js/main.js"></script></head><body><img src="img/logo.png"></body></html>'
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/css/game.css': {
    type: 'text/css',
    body: 'body{background:url("../img/bg.png")}'
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/js/main.js': {
    type: 'application/javascript',
    body: 'const lvl = "data/level1.json"; const parts = getParts("Build/demo.data.unityweb", 1, 2); const fakeGuess = "never/exists/test.txt"; const end = "</script>";'
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/Build/demo.data.unityweb.part1': {
    type: 'application/octet-stream',
    body: new Uint8Array([1, 2, 3])
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/Build/demo.data.unityweb.part2': {
    type: 'application/octet-stream',
    body: new Uint8Array([4, 5, 6])
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/img/logo.png': {
    type: 'image/png',
    body: new Uint8Array([137, 80, 78, 71])
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/img/bg.png': {
    type: 'image/png',
    body: new Uint8Array([137, 80, 78, 71])
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/data/level1.json': {
    type: 'application/json',
    body: '{"level":1,"wasm":"Build/demo.wasm.unityweb"}'
  },
  'https://cdn.jsdelivr.net/gh/demo/game@v1/Build/demo.wasm.unityweb': {
    type: 'application/octet-stream',
    body: new Uint8Array([0, 97, 115, 109])
  }
};

const bundled = await buildStandaloneOfflinePack(
  'https://cosmicv2.v75ultimate.workers.dev/ugs/demo.html',
  { name: 'Demo Offline Game' },
  {
    origin: 'https://cosmicv2.v75ultimate.workers.dev',
    apiOrigin: 'https://cosmicv2.v75ultimate.workers.dev',
    parseHtml: createMiniDom,
    fetch: async (url) => {
      const entry = mockServer[url];
      if (!entry) return { ok: false, status: 404 };
      const blob = new Blob([entry.body], { type: entry.type });
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-type', entry.type]]),
        blob: async () => blob
      };
    }
  }
);

assert.equal(bundled.fileName, 'demo-offline-game-offline.html');
assert.ok(!bundled.html.includes('<base '), '<base> tag must be removed after URL resolution');
assert.ok(!bundled.html.includes('poki-sdk.js'), 'Online-only PokiSDK tag should be stripped and replaced with offline stub');
assert.ok(bundled.html.includes('window.PokiSDK='), 'Offline PokiSDK stub must be injected when game uses PokiSDK');
assert.equal(bundled.skippedExternal.length, 0, 'Speculative JS guesses and stripped SDK tags must not pollute skippedExternal');
assert.ok(bundled.html.includes('<style data-cosmic-offline-src="css/game.css">'), 'Stylesheet must be inlined');
assert.ok(bundled.html.includes('data:image/png;base64,'), 'Images & CSS background URLs must be embedded as data URIs');
assert.ok(bundled.html.includes('const end = "<\\/script>";'), 'Inline script closing tags must be escaped');
assert.ok(bundled.html.includes('data-cosmic-offline-shim="1"'), 'Dynamic asset shim must be injected for JS fetch/XHR');
assert.ok(bundled.html.includes('level1.json'), 'Dynamic JSON asset must be embedded in the offline shim');
assert.ok(bundled.html.includes('demo.wasm.unityweb'), 'Nested assets inside JSON manifests (.unityweb) must be bundled recursively');
assert.ok(bundled.html.includes('demo.data.unityweb.part1') && bundled.html.includes('demo.data.unityweb.part2'), 'Split Unity .part1/.part2 assets from getParts() must be bundled');
assert.ok(bundled.fileCount >= 8, `Expected >= 8 bundled assets, got ${bundled.fileCount}`);
assert.ok(offlinePacks.MAX_PACK_FILES >= 2000, 'MAX_PACK_FILES must support asset-heavy multi-file games');

// 7. Wiring checks in cosmic-studio.html, sw.js, Command Center, Cloud Sync, and worker.js
assert.ok(studioHtml.includes('scripts/cosmic-offline-packs.js'), 'Studio must load cosmic-offline-packs.js');
assert.ok(studioHtml.includes('id="pack-search"') && studioHtml.includes('id="pack-source"') && studioHtml.includes('id="pack-game"'), 'Studio offline pack controls must exist');
assert.ok(studioHtml.includes('cosmic-offline-packs-v1'), 'Studio offline pack cache name preserved');
assert.ok(!studioHtml.includes('download(pack.fileName'), 'Installing an offline pack must save inside Cosmic without downloading a file to the user');
assert.ok(swJs.includes('cosmic-command-center-v1') && swJs.includes('isCommandCenterNav(url)') && swJs.includes('cosmicOfflinePack'), 'Service worker caches only Command Center shell and serves installed packs via ?cosmicOfflinePack=1');
assert.ok(swJs.includes('./scripts/calculus-learning.js') && swJs.includes('./scripts/cosmic-offline-packs-tour.js'), 'Service worker precaches combined learning guard and tour scripts for offline Auto Cloak');
assert.ok(ccJs.includes('id="cc-offline-packs"') && ccJs.includes('cc-offline-player') && ccJs.includes('cosmicOfflinePack'), 'Command Center includes Installed Offline Game Packs section and reliable in-page player');
assert.ok(ccJs.includes('OFFLINE_PACK_BATCH') && ccJs.includes('cc-offline-search'), 'Command Center paginates and filters installed offline packs for zero-lag scaling');
assert.ok(workerJs.includes('function withGameAssetCors(') && workerJs.includes('withGameAssetCors(ugs, request)'), 'Worker must attach CORS headers on UGS/CDN game routes');
assert.ok(catalog.some((g) => g.name === 'Krillion' && g.isLocal), 'Owned local Krillion Cosmic Edition is offline-pack capable');

// 8. Zero-lag scaling test for 2,000+ stored offline packs via ManifestStore
const fakeLsMap = new Map();
const fakeLs = {
  getItem: (k) => (fakeLsMap.has(k) ? fakeLsMap.get(k) : null),
  setItem: (k, v) => fakeLsMap.set(k, String(v))
};
const store = offlinePacks.createOfflinePackManifestStore({ localStorage: fakeLs, indexedDB: null });
const t0 = Date.now();
for (let i = 0; i < 2000; i++) {
  await store.upsert({
    id: `pages/lessons/Game${i}/index.html`,
    name: `Offline Game ${i}`,
    source: i % 2 ? 'UGS' : 'Cosmic Local',
    category: 'Arcade',
    path: `pages/lessons/Game${i}/index.html`,
    url: `https://cosmic.example/pages/lessons/Game${i}/index.html`,
    bytes: 51200,
    files: 5,
    installedAt: new Date(1700000000000 + i).toISOString()
  });
}
const compactMirror = JSON.parse(fakeLs.getItem('cosmicOfflinePackManifestV1'));
assert.equal(compactMirror.indexedDbBacked, true, 'localStorage switches to compact sentinel above 100 packs so sync storage never bloats');
assert.equal(compactMirror.count, 2000);
assert.equal(store.countSync(), 2000);
const page1 = store.filter('', 0, 24);
assert.equal(page1.items.length, 24);
assert.equal(page1.hasMore, true);
assert.equal(store.findSync({ path: 'pages/lessons/Game1337/index.html' })?.name, 'Offline Game 1337');
const filtered2k = store.filter('Offline Game 1999', 0, 24);
assert.equal(filtered2k.items.length, 1);
await store.remove('pages/lessons/Game1337/index.html');
assert.equal(store.countSync(), 1999);
assert.equal(store.findSync({ path: 'pages/lessons/Game1337/index.html' }), null);
assert.ok(Date.now() - t0 < 5000, '2,000 pack operations complete quickly without main-thread stalls');

const tourJs = fs.readFileSync('scripts/cosmic-offline-packs-tour.js', 'utf8');
assert.ok(tourJs.includes("const KEY = 'cosmicOfflinePacksTourV1'") && tourJs.includes('cosmic-studio.html#offline') && tourJs.includes('index.html#cc-offline-packs'), 'Offline Game Packs mini tour routes cleanly between Command Center and Studio');

console.log(`Offline packs verified: ${catalog.length} catalog games, online-only multiplayer excluded, 2,000-pack zero-lag ManifestStore & mini tour verified.`);
