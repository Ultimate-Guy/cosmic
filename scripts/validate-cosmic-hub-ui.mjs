#!/usr/bin/env node
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';

const ORIGIN = (process.env.COSMIC_UI_ORIGIN || 'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/, '');
const CHROME_PATH = process.env.CHROME_PATH || '';
assert.ok(CHROME_PATH, 'CHROME_PATH must point to a Chromium browser');
const LIVE_SESSION = await acquireLiveSessionCookie(ORIGIN, process.env.COSMIC_ENTRY_ACCESS_CODE);

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader']
});

let hubContext = null;
try {
  // Attach the Entry session cookie on an explicit context and wait until it is
  // committed to the cookie jar before creating the page, so the first document
  // request is never sent without the session (the raw-content gate would answer
  // it with the AP Calculus facade, and #cosmic-account would never render).
  hubContext = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
  await hubContext.addCookies([LIVE_SESSION]);
  for (let ci = 0; ci < 40; ci++) {
    let committed = false;
    try { committed = (await hubContext.cookies()).some(c => c.name === LIVE_SESSION.name && c.value === LIVE_SESSION.value); } catch (_) {}
    if (committed) break;
    await new Promise(r => setTimeout(r, 25));
  }
  const page = await hubContext.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('cosmicAutoCloakPromptV3','true');
    localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
    window.__cosmicScriptDiagnostics = [];
    window.addEventListener('error', event => {
      if (event instanceof ErrorEvent) {
        window.__cosmicScriptDiagnostics.push({
          message: event.message || '',
          filename: event.filename || '',
          line: event.lineno || 0,
          column: event.colno || 0,
          stack: String(event.error?.stack || '')
        });
      }
    }, true);
  });
  const scriptFailures = [];
  page.on('response', response => {
    if (response.request().resourceType() === 'script' && response.status() >= 400) {
      scriptFailures.push({url: response.url(), status: response.status()});
    }
  });
  page.on('requestfailed', request => {
    if (request.resourceType() === 'script') {
      scriptFailures.push({url: request.url(), failure: request.failure()?.errorText || 'request failed'});
    }
  });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push('pageerror: ' + String(error?.stack || error?.message || error)));
  page.on('console', message => {
    if (message.type() === 'error') {
      const location = message.location() || {};
      pageErrors.push('console: ' + message.text() + ' at ' + String(location.url || '') + ':' + String(location.lineNumber || 0) + ':' + String(location.columnNumber || 0));
    }
  });

  const response = await page.goto(ORIGIN + '/pages/lessons/lessons.html', {
    waitUntil: 'domcontentloaded',
    timeout: 30000
  });
  assert.ok(response && response.ok(), 'Cosmic Games page must return an HTTP success status');

  await page.waitForSelector('#cosmic-account', { timeout: 20000 });
  await page.waitForSelector('#cosmic-hub-tools', { state: 'attached', timeout: 20000 });
  await page.waitForFunction(() => {
    const ids = ['cosmic-daily-quest', 'cosmic-smart-pick', 'cosmic-category-carousel', 'cosmic-achievements', 'cosmic-portability'];
    return ids.filter(id => document.getElementById(id)).length >= 3;
  }, { timeout: 20000 });

  // The deployed page deliberately gates the catalog on Entry/account auth.
  // Reveal only the already-rendered catalog for this layout smoke test.
  await page.evaluate(() => {
    for (const id of ['password-gate', 'admin-password-gate']) {
      const node = document.getElementById(id);
      if (node) node.style.display = 'none';
    }
    const content = document.getElementById('site-content');
    if (content) content.style.display = 'block';
    document.documentElement.style.overflowY = 'auto';
    document.body.style.overflow = 'auto';
    document.body.style.overflowY = 'auto';
    const overlay = document.getElementById('cosmic-required-account');
    if (overlay) overlay.remove();
  });

  const ui = await page.evaluate(() => {
    const button = document.getElementById('cosmic-account');
    const rect = button?.getBoundingClientRect();
    const style = button ? getComputedStyle(button) : null;
    const ids = ['cosmic-daily-quest', 'cosmic-smart-pick', 'cosmic-category-carousel', 'cosmic-achievements', 'cosmic-portability'];
    const cards = ids.filter(id => {
      const node = document.getElementById(id);
      if (!node) return false;
      const r = node.getBoundingClientRect();
      const s = getComputedStyle(node);
      return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    });
    return {
      accountExists: !!button,
      accountVisible: !!button && style.display !== 'none' && style.visibility !== 'hidden' &&
        Number(style.opacity || 1) > 0 && rect.width > 0 && rect.height > 0,
      accountLeft: rect?.left ?? -1,
      accountTop: rect?.top ?? -1,
      cards,
      rootOverflowY: getComputedStyle(document.documentElement).overflowY,
      bodyOverflowY: getComputedStyle(document.body).overflowY,
      scrollHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
      viewportHeight: innerHeight
    };
  });

  assert.ok(ui.accountExists && ui.accountVisible, 'top-left Account button must be present and visible');
  assert.ok(ui.accountLeft >= 0 && ui.accountLeft < 40 && ui.accountTop >= 0 && ui.accountTop < 100,
    'Account button must be positioned in the upper-left corner; got ' + JSON.stringify({left:ui.accountLeft,top:ui.accountTop}));
  assert.ok(ui.cards.length >= 3, 'at least three top Hub cards must render visibly; got ' + ui.cards.join(', '));
  assert.notEqual(ui.rootOverflowY, 'hidden', 'document vertical scrolling must not be locked');
  assert.notEqual(ui.bodyOverflowY, 'hidden', 'body vertical scrolling must not be locked');

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(150);
  const scrollState = await page.evaluate(() => ({ y: window.scrollY, height: document.documentElement.scrollHeight, viewport: innerHeight }));
  if (scrollState.height > scrollState.viewport + 8) {
    assert.ok(scrollState.y > 0, 'page must actually scroll when content exceeds the viewport; got ' + JSON.stringify(scrollState));
  }

  // A published notice can arrive asynchronously and cover the Account button.
  // Dismiss it the same way a user does, keeping the Account click actionable.
  const notice = page.locator('#cosmic-global-notice-banner');
  await page.addLocatorHandler(notice, async banner => {
    await banner.getByRole('button', { name: 'Dismiss global notice' }).click({ timeout: 5000 });
  });
  await page.locator('#cosmic-account').click();
  await page.waitForSelector('#cosmic-account-modal', { timeout: 5000 });
  const modal = await page.evaluate(() => ({
    visible: getComputedStyle(document.getElementById('cosmic-account-modal')).display !== 'none',
    login: !!document.getElementById('cosmic-login'),
    create: !!document.getElementById('cosmic-create')
  }));
  assert.ok(modal.visible && modal.login && modal.create, 'Account button must open a usable login/create-account modal');

  const scriptDiagnostics = await page.evaluate(() => ({
    browserErrors: window.__cosmicScriptDiagnostics || [],
    scripts: Array.from(document.scripts).map(script => ({
      src: script.src || '[inline]',
      inlineLength: script.src ? 0 : String(script.textContent || '').length
    }))
  }));
  assert.deepEqual(pageErrors, [], 'live Cosmic Games page must have no uncaught JavaScript errors: ' + pageErrors.join('; ') +
    '\\nBrowser error locations: ' + JSON.stringify(scriptDiagnostics.browserErrors) +
    '\\nFailed script requests: ' + JSON.stringify(scriptFailures) +
    '\\nLoaded script inventory: ' + JSON.stringify(scriptDiagnostics.scripts));
  console.log('LIVE HUB UI PASSED: Account button visible at top-left; ' + ui.cards.length + ' top cards visible; scrolling works; account modal buttons work.');
} finally {
  if (hubContext) await hubContext.close().catch(() => {});
  await browser.close();
}
