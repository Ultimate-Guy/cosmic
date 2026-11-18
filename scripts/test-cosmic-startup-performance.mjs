import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const [root, lessons] = await Promise.all([
  read('index.html'),
  read('pages/lessons/lessons.html')
]);

function scriptTags(html) {
  return html.match(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>/gi) || [];
}
const hasDefer = tag => /\bdefer\b/i.test(tag);

const rootBlockers = scriptTags(root).filter(tag =>
  !hasDefer(tag) && !/scripts\/cosmic-panic\.js/i.test(tag)
);
assert.deepEqual(rootBlockers, [],
  'the root Command Center defers large support runtimes but retains its small immediate panic bootstrap');

assert.ok(scriptTags(lessons).length >= 20, 'the Games entry keeps its expected runtime loaders');
assert.deepEqual(scriptTags(lessons).filter(tag => !hasDefer(tag)), [],
  'all Games entry external scripts defer in document order');

const entryCloak = lessons.indexOf('scripts/cosmic-entry-cloak.js');
const accountGate = lessons.indexOf('scripts/cosmic-required-account.js');
const hub = lessons.indexOf('scripts/cosmic-hub.js');
const platform = lessons.indexOf('scripts/cosmic-platform.js');
const enhancements = lessons.indexOf('scripts/cosmic-platform-enhancements.js');
const socialHub = lessons.indexOf('scripts/cosmic-social-hub.js');
const bodyClose = lessons.lastIndexOf('</body>');
assert.ok(entryCloak >= 0 && entryCloak < accountGate && accountGate < hub,
  'Entry cloak, account gate, and Hub keep their original dependency order');
assert.ok(enhancements > platform && socialHub > enhancements && socialHub < bodyClose,
  'optional enhancer scripts follow dependencies and sit inside the document body');

const pageSize = lessons.match(/const\s+PAGE_SIZE\s*=\s*(\d+)/);
assert.ok(pageSize, 'Games entry declares a render batch size');
assert.ok(Number(pageSize[1]) <= 40,
  'the first Games render is capped at 40 cards to cut DOM and layout work');
assert.ok(lessons.includes("image.loading='lazy'") && lessons.includes("image.decoding='async'"),
  'game thumbnails remain lazy-loaded and asynchronously decoded');
assert.ok(lessons.includes('document.createDocumentFragment()'),
  'game cards continue to be inserted as one fragment per batch');

console.log('Cosmic startup performance and script-order tests passed.');
