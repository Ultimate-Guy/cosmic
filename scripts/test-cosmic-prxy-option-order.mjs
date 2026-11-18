import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTIONS
} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const [html, runtime, contractSource] = await Promise.all([
  read('apps/cosmic-pr-xy/index.html'),
  read('apps/cosmic-pr-xy/notes-proxy-runtime.mjs'),
  read('apps/cosmic-pr-xy/notes-proxy-contract.mjs')
]);

const buttons = [...html.matchAll(
  /<button class="cn-proxy-option"[^>]*data-proxy-option="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g
)].map(([, id, content]) => ({
  id,
  label: content.match(/<strong>([^<]+)<\/strong>/)?.[1] || ''
}));

assert.deepEqual(buttons.slice(0, 4), [
  { id: 'dragin', label: 'Option 1' },
  { id: 'futurniture', label: 'Option 2' },
  { id: 'mnm', label: 'Option 3' },
  { id: 'ayoni', label: 'Option 4' }
], 'the first four visible choices use the requested order and labels');

assert.equal(NOTES_PROXY_OPTIONS.dragin.baseUrl, 'https://dragin.xyz/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.futurniture.baseUrl, 'https://futurniture.site/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.mnm.baseUrl, 'https://mnm.business/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.ayoni.baseUrl, 'https://f.ayoni.net/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.dragin.label, 'Option 1');
assert.equal(NOTES_PROXY_OPTIONS.futurniture.label, 'Option 2');
assert.equal(NOTES_PROXY_OPTIONS.mnm.label, 'Option 3');
assert.equal(NOTES_PROXY_OPTIONS.ayoni.label, 'Option 4');

// The internal registry order drives sequential failover; deliberately retain it.
assert.deepEqual(Object.keys(NOTES_PROXY_OPTIONS).slice(0, 4),
  ['futurniture', 'mnm', 'dragin', 'ayoni'],
  'internal fallback order remains unchanged');
assert.equal(DEFAULT_NOTES_PROXY_OPTION, 'futurniture',
  'the existing default/saved selection remains unchanged');

// Keep the existing runtime call sites for URL generation, verification and frame routing.
assert.ok(runtime.includes('verifyProxyOptions(state.proxyOption, window.fetch.bind(window))'),
  'proxy verification continues to use the same existing call');
assert.ok(runtime.includes('toProxyOptionUrl(state.proxyOption, target)'),
  'iframe targets continue to use the same existing URL builder');
assert.ok(contractSource.includes('const optionIds = Object.keys(NOTES_PROXY_OPTIONS);'),
  'fallback attempts continue to follow the unchanged registry order');

console.log('Cosmic Pr-xy option order and unchanged proxy-routing tests passed.');
