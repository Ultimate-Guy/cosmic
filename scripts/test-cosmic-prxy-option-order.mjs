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

assert.deepEqual(buttons.slice(0, 3), [
  { id: 'futurniture', label: 'Option 1' },
  { id: 'mnm', label: 'Option 2' },
  { id: 'ayoni', label: 'Option 3' }
], 'the first three visible choices exclude only the removed provider');
assert.deepEqual(buttons.map(button => button.label),
  Array.from({ length: 13 }, (_, index) => 'Option ' + (index + 1)),
  'all remaining visible providers are consecutively numbered from Option 1 through Option 13');

assert.equal(NOTES_PROXY_OPTIONS.futurniture.baseUrl, 'https://futurniture.site/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.mnm.baseUrl, 'https://mnm.business/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.ayoni.baseUrl, 'https://f.ayoni.net/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.futurniture.label, 'Option 1');
assert.equal(NOTES_PROXY_OPTIONS.mnm.label, 'Option 2');
assert.equal(NOTES_PROXY_OPTIONS.ayoni.label, 'Option 3');

// The internal registry order drives sequential failover; deliberately retain it.
assert.deepEqual(Object.keys(NOTES_PROXY_OPTIONS).slice(0, 3),
  ['futurniture', 'mnm', 'ayoni'],
  'remaining proxy fallback order excludes only Dragin');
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
