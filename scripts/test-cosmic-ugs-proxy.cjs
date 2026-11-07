'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const worker = fs.readFileSync('worker.js', 'utf8');
const wrangler = fs.readFileSync('wrangler.jsonc', 'utf8');
const start = worker.indexOf('function looksLikeHtmlDocument(content) {');
assert.ok(start >= 0, 'Worker must define the HTML document sniffer');
const end = worker.indexOf('\n}', start);
assert.ok(end > start, 'HTML document sniffer must have a closing brace');

const context = {module:{exports:{}}};
vm.runInNewContext(worker.slice(start, end + 2) + '\nmodule.exports = looksLikeHtmlDocument;', context);
const looksLikeHtmlDocument = context.module.exports;

for (const html of [
  '<!doctype html><html><head><title>Game</title></head><body><canvas></canvas></body></html>',
  '\uFEFF<!-- CDN wrapper comment --><html><body><canvas></canvas></body></html>',
  '<meta charset="utf-8"><title>Game</title><canvas></canvas>',
  '<title>Legacy game</title><script>startGame()</script>',
  '<canvas id="game"></canvas><script>run()</script>'
]) {
  assert.equal(looksLikeHtmlDocument(html), true, 'valid HTML entry content should be accepted');
}
for (const body of [
  '',
  'Not found',
  'Error: file not found',
  'Rate limit exceeded',
  '{"error":"not-found"}'
]) {
  assert.equal(looksLikeHtmlDocument(body), false, 'plain-text/API/CDN error bodies must not be mislabeled as playable HTML');
}

assert.ok(worker.includes("if (url.pathname.startsWith('/ugs-cdn/'))"), 'the Worker must route pinned CDN entries through the proxy');
assert.ok(worker.includes('if(!looksLikeHtmlDocument(htmlBody)&&fallback)'), 'a non-HTML CDN response must try the immutable source fallback');
assert.ok(worker.includes("return ugsError('Pinned game entry did not return a valid HTML document.',502)"), 'invalid entry content must fail clearly rather than return a broken HTML page');
assert.ok(worker.includes("headers.set('Content-Type', 'text/html; charset=UTF-8')"), 'valid HTML entries must receive a browser-usable MIME type');
assert.ok(wrangler.includes('"/ugs-cdn/*"'), 'Workers Assets must invoke the Worker for pinned game proxy routes');
console.log('Cosmic pinned CDN proxy tests passed: valid HTML detection, error-body rejection, immutable fallback wiring, MIME normalization, and Worker routing.');
