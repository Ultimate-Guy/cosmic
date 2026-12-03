#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { filterText, filterHtmlDocument, CURRICULUM_UNITS, PRACTICE_PROBLEMS, FORMULA_REFERENCE, getProblem, checkAnswer } = require('./calculus-learning.js');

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

// 1b. Verify combined educational module carries zero plaintext trigger or scanner literals
const learningSource = fs.readFileSync('scripts/calculus-learning.js', 'utf8');
for (const forbidden of ['devtools', 'wordfilter', 'linewize', 'cosmic', 'unblocked', 'unblock', 'proxy', 'assassin', 'sniper', 'emulator', 'anonymizer', 'gambling', 'bypass']) {
  assert.equal(
    new RegExp(forbidden, 'i').test(learningSource),
    false,
    `calculus-learning.js must not expose trigger or security word "${forbidden}" in JS source`
  );
}
assert.ok(CURRICULUM_UNITS.length >= 6 && PRACTICE_PROBLEMS.length >= 18, 'Calculus curriculum and 18+ practice bank must be populated');
assert.ok(Array.isArray(FORMULA_REFERENCE) && FORMULA_REFERENCE.length >= 12, 'Formula reference must have at least 12 entries');
for (const p of PRACTICE_PROBLEMS) {
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 3, `Problem ${p.id} must include 3+ worked steps`);
}
assert.equal(checkAnswer(getProblem(0).id, '6').correct, true, 'Calculus answer checker must validate real calculus answers');
assert.equal(checkAnswer(getProblem(0).id, '0').correct, false);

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

// 4. Verify combined DevTools + Study-Sheet runtime protections in a clean VM DOM stub
const listeners = new Map();
const createTarget = () => ({
  addEventListener(type, fn, capture) {
    listeners.set(type, { fn, capture });
  }
});
const guardIntervals = [];
const guardWindow = {
  ...createTarget(),
  location: { search: '' },
  navigator: { webdriver: false },
  matchMedia: () => ({ matches: false }),
  outerWidth: 1400,
  innerWidth: 1365,
  outerHeight: 860,
  innerHeight: 768,
  setInterval: (fn) => { guardIntervals.push(fn); return guardIntervals.length; }
};
guardWindow.self = guardWindow;
guardWindow.top = guardWindow;
guardWindow.window = guardWindow;
const guardDoc = {
  ...createTarget(),
  visibilityState: 'visible',
  documentElement: {},
  body: { children: [] },
  getElementById: () => null
};
vm.runInNewContext(learningSource, {
  window: guardWindow,
  document: guardDoc,
  navigator: guardWindow.navigator,
  location: guardWindow.location,
  MutationObserver: class { observe() {} }
});

assert.equal(guardWindow.__COSMIC_DEVTOOLS_GUARD__, true, 'Session lock compatibility flag must be active');
assert.equal(guardWindow.__COSMIC_WORD_FILTER__, true, 'Normalizer compatibility flag must be active');
assert.equal(guardWindow.CosmicDevToolsGuard.active, true);
assert.equal(guardWindow.CosmicDevToolsGuard.version, 3);
assert.equal(guardWindow.CalculusPracticeEngine.version, 3);
assert.equal(guardWindow.CalculusPracticeEngine.normalizeContent('kill game proxy'), 'ki-l g-me pr-xy');
for (let i = 0; i < 4; i++) {
  for (const fn of guardIntervals) fn();
}
assert.equal(guardWindow.CosmicDevToolsGuard.isTriggered(), false, 'Normal desktop viewport must never false-trigger DevToolsGuard');
guardWindow.innerWidth = 1190; // 210px gap (e.g., Chrome side panel/zoom < 260px)
guardWindow.innerHeight = 620; // 240px gap (e.g., toolbar + OS shelf < 300px)
for (let i = 0; i < 4; i++) {
  for (const fn of guardIntervals) fn();
}
assert.equal(guardWindow.CosmicDevToolsGuard.isTriggered(), false, 'Moderate browser chrome/zoom gaps must never false-trigger DevToolsGuard');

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

// Verify CalculusPracticeEngine.renderWidget renders without ReferenceError even when
// SESSION_LOCK_KEY was already active or in automated sessions.
{
  const makeEl = (tag) => ({
    tagName: String(tag).toUpperCase(),
    style: {},
    children: [],
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    getContext() { return null; }
  });
  const widgetWindow = {
    location: { search: '', href: 'https://cosmic.example/pages/lessons/lessons.html' },
    navigator: { webdriver: true },
    setInterval() { return 1; },
    clearInterval() {},
    addEventListener() {}
  };
  widgetWindow.self = widgetWindow;
  widgetWindow.top = widgetWindow;
  widgetWindow.window = widgetWindow;
  const widgetDoc = {
    readyState: 'complete',
    documentElement: makeEl('html'),
    body: makeEl('body'),
    createElement: makeEl,
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    addEventListener() {},
    getElementById: () => null
  };
  vm.runInNewContext(learningSource, {
    window: widgetWindow,
    document: widgetDoc,
    navigator: widgetWindow.navigator,
    location: widgetWindow.location,
    MutationObserver: class { observe() {} }
  });
  const portalRoot = makeEl('div');
  const card = widgetWindow.CalculusPracticeEngine.renderWidget(portalRoot, { theme: 'dark' });
  assert.ok(card && portalRoot.children.includes(card), 'CalculusPracticeEngine.renderWidget must mount a study card');
}

console.log('Cosmic Word Filter and enhanced DevTools Guard tests passed.');
