#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';

const ORIGIN = (process.env.COSMIC_UI_ORIGIN || 'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/, '');
// Live surfaces are Entry-session gated: acquire the signed cookie before browsing.
const LIVE_SESSION = await acquireLiveSessionCookie(ORIGIN, process.env.COSMIC_ENTRY_ACCESS_CODE);
const studioCandidate=process.env.COSMIC_STUDIO_CANDIDATE==='1'
  ?(await readFile('cosmic-studio.html','utf8')).match(/<script data-cosmic-studio-entry>[\s\S]*?<\/script>/)?.[0]
  :null;
if(process.env.COSMIC_STUDIO_CANDIDATE==='1')assert.ok(studioCandidate,'Candidate Studio Entry script is missing');
const CHROME_PATH = process.env.CHROME_PATH || '';
assert.ok(CHROME_PATH, 'CHROME_PATH must point to Chromium');

// Current release contract, not a provider count inherited from a different branch.
const SURFACES = [
  { path: '/', name: 'Command Center' },
  { path: '/cosmic-studio.html', name: 'Cosmic Studio' },
  { path: '/cosmic-platform.html', name: 'Cosmic Platform' },
  { path: '/cosmic-features.html', name: 'Feature Center' },
  { path: '/apps/apps.html', name: 'Apps Hub' },
  { path: '/apps/cosmic-mail/index.html', name: 'Cosmic Mail' },
  { path: '/apps/cosmic-pr-xy/index.html', name: 'Cosmic Pr-xy', launcher: true },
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
      localStorage.setItem('cosmicOwnerAutoCloakV1', JSON.stringify({ enabled: false, type: 'blank' }));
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
    await context.addCookies([LIVE_SESSION]);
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

    if (surface.launcher) {
      // This isolated launcher intentionally has no site-wide scripts. Its
      // nested application handles the account and Entry checks.
      const config = await context.request.get(ORIGIN + '/api/cosmic-pr-xy/return-config');
      const {workerUrl} = config.ok() ? await config.json() : {};
      const frame = page.locator('#appframe');
      if (!workerUrl || await frame.count() !== 1 || await frame.getAttribute('src') !== workerUrl ||
          !await frame.isVisible() || await page.locator('[data-proxy-option]').count()) {
        failures.push('Cosmic Pr-xy bookmark did not render the configured launcher.');
      } else {
        summary.push({name:surface.name,path:surface.path,launcher:'configured iframe visible'});
      }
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

  // Verify automatic launches into both cloaks from verified sessions and
  // from fresh Entry, without prompting for a launch mode.
  const cloakCases = [
    { path: '/', mode: 'blank', entryFirst: true },
    { path: '/', mode: 'blob', entryFirst: true },
    { path: '/', mode: 'blank', entryFirst: false },
    { path: '/', mode: 'blob', entryFirst: false },
    { path: '/pages/lessons/lessons.html', mode: 'blank', entryFirst: true },
    { path: '/cosmic-studio.html', mode: 'blob', entryFirst: true }
  ];

  await runPool(cloakCases, 3, async (tc) => {
    const label = `${tc.path} [${tc.mode}, entryFirst=${tc.entryFirst}]`;
    const context = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
    await context.addCookies([LIVE_SESSION]);
    if(tc.mode==='blank')await context.route('https://www.google.com/',route=>route.fulfill({body:'Google'}));
    if(studioCandidate&&tc.path==='/cosmic-studio.html'){
      await context.route(url=>url.origin===ORIGIN&&/^\/cosmic-studio(?:\.html)?$/.test(url.pathname),async route=>{
        const response=await route.fetch({maxRedirects:0});
        if(response.status()!==200)return route.fulfill({response});
        const html=(await response.text()).replace(/<head\b[^>]*>/i,head=>head+studioCandidate);
        await route.fulfill({response,body:html});
      });
    }
    await context.route('**/api/cosmic-profile*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, profile: { username: 'TheDevilAngel' } })
    }));
    await context.route('**/api/private-identity*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, preferred_name: 'Smoke Test' })
    }));
    await context.route('**/api/site-ban-check*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, banned: false })
    }));

    await context.addInitScript(({ mode, entryFirst }) => {
      try {
        localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({ username: 'TheDevilAngel', account_token: 'cosmic-ui-smoke-token' }));
        localStorage.setItem('cosmicCurrentUserV1', 'TheDevilAngel');
        localStorage.setItem('cosmicAutoCloakPromptV3', 'true');
        localStorage.setItem('cosmicAutoCloakV3', JSON.stringify({ enabled: true, type: mode }));
        if (!entryFirst) {
          sessionStorage.setItem('cosmicGamesUnlocked', '1');
          sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
        }
      } catch (_) {}
    }, { mode: tc.mode, entryFirst: tc.entryFirst });

    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      // Stale session markers must not make this top-level tab a cloak shell.
      sessionStorage.setItem('cosmicCloakSessionV1', '1');
      sessionStorage.setItem('cosmicAutoCloakSkipSessionV1', '1');
    });

    const homeEntryHops = [];
    if (tc.path === '/') context.on('request', req => {
      if (!req.isNavigationRequest()) return;
      const url = new URL(req.url());
      if (url.origin === ORIGIN && /^\/pages\/lessons\/lessons(?:\.html)?$/.test(url.pathname)) homeEntryHops.push(url.pathname);
    });
    const popupPromise = page.waitForEvent('popup', { timeout: 20000 }).catch(() => null);
    // Exercise the canonical Studio document directly: Playwright only routes
    // the first request of a redirected navigation for the candidate override.
    const probePath=tc.path==='/cosmic-studio.html'?'/cosmic-studio':tc.path;
    await page.goto(ORIGIN + probePath, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(() => {});
    const popup = await popupPromise;
    if (!popup) {
      failures.push(`Auto Cloak did not open popup for ${label}`);
      await context.close();
      return;
    }

    const popupErrors = [];
    const popupFailedRequests = [];
    const popupBadResponses = [];
    popup.on('pageerror', e => popupErrors.push(String(e?.stack || e?.message || e)));
    popup.on('requestfailed', req => popupFailedRequests.push(`${req.url()} (${req.failure()?.errorText || 'failed'})`));
    popup.on('response', res => {
      if (res.status() >= 400 && !res.url().includes('favicon')) popupBadResponses.push(`${res.status()} ${res.url()}`);
    });

    try {
      const landing = tc.mode==='blank' ? 'https://www.google.com/' : ORIGIN + '/limit-lab/';
      await page.waitForURL(landing, { timeout: 10000, waitUntil: 'commit' });
      if(tc.mode==='blob')await page.getByRole('heading', { name: /Calculus, one idea at a time/i }).waitFor({ timeout: 10000 });
    } catch {
      failures.push(`Auto Cloak opener did not reach the expected page for ${label} (ended at ${page.url()})`);
    }

    await popup.waitForLoadState('domcontentloaded', { timeout: 12000 }).catch(() => {});
    await popup.waitForFunction(
      () => !!document.getElementById('cosmic-entry-frame') &&
        window.__COSMIC_PANIC__ === true &&
        window.__COSMIC_DEVTOOLS_GUARD__ === true,
      { timeout: 12000 }
    ).catch(() => {});

    const shellDiag = await popup.evaluate(() => {
      const frame = document.getElementById('cosmic-entry-frame');
      const rect = frame?.getBoundingClientRect?.();
      const bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : '';
      return {
        popupUrl: location.href,
        hasFrame: !!frame,
        frameSrc: frame?.src || '',
        cloakSession: sessionStorage.getItem('cosmicCloakSessionV1')==='1',
        frameWidth: rect?.width || 0,
        frameHeight: rect?.height || 0,
        bodyBg,
        panicActive: window.__COSMIC_PANIC__ === true,
        guardActive: window.__COSMIC_DEVTOOLS_GUARD__ === true,
        scripts: Array.from(document.scripts || []).map(s => (s.src ? `${s.src.split('/').pop()}:${s.getAttribute('data-shell-status') || ''}` : 'inline'))
      };
    }).catch(() => null);

    const opensCommandCenter = tc.path === '/' || tc.path === '/pages/lessons/lessons.html';
    const expectedPaths = opensCommandCenter ? ['/'] : [tc.path, tc.path.replace(/\.html$/i, '')];
    if (!shellDiag || !shellDiag.hasFrame || shellDiag.frameWidth < 300 || shellDiag.frameHeight < 200) {
      failures.push(`Auto Cloak shell rendered blank/missing frame for ${label}: ${JSON.stringify(shellDiag)}`);
    } else {
      const frameUrl=new URL(shellDiag.frameSrc,ORIGIN);
      const pathMatches=expectedPaths.includes(frameUrl.pathname);
      if (frameUrl.origin!==ORIGIN || !pathMatches || (frameUrl.searchParams.get('cosmicCloakShell')!=='1' && !shellDiag.cloakSession)) {
        failures.push(`Auto Cloak popup for ${label} pointed iframe to unexpected target: "${shellDiag.frameSrc}"`);
      }
      if (shellDiag.bodyBg === 'rgb(255, 255, 255)' || shellDiag.bodyBg === 'rgba(0, 0, 0, 0)') {
        failures.push(`Auto Cloak shell for ${label} stayed on a blank/white background (${shellDiag.bodyBg})`);
      }
      if (!shellDiag.panicActive || !shellDiag.guardActive) {
        failures.push(`Auto Cloak shell [${label}] failed panic=${shellDiag.panicActive} guard=${shellDiag.guardActive} scripts=${JSON.stringify(shellDiag.scripts)} failed=${JSON.stringify(popupFailedRequests)} bad=${JSON.stringify(popupBadResponses)}`);
      }
    }

    const frameHandle = await popup.locator('#cosmic-entry-frame').elementHandle({ timeout: 10000 }).catch(() => null);
    const entryFrame = frameHandle ? await frameHandle.contentFrame() : null;
    if (!entryFrame) {
      failures.push(`Auto Cloak inner #cosmic-entry-frame contentFrame missing for ${label}`);
    } else {
      const deadline = Date.now() + 15000;
      let innerDiag = null;
      while (Date.now() < deadline) {
        try {
          innerDiag = await entryFrame.evaluate(() => {
            if (!document.body || location.href === 'about:blank') return null;
            const gate = document.getElementById('password-gate');
            const acct = document.getElementById('cosmic-required-account');
            const ccRoot = document.getElementById('cc-root');
            const siteContent = document.getElementById('site-content');
            const passField = document.getElementById('pass-field');
            const bodyBg = getComputedStyle(document.body).backgroundColor || '';
            const gateVisible = !!gate && getComputedStyle(gate).display !== 'none' && getComputedStyle(gate).visibility !== 'hidden' && gate.getBoundingClientRect().height > 40;
            const acctVisible = !!acct && getComputedStyle(acct).display !== 'none' && getComputedStyle(acct).visibility !== 'hidden' && acct.getBoundingClientRect().height > 40;
            const ccVisible = !!ccRoot && getComputedStyle(ccRoot).visibility !== 'hidden' && (ccRoot.innerText || '').trim().length >= 20;
            const siteVisible = !!siteContent && getComputedStyle(siteContent).display !== 'none' && getComputedStyle(siteContent).visibility !== 'hidden' && (siteContent.innerText || '').trim().length >= 20;
            return {
              url: location.href,
              pathname: location.pathname,
              readyState: document.readyState,
              textLength: (document.body?.innerText || '').trim().length,
              bodyBg,
              gateVisible,
              passVisible: !!passField && passField.getBoundingClientRect().width > 0 && passField.getBoundingClientRect().height > 0,
              acctVisible,
              ccVisible,
              siteVisible
            };
          });
          const isStudioOrGeneric = !tc.path.endsWith('/') && !tc.path.endsWith('/lessons.html');
          const readyUi = !!innerDiag && (
            (innerDiag.gateVisible && innerDiag.passVisible) ||
            innerDiag.acctVisible ||
            innerDiag.ccVisible ||
            innerDiag.siteVisible ||
            (isStudioOrGeneric && !innerDiag.pathname.endsWith('/lessons') && !innerDiag.pathname.endsWith('/lessons.html') && innerDiag.textLength >= 20)
          );
          if (readyUi) break;
        } catch (_) {}
        await popup.waitForTimeout(200);
      }

      const hasVisibleUi = !!innerDiag && (
        (innerDiag.gateVisible && innerDiag.passVisible) ||
        innerDiag.acctVisible ||
        innerDiag.ccVisible ||
        innerDiag.siteVisible ||
        (!tc.path.endsWith('/') && !tc.path.endsWith('/lessons.html') && innerDiag.textLength >= 20)
      );
      if (!hasVisibleUi || innerDiag.textLength < 10) {
        failures.push(`Auto Cloak inner frame rendered blank/white or stalled for ${label}: ${JSON.stringify(innerDiag)}`);
      } else if (innerDiag.bodyBg === 'rgb(255, 255, 255)' && !innerDiag.gateVisible && !innerDiag.acctVisible) {
        failures.push(`Auto Cloak inner frame stayed on white background for ${label}: ${JSON.stringify(innerDiag)}`);
      }
    }

    if (opensCommandCenter && entryFrame) {
      try {
        await entryFrame.waitForURL(url=>url.origin===ORIGIN && url.pathname==='/',{timeout:15000});
        await entryFrame.locator('#cc-root .cc-feature').waitFor({state:'visible',timeout:10000});
      } catch (_) {
        failures.push(`Auto Cloak did not render Command Center for ${label}`);
      }
      if (homeEntryHops.length) failures.push(`Signed Home requested Games before opening the cloak for ${label}`);
      if (tc.path==='/' && !tc.entryFirst) {
        if (!studioCandidate) {
          try {
            const feed=entryFrame.getByRole('region',{name:'Cosmic updates history'});
            for (const title of ['Auto Save Cloud Storage','Auto Cloak Is Easier to Get Into','NoKrillion Is Here']) {
              await feed.getByText(title,{exact:true}).waitFor({state:'visible',timeout:5000});
            }
            console.log(`::notice title=Updates in the live cloak::${tc.mode}: the latest cards appeared in the Command Center sidebar.`);
          } catch (_) {
            failures.push(`Latest Updates cards did not appear in Command Center for ${label}`);
          }
        }
        let step='verified Command Center';
        try {
          const shellUrl=popup.url();
          await entryFrame.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true,{},{timeout:12000});
          step='click Dashboard link';
          await entryFrame.getByRole('link',{name:'Cosmic Dashboard',exact:true}).click({timeout:14000});
          step='Games document navigation';
          await entryFrame.waitForURL(url=>url.origin===ORIGIN&&/^\/pages\/lessons\/lessons(?:\.html)?$/.test(url.pathname),{timeout:15000});
          step='Games visible';
          await entryFrame.locator('#site-content').waitFor({state:'visible',timeout:12000});
          step='same cloak';
          if (popup.url()!==shellUrl) throw new Error('Cloak lost');
          console.log(`::notice title=Dashboard in the live cloak::${tc.mode}: Command Center opened the Games catalog in the same tab.`);
          if(!studioCandidate){
            step='open Updates from Games';
            await entryFrame.getByRole('link',{name:'Updates',exact:true}).click({timeout:10000});
            await entryFrame.getByRole('heading',{name:'Auto Save Cloud Storage',exact:true}).waitFor({state:'visible',timeout:10000});
            assert.equal(await entryFrame.locator('.updates-feed article#limit-lab').count(),0);
            assert.equal(popup.url(),shellUrl,'updates should stay in the current Cosmic tab');
          }
        } catch (_) {
          const diag=await entryFrame.evaluate(()=>({
            path:location.pathname, auth:window.__COSMIC_ACCOUNT_AUTHENTICATED__===true,
            entry:window.__COSMIC_ENTRY_SESSION__===true, games:!!document.getElementById('site-content')
          })).catch(()=>null);
          failures.push(`Explicit Cosmic Dashboard failed at ${step} for ${label}: ${JSON.stringify(diag)}; Games requests=${homeEntryHops.length}`);
        }
      }
    }

    if (tc.path==='/cosmic-studio.html' && entryFrame) {
      try {
        await entryFrame.waitForURL(url=>url.origin===ORIGIN && /^\/cosmic-studio(?:\.html)?$/.test(url.pathname),{timeout:15000});
        await entryFrame.locator('#pack-search').waitFor({state:'visible',timeout:10000});
      } catch (_) {
        failures.push(`Auto Cloak did not restore the Studio destination for ${label}`);
      }
    }

    if (popupErrors.length) {
      failures.push(`Auto Cloak popup pageerrors for ${label}: ${popupErrors.join(' | ')}`);
    }

    await popup.close().catch(() => {});
    await context.close();
  });

  // Verify transient Cosmic Cloud outages (503 on /api/cosmic-profile) never leave
  // Command Center (/) or Lessons (/pages/lessons/lessons.html) stuck on a black/white screen.
  for (const fallbackPath of ['/', '/pages/lessons/lessons.html']) {
    const ctx = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
    await ctx.addCookies([LIVE_SESSION]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      try {
        localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({ username: 'TheDevilAngel', account_token: 'cosmic-ui-smoke-token' }));
        localStorage.setItem('cosmicCurrentUserV1', 'TheDevilAngel');
        localStorage.setItem('cosmicAutoCloakPromptV3', 'true');
        localStorage.setItem('cosmicOwnerAutoCloakV1', JSON.stringify({ enabled: false, type: 'blank' }));
        sessionStorage.setItem('cosmicGamesUnlocked', '1');
        sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
      } catch (_) {}
    });
    await ctx.route('**/api/cosmic-profile*', route => route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'cosmic-cloud-unavailable' })
    }));
    await ctx.route('**/api/site-ban-check*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, banned: false })
    }));
    const opened=page.waitForEvent('popup');
    await page.goto(ORIGIN + fallbackPath, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch(()=>{});
    const popup=await opened;
    const frame=await (await popup.locator('#cosmic-entry-frame').elementHandle()).contentFrame();
    await frame.waitForFunction(
      () => window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ === true &&
        (() => {
          const cc = document.getElementById('cc-root');
          const site = document.getElementById('site-content');
          const ccOk = !!cc && getComputedStyle(cc).visibility !== 'hidden' && (cc.innerText || '').trim().length >= 20;
          const siteOk = !!site && getComputedStyle(site).display !== 'none' && (site.innerText || '').trim().length >= 20;
          return ccOk || siteOk;
        })(),
      { timeout: 12000 }
    ).catch(() => {});
    const diag503 = await frame.evaluate(() => {
      const cc = document.getElementById('cc-root');
      const site = document.getElementById('site-content');
      return {
        pending: window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__ === true,
        ccVis: cc ? getComputedStyle(cc).visibility : '',
        ccLen: (cc?.innerText || '').trim().length,
        siteDisp: site ? getComputedStyle(site).display : '',
        siteLen: (site?.innerText || '').trim().length
      };
    });
    const ok503 = diag503.pending && ((diag503.ccVis !== 'hidden' && diag503.ccLen >= 20) || (diag503.siteDisp !== 'none' && diag503.siteLen >= 20));
    if (!ok503) {
      failures.push(`Transient 503 outage left ${fallbackPath} stuck black/blank: ${JSON.stringify(diag503)}`);
    }
    await ctx.close();
  }

  // Verify real-browser (navigator.webdriver === false) sessions never false-trigger
  // DevToolsGuard into a white study-sheet screen and that Lessons mounts the full Calculus Studio.
  for (const realPath of ['/', '/pages/lessons/lessons.html', '/apps/cosmic-mail/index.html']) {
    const ctx = await browser.newContext({ viewport: { width: 1365, height: 768 }, serviceWorkers: 'block' });
    await ctx.addCookies([LIVE_SESSION]);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      try {
        Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false });
      } catch (_) {}
      try {
        localStorage.setItem('cosmicCloudAccountV1', JSON.stringify({ username: 'TheDevilAngel', account_token: 'cosmic-ui-smoke-token' }));
        localStorage.setItem('cosmicCurrentUserV1', 'TheDevilAngel');
        localStorage.setItem('cosmicAutoCloakPromptV3', 'true');
        localStorage.setItem('cosmicOwnerAutoCloakV1', JSON.stringify({ enabled: false, type: 'blank' }));
        sessionStorage.setItem('cosmicGamesUnlocked', '1');
        sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
      } catch (_) {}
    });
    await page.route('**/api/cosmic-profile*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, profile: { username: 'TheDevilAngel', status: 'active' } })
    }));
    await page.route('**/api/site-ban-check*', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, banned: false })
    }));
    await page.route('**/api/mail/**', route => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, messages: [], directory: [] })
    }));
    await page.goto(ORIGIN + realPath, { waitUntil: 'load', timeout: 25000 });
    await page.waitForTimeout(2400);
    const realDiag = await page.evaluate(() => {
      const sheet = document.getElementById('calculus-study-sheet');
      const guardTriggered = Boolean(window.CosmicDevToolsGuard?.isTriggered?.());
      const portal = document.getElementById('calculus-portal-root');
      const portalText = portal ? (portal.innerText || '') : '';
      const stepBtn = portal ? Array.from(portal.querySelectorAll('button')).find(b => b.textContent === 'Step-by-Step') : null;
      if (stepBtn) stepBtn.click();
      return {
        guardTriggered,
        hasSheet: Boolean(sheet),
        bodyChildrenVisible: Array.from(document.body?.children || []).some(el => el.id !== 'calculus-study-sheet' && getComputedStyle(el).visibility !== 'hidden'),
        portalMounted: portal ? portal.children.length > 0 : false,
        hasCanvas: portal ? Boolean(portal.querySelector('canvas')) : false,
        hasChecker: portalText.includes('Interactive Polynomial Derivative'),
        hasStepsAfterClick: portal ? (portal.innerText || '').includes('Step 1:') : false
      };
    });
    if (realDiag.guardTriggered || realDiag.hasSheet || !realDiag.bodyChildrenVisible) {
      failures.push(`Real-browser (webdriver=false) DevToolsGuard false-triggered on ${realPath}: ${JSON.stringify(realDiag)}`);
    }
    if (realPath === '/pages/lessons/lessons.html' && (!realDiag.portalMounted || !realDiag.hasCanvas || !realDiag.hasChecker || !realDiag.hasStepsAfterClick)) {
      failures.push(`Calculus Study Studio did not mount completely on ${realPath}: ${JSON.stringify(realDiag)}`);
    }
    await ctx.close();
  }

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
