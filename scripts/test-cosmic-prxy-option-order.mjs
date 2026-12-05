import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTIONS,
  toProxyOptionUrl,
  verifyProxyOption,
  verifyProxyOptions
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

assert.deepEqual(buttons.slice(0, 2), [
  { id: 'futurniture', label: 'Option 1' },
  { id: 'mnm', label: 'Option 2' }
], 'the first two visible choices exclude the removed providers');
assert.deepEqual(buttons.slice(2, 7), [
  { id: 'angelfern', label: 'Option 3' },
  { id: 'onyxmusic', label: 'Option 4' },
  { id: 'learnhive', label: 'Option 5' },
  { id: 'query', label: 'Option 6' },
  { id: 'cosmic', label: 'Option 7' }
], 'the fixed music channel is Option 4; other routes stay available');
assert.deepEqual(buttons.map(button => button.label),
  Array.from({ length: 7 }, (_, index) => 'Option ' + (index + 1)),
  'all remaining visible providers are consecutively numbered from Option 1 through Option 7');

assert.equal(NOTES_PROXY_OPTIONS.futurniture.baseUrl, 'https://futurniture.site/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.mnm.baseUrl, 'https://mnm.business/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.angelfern.baseUrl, 'https://s3.amazonaws.com/angelfern/index.html?route=%2Fsearch%3Fquery%3DaHR0cHM6Ly95b3V0dWJlLmNvbQ%253D%253D%26v%3D%25221%2522');
assert.equal(NOTES_PROXY_OPTIONS.learnhive.baseUrl, 'https://learnhive.us-lax-4.linodeobjects.com/q/r/05380e224063435f092509315c2b085e0e23177d5d30180202');
assert.equal(NOTES_PROXY_OPTIONS.query.baseUrl, 'https://proxy.ikunbeautiful.workers.dev');
assert.equal(NOTES_PROXY_OPTIONS.cosmic.baseUrl, 'https://cosmicpr0xy.v75ultimate.workers.dev');
const musicUrl = 'https://s3.amazonaws.com/onyxstudy/xayi/https%3A%2F%2Fwww.youtube.com%2Fchannel%2FUC-9-kyTW8ZkZNDHQJ6FgpwQ';
assert.equal(NOTES_PROXY_OPTIONS.onyxmusic.baseUrl, musicUrl);
assert.equal(toProxyOptionUrl('onyxmusic', 'https://example.com/'), musicUrl,
  'Option 4 is a fixed music channel link, not an arbitrary URL proxy');
await assert.rejects(() => verifyProxyOption('onyxmusic', async()=>new Response('AccessDenied', {status:403})), /HTTP 403/);
const opaqueMusic = await verifyProxyOption('onyxmusic', async (_url, options)=>{
  if(options.mode==='cors') throw new TypeError('CORS blocked');
  return {type:'opaque'};
});
assert.equal(opaqueMusic.verification,'opaque','an opaque browser response cannot prove the channel works');
const fallback = await verifyProxyOptions('query',async()=>{throw new TypeError('unreachable');});
assert.ok(!fallback.attempted.includes('onyxmusic'),'fixed music link is excluded from unrelated automatic failover');

assert.equal(NOTES_PROXY_OPTIONS.futurniture.label, 'Option 1');
assert.equal(NOTES_PROXY_OPTIONS.mnm.label, 'Option 2');
assert.equal(NOTES_PROXY_OPTIONS.angelfern.label, 'Option 3');
assert.equal(NOTES_PROXY_OPTIONS.onyxmusic.label, 'Option 4');
assert.equal(NOTES_PROXY_OPTIONS.learnhive.label, 'Option 5');
assert.equal(NOTES_PROXY_OPTIONS.query.label, 'Option 6');
assert.equal(NOTES_PROXY_OPTIONS.cosmic.label, 'Option 7');

// Removed providers are no longer in the registry or HTML buttons.
const buttonIds = buttons.map(button => button.id);
assert.ok(!buttonIds.includes('ayoni'), 'ayoni removed from UI');
assert.ok(!buttonIds.includes('cloudfront'), 'cloudfront removed from UI');
assert.ok(!buttonIds.includes('rookclass'), 'rookclass removed from UI');
assert.ok(!buttonIds.includes('rookclassVirtual'), 'rookclassVirtual removed from UI');
assert.ok(!buttonIds.includes('azionMonster'), 'azionMonster removed from UI');
assert.ok(!buttonIds.includes('azionDrive'), 'azionDrive removed from UI');
assert.ok(!buttonIds.includes('azionDriveAlt'), 'azionDriveAlt removed from UI');
assert.ok(!buttonIds.includes('desync'), 'desync removed from UI');
assert.ok(!buttonIds.includes('math'), 'math removed from UI');
assert.ok(!NOTES_PROXY_OPTIONS.ayoni, 'ayoni removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.cloudfront, 'cloudfront removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.rookclass, 'rookclass removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.rookclassVirtual, 'rookclassVirtual removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.azionMonster, 'azionMonster removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.azionDrive, 'azionDrive removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.azionDriveAlt, 'azionDriveAlt removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.desync, 'desync removed from contract');
assert.ok(!NOTES_PROXY_OPTIONS.math, 'math removed from contract');

// The internal registry order drives sequential failover; deliberately retain it.
assert.deepEqual(Object.keys(NOTES_PROXY_OPTIONS).slice(0, 2),
  ['futurniture', 'mnm'],
  'remaining proxy fallback order excludes Dragin and ayoni');
assert.equal(DEFAULT_NOTES_PROXY_OPTION, 'futurniture',
  'the existing default/saved selection remains unchanged');

// Keep the existing runtime call sites for URL generation, verification and frame routing.
assert.ok(runtime.includes('verifyProxyOptions(state.proxyOption, window.fetch.bind(window))'),
  'proxy verification continues to use the same existing call');
assert.ok(runtime.includes('toProxyOptionUrl(state.proxyOption, target)'),
  'iframe targets continue to use the same existing URL builder');
assert.ok(contractSource.includes('const optionIds = Object.keys(NOTES_PROXY_OPTIONS).filter'),
  'fallback attempts continue to follow the unchanged registry order');

console.log('Cosmic Pr-xy option order and unchanged proxy-routing tests passed.');
