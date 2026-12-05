import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);
const RAW_ROOT = 'https://raw.githubusercontent.com/Ultimate-Guy/rivals/';
const CDN_ROOT = 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/rivals@';
const HTML = '<!doctype html><html><body><canvas id="unity-canvas"></canvas><script>createUnityInstance({});</script></body></html>';
const LOADER = 'var createUnityInstance=function(){};';
const WASM = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);
const CATALOG = new Uint8Array([1, 2, 3, 4]);
const calls = [];

const textHeaders = { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' };
const binaryHeaders = { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff' };

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  calls.push({ url, authorization: new Headers(init.headers || {}).get('Authorization') });
  if (url.startsWith(RAW_ROOT)) {
    const match = /^([a-f0-9]{40})\/(.*)$/.exec(url.slice(RAW_ROOT.length));
    if (!match) return new Response('bad path', { status: 404 });
    const relative = match[2];
    if (!relative.startsWith('Rivals/')) return new Response('missing', { status: 404 });
    if (/(^|\/)index\.html$/.test(relative)) return new Response(HTML, { headers: textHeaders });
    if (relative.endsWith('.loader.js') || relative.endsWith('.framework.js')) return new Response(LOADER, { headers: textHeaders });
    if (relative.endsWith('.wasm')) return new Response(WASM, { headers: binaryHeaders });
    if (relative.endsWith('.data') || relative.endsWith('catalog.bin')) return new Response(CATALOG, { headers: binaryHeaders });
    return new Response('missing', { status: 404 });
  }
  if (url.startsWith('https://cdn.jsdelivr.net/gh/example/public@')) return new Response(new Uint8Array([1,2,3]), {headers:binaryHeaders});
  if (url.startsWith(CDN_ROOT)) {
    // jsDelivr can reject large Unity binaries. Exercise the pinned raw-source
    // fallback instead of treating a synthetic successful loader as proof.
    if (url.endsWith('.wasm')) return new Response('file too large', { status: 403 });
    return new Response(LOADER, { headers: { 'content-type': 'application/javascript' } });
  }
  return new Response('unexpected upstream', { status: 500 });
};

const manifest = {
  schemaVersion: 2,
  paths: { g_rivals: `https://cosmicv2.test/ugs-cdn/gh/Ultimate-Guy/rivals@${OLD}/site/index.html` },
  repositories: { 'ultimate-guy/rivals': { owner: 'Ultimate-Guy', repository: 'rivals', revision: NEW } },
  fileAliases: [{
    repoKey: 'ultimate-guy/rivals',
    fromEntry: 'site/index.html',
    toEntry: 'Rivals/index.html',
    fromDirectory: 'site',
    toDirectory: 'Rivals'
  }]
};
const assets = {
  fetch: async (request) => {
    const url = new URL(typeof request === 'string' ? request : request.url);
    if (url.pathname === '/pages/lessons/game-stable-launch-paths.json') {
      return new Response(JSON.stringify(manifest), { headers: { 'content-type': 'application/json' } });
    }
    return new Response('not found', { status: 404 });
  }
};
const ENTRY_CODE = 'test-entry-access-code';
const OWNER_PASSWORD = 'test-owner-password';
const privateEnv = { ASSETS: assets, RIVALS_READ_TOKEN: 'test-token', ENTRY_ACCESS_CODE: ENTRY_CODE, COSMIC_ADMIN_PASSWORD: OWNER_PASSWORD };
const publicEnv = { ASSETS: assets, ENTRY_ACCESS_CODE: ENTRY_CODE, COSMIC_ADMIN_PASSWORD: OWNER_PASSWORD };
// Build a valid study_session cookie the same way the Worker signs it.
async function signEntrySession(code) {
  const subtle = (globalThis.crypto || require('node:crypto').webcrypto).subtle;
  const enc = new TextEncoder();
  const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const payload = { v: 2, exp: Date.now() + 12 * 60 * 60 * 1000 };
  const encoded = b64url(enc.encode(JSON.stringify(payload)));
  const key = await subtle.importKey('raw', enc.encode('cosmic-entry-session-v2:' + code), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await subtle.sign('HMAC', key, enc.encode(encoded)));
  return encoded + '.' + b64url(signature);
}
const SESSION_COOKIE = 'study_session=' + encodeURIComponent(await signEntrySession(OWNER_PASSWORD));

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmic-rivals-worker-'));
const modulePath = path.join(directory, 'worker.mjs');
fs.copyFileSync('worker.js', modulePath);

try {
  const worker = (await import(pathToFileURL(modulePath).href)).default;
  const legacyBase = `https://cosmicv2.test/ugs-cdn/gh/Ultimate-Guy/rivals@${OLD}/`;
  const newBase = `https://cosmicv2.test/ugs-cdn/gh/Ultimate-Guy/rivals@${NEW}/`;

  // A saved bookmark still points at the original site/ URL. The alias must
  // serve the renamed Rivals/ document without changing the browser URL.
  const html = await worker.fetch(new Request(legacyBase + 'site/index.html', { headers: { Cookie: SESSION_COOKIE, Accept: 'text/html' } }), privateEnv);
  assert.equal(html.status, 200);
  assert.equal(html.headers.get('content-type'), 'text/html; charset=UTF-8');
  assert.equal(html.headers.get('x-content-type-options'), null, 'nosniff must be removed');
  assert.ok((await html.text()).includes('unity-canvas'));
  assert.equal(calls.at(-1).url, `${RAW_ROOT}${NEW}/Rivals/index.html`, 'site/ must alias to Rivals/');

  // New launch URLs address the Rivals/ folder directly.
  const direct = await worker.fetch(new Request(newBase + 'Rivals/index.html', { headers: { Cookie: SESSION_COOKIE, Accept: 'text/html' } }), privateEnv);
  assert.equal(direct.status, 200);
  assert.equal(calls.at(-1).url, `${RAW_ROOT}${NEW}/Rivals/index.html`);

  const loader = await worker.fetch(new Request(legacyBase + 'site/Build/x.loader.js', { headers: { Cookie: SESSION_COOKIE } }), privateEnv);
  assert.equal(loader.status, 200);
  assert.equal(loader.headers.get('content-type'), 'text/javascript; charset=UTF-8', 'the Unity loader must be served as JavaScript');
  assert.equal(loader.headers.get('x-content-type-options'), null);
  assert.ok((await loader.text()).includes('createUnityInstance'));
  assert.equal(calls.at(-1).url, `${RAW_ROOT}${NEW}/Rivals/Build/x.loader.js`, 'legacy asset paths must alias too');

  const wasm = await worker.fetch(new Request(newBase + 'Rivals/Build/x.wasm', { headers: { Cookie: SESSION_COOKIE } }), privateEnv);
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');

  const catalog = await worker.fetch(new Request(newBase + 'Rivals/StreamingAssets/aa0.0.2482/catalog.bin', { headers: { Cookie: SESSION_COOKIE } }), privateEnv);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get('content-type'), 'application/octet-stream');
  assert.deepEqual([...new Uint8Array(await catalog.arrayBuffer())], [1, 2, 3, 4]);

  const before = calls.length;
  const outside = await worker.fetch(new Request(legacyBase + 'README.md', { headers: { Cookie: SESSION_COOKIE } }), privateEnv);
  assert.equal(outside.status, 404, 'only the game tree is exposed');
  assert.equal(calls.length, before, 'non-game paths must be rejected before any upstream request');

  const traversal = await worker.fetch(new Request(legacyBase + 'Rivals/%2e%2e/.github/workflows/sync-veck.yml', { headers: { Cookie: SESSION_COOKIE } }), privateEnv);
  assert.ok([400, 404].includes(traversal.status), 'path traversal must be rejected');

  assert.ok(calls.every((call) => call.url.startsWith(`${RAW_ROOT}${NEW}/`)), 'the manifest revision must override the requested revision');
  assert.ok(calls.every((call) => call.authorization === 'Bearer test-token'), 'the read token must be attached to raw GitHub requests');

  const publicStart = calls.length;
  const publicLoader = await worker.fetch(new Request(newBase + 'Rivals/Build/y.loader.js', { headers: { Cookie: SESSION_COOKIE } }), publicEnv);
  assert.equal(publicLoader.status, 200);
  assert.ok(calls[publicStart].url.startsWith(CDN_ROOT), 'without a token the public CDN path must be used');
  assert.equal(calls[publicStart].authorization, null, 'the token must never be attached to public CDN requests');
  const wasmStart = calls.length;
  const publicWasm = await worker.fetch(new Request(newBase + 'Rivals/Build/x.wasm', { headers: { Cookie: SESSION_COOKIE } }), publicEnv);
  assert.equal(publicWasm.status, 200, 'large binary must fall back when the CDN rejects it');
  assert.equal(publicWasm.headers.get('content-type'), 'application/wasm');
  assert.deepEqual([...new Uint8Array(await publicWasm.arrayBuffer())], [...WASM]);
  assert.ok(calls[wasmStart].url.startsWith(CDN_ROOT));
  assert.equal(calls[wasmStart + 1].url, `${RAW_ROOT}${NEW}/Rivals/Build/x.wasm`);
  assert.equal(calls[wasmStart + 1].authorization, null);

  const immutableBase=`https://cosmicv2.test/ugs-cdn/gh/example/public@${OLD}/asset.png`;
  const pinned=await worker.fetch(new Request(immutableBase,{headers:{Cookie:SESSION_COOKIE}}),privateEnv);
  assert.equal(pinned.headers.get('cache-control'),'private, max-age=86400, immutable');
  assert.equal(pinned.headers.get('cdn-cache-control'),'no-store','gated assets must not enter a public edge cache');
  const queryVersion=await worker.fetch(new Request(immutableBase+'?v=1',{headers:{Cookie:SESSION_COOKIE}}),privateEnv);
  assert.notEqual(queryVersion.headers.get('cache-control'),'private, max-age=86400, immutable');
  assert.match(wasm.headers.get('cache-control'),/no-store/,'stable revision alias must not be cached in the browser');

  // Unauthenticated inspection must not reach the proxy or the upstream at all.
  const anonCallsBefore = calls.length;
  const anon = await worker.fetch(new Request(legacyBase + 'site/index.html'), privateEnv);
  assert.equal(anon.status, 404, 'unauthenticated game-document requests must be answered by the facade');
  assert.equal(calls.length, anonCallsBefore, 'the facade must not trigger upstream fetches');
  const facade = await worker.fetch(new Request('https://cosmicv2.test/'), publicEnv);
  assert.equal(facade.status, 200);
  assert.ok((await facade.text()).includes('AP Calculus AB'), 'unauthenticated root navigation must show the AP Calculus facade');

  console.log('Rivals Worker proxy tests passed: Rivals/ entry, legacy site/ alias, MIME normalization, game-tree-only exposure, revision override, and token scoping.');
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
