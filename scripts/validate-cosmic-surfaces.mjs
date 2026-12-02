#!/usr/bin/env node
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const ORIGIN = (process.env.COSMIC_UI_ORIGIN || 'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/, '');
const CHROME_PATH = process.env.CHROME_PATH || '';
assert.ok(CHROME_PATH, 'CHROME_PATH must point to Chromium');

const SURFACES = [
  { path: '/', name: 'Command Center' },
  { path: '/cosmic-studio.html', name: 'Cosmic Studio' },
  { path: '/cosmic-platform.html', name: 'Cosmic Platform' },
  { path: '/cosmic-features.html', name: 'Feature Center' },
  { path: '/apps/apps.html', name: 'Apps Hub' },
  { path: '/apps/cosmic-pr-xy/index.html', name: 'Cosmic Pr-xy' },
  { path: '/youtube/youtube.html', name: 'Cosmic YouTube' },
  { path: '/settings/settings.html', name: 'Settings' },
  { path: '/chat.html', name: 'Cosmic Chat' },
  { path: '/cosmic-doctor.html', name: 'Cosmic Doctor' },
  { path: '/cosmic-repair.html', name: 'Cosmic Repair' }
];

async function installTestAccount(page, username = 'TheDevilAngel') {
  await page.addInitScript(({ user }) => {
    try {
      localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({ username: user, account_token: 'cosmic-ui-smoke-token' }));
      localStorage.setItem('cosmicCurrentUserV1', user);
      localStorage.setItem('cosmicAutoCloakPromptV3', 'true');
      localStorage.setItem('cosmicAutoCloakV3', JSON.stringify({ enabled: false, type: 'blank' }));
      sessionStorage.setItem('cosmicGamesUnlocked', '1');
      sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
    } catch (_) {}
  }, { user: username });
  await page.route('**/api/cosmic-profile*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, profile: { username } })
  }));
  await page.route('**/api/private-identity*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, preferred_name: 'Smoke Test' })
  }));
  await page.route('**/api/site-ban-check*', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, banned: false })
  }));
}

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME_PATH,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader']
});

const failures = [];
const summary = [];

async function runPool(items, concurrency, worker) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(workers);
}

try {
  await runPool(SURFACES, 4, async (surface) => {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await installTestAccount(page, 'TheDevilAngel');

    const pageErrors = [];
    const assetErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e?.stack || e?.message || e)));
    page.on('response', res => {
      try {
        const u = new URL(res.url());
        const type = res.request().resourceType();
        if (u.origin === ORIGIN && ['script', 'stylesheet', 'document'].includes(type) && res.status() >= 400) {
          assetErrors.push(`${type} HTTP ${res.status()} ${u.pathname}`);
        }
      } catch (_) {}
    });

    const url = ORIGIN + surface.path;
    const response = await page.goto(url, { waitUntil: 'load', timeout: 25000 });
    if (!response || response.status() >= 400) {
      failures.push(`${surface.name} (${surface.path}) returned HTTP ${response?.status() || 'none'}`);
      await context.close();
      return;
    }

    // Wait for deferred guards, word filter, and authenticated surface content to render
    await page.waitForFunction(
      () => window.__COSMIC_DEVTOOLS_GUARD__ === true &&
        window.__COSMIC_WORD_FILTER__ === true &&
        (document.body?.innerText || '').trim().length >= 20,
      { timeout: 15000 }
    ).catch(() => {});

    const diag = await page.evaluate(() => ({
      finalPath: location.pathname,
      title: document.title,
      textLength: (document.body?.innerText || '').trim().length,
      guardActive: window.__COSMIC_DEVTOOLS_GUARD__ === true,
      guardVersion: window.CosmicDevToolsGuard?.version || 0,
      entryCloakActive: window.__COSMIC_ENTRY_CLOAK__ === true,
      filterActive: window.__COSMIC_WORD_FILTER__ === true,
      filterCheck: window.CosmicWordFilter?.filterText?.('kill game proxy') || ''
    }));

    if (diag.textLength < 20) {
      failures.push(`${surface.name} (${surface.path}) rendered blank content on ${diag.finalPath} (textLength=${diag.textLength})`);
    }
    if (!diag.guardActive || diag.guardVersion < 2) {
      failures.push(`${surface.name} (${surface.path}) is missing active v2 DevTools guard on ${diag.finalPath}`);
    }
    if (!diag.entryCloakActive) {
      failures.push(`${surface.name} (${surface.path}) is missing universal Auto Cloak runtime on ${diag.finalPath}`);
    }
    if (!diag.filterActive || diag.filterCheck !== 'ki-l g-me pr-xy') {
      failures.push(`${surface.name} (${surface.path}) failed CosmicWordFilter check on ${diag.finalPath}: "${diag.filterCheck}"`);
    }

    if (surface.path === '/apps/cosmic-pr-xy/index.html') {
      await page.waitForFunction(() => !!window.COSMIC_PRXY, { timeout: 12000 }).catch(() => {});
      const prxy = await page.evaluate(() => ({
        subtitle: document.querySelector('.cn-subtitle')?.textContent || '',
        stateText: document.getElementById('cn-proxy-state')?.textContent || '',
        option: window.COSMIC_PRXY?.state?.proxyOption || '',
        optionsCount: document.querySelectorAll('[data-proxy-option]').length
      }));
      if (/initializing/i.test(prxy.subtitle) || /initializing/i.test(prxy.stateText)) {
        failures.push(`Cosmic Pr-xy is stuck on Initializing: ${JSON.stringify(prxy)}`);
      }
      if (prxy.optionsCount !== 6) {
        failures.push(`Cosmic Pr-xy expected 6 proxy options in Settings, found ${prxy.optionsCount}`);
      }
    }

    if (surface.path === '/cosmic-studio.html') {
      const studioUi = await page.evaluate(() => ({
        hasExport: !!document.getElementById('export-account'),
        hasImport: !!document.getElementById('import-account'),
        hasImportFile: !!document.getElementById('import-account-file'),
        hasPackGame: !!document.getElementById('pack-game')
      }));
      if (!studioUi.hasExport || !studioUi.hasImport || !studioUi.hasImportFile || !studioUi.hasPackGame) {
        failures.push(`Cosmic Studio missing expected controls: ${JSON.stringify(studioUi)}`);
      }
    }

    if (surface.path === '/cosmic-platform.html') {
      const platUi = await page.evaluate(() => ({
        cardCount: document.querySelectorAll('#feature-grid .card').length,
        hasImportBtn: !!document.getElementById('platform-import-data'),
        hasImportFile: !!document.getElementById('platform-import-file')
      }));
      if (platUi.cardCount < 20 || !platUi.hasImportBtn || !platUi.hasImportFile) {
        failures.push(`Cosmic Platform missing expected controls: ${JSON.stringify(platUi)}`);
      }
    }

    if (pageErrors.length) {
      failures.push(`${surface.name} (${surface.path}) pageerrors: ${pageErrors.join(' | ')}`);
    }
    if (assetErrors.length) {
      failures.push(`${surface.name} (${surface.path}) broken first-party assets: ${assetErrors.join(' | ')}`);
    }

    summary.push({ name: surface.name, path: surface.path, ...diag });
    await context.close();
  });

  // Verify live universal Auto Cloak + post-panic recovery across multiple Cosmic URLs
  await runPool(['/', '/pages/lessons/lessons.html', '/cosmic-studio.html'], 3, async (cloakTarget) => {
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({ username: 'TheDevilAngel', account_token: 'cosmic-ui-smoke-token' }));
        localStorage.setItem('cosmicCurrentUserV1', 'TheDevilAngel');
        localStorage.setItem('cosmicAutoCloakPromptV3', 'true');
        localStorage.setItem('cosmicAutoCloakV3', JSON.stringify({ enabled: true, type: 'blank' }));
        sessionStorage.setItem('cosmicGamesUnlocked', '1');
        sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
        // Simulate stale session flags left after pressing the Panic Key
        sessionStorage.setItem('cosmicCloakSessionV1', '1');
        sessionStorage.setItem('cosmicAutoCloakSkipSessionV1', '1');
      } catch (_) {}
    });
    await page.route('https://www.google.com/**', route => route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><title>Google</title>'
    }));
    const popupPromise = page.waitForEvent('popup', { timeout: 10000 }).catch(() => null);
    await page.goto(ORIGIN + cloakTarget, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
    const popup = await popupPromise;
    if (!popup) {
      failures.push(`Auto Cloak did not open popup for ${cloakTarget} when enabled with stale panic session flags`);
    } else {
      await popup.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
      const frameSrc = await popup.evaluate(() => document.getElementById('cosmic-entry-frame')?.src || '').catch(() => '');
      const expectedPath = cloakTarget.replace(/\.html$/i, '');
      if (!frameSrc.includes('cosmicCloakShell=1') || (!frameSrc.includes(expectedPath) && !frameSrc.includes(cloakTarget))) {
        failures.push(`Auto Cloak popup on ${cloakTarget} pointed iframe to unexpected target: "${frameSrc}"`);
      }
      await popup.close().catch(() => {});
    }
    await context.close();
  });

  console.log('COSMIC_SURFACES_SUMMARY=' + JSON.stringify(summary));
  if (failures.length && process.env.GITHUB_ACTIONS === 'true') {
    for (const msg of failures) {
      console.log('::error title=Cosmic Surface Failure::' + msg.slice(0, 300));
    }
  }
  assert.deepEqual(failures, [], 'Surface validation failures:\n' + failures.join('\n'));
  console.log(`All ${SURFACES.length} Cosmic surfaces passed runtime, guard, word-filter, and UI contract checks.`);
} finally {
  await browser.close();
}
