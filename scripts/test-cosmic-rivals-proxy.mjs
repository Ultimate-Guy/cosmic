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
    if (relative === 'site/index.html') return new Response(HTML, { headers: textHeaders });
    if (relative.endsWith('.loader.js') || relative.endsWith('.framework.js')) return new Response(LOADER, { headers: textHeaders });
    if (relative.endsWith('.wasm')) return new Response(WASM, { headers: binaryHeaders });
    if (relative.endsWith('.data') || relative.endsWith('catalog.bin')) return new Response(CATALOG, { headers: binaryHeaders });
    return new Response('missing', { status: 404 });
  }
  if (url.startsWith(CDN_ROOT)) {
    return new Response(LOADER, { headers: { 'content-type': 'application/javascript' } });
  }
  return new Response('unexpected upstream', { status: 500 });
};

const manifest = {
  schemaVersion: 2,
  paths: {},
  repositories: { 'ultimate-guy/rivals': { owner: 'Ultimate-Guy', repository: 'rivals', revision: NEW } },
  fileAliases: []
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
const privateEnv = { ASSETS: assets, RIVALS_READ_TOKEN: 'test-token' };
const publicEnv = { ASSETS: assets };

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmic-rivals-worker-'));
const modulePath = path.join(directory, 'worker.mjs');
fs.copyFileSync('worker.js', modulePath);

try {
  const worker = (await import(pathToFileURL(modulePath).href)).default;
  const base = `https://cosmicv2.test/ugs-cdn/gh/Ultimate-Guy/rivals@${OLD}/`;

  const html = await worker.fetch(new Request(base + 'site/index.html', { headers: { Accept: 'text/html' } }), privateEnv);
  assert.equal(html.status, 200);
  assert.equal(html.headers.get('content-type'), 'text/html; charset=UTF-8');
  assert.equal(html.headers.get('x-content-type-options'), null, 'nosniff must be removed');
  assert.ok((await html.text()).includes('unity-canvas'));

  const loader = await worker.fetch(new Request(base + 'site/Build/x.loader.js'), privateEnv);
  assert.equal(loader.status, 200);
  assert.equal(loader.headers.get('content-type'), 'text/javascript; charset=UTF-8', 'the Unity loader must be served as JavaScript');
  assert.equal(loader.headers.get('x-content-type-options'), null);
  assert.ok((await loader.text()).includes('createUnityInstance'));

  const wasm = await worker.fetch(new Request(base + 'site/Build/x.wasm'), privateEnv);
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');

  const catalog = await worker.fetch(new Request(base + 'site/StreamingAssets/aa0.0.2482/catalog.bin'), privateEnv);
  assert.equal(catalog.status, 200);
  assert.equal(catalog.headers.get('content-type'), 'application/octet-stream');
  assert.deepEqual([...new Uint8Array(await catalog.arrayBuffer())], [1, 2, 3, 4]);

  const before = calls.length;
  const outside = await worker.fetch(new Request(base + 'README.md'), privateEnv);
  assert.equal(outside.status, 404, 'only the site/ tree is exposed');
  assert.equal(calls.length, before, 'non-site paths must be rejected before any upstream request');

  const traversal = await worker.fetch(new Request(base + 'site/%2e%2e/.github/workflows/sync-veck.yml'), privateEnv);
  assert.ok([400, 404].includes(traversal.status), 'path traversal must be rejected');

  assert.ok(calls.every((call) => call.url.startsWith(`${RAW_ROOT}${NEW}/`)), 'the manifest revision must override the requested revision');
  assert.ok(calls.every((call) => call.authorization === 'Bearer test-token'), 'the read token must be attached to raw GitHub requests');

  const publicStart = calls.length;
  const publicLoader = await worker.fetch(new Request(base + 'site/Build/y.loader.js'), publicEnv);
  assert.equal(publicLoader.status, 200);
  assert.ok(calls[publicStart].url.startsWith(CDN_ROOT), 'without a token the public CDN path must be used');
  assert.equal(calls[publicStart].authorization, null, 'the token must never be attached to public CDN requests');

  console.log('Rivals Worker proxy tests passed: MIME normalization, site-only exposure, revision override, and token scoping.');
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
