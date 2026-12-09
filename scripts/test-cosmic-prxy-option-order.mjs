import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTIONS,
  normalizeProxyOption,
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

const order = ['futurniture', 'angelfern', 'xylora', 'xylora2', 'xylora3', 'xylora4', 'xylora6', 'learnhive', 'query', 'cosmic', 'xylora7', 'doge'];
assert.deepEqual(buttons, order.map(id => ({id, label: NOTES_PROXY_OPTIONS[id].label})));
assert.ok(!html.includes('data-proxy-option="mnm"'));
assert.equal(normalizeProxyOption('mnm'),DEFAULT_NOTES_PROXY_OPTION);
assert.deepEqual(Object.keys(NOTES_PROXY_OPTIONS), order);
const mirrors = [
  'https://gxpsmhd9ff.nutra-it.co.kr/sjv2/browse.html',
  'https://znb5tgl0ns.nutra-it.co.kr/sjv2/browse.html',
  'https://wusntjnkmd.customiseta.com.br/sjv2/browse.html',
  'https://yuarscsal6.spboootransauto.ru/sjv2/browse.html',
  'https://gekj914wvf.montanalibre.cl/sjv2/browse.html',
  'https://echoscience.cfd/sjv2/browse.html'
];
const target = 'https://example.com/?a=1&b=2#part';
for (const [index, base] of mirrors.entries()) {
  const id = ['xylora','xylora2','xylora3','xylora4','xylora6','xylora7'][index];
  assert.equal(NOTES_PROXY_OPTIONS[id].baseUrl, base);
  assert.equal(toProxyOptionUrl(id, target), base + '#' + encodeURIComponent(target));
  assert.throws(() => toProxyOptionUrl(id, 'javascript:alert(1)'), /HTTP and HTTPS/);
  assert.equal((await verifyProxyOption(id, () => { throw new Error('must not fetch'); })).verification, 'unverified');
  const selected = await verifyProxyOptions(id, () => { throw new Error('must not fetch'); });
  assert.deepEqual(selected.attempted, [id]);
  assert.equal(selected.verification, 'unverified');
}
assert.equal(toProxyOptionUrl('doge','https://poki.com/en/g/kick-the-buddy'),'https://dogeub.customiseta.com.br/q/r/5a161e4520631f79420d015c7d3a5f3b1d07041a34765b3f510947413b3c1d3447060e4c');
assert.equal((await verifyProxyOption('doge')).verification,'unverified');
assert.equal((await verifyProxyOptions('doge')).verification,'unverified');
assert.throws(()=>toProxyOptionUrl('doge','javascript:alert(1)'),/HTTP and HTTPS/);
await assert.rejects(verifyProxyOptions('query', async () => { throw new Error('unreachable'); }), error => {
  assert.deepEqual(error.attempted,['query','cosmic','futurniture'],'automatic checks skip fixed destinations and opaque browser shells');
  return true;
});
assert.equal(normalizeProxyOption('masterchess'), DEFAULT_NOTES_PROXY_OPTION);
assert.equal(NOTES_PROXY_OPTIONS.futurniture.baseUrl, 'https://futurniture.site/api/notes');
assert.equal(NOTES_PROXY_OPTIONS.mnm, undefined);
assert.equal(NOTES_PROXY_OPTIONS.angelfern.baseUrl, 'https://s3.amazonaws.com/angelfern/index.html?route=%2Fsearch%3Fquery%3DaHR0cHM6Ly95b3V0dWJlLmNvbQ%253D%253D%26v%3D%25221%2522');
assert.equal(NOTES_PROXY_OPTIONS.learnhive.baseUrl, 'https://learnhive.us-lax-4.linodeobjects.com/q/r/05380e224063435f092509315c2b085e0e23177d5d30180202');
assert.equal(NOTES_PROXY_OPTIONS.query.baseUrl, 'https://proxy.ikunbeautiful.workers.dev');
assert.equal(NOTES_PROXY_OPTIONS.cosmic.baseUrl, 'https://cosmicpr0xy.v75ultimate.workers.dev');

// A saved selection of the blocked mirror must fall back safely.
assert.ok(!NOTES_PROXY_OPTIONS.xylora5);
assert.equal(normalizeProxyOption('xylora5'), DEFAULT_NOTES_PROXY_OPTION);
assert.ok(!html.includes('xv9jly5y6k.vdthe.com') && !contractSource.includes('xv9jly5y6k.vdthe.com'));

// The removed music shortcut must not remain selectable or keep a saved session stuck.
assert.ok(!NOTES_PROXY_OPTIONS.onyxmusic);
assert.equal(normalizeProxyOption('onyxmusic'), DEFAULT_NOTES_PROXY_OPTION);
assert.ok(!html.includes('onyxstudy') && !contractSource.includes('onyxstudy'));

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
  ['futurniture', 'angelfern'],
  'remaining proxy fallback order excludes Dragin and ayoni');
assert.equal(DEFAULT_NOTES_PROXY_OPTION, 'futurniture',
  'the existing default/saved selection remains unchanged');

// Keep the existing runtime call sites for URL generation, verification and frame routing.
assert.ok(runtime.includes('verifyProxyOptions(state.proxyOption, window.fetch.bind(window))'),
  'proxy verification continues to use the same existing call');
assert.ok(runtime.includes('toProxyOptionUrl(optionId, target)'),
  'iframe targets continue to use the same existing URL builder');
assert.ok(contractSource.includes('const optionIds = Object.keys(NOTES_PROXY_OPTIONS).filter'),
  'fallback attempts continue to follow the unchanged registry order');

console.log('Cosmic Pr-xy option order and unchanged proxy-routing tests passed.');
