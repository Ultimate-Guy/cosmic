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
assert.ok(catalog.length >= 3000, `Expected 3,000+ owner-repository offline candidates, got ${catalog.length}`);
assert.ok(catalog.some(g=>g.name==='Real Geometry Dash'&&g.path===offlinePacks.GEOMETRY_OFFLINE.catalog));
assert.equal(isOfflinePackSupported({name:'Real Geometry Dash',path:offlinePacks.GEOMETRY_OFFLINE.catalog+'?arbitrary=1'}),false);
assert.match(studioHtml,/await CosmicOfflinePacks\.installGeometryOfflinePack\(/);
assert.doesNotMatch(studioHtml,/location\.assign\(CosmicOfflinePacks\.GEOMETRY_OFFLINE\.install\)/);
assert.doesNotMatch(ccJs,/Play installed Geometry Dash|Install Geometry Dash|geometryLinks/);
assert.doesNotMatch(studioHtml,/geometry-offline-ready/);
assert.ok(!catalog.some(g=>g.source==='GN-Math'), 'Third-party GN-Math repository entries are excluded');
for (const path of ['https://poki.com/en/g/drive-mad','pages/lessons/poki-shell.html?slug=drive-mad','https://cosmicv2.v75ultimate.workers.dev/ugs-cdn/gh/freebuisness/html@568ef84b81470690711481f1ed8e3379f4cc21ad/45-fix2.html','https://cdn.jsdelivr.net/gh/other/game@568ef84b81470690711481f1ed8e3379f4cc21ad/index.html']) assert.equal(isOfflinePackSupported({name:'Game',path}),false,path+' must not enter the offline catalog');
assert.ok(!buildOfflinePackCatalog([{name:'Poki',path:'https://poki.com/en/g/drive-mad'}],[{name:'Third party',path:'https://cdn.jsdelivr.net/gh/other/game@568ef84b81470690711481f1ed8e3379f4cc21ad/index.html'}]).length);
assert.ok(catalog.some((g) => g.isLocal && g.launchUrl.startsWith('https://ultimate-guy.github.io/cosmic/pages/lessons/')), 'Local games resolve under Pages base');
assert.ok(catalog.some((g) => g.source === 'UGS' && g.launchUrl.startsWith('https://cosmicv2.v75ultimate.workers.dev/ugs/')), 'UGS games resolve against Worker API origin');
assert.ok(catalog.some((g) => g.name === 'Antimatter Dimensions' && g.launchUrl.includes('/ugs-cdn/gh/Ultimate-Guy/AntimatterDimensions@')), 'Antimatter Dimensions is in offline catalog');
assert.equal(catalog.some((g) => /^rivals$/i.test(g.name)), false, 'Rivals (multiplayer) must be excluded from offline pack options');
assert.equal(catalog.some((g) => /smash\s*karts|smashkarts/i.test(g.name)), false, 'Smash Karts (multiplayer) must be excluded from offline pack options');
assert.equal(catalog.some((g) => /\b1v1\.?lol|\bamong\s*us\b|\bkrunker\b|\bshell\s*shockers?\b/i.test(g.name)), false, 'Online-only multiplayer games must remain excluded from offline pack options');
assert.equal(catalog.some((g) => String(g.category).toLowerCase() === 'multiplayer'), false, 'All multiplayer category games must be excluded from offline pack options');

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
  const scriptMatches = Array.from(htmlText.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi));
  for (const m of scriptMatches) {
    const attrs = {};
    const rawAttrs = m[1] || '';
    const srcM = rawAttrs.match(/\bsrc=["']([^"']*)["']/i);
    const typeM = rawAttrs.match(/\btype=["']([^"']*)["']/i);
    if (/\bdefer\b/i.test(rawAttrs)) attrs.defer = '';
    if (/\bdata-cosmic-ad-suppressor-loader\b/i.test(rawAttrs)) attrs['data-cosmic-ad-suppressor-loader'] = '';
    if (srcM) attrs.src = srcM[1];
    if (typeM) attrs.type = typeM[1];
    const el = new MiniEl('script', attrs);
    if (m[2]) el.textContent = m[2];
    head.appendChild(el);
  }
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
const missingChunk='https://cdn.jsdelivr.net/gh/demo/game@v1/Build/demo.data.unityweb.part2';
await assert.rejects(buildStandaloneOfflinePack(
  'https://cosmicv2.v75ultimate.workers.dev/ugs/demo.html',
  {name:'Incomplete split Unity pack'},
  {
    origin:'https://cosmicv2.v75ultimate.workers.dev',parseHtml:createMiniDom,
    fetch:async url=>{
      const entry=mockServer[url];
      if(!entry||url===missingChunk)return new Response(null,{status:404});
      return new Response(entry.body,{headers:{'content-type':entry.type}});
    }
  }
), /Could not save required game file "demo\.data\.unityweb\.part2"/);
assert.ok(bundled.fileCount >= 8, `Expected >= 8 bundled assets, got ${bundled.fileCount}`);
assert.ok(offlinePacks.MAX_PACK_FILES >= 2000, 'MAX_PACK_FILES must support asset-heavy multi-file games');

// Dadish's packed Lime archive is mandatory. Audio names come from a
// percent-encoded manifest, not individual quoted JS paths.
{
  const origin = 'https://cosmic.example';
  const url = origin + '/ugs/cldadish.html?ref=active';
  const archive = origin + '/game/lib/default.pak';
  const audio = origin + '/game/assets/music/sound-123.ogg';
  const createResponse = (body, type) => new Response(body, {headers:{'Content-Type':type}});
  const build = (badArchive = false) => buildStandaloneOfflinePack(url, {name:'Dadish'}, {
    origin, parseHtml:createMiniDom, cacheAssets:true,
    fetch:async candidate => {
      if (candidate === url) return createResponse(`<html><head><base href="/game/"></head><body>
        <script>window.__CF$cv$params={}; var challenge='/cdn-cgi/challenge-platform/';</script>
        <script src="dadish.js"></script></body></html>`, 'text/html');
      if (candidate === origin + '/game/dadish.js') return createResponse(`var config = '{"libraryArgs":["lib/default.pak","gzip"],"libraryType":"lime.utils.PackedAssetLibrary"}';
        var assets = 'y30:assets%2Fmusic%2Fsound-123.ogg';`, 'text/javascript');
      if (candidate === archive) return badArchive
        ? createResponse('<html>CDN unavailable</html>', 'text/html')
        : createResponse(new Uint8Array(70000), 'application/octet-stream');
      if (candidate === audio) return createResponse('sound bytes', 'audio/ogg');
      return new Response(null, {status:404});
    }
  });
  const dadish = await build();
  assert.ok(dadish.cachedUrls.includes(audio));
  assert.equal(dadish.cacheEntries[0]?.blob.size, 70000);
  assert.ok(!dadish.html.includes('__CF$cv$params'));
  await assert.rejects(build(true), /required game file "default\.pak"/);
  assert.equal(offlinePacks.needsDependencyRefresh(url, 4), true);
  assert.equal(offlinePacks.needsDependencyRefresh(url, 5), false);
  assert.equal(offlinePacks.needsDependencyRefresh('/pages/lessons/Snow%20Rider%203D/index.html', 4), true);
  assert.equal(offlinePacks.needsDependencyRefresh('/pages/lessons/Snow%20Rider%203D/index.html', 5), true);
  assert.equal(offlinePacks.needsDependencyRefresh('/pages/lessons/Snow%20Rider%203D/index.html', 6), true);
  assert.equal(offlinePacks.needsDependencyRefresh('/pages/lessons/Snow%20Rider%203D/index.html', 7), false);
  assert.equal(offlinePacks.needsDependencyRefresh('/ugs/cldadish2.html', 4), false);
}

await assert.rejects(buildStandaloneOfflinePack('https://cosmic.example/game.html', {}, {
  parseHtml:createMiniDom,
  fetch:async()=>new Response('<html>previous pack</html>', {headers:{'Content-Type':'text/html','X-Cosmic-Pack-Entry':'1'}})
}), /Could not fetch the original game document/);

await assert.rejects(buildStandaloneOfflinePack('https://cosmic.example/snow/index.html', {}, {
  parseHtml:createMiniDom,
  fetch:async url=>url.endsWith('/index.html')
    ? new Response(`<html><head><script>UnityLoader.instantiate('gameContainer','Build/Snow Rider.json');</script></head><body></body></html>`, {headers:{'Content-Type':'text/html'}})
    : new Response(null,{status:404})
}), /required game file "Snow Rider\.json"/);

// Modern Unity configs have the same required-file guarantee as legacy builds.
// A temporary CDN/server failure may retry; an HTML error masquerading as a
// binary must not make it into the installed pack.
{
  const origin='https://cosmic.example';
  const url=origin+'/unity/index.html';
  for(const missing of [false,true]){
    let codeRequests=0;
    const built=buildStandaloneOfflinePack(url,{name:'Unity fixture'},{origin,parseHtml:createMiniDom,cacheAssets:true,fetch:async candidate=>{
      if(candidate===url)return new Response(`<html><head><script>
        var buildUrl = "Build";
        const config = { dataUrl: buildUrl + "/game.data", frameworkUrl: buildUrl + "/framework.js", codeUrl: buildUrl + "/game.wasm" };
        createUnityInstance(canvas, config);
      </script></head><body><canvas></canvas></body></html>`,{headers:{'Content-Type':'text/html'}});
      if(candidate===origin+'/unity/Build/game.wasm'){
        if(missing)return new Response('<html>Upstream unavailable</html>',{headers:{'Content-Type':'text/plain'}});
        if(++codeRequests===1)return new Response(null,{status:503});
      }
      if(candidate.startsWith(origin+'/unity/Build/'))return new Response(new Uint8Array(70000),{headers:{'Content-Type':'application/octet-stream'}});
      return new Response(null,{status:404});
    }});
    if(missing)await assert.rejects(built,/Could not save required game file "game\.wasm"/);
    else {
      const pack=await built;
      assert.equal(codeRequests,2);
      assert.ok(pack.cachedUrls.includes(origin+'/unity/Build/game.wasm'));
    }
  }
}

{
  const asset='https://cosmic.example/__cosmic_offline_pack__/fixture/game.wasm';
  const doc='https://cosmic.example/fixture.html';
  let response=new Response('bytes',{headers:{'Content-Length':'5'}});
  const cache={match:async url=>url===asset?response:undefined};
  assert.equal(await offlinePacks.findMissingPackAsset(cache,[doc,asset]),'');
  response=undefined;
  assert.equal(await offlinePacks.findMissingPackAsset(cache,[doc,asset]),asset);
  const sw=new EventTarget();
  const waiting=offlinePacks.waitForPackController(sw,100);
  sw.controller={};
  sw.dispatchEvent(new Event('controllerchange'));
  assert.equal(await waiting,true);
  assert.equal(await offlinePacks.waitForPackController(new EventTarget(),1),false);
}

// Old snapshots get a guard before their first script, without losing the
// doctype or changing supported native polling or unrelated JS errors.
{
  const source='<!doctype html><script>startGame()</script>';
  const html=offlinePacks.addOfflineInputGuard(source);
  assert.ok(html.startsWith('<!doctype html><script data-cosmic-offline-input="1">'));
  assert.equal(offlinePacks.addOfflineInputGuard(html),html);
  const code=html.match(/<script data-cosmic-offline-input="1">([\s\S]*?)<\/script>/)[1];
  const pads=[{index:0}];
  const navigator={getGamepads(){
    assert.equal(this,navigator);
    if(this.error)throw this.error;
    return pads;
  }};
  vm.runInNewContext(code,{navigator});
  assert.equal(navigator.getGamepads(),pads);
  navigator.error=Object.assign(new Error('blocked'),{name:'SecurityError'});
  assert.equal(navigator.getGamepads().length,0);
  navigator.error=new TypeError('unexpected');
  assert.throws(()=>navigator.getGamepads(),navigator.error);
}

// Fail on the final entry alias after the payloads and first entry were
// written. Neither an orphan payload nor a modified previous pack survives.
{
  const base='https://cosmic.example/';
  const game = base+'game.html', alias=base+'alias.html', payload=base+'payload', newPayload=base+'new';
  const entries = new Map([[game,new Response('previous HTML')],[payload,new Response('previous bytes')]]);
  const pack = {blob:new Blob(['new HTML']),cacheEntries:[
    {url:payload,blob:new Blob(['new bytes'])}, {url:newPayload,blob:new Blob(['extra bytes'])}
  ]};
  let failAt = newPayload;
  const cache = {
    match:async url=>entries.get(url)?.clone(),
    put:async (url,response)=>{
      if (url===failAt) throw new Error('quota exceeded');
      entries.set(url,response.clone());
    },
    delete:async url=>entries.delete(url)
  };
  for (const failed of [newPayload, alias]) {
    failAt=failed;
    await assert.rejects(offlinePacks.saveOfflinePackCache(cache,pack,[game,alias]),/quota exceeded/);
    assert.equal(await entries.get(game).clone().text(),'previous HTML');
    assert.equal(await entries.get(payload).clone().text(),'previous bytes');
    assert.ok(!entries.has(newPayload) && !entries.has(alias));
  }
  failAt=null;
  assert.deepEqual(await offlinePacks.saveOfflinePackCache(cache,pack,[game,alias,game]),[game,alias,payload,newPayload]);
  assert.equal(entries.get(alias).headers.get('X-Cosmic-Pack-Entry'),'1');
  assert.equal(await entries.get(payload).text(),'new bytes');
}

// Legacy Unity loaders: SDK scripts can be inserted dynamically, filenames can
// contain spaces, and fileMergerConfig declares mandatory split payloads.
{
  const origin='https://cosmic.example';
  const base='https://cdn.jsdelivr.net/gh/demo/derby@v1/';
  const entry=origin+'/ugs/derby.html';
  const assets=new Map([
    [entry, ['text/html', `<!doctype html><html><head><base href="${base}"><script>window.fileMergerConfig = {files: [{name:'RSD 1.data.unityweb', parts:2}],basePath:'Build/'}; window.config = {unityWebglBuildUrl:'Build/RSD 1.json'};</script><script src="master-loader.js"></script></head><body></body></html>`]],
    [base+'master-loader.js', ['text/javascript', `var s=document.createElement('script');s.src='poki-sdk.js';`]],
    [base+'Build/RSD%201.json', ['application/json', JSON.stringify({dataUrl:'RSD 1.data.unityweb',wasmCodeUrl:'other code.unityweb',wasmFrameworkUrl:'framework.unityweb'})]],
    [base+'Build/RSD%201.data.unityweb.part1', ['application/octet-stream','part one']],
    [base+'Build/RSD%201.data.unityweb.part2', ['application/octet-stream','part two']],
    [base+'Build/other%20code.unityweb', ['application/octet-stream','wasm']],
    [base+'Build/framework.unityweb', ['application/octet-stream','framework']]
  ]);
  const bundle=()=>buildStandaloneOfflinePack(entry,{name:'Derby fixture'},{origin,apiOrigin:origin,parseHtml:createMiniDom,fetch:async url=>{
    const a=assets.get(url);if(!a)return {ok:false,status:404};
    const blob=new Blob([a[1]],{type:a[0]});return {ok:true,status:200,headers:new Map([['content-type',a[0]]]),blob:async()=>blob};
  }});
  const pack=await bundle();
  assert.ok(pack.cachedUrls.includes(base+'Build/RSD%201.json'),'Unity build manifest with spaces is collected');
  assert.ok(pack.cachedUrls.includes(base+'Build/other%20code.unityweb'),'manifest file with spaces is collected');
  assert.ok(pack.html.includes('window.PokiSDK='),'a dynamically inserted SDK script enables the offline stub');
  assert.ok(pack.cachedUrls.includes(base+'Build/RSD%201.data.unityweb.part2'),'declared split files are collected');
  const part=base+'Build/RSD%201.data.unityweb.part2',partValue=assets.get(part);assets.delete(part);
  await assert.rejects(bundle(),/Could not save required game file "RSD 1\.data\.unityweb\.part2"/,'missing split part cannot silently install');
  assets.set(part,partValue);
  assets.delete(base+'Build/other%20code.unityweb');
  await assert.rejects(bundle(),/Could not save required game file "other code\.unityweb"/,'missing manifest payload cannot silently install');
  assets.set(base+'Build/RSD%201.json',['application/json','incomplete upstream response']);
  await assert.rejects(bundle(),/Could not save required game file "RSD 1\.json"/,'malformed build manifest cannot silently install');
  assets.delete(base+'Build/RSD%201.json');
  await assert.rejects(bundle(),/Could not save required game file "RSD 1\.json"/,'missing build manifest cannot silently install');
}

// An explicitly enumerated split ZIP must not be marked installed when a
// required part is missing (generic speculative guesses remain optional).
{
  const entry='https://cosmic.example/zip-game.html';
  const files=new Map([
    [entry, ['text/html','<html><head><base href="https://cdn.jsdelivr.net/gh/demo/blocky@v1/"><script>async function fetchAndCombineZip(parts) {} let binParts = ["par_1.bin", "par_2.bin"];</script></head><body></body></html>']],
    ['https://cdn.jsdelivr.net/gh/demo/blocky@v1/par_1.bin',['application/octet-stream','one']],
    ['https://cdn.jsdelivr.net/gh/demo/blocky@v1/par_2.bin',['application/octet-stream','two']]
  ]);
  const build=()=>buildStandaloneOfflinePack(entry,{name:'ZIP fixture'},{origin:'https://cosmic.example',apiOrigin:'https://cosmic.example',parseHtml:createMiniDom,fetch:async url=>{
    const item=files.get(url);if(!item)return {ok:false,status:404};const blob=new Blob([item[1]],{type:item[0]});return {ok:true,status:200,headers:new Map([['content-type',item[0]]]),blob:async()=>blob};
  }});
  assert.ok((await build()).cachedUrls.some(url=>url.endsWith('/par_2.bin')));
  files.delete('https://cdn.jsdelivr.net/gh/demo/blocky@v1/par_2.bin');
  await assert.rejects(build(),/Could not save required game file "par_2\.bin"/);
}

// 6b. Verify POOL deduplication, Google Gadget CDATA unwrapping, JS prefix/template concatenation,
// fetchParts, GODOT_CONFIG executable discovery, ES module importmap, and runtime shim execution
{
  const bigMarker = Buffer.from('COSMIC-DEDUP-ASSET-PAYLOAD-0123456789').toString('base64');
  const complexServer = {
    'https://cosmic.example/pages/lessons/Complex/index.html': {
      type: 'text/html; charset=utf-8',
      body: '<?xml version="1.0" encoding="UTF-8"?><Module><Content type="html"><![CDATA[<!doctype html><html><head><script src=""></script><script src="https://cdn.jsdelivr.net/gh/demo/coi-serviceworker.min.js"></script><script type="module" src="https://cdn.jsdelivr.net/gh/demo/complex@v1/main.mjs"></script><script>const BUILD_URL = "https://cdn.jsdelivr.net/gh/demo/complex@v1/Build"; const DATA_PARTS = 2; const loader = BUILD_URL + "/Build.loader.js"; const fw = `${BUILD_URL}/Build.framework.js`; fetchParts("Build.data.br", DATA_PARTS); const GODOT_CONFIG = {"executable":"engine/game"};</script></head><body></body></html>]]></Content></Module>'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/main.mjs': {
      type: 'application/javascript',
      body: 'import { run } from "./helper.mjs"; run();'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/helper.mjs': {
      type: 'application/javascript',
      body: 'export function run() { return "sfx/jump.mp3"; }'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/sfx/jump.mp3': {
      type: 'audio/mpeg',
      body: new Uint8Array([73, 68, 51, 3])
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.loader.js': {
      type: 'application/javascript',
      body: 'window.__LOADER_OK__ = true;'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.framework.js': {
      type: 'application/javascript',
      body: 'window.__FW_OK__ = true;'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.data.br.part0': {
      type: 'application/octet-stream',
      body: 'COSMIC-DEDUP-ASSET-PAYLOAD-0123456789'
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.data.br.part1': {
      type: 'application/octet-stream',
      body: new Uint8Array([9, 8, 7])
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/engine/game.wasm': {
      type: 'application/octet-stream',
      body: new Uint8Array([0, 97, 115, 109])
    },
    'https://cdn.jsdelivr.net/gh/demo/complex@v1/engine/game.pck': {
      type: 'application/octet-stream',
      body: new Uint8Array([71, 68, 80, 67])
    }
  };
  const complexPack = await buildStandaloneOfflinePack(
    'https://cosmic.example/pages/lessons/Complex/index.html',
    { name: 'Complex Game' },
    {
      origin: 'https://cosmic.example',
      apiOrigin: 'https://cosmic.example',
      parseHtml: createMiniDom,
      fetch: async (url) => {
        const entry = complexServer[url];
        if (!entry) return { ok: false, status: 404 };
        const blob = new Blob([entry.body], { type: entry.type });
        return { ok: true, status: 200, headers: new Map([['content-type', entry.type]]), blob: async () => blob };
      }
    }
  );
  assert.ok(!complexPack.html.includes('coi-serviceworker'), 'coi-serviceworker must be stripped from offline packs');
  assert.ok(!complexPack.html.includes('<Module>'), 'Google Gadget CDATA wrapper must be unwrapped');
  assert.ok(complexPack.html.includes('Build.loader.js') && complexPack.html.includes('Build.framework.js'), 'Concatenated and template-literal BUILD_URL scripts must be bundled');
  assert.ok(complexPack.html.includes('Build.data.br.part0') && complexPack.html.includes('Build.data.br.part1'), 'fetchParts 0-indexed chunks must be bundled');
  assert.ok(complexPack.html.includes('engine/game.wasm') && complexPack.html.includes('engine/game.pck'), 'Godot executable .wasm/.pck must be bundled');
  assert.ok(complexPack.html.includes('type="importmap"') && complexPack.html.includes('./helper.mjs'), 'ES module importmap must be generated for module scripts');
  assert.ok(complexPack.html.includes('sfx/jump.mp3'), 'Assets referenced inside ES module dependencies must be bundled');
  const payloadMatches = complexPack.html.match(new RegExp(bigMarker.replace(/[+/=]/g, '\\$&'), 'g')) || [];
  assert.equal(payloadMatches.length, 1, 'ASSET_POOL must deduplicate base64 data URIs so each asset is serialized only once');

  // Execute the generated offline shim in VM and verify runtime behaviors
  const shimMatch = complexPack.html.match(/<script data-cosmic-offline-shim="1"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(shimMatch, 'Offline shim script must be extractable');
  const scriptSrcDesc = {
    configurable: true,
    enumerable: true,
    get() { return this._src || ''; },
    set(v) { this._src = String(v); }
  };
  function FakeScript() { this.attrs = {}; }
  FakeScript.prototype.getAttribute = function (k) { return this.attrs[k] ?? null; };
  FakeScript.prototype.setAttribute = function (k, v) { this.attrs[k] = String(v); };
  Object.defineProperty(FakeScript.prototype, 'src', scriptSrcDesc);

  function FakeAudio(src) { this.src = src || ''; }
  function FakeXHR() {}
  FakeXHR.prototype.open = function () {};
  FakeXHR.prototype.send = function () { throw new Error('Should be intercepted offline'); };
  FakeXHR.prototype.overrideMimeType = function () {};
  FakeXHR.prototype.dispatchEvent = function () {};

  const shimWindow = {
    location: {
      href: 'https://cosmic.example/pages/lessons/Complex/index.html?cosmicOfflinePack=1',
      origin: 'https://cosmic.example',
      pathname: '/pages/lessons/Complex/index.html',
      protocol: 'https:'
    },
    navigator: {
      onLine: false,
      serviceWorker: {
        register: async () => { throw new Error('Native SW register should be stubbed'); }
      }
    },
    fetch: async () => { throw new Error('Network fetch should be intercepted offline'); },
    XMLHttpRequest: FakeXHR,
    Audio: FakeAudio,
    Request,
    Response,
    Blob,
    URL,
    HTMLScriptElement: FakeScript
  };
  shimWindow.window = shimWindow;
  vm.runInNewContext(shimMatch[1], {
    ...shimWindow,
    TextDecoder,
    TextEncoder,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Event: class { constructor(t) { this.type = t; } },
    ProgressEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    setTimeout
  });

  // 1. Relative URL resolved against cosmic.example/pages/lessons/Complex/ hits CDN-bundled Build.loader.js
  const loaderResp = await shimWindow.fetch('https://cosmic.example/pages/lessons/Complex/Build/Build.loader.js');
  assert.equal(loaderResp.status, 200);
  assert.ok((await loaderResp.text()).includes('__LOADER_OK__'));

  // 2. .wasm response always returns application/wasm MIME even if server served application/octet-stream
  const wasmResp = await shimWindow.fetch('engine/game.wasm');
  assert.equal(wasmResp.headers.get('content-type'), 'application/wasm');

  // 3. Synchronous XHR populates status/responseText immediately
  const syncXhr = new shimWindow.XMLHttpRequest();
  syncXhr.open('GET', 'Build/Build.framework.js', false);
  syncXhr.send();
  assert.equal(syncXhr.status, 200);
  assert.ok(syncXhr.responseText.includes('__FW_OK__'));

  // 4. new Audio('sfx/jump.mp3') resolves to blob: URL
  const audioInst = new shimWindow.Audio('sfx/jump.mp3');
  assert.ok(String(audioInst.src).startsWith('blob:'), 'new Audio() must resolve bundled audio to blob: URL');

  // 5. document.currentScript.src compatibility on inlined scripts
  const inlineScript = new FakeScript();
  inlineScript.setAttribute('data-cosmic-offline-src', 'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.loader.js');
  assert.equal(inlineScript.src, 'https://cdn.jsdelivr.net/gh/demo/complex@v1/Build/Build.loader.js');

  // 6. navigator.serviceWorker.register is harmlessly stubbed inside offline packs
  const swReg = await shimWindow.navigator.serviceWorker.register('/sw.js');
  assert.ok(swReg && typeof swReg.unregister === 'function');
}

// 7. Wiring checks in cosmic-studio.html, sw.js, Command Center, Cloud Sync, and worker.js
assert.ok(studioHtml.includes('scripts/cosmic-offline-packs.js'), 'Studio must load cosmic-offline-packs.js');
assert.ok(studioHtml.includes('id="pack-search"') && studioHtml.includes('id="pack-game"'), 'Studio offline pack controls must exist');
assert.ok(!studioHtml.includes('id="pack-source"') && !studioHtml.includes("o.textContent=g.name+' · '+g.source"), 'offline picker does not expose source tags');
assert.ok(!ccJs.includes("safe(pk.source||'Cosmic Local')"), 'installed offline cards do not expose source tags');
assert.ok(studioHtml.includes('whether online and offline play share progress depends on the game'), 'offline progress limitation is explained honestly');
assert.ok(studioHtml.includes('check for supported updates automatically'), 'Studio explains in-place pack updates');
const offlineTour=fs.readFileSync('scripts/cosmic-offline-packs-tour.js','utf8');
assert.ok(!offlineTour.includes('source filter') && !offlineTour.includes('UGS/CDN'), 'tour matches the source-free picker');
assert.ok(!offlineTour.includes('your progress will sync to Cosmic Cloud') && offlineTour.includes('progress transfer depend on the game and are not guaranteed'), 'tour does not promise universal save synchronization');
assert.ok(studioHtml.includes('cosmic-offline-packs-v1'), 'Studio offline pack cache name preserved');
assert.ok(studioHtml.includes('navigator.storage?.persist') && studioHtml.includes('Game saves depend on the game and may not transfer'),
  'installation requests persistent storage and explains that game-owned saves are not universally synchronized');
assert.ok(!ccJs.includes('Offline Pack • Progress synced with Cosmic Cloud') && ccJs.includes('Game saves may not transfer to the online version'),
  'the player must not claim that arbitrary game saves were backed up by profile sync');
assert.ok(!studioHtml.includes('download(pack.fileName'), 'Installing an offline pack must save inside Cosmic without downloading a file to the user');
assert.ok(swJs.includes('cosmic-command-center-v1') && swJs.includes('isCommandCenterNav(url)') && swJs.includes('cosmicOfflinePack') && swJs.includes('./offline-packs.html'), 'Service worker caches the dedicated Offline Packs and Command Center shells and serves installed packs via ?cosmicOfflinePack=1');
assert.ok(swJs.includes('./scripts/calculus-learning.js') && swJs.includes('./scripts/cosmic-offline-packs-tour.js'), 'Service worker precaches combined learning guard and tour scripts for offline Auto Cloak');
assert.ok(ccJs.includes('id="cc-offline-packs"') && ccJs.includes('cc-offline-player') && ccJs.includes('cosmicOfflinePack'), 'The Offline Packs page reuses the Installed Offline Game Packs rows and player');
assert.ok(ccJs.includes('OFFLINE_PACK_BATCH') && ccJs.includes('cc-offline-search'), 'Command Center paginates and filters installed offline packs for zero-lag scaling');
assert.ok(workerJs.includes('function withGameAssetCors(') && workerJs.includes('withGameAssetCors(ugs, request)'), 'Worker must attach CORS headers on UGS/CDN game routes');
assert.ok(catalog.some((g) => g.name === 'Cosmic Krillion' && g.isLocal), 'Owned local Krillion Cosmic Edition is offline-pack capable');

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
assert.ok(tourJs.includes("const KEY = 'cosmicOfflinePacksTourV1'") && tourJs.includes('cosmic-studio.html#offline') && tourJs.includes('offline-packs.html#cc-offline-packs'), 'Offline Game Packs mini tour routes cleanly between Command Center and Studio');

// 9. Multi-part chunk loaders, Poki/GameAnalytics offline handling, HEAD support, and blob: history guard
{
  const chunkFiles = {
    'https://cosmic.example/pages/lessons/Chunks/index.html': {
      type: 'text/html',
      body: `<!doctype html><html><head><title>Chunks</title>
        <script data-cosmic-ad-suppressor-loader src="https://cosmic.example/scripts/cosmic-ad-suppressor.js"></script>
        <script src="https://cdn.jsdelivr.net/gh/demo/chunks@v1/poki-sdk.js"></script>
      </head><body><script>
        window.fileMergerConfig = { basePath: 'bin/', files: [{ name: 'pack.bin', parts: 2 }] };
        const filesConfig = [{ name: 'unity.data', parts: 2 }];
        const FILE_CONFIG = { zip: { base: 'renpy.zip.part', count: 2, pad: 3 } };
        const SPLIT_MAP = { 'split.wasm': null };
        const buildUrl = 'CustomBuild';
        getParts('twoarg.pck', 2);
        merge('Brotato.pck', 0, 1);
        mergeSplitFiles('cc.pck', 2);
        mergeUnityWebFilesWithProgress(buildUrl, 'br', 2, 'data.js');
        const escaped = "Build\\/Config.json";
        if (window.PokiSDK) PokiSDK.customEvent('game', 'start', {});
      </script></body></html>`
    },
    'https://cosmic.example/pages/lessons/Chunks/bin/pack.bin.part1': { type: 'application/octet-stream', body: 'P1' },
    'https://cosmic.example/pages/lessons/Chunks/bin/pack.bin.part2': { type: 'application/octet-stream', body: 'P2' },
    'https://cosmic.example/pages/lessons/Chunks/Build/unity.data00': { type: 'application/octet-stream', body: 'U0' },
    'https://cosmic.example/pages/lessons/Chunks/Build/unity.data01': { type: 'application/octet-stream', body: 'U1' },
    'https://cosmic.example/pages/lessons/Chunks/renpy.zip.part001': { type: 'application/octet-stream', body: 'R1' },
    'https://cosmic.example/pages/lessons/Chunks/renpy.zip.part002': { type: 'application/octet-stream', body: 'R2' },
    'https://cosmic.example/pages/lessons/Chunks/Build/split.wasm.part1': { type: 'application/octet-stream', body: 'S1' },
    'https://cosmic.example/pages/lessons/Chunks/Build/split.wasm.part2': { type: 'application/octet-stream', body: 'S2' },
    'https://cosmic.example/pages/lessons/Chunks/twoarg.pck.part1': { type: 'application/octet-stream', body: 'T1' },
    'https://cosmic.example/pages/lessons/Chunks/twoarg.pck.part2': { type: 'application/octet-stream', body: 'T2' },
    'https://cosmic.example/pages/lessons/Chunks/Brotato.pck.part0': { type: 'application/octet-stream', body: 'B0' },
    'https://cosmic.example/pages/lessons/Chunks/Brotato.pck.part1': { type: 'application/octet-stream', body: 'B1' },
    'https://cosmic.example/pages/lessons/Chunks/cc3d-merge/cc.pck.part1': { type: 'application/octet-stream', body: 'C1' },
    'https://cosmic.example/pages/lessons/Chunks/cc3d-merge/cc.pck.part2': { type: 'application/octet-stream', body: 'C2' },
    'https://cosmic.example/pages/lessons/Chunks/CustomBuild/br1.data.js': { type: 'application/octet-stream', body: 'M1' },
    'https://cosmic.example/pages/lessons/Chunks/CustomBuild/br2.data.js': { type: 'application/octet-stream', body: 'M2' },
    'https://cosmic.example/pages/lessons/Chunks/Build/Config.json': { type: 'application/json', body: '{"ok":true}' }
  };
  const chunkPack = await offlinePacks.buildStandaloneOfflinePack(
    'https://cosmic.example/pages/lessons/Chunks/index.html',
    { name: 'Chunks', source: 'Cosmic Local', path: 'pages/lessons/Chunks/index.html' },
    {
      origin: 'https://cosmic.example',
      fetch: async (url) => {
        const key = String(url);
        if (chunkFiles[key]) {
          const f = chunkFiles[key];
          return new Response(f.body, { status: 200, headers: { 'Content-Type': f.type } });
        }
        return new Response('', { status: 404 });
      },
      parseHtml: createMiniDom
    }
  );
  assert.ok(!chunkPack.html.includes('cosmic-ad-suppressor.js'), 'Offline packs strip Cosmic ad-suppressor loader scripts');
  const expectedKeys = [
    'bin/pack.bin.part1', 'bin/pack.bin.part2',
    'Build/unity.data00', 'Build/unity.data01',
    'renpy.zip.part001', 'renpy.zip.part002',
    'Build/split.wasm.part1', 'Build/split.wasm.part2',
    'twoarg.pck.part1', 'twoarg.pck.part2',
    'Brotato.pck.part0', 'Brotato.pck.part1',
    'cc3d-merge/cc.pck.part1', 'cc3d-merge/cc.pck.part2',
    'CustomBuild/br1.data.js', 'CustomBuild/br2.data.js',
    'Build/Config.json'
  ];
  for (const k of expectedKeys) {
    assert.ok(chunkPack.html.includes(k), `Offline pack must bundle ${k}`);
  }
  const chunkShimMatch = chunkPack.html.match(/<script data-cosmic-offline-shim="1"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(chunkShimMatch, 'Chunk test pack includes offline shim');
  const blobHistoryErrs = [];
  const chunkShimWin = {
    location: { href: 'blob:https://cosmic.example/abc', origin: 'null', pathname: '/abc', protocol: 'blob:' },
    history: {
      replaceState: () => { throw new Error('SecurityError'); },
      pushState: () => { throw new Error('SecurityError'); }
    },
    navigator: { onLine: false, language: 'en-US' },
    fetch: async () => { throw new Error('Should stay offline'); },
    Request, Response, Blob, URL
  };
  chunkShimWin.window = chunkShimWin;
  vm.runInNewContext(chunkShimMatch[1], {
    ...chunkShimWin,
    TextDecoder, TextEncoder,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    setTimeout
  });
  const headResp = await chunkShimWin.fetch('Build/split.wasm.part1', { method: 'HEAD' });
  assert.equal(headResp.status, 200);
  assert.equal(headResp.headers.get('content-length'), '2');
  assert.equal(await headResp.text(), '', 'HEAD response must have empty body');
  const gaResp = await chunkShimWin.fetch('https://api.gameanalytics.com/v2/init');
  assert.equal(gaResp.status, 200, 'GameAnalytics URLs resolve harmlessly offline');
  assert.doesNotThrow(() => chunkShimWin.history.replaceState(null, '', '/x'), 'blob: history.replaceState is safely guarded');
  assert.equal(typeof chunkShimWin.PokiSDK?.customEvent, 'function', 'Offline PokiSDK stub includes customEvent');
}

// 10. Real EventTarget XHR fires onload/onreadystatechange ONCE (no double-firing!),
//     cacheAssets stores large binaries in PACK_CACHE instead of Base64, redirect stubs & build-manifest.json & document.write & legacy repair work
{
  class RealTargetXHR extends EventTarget {
    open() {}
    send() {}
    set onreadystatechange(fn) { this._ors = fn; this.addEventListener('readystatechange', fn); }
    get onreadystatechange() { return this._ors; }
    set onload(fn) { this._ol = fn; this.addEventListener('load', fn); }
    get onload() { return this._ol; }
    set onloadend(fn) { this._ole = fn; this.addEventListener('loadend', fn); }
    get onloadend() { return this._ole; }
  }
  let onloadCount = 0;
  let readyStateCount = 0;
  const realXhrCtx = {
    location: { href: 'https://cosmic.example/game/index.html', protocol: 'https:' },
    fetch: async () => { throw new Error('offline'); },
    Response,
    XMLHttpRequest: RealTargetXHR,
    Event,
    ProgressEvent: class FakePE extends Event { constructor(t, init = {}) { super(t); Object.assign(this, init); } },
    EventTarget,
    Blob,
    TextEncoder,
    TextDecoder,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    URL,
    setTimeout
  };
  realXhrCtx.window = realXhrCtx;
  vm.runInNewContext(shimJs, realXhrCtx);
  await new Promise((resolve) => {
    const x = new realXhrCtx.XMLHttpRequest();
    x.onreadystatechange = () => { readyStateCount++; };
    x.onload = () => { onloadCount++; resolve(); };
    x.open('GET', 'Build/game.wasm.unityweb');
    x.send();
  });
  assert.equal(readyStateCount, 1, 'Native EventTarget XHR must fire onreadystatechange exactly once');
  assert.equal(onloadCount, 1, 'Native EventTarget XHR must fire onload exactly once');

  // Native cacheAssets mode + Rivals build-manifest.json + redirect stub + large JS (>1MB) texture/extension discovery
  const bigWasmBytes = new Uint8Array(96 * 1024).fill(0x61);
  const bigTextureBytes = new Uint8Array(90 * 1024).fill(0x89);
  const bigMinifiedJs = 'var x="a.js","b.bin","c.data";var textures=["BaconMayDie_texture_0.png"];' + ' '.repeat(1200 * 1024);
  let totalNetworkProbes = 0;
  const rivalsRedirectFiles = {
    'https://cosmic.example/pages/lessons/RedirectStub/index.html': {
      type: 'text/html',
      body: '<!doctype html><script>window.location.replace("https://cosmic.example/ugs-cdn/rivals/index.html");</script>'
    },
    'https://cosmic.example/ugs-cdn/rivals/index.html': {
      type: 'text/html',
      body: `<!doctype html><html><head><title>Rivals</title></head><body>
        <script src="engine.js"></script>
        <script>const streamingAssetsUrl="StreamingAssets";const productVersion="1.0";</script>
      </body></html>`
    },
    'https://cosmic.example/ugs-cdn/rivals/engine.js': { type: 'application/javascript', body: bigMinifiedJs },
    'https://cosmic.example/ugs-cdn/rivals/BaconMayDie_texture_0.png': { type: 'image/png', body: bigTextureBytes },
    'https://cosmic.example/ugs-cdn/rivals/build-manifest.json': {
      type: 'application/json',
      body: JSON.stringify({ files: ['Build/Rivals.wasm', 'StreamingAssets/catalog.bin'] })
    },
    'https://cosmic.example/ugs-cdn/rivals/Build/Rivals.wasm': { type: 'application/wasm', body: bigWasmBytes },
    'https://cosmic.example/ugs-cdn/rivals/StreamingAssets/catalog.bin': { type: 'application/octet-stream', body: '{"catalog":true}' }
  };
  const cachePack = await buildStandaloneOfflinePack(
    'https://cosmic.example/pages/lessons/RedirectStub/index.html',
    { name: 'Rivals', source: 'UGS', path: 'pages/lessons/RedirectStub/index.html' },
    {
      origin: 'https://cosmic.example',
      cacheAssets: true,
      basePath: '/',
      fetch: async (url) => {
        totalNetworkProbes++;
        const f = rivalsRedirectFiles[String(url)];
        if (f) return new Response(f.body, { status: 200, headers: { 'Content-Type': f.type } });
        return new Response('', { status: 404 });
      },
      parseHtml: createMiniDom
    }
  );
  assert.ok(totalNetworkProbes < 30, `Large JS must not trigger 404 storm (probes=${totalNetworkProbes})`);
  assert.ok(cachePack.cacheEntries.length === 2 && cachePack.cacheEntries.every((e) => e.url.includes('/__cosmic_offline_pack__/')), 'Large >=64KB binaries and textures must go to native PACK_CACHE entries, not Base64 POOL');
  assert.ok(cachePack.html.includes('BaconMayDie_texture_0.png'), 'Assets referenced inside >1MB JS bundles (e.g. BaconMayDie.js) must be discovered and bundled');
  assert.ok(cachePack.htmlBytes < 1300 * 1024, 'HTML stays lean without Base64-encoded 90KB+ binary assets');
  assert.ok(cachePack.html.includes('StreamingAssets/catalog.bin'), 'build-manifest.json files are bundled');

  // Verify runtime fetch reads PACK_CACHE entry directly from caches.open even in blob: mode
  const cacheShimMatch = cachePack.html.match(/<script data-cosmic-offline-shim="1"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(cacheShimMatch);
  const fakePackCacheMap = new Map(cachePack.cacheEntries.map((e) => [
    e.url,
    new Response(e.blob, { status: 200, headers: { 'Content-Type': e.contentType, 'Content-Length': String(e.blob.size) } })
  ]));
  const cacheShimWin = {
    location: { href: 'blob:https://cosmic.example/999', origin: 'null', protocol: 'blob:' },
    navigator: { onLine: true },
    caches: { open: async () => ({ match: async (u) => fakePackCacheMap.get(String(u))?.clone() || null }) },
    fetch: async () => { throw new Error('Should resolve from PACK_CACHE'); },
    Request, Response, Blob, URL
  };
  cacheShimWin.window = cacheShimWin;
  vm.runInNewContext(cacheShimMatch[1], { ...cacheShimWin, TextDecoder, TextEncoder, atob: (s) => Buffer.from(s, 'base64').toString('binary'), setTimeout });
  const wasmFromCache = await cacheShimWin.fetch('Build/Rivals.wasm');
  assert.equal(wasmFromCache.status, 200);
  assert.equal(wasmFromCache.headers.get('content-type'), 'application/wasm');
  assert.equal((await wasmFromCache.arrayBuffer()).byteLength, bigWasmBytes.byteLength);

  // Smash Karts document.write + Firebase offline stub
  const skFiles = {
    'https://cosmic.example/pages/lessons/SK/index.html': {
      type: 'text/html',
      body: `<!doctype html><html><head><title>Smash Karts</title><script src="https://www.gstatic.com/firebasejs/8.10.0/firebase-app.js"></script></head><body><script>
        document.write("<!doctype html><html><head><base href=\\"https://cosmic.example/pages/lessons/SK/\\"><script src=\\"scripts\\/main.js\\"><\\/script></head><body></body></html>");
      </script></body></html>`
    },
    'https://cosmic.example/pages/lessons/SK/scripts/main.js': { type: 'application/javascript', body: 'firebase.initializeApp({});' }
  };
  const skPack = await buildStandaloneOfflinePack(
    'https://cosmic.example/pages/lessons/SK/index.html',
    { name: 'Smash Karts', source: 'Cosmic Local', path: 'pages/lessons/SK/index.html' },
    {
      origin: 'https://cosmic.example',
      fetch: async (url) => {
        const f = skFiles[String(url)];
        return f ? new Response(f.body, { status: 200, headers: { 'Content-Type': f.type } }) : new Response('', { status: 404 });
      },
      parseHtml: createMiniDom
    }
  );
  assert.ok(skPack.html.includes('scripts/main.js'), 'document.write scripts are discovered and bundled');
  assert.ok(skPack.html.includes('window.firebase='), 'Firebase stub is injected for offline Smash Karts');

  // Legacy already-downloaded pack repair
  const legacyHtml = '<!doctype html><html><head><script data-cosmic-offline-shim="1">(function(){if(typeof navigator!==\'undefined\'&&navigator.onLine===false&&isIgnorableOfflineUrl(reqUrl))return;})();</script></head><body><script id="cosmic-game-runtime-loader">console.log("dev")</script></body></html>';
  const repairedHtml = offlinePacks.patchLegacyOfflinePackHtml(legacyHtml);
  assert.ok(repairedHtml.includes('data-cosmic-offline-runtime="v4"'), 'Legacy packs receive runtime v4 repair');
  assert.ok(!repairedHtml.includes('cosmic-game-runtime-loader'), 'Legacy repair strips cosmic-game-runtime-loader');
  assert.ok(!repairedHtml.includes('navigator.onLine===false&&isIgnorableOfflineUrl'), 'Legacy navigator.onLine gate is removed');

  // ManifestStore preserves packVersion and full asset list
  const store = offlinePacks.createOfflinePackManifestStore({ localStorage: null, indexedDB: null });
  await store.upsert({
    name: 'Bacon May Die',
    path: 'pages/lessons/Bacon%20May%20Die/index.html',
    url: 'https://cosmic.example/pages/lessons/Bacon%20May%20Die/index.html',
    packVersion: 4,
    assets: Array.from({ length: 12 }, (_, i) => `https://cosmic.example/__cosmic_offline_pack__/a/${i}.png`)
  });
  const saved = store.findSync({ path: 'pages/lessons/Bacon%20May%20Die/index.html' });
  assert.equal(saved?.packVersion, 4, 'ManifestStore preserves packVersion');
  assert.equal(saved?.assets?.length, 12, 'ManifestStore preserves full asset list without truncating');

  // cdn.jsdelivr.net blocked -> falls back to Worker /ugs-cdn/gh/... proxy during pack build
  const cdnFallbackFiles = {
    'https://cosmic.example/pages/lessons/Bacon/index.html': {
      type: 'text/html',
      body: '<!doctype html><html><head><base href="https://cdn.jsdelivr.net/gh/bubbls/UGS-Assets@abc/bacon/"></head><body><script src="html5game/BaconMayDie.js"></script></body></html>'
    },
    'https://cosmic.example/ugs-cdn/gh/bubbls/UGS-Assets@abc/bacon/html5game/BaconMayDie.js': {
      type: 'application/javascript',
      body: 'function GameMaker_Init(){return "ok";}'
    }
  };
  const fallbackPack = await buildStandaloneOfflinePack(
    'https://cosmic.example/pages/lessons/Bacon/index.html',
    { name: 'Bacon May Die', source: 'Cosmic Local', path: 'pages/lessons/Bacon/index.html' },
    {
      origin: 'https://cosmic.example',
      apiOrigin: 'https://cosmic.example',
      fetch: async (url) => {
        const u = String(url);
        if (u.startsWith('https://cdn.jsdelivr.net/')) throw new Error('blocked-by-filter');
        const f = cdnFallbackFiles[u];
        return f ? new Response(f.body, { status: 200, headers: { 'Content-Type': f.type } }) : new Response('', { status: 404 });
      },
      parseHtml: createMiniDom
    }
  );
  assert.ok(fallbackPack.html.includes('GameMaker_Init'), 'Pack builder falls back to /ugs-cdn/ when cdn.jsdelivr.net is blocked');
}

console.log(`Offline pack regressions passed: ${catalog.length} eligible catalog entries (not individually play-tested); multiplayer excluded, PACK_CACHE, XHR and legacy repair checked.`);
