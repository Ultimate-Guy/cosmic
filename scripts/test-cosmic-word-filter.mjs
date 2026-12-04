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

// Verify Auto Cloak iframe (`about:blank` / `cosmicCloakShell=1`) activates on
// docked viewport gaps and console probes without false-triggering on normal desktop gaps
// or stalling HeadlessChrome / page load.
{
  const runCloakFrameProbe = ({ widthGap = 0, heightGap = 0, imgEvaluated = false, readyState = 'complete', ticks = 2 }) => {
    const intervals = [];
    const makeEl = (tag) => ({
      tagName: String(tag).toUpperCase(),
      style: {},
      children: [],
      attrs: {},
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      append(...nodes) { this.children.push(...nodes); },
      appendChild(node) { this.children.push(node); return node; },
      remove() {},
      getContext() { return null; }
    });
    const fakeTop = {
      outerWidth: 1400,
      innerWidth: 1400 - widthGap,
      outerHeight: 900,
      innerHeight: 900 - heightGap,
      location: { protocol: 'about:' }
    };
    const iframeWindow = {
      self: null,
      top: fakeTop,
      outerWidth: 1400,
      innerWidth: 1400,
      outerHeight: 900,
      innerHeight: 900,
      location: { search: '?cosmicCloakShell=1', href: 'https://cosmic.example/pages/lessons/lessons.html?cosmicCloakShell=1' },
      navigator: { webdriver: false, userAgent: 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36' },
      matchMedia: () => ({ matches: false }),
      setInterval(fn) { intervals.push(fn); return intervals.length; },
      clearInterval() {},
      addEventListener() {}
    };
    iframeWindow.self = iframeWindow;
    iframeWindow.window = iframeWindow;
    const iframeDoc = {
      readyState,
      visibilityState: 'visible',
      documentElement: makeEl('html'),
      body: makeEl('body'),
      createElement: makeEl,
      createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
      addEventListener() {},
      getElementById: () => null
    };
    const fakeConsole = {
      debug: ((...args) => {
        if (imgEvaluated) {
          for (const a of args) {
            if (a && typeof a === 'object' && 'id' in a) void a.id;
          }
        }
      }).bind(null),
      clear() {},
      info() {}
    };
    class FakeImage {}
    let fakeTime = 10000;
    vm.runInNewContext(learningSource, {
      window: iframeWindow,
      document: iframeDoc,
      navigator: iframeWindow.navigator,
      location: iframeWindow.location,
      URLSearchParams,
      Image: FakeImage,
      Date: { now: () => (fakeTime += 3000) },
      console: fakeConsole,
      MutationObserver: class { observe() {} }
    });
    assert.ok(intervals.length > 0, 'Auto Cloak iframe must arm the inspection interval');
    for (let i = 0; i < ticks; i++) intervals[0]();
    return iframeWindow.CosmicDevToolsGuard.isTriggered();
  };

  assert.equal(runCloakFrameProbe({ widthGap: 210, heightGap: 240 }), false,
    'Normal desktop chrome gaps inside Auto Cloak must not false-trigger');
  assert.equal(runCloakFrameProbe({ widthGap: 380, heightGap: 0, readyState: 'loading' }), false,
    'Must not false-trigger while document is still loading');
  assert.equal(runCloakFrameProbe({ widthGap: 380, heightGap: 0, ticks: 2 }), true,
    'Docked inspector viewport gap on outer about:blank tab must trigger inside Auto Cloak iframe');
  assert.equal(runCloakFrameProbe({ imgEvaluated: true, ticks: 2 }), true,
    'DOM/Image console probe must trigger inside Auto Cloak iframe');
}

// Verify Worker protects raw HTTP / direct script, manifest, SW, catalog & HTML inspection without blocking browsers.
{
  const workerSrc = fs.readFileSync('worker.js', 'utf8');
  const start = workerSrc.indexOf('function studyDecoyHtmlResponse()');
  const end = workerSrc.indexOf('\nfunction assetResponse(', start);
  assert.ok(start >= 0 && end > start, 'worker.js defines serveBotOrDirectScriptDecoy');
  const decoyFn = new Function(workerSrc.slice(start, end) + '\nreturn serveBotOrDirectScriptDecoy;')();

  const mkReq = (path, headers = {}) => [
    { headers: new Headers(headers) },
    new URL('https://cosmicv2.v75ultimate.workers.dev' + path)
  ];

  // Raw curl / AI scraper (even spoofing Mozilla/5.0 + Accept-Language) gets AP Calculus AB decoy
  const htmlDecoy = decoyFn(...mkReq('/', { 'User-Agent': 'curl/8.5.0' }));
  assert.equal(htmlDecoy?.status, 200);
  assert.equal(htmlDecoy?.headers.get('x-robots-tag'), null, 'Decoy page must not expose a suspicious noindex header');
  assert.equal(decoyFn(...mkReq('/', { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'en-US,en;q=0.9' }))?.status, 200,
    'Spoofed UA without Sec-Fetch-* metadata must still receive AP Calculus AB decoy');
  assert.equal(decoyFn(...mkReq('/scripts/cosmic-entry-cloak.js', { 'User-Agent': 'python-requests/2.31.0' }))?.headers.get('content-type'),
    'application/javascript; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/scripts/calculus-learning.js', { 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/javascript; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/scripts/cosmic-entry-cloak.js', { 'Sec-Fetch-Dest': 'document', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'text/html; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/sw.js', { 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/javascript; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/manifest.json', { 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/manifest+json; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/pages/lessons/games.json', { 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/json; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/apps/apps.json', { 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/json; charset=UTF-8');

  // Partial / cross-site / direct Sec-Fetch-* probes & AI user agents must also receive decoys
  assert.equal(decoyFn(...mkReq('/', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'cross-site', 'User-Agent': 'Mozilla/5.0' }))?.status, 200);
  assert.equal(decoyFn(...mkReq('/', { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'User-Agent': 'GPTBot/1.0' }))?.status, 200);
  assert.equal(decoyFn(...mkReq('/sw.js', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Mode': 'cors', 'Sec-Fetch-Site': 'none', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/javascript; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/manifest.json', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'same-origin', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/manifest+json; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/pages/lessons/games.json', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'cross-site', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/json; charset=UTF-8');
  assert.equal(decoyFn(...mkReq('/apps/apps.json', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'none', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
    'application/json; charset=UTF-8');
  for (const scriptPath of ['/scripts/cosmic-entry-cloak.js', '/scripts/cosmic-panic.js', '/scripts/cosmic-dev-tools.js']) {
    assert.equal(decoyFn(...mkReq(scriptPath, { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'cross-site', 'User-Agent': 'Mozilla/5.0' }))?.headers.get('content-type'),
      'application/javascript; charset=UTF-8');
    assert.equal(decoyFn(...mkReq(scriptPath, { 'Sec-Fetch-Dest': 'script', 'Sec-Fetch-Site': 'same-origin', 'User-Agent': 'ClaudeBot/1.0' }))?.headers.get('content-type'),
      'application/javascript; charset=UTF-8');
  }

  // Real browser requests (page nav, <script src>, SW registration, manifest, JSON fetch) pass through untouched
  assert.equal(decoyFn(...mkReq('/', { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Accept-Language': 'en-US,en;q=0.9', 'User-Agent': 'Mozilla/5.0' })), null);
  assert.equal(decoyFn(...mkReq('/scripts/cosmic-entry-cloak.js', { 'Sec-Fetch-Dest': 'script', 'User-Agent': 'Mozilla/5.0' })), null);
  assert.equal(decoyFn(...mkReq('/sw.js', { 'Sec-Fetch-Dest': 'serviceworker', 'User-Agent': 'Mozilla/5.0' })), null);
  assert.equal(decoyFn(...mkReq('/manifest.json', { 'Sec-Fetch-Dest': 'manifest', 'User-Agent': 'Mozilla/5.0' })), null);
  assert.equal(decoyFn(...mkReq('/pages/lessons/games.json', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'same-origin', 'User-Agent': 'Mozilla/5.0' })), null);
  assert.equal(decoyFn(...mkReq('/scripts/cosmic-entry-cloak.js', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'same-origin', 'Referer': 'https://cosmicv2.v75ultimate.workers.dev/sw.js', 'User-Agent': 'Mozilla/5.0' })), null);

  assert.ok(workerSrc.includes('function injectCosmicCdnFailover(html, pageUrl)') &&
    workerSrc.includes('injectCosmicCdnFailover(await source.text(), url.href)'),
    'worker.js must inject CDN failover for games referencing cdn.jsdelivr.net');
}

// Verify both Auto Cloak outer shells install early capture-phase shortcut/contextmenu blockers.
{
  const entryCloakSrc = fs.readFileSync('scripts/cosmic-entry-cloak.js', 'utf8');
  const cmdCenterSrc = fs.readFileSync('scripts/cosmic-command-center.js', 'utf8');
  for (const [label, src] of [['cosmic-entry-cloak.js', entryCloakSrc], ['cosmic-command-center.js', cmdCenterSrc]]) {
    assert.ok(src.includes('k==="F12"') && src.includes('blockCtx') && src.includes('calculus-learning.js'),
      `${label} outer shell must install immediate capture-phase F12/contextmenu blockers alongside calculus-learning.js`);
  }
}

console.log('Cosmic Word Filter and enhanced DevTools Guard tests passed.');
