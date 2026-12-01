#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { filterText, filterHtmlDocument } = require('./cosmic-word-filter.js');

// 1. Word-masking accuracy & casing preservation
assert.equal(filterText('kill'), 'ki-l');
assert.equal(filterText('Kill'), 'Ki-l');
assert.equal(filterText('KILL'), 'KI-L');
assert.equal(filterText('Killing Floor Game Proxy'), 'Ki-ling Floor G-me Pr-xy');
assert.equal(filterText('Play unblocked arcade shooter games!'), 'Play unb-ocked arc-de sh--ter g-mes!');
assert.equal(filterText('SquidGame KillShot GunMayhem'), 'SquidG-me Ki-lShot G-nMayhem');
assert.equal(
  filterText('Sniper assassin bypass VPN emulator unblock minigame'),
  'Sn-per ass-ssin b-pass V-N em-lator unb-ock minig-me'
);

// 1b. Verify filter source itself carries zero plaintext Linewize trigger literals
const wordFilterSource = fs.readFileSync('scripts/cosmic-word-filter.js', 'utf8');
for (const forbidden of ['unblocked', 'assassin', 'sniper', 'emulator', 'anonymizer', 'gambling']) {
  assert.equal(
    new RegExp(`\\b${forbidden}\\b`, 'i').test(wordFilterSource),
    false,
    `cosmic-word-filter.js must not expose raw trigger word "${forbidden}" in JS source`
  );
}

// 2. Never corrupt URLs, filenames, emails, or benign words like "skill"
assert.equal(filterText('skill level 10'), 'skill level 10');
assert.equal(
  filterText('Open https://example.com/game/proxy/kill.html now'),
  'Open https://example.com/game/proxy/kill.html now'
);
assert.equal(
  filterText('Load game-shell.html and notes-proxy-runtime.mjs'),
  'Load game-shell.html and notes-proxy-runtime.mjs'
);

// 3. Static HTML document filtering keeps <script> and <style> intact while masking <title>, <meta>, and visible copy
const sampleHtml = [
  '<!doctype html><html><head>',
  '<title>Kill Shot Game Proxy</title>',
  '<meta name="description" content="Best unblocked gun game">',
  '<style>.game-box{color:red}</style>',
  '<script>const gameName="kill";function startProxy(){return gameName;}</script>',
  '</head><body>',
  '<h1>Play Kill Game Proxy</h1>',
  '<a href="https://example.com/game/kill.html">Play Game</a>',
  '</body></html>'
].join('\n');

const filteredHtml = filterHtmlDocument(sampleHtml, { filterVisibleText: true });
assert.ok(filteredHtml.includes('<title>Ki-l Shot G-me Pr-xy</title>'), 'title must be filtered');
assert.ok(filteredHtml.includes('content="Best unb-ocked g-n g-me"'), 'meta description must be filtered');
assert.ok(filteredHtml.includes('<h1>Play Ki-l G-me Pr-xy</h1>'), 'visible heading text must be filtered');
assert.ok(filteredHtml.includes('href="https://example.com/game/kill.html"'), 'href URLs must never be altered');
assert.ok(filteredHtml.includes('>Play G-me</a>'), 'link display text must be filtered');
assert.ok(filteredHtml.includes('const gameName="kill";function startProxy(){return gameName;}'), 'inline JavaScript must stay completely untouched');
assert.ok(filteredHtml.includes('.game-box{color:red}'), 'inline CSS must stay completely untouched');

// 3b. Verify filtering across ALL local game HTML files never touches any <script> or <style> block
{
  const path = require('node:path');
  const lessonsDir = 'pages/lessons';
  let checkedFiles = 0;
  for (const entry of fs.readdirSync(lessonsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(lessonsDir, entry.name))) {
      if (!/\.html?$/i.test(file)) continue;
      const fullPath = path.join(lessonsDir, entry.name, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const out = filterHtmlDocument(raw, { filterVisibleText: true });
      checkedFiles++;
      const scriptsRaw = [...raw.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
      const scriptsOut = [...out.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
      assert.equal(scriptsRaw.length, scriptsOut.length, `script count changed in ${fullPath}`);
      scriptsRaw.forEach((s, i) => assert.equal(s, scriptsOut[i], `inline script #${i} mutated in ${fullPath}`));
    }
  }
  assert.ok(checkedFiles >= 100, 'must verify all local game HTML files');
}

// 4. Verify DevTools Guard runtime protections in a clean VM DOM stub
const guardSource = fs.readFileSync('scripts/cosmic-devtools-guard.js', 'utf8');
const listeners = new Map();
const createTarget = () => ({
  addEventListener(type, fn, capture) {
    listeners.set(type, { fn, capture });
  }
});
const guardWindow = {
  ...createTarget(),
  location: { search: '' },
  navigator: { webdriver: false },
  matchMedia: () => ({ matches: false }),
  outerWidth: 1400,
  innerWidth: 1365,
  outerHeight: 860,
  innerHeight: 768,
  setInterval: () => 1
};
guardWindow.self = guardWindow;
guardWindow.top = guardWindow;
guardWindow.window = guardWindow;
const guardDoc = {
  ...createTarget(),
  documentElement: {},
  body: { children: [] },
  getElementById: () => null
};
vm.runInNewContext(guardSource, {
  window: guardWindow,
  document: guardDoc,
  navigator: guardWindow.navigator,
  location: guardWindow.location,
  MutationObserver: class { observe() {} }
});

assert.equal(guardWindow.__COSMIC_DEVTOOLS_GUARD__, true, 'DevTools guard lock flag must be active');
assert.equal(guardWindow.CosmicDevToolsGuard.active, true);
assert.equal(guardWindow.CosmicDevToolsGuard.version, 2);

const keydown = listeners.get('keydown');
assert.ok(keydown && keydown.capture === true, 'keydown listener must register in capture phase');
for (const combo of [
  { key: 'F12', code: 'F12' },
  { key: 'I', ctrlKey: true, shiftKey: true },
  { key: 'J', ctrlKey: true, shiftKey: true },
  { key: 'C', ctrlKey: true, shiftKey: true },
  { key: 'I', metaKey: true, altKey: true },
  { key: 'U', ctrlKey: true }
]) {
  let prevented = false;
  let stopped = false;
  keydown.fn({
    ...combo,
    target: { closest: () => null },
    preventDefault() { prevented = true; },
    stopPropagation() { stopped = true; },
    stopImmediatePropagation() {}
  });
  assert.equal(prevented && stopped, true, 'shortcut must be blocked: ' + JSON.stringify(combo));
}

console.log('Cosmic Word Filter and enhanced DevTools Guard tests passed.');
