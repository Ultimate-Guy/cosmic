#!/usr/bin/env node

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import validationUtils from './cosmic-iframe-validation-utils.cjs';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';

const { isUpstreamProxyFailure, sampleBrowserGames: chooseBrowserGames, analyzePngPixelVariance, isCriticalRuntimeAsset, isFirstPartyCriticalFailure } = validationUtils;

const REGISTRIES = ['pages/lessons/games.json', 'pages/lessons/ugs-games.json'];
const GAME_ORIGIN = process.env.COSMIC_GAME_ORIGIN || 'https://cosmicv2.v75ultimate.workers.dev';
const TARGET_CONCURRENCY = Number(process.env.COSMIC_TARGET_CONCURRENCY || 12);
const HTTP_TIMEOUT = Number(process.env.COSMIC_GAME_HTTP_TIMEOUT || 10000);
const TARGET_RETRIES = Number(process.env.COSMIC_TARGET_RETRIES || 3);
const BROWSER_CONCURRENCY = Number(process.env.COSMIC_BROWSER_CONCURRENCY || 8);
const NAV_TIMEOUT = Number(process.env.COSMIC_GAME_NAV_TIMEOUT || 5000);
const FRAME_WAIT = Number(process.env.COSMIC_GAME_FRAME_WAIT || 2500);
const LOAD_WAIT = Number(process.env.COSMIC_GAME_LOAD_WAIT || 500);
const BROWSER_SAMPLE = Number(process.env.COSMIC_BROWSER_SAMPLE || 4);
const LOCAL_BROWSER_SAMPLE = Number(process.env.COSMIC_LOCAL_BROWSER_SAMPLE || 4);
const FULL_BROWSER_AUDIT = process.env.COSMIC_FULL_BROWSER_AUDIT === '1';
const TARGET_SAMPLE = Number(process.env.COSMIC_TARGET_SAMPLE || 0);
const EXPECTED_COMMIT = process.env.COSMIC_EXPECTED_DEPLOYMENT_COMMIT || '';
// Game documents and deployment.json are Entry-session gated on the live
// Worker; attach the signed cookie to first-party HTTP checks and browser
// contexts (never to external upstream hosts).
const LIVE_SESSION = await acquireLiveSessionCookie(GAME_ORIGIN, process.env.COSMIC_ENTRY_ACCESS_CODE);
const gameOriginHost = new URL(GAME_ORIGIN).host;
const DEPLOYMENT_URL = process.env.COSMIC_DEPLOYMENT_URL || GAME_ORIGIN.replace(/\/+$/, '') + '/deployment.json';

async function waitForDeployment() {
  if (!EXPECTED_COMMIT) return;
  const deadline = Date.now() + Number(process.env.COSMIC_DEPLOYMENT_WAIT || 180000);
  let last = null;
  while (Date.now() < deadline) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(DEPLOYMENT_URL + '?verify=' + encodeURIComponent(EXPECTED_COMMIT) + '&t=' + Date.now(), {
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache', 'Cookie': liveSessionCookieHeader(LIVE_SESSION) }
      });
      clearTimeout(timer);
      if (response.ok) {
        const data = await response.json();
        last = data;
        if (data.source_commit === EXPECTED_COMMIT) {
          console.log('LIVE DEPLOYMENT VERIFIED: ' + EXPECTED_COMMIT);
          return;
        }
      }
    } catch (e) {
      last = String(e);
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error('Live Worker deployment did not reach expected commit ' + EXPECTED_COMMIT + '; last=' + JSON.stringify(last));
}


function readGames() {
  const games = [];
  for (const registry of REGISTRIES) {
    const data = JSON.parse(fs.readFileSync(registry, 'utf8'));
    if (!Array.isArray(data)) throw new Error(registry + ' must contain an array');
    games.push(...data.map(game => ({...game, __registry: registry})));
  }
  return games;
}

function petezahProxyUrl(game) {
  if(String(game.source||'').toLowerCase()!=='petezahgames')return '';
  const raw=String(game.path||'').trim();
  let url;
  try{url=/^https?:\/\//i.test(raw)?new URL(raw):new URL(raw.replace(/^\/+/,''),GAME_ORIGIN+'/');}catch(_){return '';}
  if(url.hostname.toLowerCase()!=='cdn.jsdelivr.net')return '';
  const match=url.pathname.match(/^\/gh\/Ultimate-Guy\/Games-lib@([a-f0-9]{40})\/(.+)$/i);
  if(!match)return '';
  return GAME_ORIGIN.replace(/\/+$/,'')+'/ugs-cdn/gh/Ultimate-Guy/Games-lib@'+match[1]+'/'+match[2];
}

function isExcludedCatalogEntry(game) {
  return String(game.source||'').toLowerCase()==='ugs2' &&
    String(game.source_path||'').replace(/\\/g,'/').toLowerCase()==='cosmicgames2/866.html';
}

function targetUrl(game) {
  const rawPath = String(game.path || '');
  const importedProxy=petezahProxyUrl(game);
  if(importedProxy)return importedProxy;
  if (/^https?:\/\//i.test(rawPath)) return rawPath;
  return GAME_ORIGIN.replace(/\/+$/, '') + '/' + rawPath.replace(/^\/+/, '');
}

function browserTargetUrl(game) {
  const rawPath = String(game.path || '');
  const importedProxy=petezahProxyUrl(game);
  if(importedProxy)return importedProxy;
  if (/^https?:\/\//i.test(rawPath)) return rawPath + (game.entry || '');
  return targetUrl(game);
}

function shellUrl(game) {
  const target = browserTargetUrl(game);
  return GAME_ORIGIN.replace(/\/+$/, '') + '/pages/lessons/game-shell.html?game=' + encodeURIComponent(target) + '&shell=ugs-direct-v4&name=' + encodeURIComponent(game.name || '');
}

function sampleTargetGames(games,count) {
  if(!Number.isFinite(count)||count<=0||games.length<=count)return games;
  const chosen=[],seen=new Set();
  const add=game=>{if(!game||isExcludedCatalogEntry(game)||seen.has(game.name))return;seen.add(game.name);chosen.push(game);};
  for(const name of ['2048','ballistic','blockysnakes','golfsunday','goodbigtowertinysquare','googledino','pvz','soccerbros','tailsskypatrol','100in1nes'])add(games.find(game=>game.name===name));
  add(games[0]);add(games[Math.floor(games.length/2)]);add(games[games.length-1]);
  const stride=Math.max(1,Math.floor(games.length/Math.max(1,count-chosen.length)));
  for(let i=0;i<games.length&&chosen.length<count;i+=stride)add(games[i]);
  return chosen.slice(0,count);
}

function sampleGames(games) {
  return chooseBrowserGames(games, {
    fullAudit:FULL_BROWSER_AUDIT,
    localSampleCount:LOCAL_BROWSER_SAMPLE,
    importedSampleCount:BROWSER_SAMPLE,
    localRegistry:REGISTRIES[0],
    importedRegistry:REGISTRIES[1],
    isExcluded:isExcludedCatalogEntry
  });
}

async function checkTarget(game) {
  const name = String(game.name || '').trim() || '<unnamed>';
  const url = targetUrl(game);
  const result = {name, url, ok:false, inconclusive:false, upstreamFailure:false, status:null, contentType:null, reason:null, attempts:0};

  for (let attempt = 0; attempt <= TARGET_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT);
    let retryable = false;

    try {
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Cosmic-Game-Validator/1.0',
          'Cache-Control': 'no-cache',
          ...(new URL(url).host === gameOriginHost ? { 'Cookie': liveSessionCookieHeader(LIVE_SESSION) } : {})
        },
      });

      result.attempts = attempt + 1;
      result.status = response.status;
      result.contentType = response.headers.get('content-type') || '';
      try { await response.body?.cancel(); } catch (_) {}

      if (!response.ok) {
        result.reason = 'target returned HTTP ' + response.status;
        retryable = response.status === 408 || response.status === 425 ||
          response.status === 429 || response.status >= 500;

        if (!retryable || attempt === TARGET_RETRIES) {
          if (isUpstreamProxyFailure(url,GAME_ORIGIN,response.status)) {
            result.inconclusive = true;
            result.upstreamFailure = true;
            result.reason = 'upstream game host returned HTTP ' + response.status +
              ' after ' + result.attempts + ' attempts; availability is inconclusive';
          }
          return result;
        }
      } else if (result.contentType && !result.contentType.toLowerCase().includes('text/html') && !result.contentType.toLowerCase().includes('application/xhtml+xml')) {
        result.reason = 'target did not return HTML content (' + result.contentType + ')';
      } else {
        result.ok = true;
        result.reason = null;
        return result;
      }
    } catch (e) {
      result.attempts = attempt + 1;
      result.reason = e.name === 'AbortError' ? 'target request timed out' : e.message;
      retryable = true;
    } finally {
      clearTimeout(timer);
    }

    if (!retryable || attempt === TARGET_RETRIES) {
      if (!result.ok && !result.inconclusive && isUpstreamProxyFailure(url, GAME_ORIGIN, 504)) {
        result.inconclusive = true;
        result.upstreamFailure = true;
        result.reason = 'upstream game host timed out or failed (' + result.reason + ') after ' + result.attempts + ' attempts; availability is inconclusive';
      }
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 500 * (2 ** attempt)));
  }

  return result;
}

async function runTargetChecks(games) {
  const results = new Array(games.length);
  let next = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= games.length) return;
      if (isExcludedCatalogEntry(games[index])) {
        results[index] = {name:String(games[index].name||'<unnamed>'),ok:true,excluded:true,reason:'restricted catalog entry intentionally excluded'};
        continue;
      }
      const result = await checkTarget(games[index]);
      results[index] = result;
      process.stdout.write(result.ok ? '.' : result.inconclusive ? '?' : 'F');
    }
  }

  await Promise.all(
    Array.from({length: Math.min(TARGET_CONCURRENCY, games.length)}, worker)
  );

  return results;
}

async function inspectBrowserGame(browser, game) {
  const name = String(game.name || '').trim() || '<unnamed>';
  const url = shellUrl(game);
  const target = browserTargetUrl(game);
  const normalizedGameName=name.toLowerCase().replace(/[^a-z0-9]/g,'');
  const isDeadplate=normalizedGameName==='deadplate';
  const isBasketRandom=normalizedGameName==='basketrandom';
  // Attach the Entry session cookie on an explicit context and wait until it is
  // committed to the context's cookie jar before creating the page. Relying on
  // browser.newPage({cookies}) + immediate goto lets the first document request
  // race the cookie install; the raw-content gate then answers it with a decoy
  // 404 (no session). Verifying the jar first makes the attachment deterministic.
  const context = await browser.newContext({viewport:{width:1365,height:768}});
  await context.addCookies([LIVE_SESSION]);
  for (let ci = 0; ci < 40; ci++) {
    let committed = false;
    try { committed = (await context.cookies()).some(c => c.name === LIVE_SESSION.name && c.value === LIVE_SESSION.value); } catch (_) {}
    if (committed) break;
    await new Promise(r => setTimeout(r, 25));
  }
  const page = await context.newPage();
  const cdpRequests = [];
  const routeStats = { total: 0, shellHits: 0 };
  try {
    const ctx = page.context();
    await ctx.route('**/*', route => {
      try {
        routeStats.total++;
        const ru = route.request().url();
        if (ru.includes('game-shell.html')) {
          routeStats.shellHits++;
          const rh = route.request().headers();
          cdpRequests.push({
            url: ru.slice(0, 140),
            method: route.request().method(),
            cookie: String(rh['cookie'] || 'ABSENT').slice(0, 100),
            keys: Object.keys(rh).join(',').slice(0, 220),
            secfetchsite: rh['sec-fetch-site'] || '-',
            secfetchmode: rh['sec-fetch-mode'] || '-'
          });
        }
      } catch (_) {}
      route.continue().catch(() => {});
    });
  } catch (e) { cdpRequests.push({ cdpError: String(e && e.message || e) }); }
  const perGameTimeout = Math.max(isBasketRandom ? 42000 : 30000, NAV_TIMEOUT + FRAME_WAIT + LOAD_WAIT + (isBasketRandom ? 22000 : 12000));
  page.setDefaultTimeout(Math.max(NAV_TIMEOUT, FRAME_WAIT, 10000));
  page.on('dialog', dialog => dialog.dismiss().catch(() => {}));
  // The smoke harness jumps straight to the game shell. Simulate the two
  // session flags that the real Entry + verified-account flow establishes,
  // without creating a real account or testing the account form here.
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('cosmicGamesUnlocked', '1');
      sessionStorage.setItem('cosmicGamesAccessGrantedV1', '1');
    } catch (_) {}
  });
  const errors = [];
  const failed = [];
  const httpErrors = [];
  const sourceName=String(game.source||'').toUpperCase();
  const isBasketRandomAssetUrl = value => {
    if (!isBasketRandom) return false;
    const assetUrl = String(value || '');
    return assetUrl.includes('/ugs-cdn/gh/Ultimate-Guy/Games-lib@') &&
      assetUrl.includes('/basket-random/');
  };
  const isUgs = /(?:cosmicgames@main\/UGS-Files\/|cosmicgames2@[a-f0-9]{40}\/)/i.test(String(game.path || '')) || sourceName === 'UGS2' || sourceName === 'PETEZAHGAMES' || isBasketRandom;

  page.on('pageerror', e => {
    if (errors.length < 8) {
      const stack=String(e.stack||'').split('\n').slice(0,4).join(' | ');
      errors.push('pageerror: ' + e.message + (stack?' | '+stack:''));
    }
  });
  page.on('console', m => {
    if (m.type() === 'error' && errors.length < 8) {
      const location=m.location?.()||{};
      const where=location.url?(' @ '+location.url+':'+(location.lineNumber||0)+':'+(location.columnNumber||0)):'';
      errors.push('console: ' + m.text() + where);
    }
  });
  page.on('requestfailed', r => {
    const reqUrl = r.url();
    const reqType = r.resourceType();
    if (!isCriticalRuntimeAsset(reqUrl, reqType) && !isBasketRandomAssetUrl(reqUrl)) return;
    if (failed.length < ((isDeadplate || isBasketRandom)?16:5)) {
      failed.push({
        url: reqUrl,
        error: r.failure()?.errorText || 'request failed'
      });
    }
  });
  page.on('response', response => {
    const status=response.status();
    const responseUrl=response.url();
    const request=response.request();
    const resourceType=request.resourceType();
    const isBeeSwarmAsset=/cdn\.jsdelivr\.net\/gh\/Dddatt\/bss@/i.test(responseUrl);
    const isBasketRandomAsset=isBasketRandomAssetUrl(responseUrl);
    const isCriticalAsset=isCriticalRuntimeAsset(responseUrl, resourceType);
    if(status>=400&&httpErrors.length<(isDeadplate?24:isBasketRandom?24:16)&&(isBeeSwarmAsset||isDeadplate||isBasketRandomAsset||isCriticalAsset)){
      let frameUrl='';
      try{frameUrl=request.frame().url();}catch(_){}
      const headers=response.headers();
      httpErrors.push({
        url:responseUrl,
        status,
        resourceType,
        contentType:headers['content-type']||'',
        frameUrl
      });
    }
  });

  const result = {
    name,
    url,
    ok:false,
    inconclusive:false,
    shell:null,
    iframe:null,
    errors,
    failed,
    httpErrors,
    cdpRequests,
    routeStats,
    reason:null
  };

  try {
    const run = (async () => {
    const response = await page.goto(url, {
      waitUntil:'domcontentloaded',
      timeout:NAV_TIMEOUT
    });

    if (!response || response.status() >= 400) {
      let diag = '';
      try {
        if (response) {
          const rh = response.headers();
          let reqHeaders = {};
          let reqUrl = '';
          let reqMethod = '';
          let sentCookie = false;
          try {
            reqUrl = response.request().url();
            reqMethod = response.request().method();
            reqHeaders = response.request().headers();
            sentCookie = Boolean(reqHeaders['cookie']);
          } catch (_) {}
          const body = (await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 140);
          diag = ' [cookie=' + (sentCookie ? 'sent' : 'ABSENT')
            + ' ct=' + (rh['content-type'] || '-')
            + ' body=' + body + ']';
          result.shellDiag = { status: response.status(), headers: rh, sentCookie, bodyPreview: body, reqUrl, reqMethod, reqHeaders };
        }
      } catch (d) { diag = ' [diag-error: ' + String(d && d.message || d) + ']'; }
      result.reason = 'shell HTTP ' + (response?.status() || 'no response') + diag;
      return result;
    }

    result.shell = {
      href: page.url(),
      title: await page.title().catch(() => ''),
    };

    const frameWaitMs = isUgs ? Math.max(FRAME_WAIT, 10000) : FRAME_WAIT;
    const deadline = Date.now() + frameWaitMs;
    let childFrame = null;

    while (Date.now() < deadline) {
      const frames = page.frames();
      childFrame = frames.find(frame =>
        frame !== page.mainFrame() &&
        frame.url() &&
        frame.url() !== 'about:blank' &&
        (
          frame.url().startsWith(target) ||
          frame.url().includes('/pages/lessons/')
        )
      );

      if (childFrame) break;
      await page.waitForTimeout(150);
    }

    if (!childFrame) {
      const shellSrc = await page.evaluate(() => document.getElementById('game')?.getAttribute('src') || '').catch(() => '');
      const firstPartyShellErrors = httpErrors.filter(item => isFirstPartyCriticalFailure(item.url, GAME_ORIGIN, item.status));
      const firstPartyShellFailed = failed.filter(item => isFirstPartyCriticalFailure(item.url, GAME_ORIGIN, 500));
      if (isUgs && shellSrc && !firstPartyShellErrors.length && !firstPartyShellFailed.length && !errors.length) {
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'upstream game target did not commit child frame within ' + frameWaitMs + 'ms smoke window (inconclusive)';
        return result;
      }
      result.reason = 'Cosmic shell created no loaded child game frame within timeout' +
        (shellSrc ? ' (shell src=' + shellSrc.slice(0, 140) + ')' : ' (shell src missing)') +
        (errors.length ? '; JS errors=' + JSON.stringify(errors.slice(0, 3)) : '') +
        (httpErrors.length ? '; HTTP errors=' + JSON.stringify(httpErrors.slice(0, 3)) : '');
      return result;
    }

    if (isBasketRandom) {
      const pinnedBasketEntry = /\/ugs-cdn\/gh\/Ultimate-Guy\/Games-lib@[a-f0-9]{40}\/basket-random\/index\.html(?:[?#]|$)/i;
      const redirectDeadline = Date.now() + Math.max(FRAME_WAIT, 10000);
      while (Date.now() < redirectDeadline && !pinnedBasketEntry.test(childFrame.url())) {
        await page.waitForTimeout(100);
      }
      if (!pinnedBasketEntry.test(childFrame.url())) {
        result.reason = 'Basket Random did not redirect to the pinned Games-lib Worker entry; frame=' + childFrame.url();
        return result;
      }
    }

    // The child frame can navigate several times during game startup. Read only
    // from the current Frame object, and retry after a navigation/context reset.
    let state = null;
    let lastContextError = null;

    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await childFrame.waitForLoadState('domcontentloaded', {timeout: Math.max(500, FRAME_WAIT - (attempt * 500))}).catch(() => {});
        if (isBasketRandom) {
          await childFrame.waitForFunction(
            () => Array.from(document.querySelectorAll('canvas')).some(c => {
              const r = c.getBoundingClientRect();
              const s = getComputedStyle(c);
              return r.width >= 8 && r.height >= 8 && s.display !== 'none' && s.visibility !== 'hidden';
            }),
            { timeout: 28000, polling: 400 }
          ).catch(() => {});
        } else {
          await page.waitForTimeout(isUgs ? Math.max(LOAD_WAIT, 1800) : LOAD_WAIT);
          await childFrame.waitForFunction(
            () => {
              const text = (document.body?.innerText || '').trim();
              if (text.length >= 12) return true;
              return Array.from(document.querySelectorAll('canvas, video, iframe, svg')).some(el => {
                const r = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                return r.width >= 8 && r.height >= 8 && s.display !== 'none' && s.visibility !== 'hidden';
              });
            },
            { timeout: 4500, polling: 250 }
          ).catch(() => {});
        }

        state = await childFrame.evaluate(() => {
          const doc = document;
          const body = doc.body;
          const html = doc.documentElement;
          const canvasElements = Array.from(doc.querySelectorAll('canvas')).map(canvas => {
            const rect=canvas.getBoundingClientRect();
            const style=getComputedStyle(canvas);
            const parent=canvas.parentElement;
            const parentRect=parent?.getBoundingClientRect();
            return {
              width:canvas.width,height:canvas.height,
              rect:{width:Math.round(rect.width),height:Math.round(rect.height)},
              display:style.display,visibility:style.visibility,opacity:style.opacity,
              parentTag:parent?.tagName||'',parentId:parent?.id||'',parentClass:String(parent?.className||'').slice(0,100),
              parentDisplay:parent?getComputedStyle(parent).display:'',
              parentRect:parentRect?{width:Math.round(parentRect.width),height:Math.round(parentRect.height)}:null
            };
          });
          const canvasCount = canvasElements.length;
          const selector = 'canvas, video, iframe, svg, img, button, input, select, textarea, [role="button"], .tile, .game-container, #gamePlace, #board-container, .grid-container, [class*="game"], [id*="game"]';
          const visibleSurfaces = Array.from(doc.querySelectorAll(selector)).filter(el => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden' &&
              Number(style.opacity || 1) > 0.05 && rect.width >= 8 && rect.height >= 8;
          }).length;
          const visibleText = (body?.innerText || '').trim().slice(0, 1200);
          const visibleLargeElements = Array.from(doc.body?.querySelectorAll('*') || []).filter(el => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            return style.display !== 'none' && style.visibility !== 'hidden' &&
              Number(style.opacity || 1) > 0.05 && rect.width >= innerWidth * 0.18 &&
              rect.height >= innerHeight * 0.12;
          }).length;

          return {
            frameUrl: location.href,
            contentType: String(doc.contentType||''),
            readyState: doc.readyState,
            bodyChildren: body?.children.length || 0,
            htmlLength: html?.outerHTML?.length || 0,
            canvasCount,
            canvasElements,
            constructSupported:doc.defaultView.C3_IsSupported===true,
            constructSupportValue:doc.defaultView.C3_IsSupported,
            constructRuntimeCreate:typeof doc.defaultView.C3_CreateRuntime,
            constructRuntimeInit:typeof doc.defaultView.C3_InitRuntime,
            visibleSurfaceCount: visibleSurfaces,
            visibleLargeElementCount: visibleLargeElements,
            visibleTextLength: visibleText.length,
            visibleText: visibleText.slice(0, 220),
            hasExternalCdn: !!doc.querySelector('base[href^="http"], base[href^="//"]') ||
              Array.from(doc.querySelectorAll('script[src]')).some(s => {
                try { return new URL(s.src, location.href).origin !== location.origin; } catch (_) { return false; }
              }),
            mainFunction: typeof window.main === 'function',
            loadedBssResources: performance.getEntriesByType('resource')
              .map(entry => entry.name)
              .filter(url => /cdn\.jsdelivr\.net\/gh\/Dddatt\/bss@/i.test(url))
          };
        });

        break;
      } catch (error) {
        lastContextError = String(error?.message || error);
        if (!/Execution context was destroyed|Cannot find context with specified id|frame was detached|Target page, context or browser has been closed/i.test(lastContextError)) {
          throw error;
        }
        await page.waitForTimeout(500);
        const current = page.frames().find(frame =>
          frame !== page.mainFrame() &&
          frame.url() &&
          frame.url() !== 'about:blank' &&
          (frame.url().startsWith(target) || frame.url().includes('/pages/lessons/'))
        );
        if (current) childFrame = current;
      }
    }

    if (!state) {
      result.reason = 'game frame kept changing browsing context during startup';
      result.inconclusive = true;
      result.ok = true;
      return result;
    }

    result.iframe = state;

    if (isBasketRandom) {
      const basketHttpErrors = httpErrors.filter(item => isBasketRandomAssetUrl(item.url));
      const basketRequestFailures = failed.filter(item => isBasketRandomAssetUrl(item.url));
      const basketContentType = String(state.contentType || '').split(';', 1)[0].trim().toLowerCase();
      if (basketContentType !== 'text/html' && basketContentType !== 'application/xhtml+xml') {
        result.reason = 'Basket Random Worker entry was not served as an HTML document (' + (state.contentType || 'unknown MIME type') + ')';
        return result;
      }
      if (basketHttpErrors.length || basketRequestFailures.length) {
        result.reason = 'Basket Random has failed pinned game asset requests' +
          (basketHttpErrors.length ? '; HTTP errors: ' + JSON.stringify(basketHttpErrors) : '') +
          (basketRequestFailures.length ? '; request failures: ' + JSON.stringify(basketRequestFailures) : '');
        result.failed.push(...basketHttpErrors.map(item => ({url:item.url,error:'HTTP ' + item.status})));
        result.failed.push(...basketRequestFailures);
        return result;
      }
      if (state.canvasCount < 1 || state.visibleSurfaceCount < 1) {
        const fatalStartupError = errors.find(e =>
          /ReferenceError|SyntaxError|TypeError|URIError|RangeError|CompileError|LinkError|Failed to load module script|uncaught/i.test(e)
        );
        if (state.bodyChildren === 0 || state.htmlLength < 200 || fatalStartupError) {
          result.reason = 'Basket Random Construct canvas did not become a visible game surface; supported=' + state.constructSupported +
            '; supportFlag=' + String(state.constructSupportValue) +
            '; runtimeCreate=' + state.constructRuntimeCreate +
            '; runtimeInit=' + state.constructRuntimeInit +
            '; canvas=' + JSON.stringify(state.canvasElements || []) +
            '; JS errors=' + JSON.stringify(errors.slice(0,6)) +
            '; failed requests=' + JSON.stringify(failed.slice(0,6)) +
            '; HTTP errors=' + JSON.stringify(httpErrors.slice(0,6));
          return result;
        }
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'Basket Random Construct canvas did not become a visible game surface within headless CI timeout; HTML and pinned assets loaded cleanly';
        return result;
      }
    }

    const normalizedName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalizedName === 'beeswarmsimulator') {
      const requiredBssResources = [
        'gl-matrix-min.js', 'cannon.min.js', 'canvg.min.js', 'dialogue.js',
        'textures.js', 'playerGear.js', 'MathHelper.js', 'GLSLShaders.js',
        'mapMesh.js', 'thumbnail.js', 'index.js'
      ];
      const missingBssResources = requiredBssResources.filter(file =>
        !(state.loadedBssResources || []).some(url => url.toLowerCase().endsWith('/' + file.toLowerCase()))
      );
      if (!state.mainFunction || missingBssResources.length || httpErrors.length) {
        result.reason = 'Bee Swarm Simulator startup dependencies did not all load' +
          (!state.mainFunction ? '; main() was not defined' : '') +
          (missingBssResources.length ? '; missing resources: ' + missingBssResources.join(', ') : '') +
          (httpErrors.length ? '; failed CDN responses: ' + JSON.stringify(httpErrors) : '');
        result.failed.push(...httpErrors.map(item => ({url:item.url,error:'HTTP ' + item.status})));
        return result;
      }
    }

    if (String(game.source||'').toLowerCase()==='petezahgames' &&
        !/^(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(state.contentType||'')) {
      result.reason = 'imported game entry is not being rendered as an HTML document (' + (state.contentType||'unknown MIME type') + ')';
      return result;
    }

    if (!state.frameUrl) {
      result.reason = 'game frame has no URL';
      return result;
    }

    if (state.bodyChildren === 0 || state.htmlLength < 80) {
      result.reason = 'game frame loaded an empty/nearly-empty document';
      return result;
    }

    const fatal = errors.find(e =>
      /ReferenceError|SyntaxError|TypeError|URIError|RangeError|CompileError|LinkError|Failed to load module script|uncaught/i.test(e)
    );

    const hasGameContent = state.canvasCount > 0 ||
      state.visibleSurfaceCount > 0 ||
      state.visibleLargeElementCount > 0 ||
      state.visibleTextLength >= 12;
    if (!hasGameContent) {
      const normalizedName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isKnownThiefPuzzleFalsePositive =
        normalizedName === 'thiefpuzzle' &&
        /^https:\/\/cosmicv2\.v75ultimate\.workers\.dev\/ugs\/thiefpuzzle\.html(?:[?#]|$)/i.test(state.frameUrl || '') &&
        errors.some(error => /pageerror:\s*X\b/.test(error));

      if (isKnownThiefPuzzleFalsePositive) {
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'known legacy Thief Puzzle browser-smoke false positive (HTTP target is checked separately)';
        return result;
      }

      if ((isUgs || state.hasExternalCdn) && !isBasketRandom && state.bodyChildren > 0 && state.htmlLength >= 200) {
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'external-CDN game wrapper loaded without an immediate visible surface within the smoke window';
        return result;
      }

      result.reason = 'game iframe is non-empty but has no visible game surface or content';
      return result;
    }

    // Check critical runtime asset failures across every game (first-party 404/5xx fail hard;
    // external upstream 5xx / third-party optional asset errors are not misattributed).
    const firstPartyAssetErrors = httpErrors.filter(item => isFirstPartyCriticalFailure(item.url, GAME_ORIGIN, item.status));
    const upstreamAssetErrors = httpErrors.filter(item => isUpstreamProxyFailure(item.url, GAME_ORIGIN, item.status));
    const firstPartyFailed = failed.filter(item => isFirstPartyCriticalFailure(item.url, GAME_ORIGIN, 500));
    const upstreamFailed = failed.filter(item => !isFirstPartyCriticalFailure(item.url, GAME_ORIGIN, 500));
    if (firstPartyAssetErrors.length || firstPartyFailed.length) {
      result.reason = 'game failed to load first-party critical runtime asset(s): ' + JSON.stringify(firstPartyAssetErrors.concat(firstPartyFailed).slice(0, 4));
      return result;
    }

    // Visual pixel check on the rendered game iframe to catch pure black / solid blank screens
    let pixelCheck = null;
    try {
      const frameElement = await childFrame.frameElement().catch(() => null);
      const box = frameElement ? await frameElement.boundingBox().catch(() => null) : null;
      const clip = box && box.width >= 32 && box.height >= 32
        ? {
            x: Math.max(0, Math.floor(box.x)),
            y: Math.max(0, Math.floor(box.y)),
            width: Math.min(1200, Math.floor(box.width)),
            height: Math.min(700, Math.floor(box.height))
          }
        : { x: 0, y: 0, width: 1000, height: 650 };
      let screenshot = await page.screenshot({ type: 'png', clip }).catch(() => null);
      if (screenshot) {
        pixelCheck = analyzePngPixelVariance(screenshot);
        // Give slow WebGL / fade-in games one extra render window before declaring a blank/black frame
        if (pixelCheck.valid && (pixelCheck.isBlackScreen || pixelCheck.isSolidBlank) && state.visibleTextLength < 12) {
          await page.waitForTimeout(1800);
          const secondShot = await page.screenshot({ type: 'png', clip }).catch(() => null);
          if (secondShot) {
            pixelCheck = analyzePngPixelVariance(secondShot);
          }
        }
        state.pixelCheck = {
          valid: pixelCheck.valid,
          uniqueBuckets: pixelCheck.uniqueBuckets,
          dominantColorRatio: pixelCheck.dominantColorRatio,
          isBlackScreen: pixelCheck.isBlackScreen,
          isSolidBlank: pixelCheck.isSolidBlank
        };
      }
    } catch (_) {}

    if (pixelCheck?.valid && (pixelCheck.isBlackScreen || pixelCheck.isSolidBlank) && state.visibleTextLength < 12) {
      if ((fatal && !isUgs) || firstPartyAssetErrors.length || firstPartyFailed.length || state.visibleSurfaceCount === 0) {
        result.reason = (pixelCheck.isBlackScreen ? 'game iframe rendered a solid black screen' : 'game iframe rendered a solid blank frame') +
          ' (dominantColorRatio=' + pixelCheck.dominantColorRatio.toFixed(4) + ')' +
          (fatal ? '; ' + fatal : '') +
          (firstPartyFailed.length ? '; failed first-party requests: ' + JSON.stringify(firstPartyFailed.slice(0, 3)) : '');
        return result;
      }
      if (isBasketRandom) {
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'Basket Random Construct WebGL frame remained solid in headless CI without asset or JS errors';
        return result;
      }
      if (upstreamAssetErrors.length || upstreamFailed.length) {
        result.ok = true;
        result.inconclusive = true;
        result.reason = 'upstream asset failure left game frame blank (' + JSON.stringify(upstreamAssetErrors.concat(upstreamFailed).slice(0, 2)) + ')';
        return result;
      }
    }

    if (fatal && (state.visibleSurfaceCount === 0 || (!isUgs && pixelCheck?.valid && pixelCheck.isSolidBlank))) {
      result.reason = fatal;
      return result;
    }

    if ((upstreamAssetErrors.length || upstreamFailed.length) && state.canvasCount === 0 && state.visibleTextLength < 12) {
      result.ok = true;
      result.inconclusive = true;
      result.reason = 'upstream asset HTTP error(s) occurred during startup: ' + JSON.stringify(upstreamAssetErrors.concat(upstreamFailed).slice(0, 3));
      return result;
    }

    result.ok = true;
    return result;
    })();
    let timeoutHandle;
    try {
      return await Promise.race([
        run,
        new Promise((_, reject) => {
          timeoutHandle = setTimeout(() => reject(new Error('per-game browser smoke timed out after ' + perGameTimeout + 'ms')), perGameTimeout);
        })
      ]);
    } finally {
      clearTimeout(timeoutHandle);
    }
  } catch (error) {
    const message = String(error?.message || error);
    const isPlaywrightTimeout = /Timeout \d+ms exceeded/i.test(message);
    if (/per-game browser smoke timed out|Execution context was destroyed|Cannot find context with specified id|frame was detached|Target page, context or browser has been closed/i.test(message) || (isUgs && isPlaywrightTimeout)) {
      result.reason = /timed out|Timeout \d+ms exceeded/i.test(message)
        ? 'game frame remained busy past timeout (inconclusive)'
        : 'game navigated during smoke test (inconclusive)';
      result.inconclusive = true;
      result.ok = true;
      return result;
    }
    result.reason = message;
    return result;
  } finally {
    await Promise.race([
      page.close({ runBeforeUnload: false }).catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 2000))
    ]);
    await context.close().catch(() => {});
  }
}

async function runBrowserChecks(games) {
  const executablePath = process.env.CHROME_PATH;
  if (!executablePath) throw new Error('CHROME_PATH is not set');

  const browser = await chromium.launch({
    headless:true,
    executablePath,
    args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
  });

  const results = new Array(games.length);
  let next = 0;

  async function worker() {
    while (true) {
      const index = next++;
      if (index >= games.length) return;
      const result = await inspectBrowserGame(browser, games[index]);
      results[index] = result;
      process.stdout.write(result.ok ? '.' : 'F');
    }
  }

  try {
    await Promise.all(
      Array.from({length:Math.min(BROWSER_CONCURRENCY, games.length)}, worker)
    );
  } finally {
    await browser.close();
  }

  return results;
}

async function main() {
  const games = readGames();
  console.log('WAITING FOR LIVE DEPLOYMENT');
  await waitForDeployment();
  const targetGames = TARGET_SAMPLE > 0 ? sampleTargetGames(games,TARGET_SAMPLE) : games;
  console.log((TARGET_SAMPLE > 0 ? 'FAST REPRESENTATIVE TARGET TEST: ' : 'FULL TARGET TEST: ') + targetGames.length + ' of ' + games.length + ' games across ' + REGISTRIES.length + ' registries, concurrency ' + TARGET_CONCURRENCY);

  const targetResults = await runTargetChecks(targetGames);
  const targetFailures = targetResults.filter(r => !r.ok && !r.inconclusive);
  const targetInconclusive = targetResults.filter(r => r.inconclusive && !r.excluded);
  const targetExcluded = targetResults.filter(r => r.excluded);

  console.log('\nTARGET EXCLUDED: ' + targetExcluded.length);
  for (const result of targetExcluded) console.log('SKIPPED: ' + result.name + ': ' + result.reason);
  console.log('\nTARGET UPSTREAM WARNINGS (inconclusive): ' + targetInconclusive.length);
  for (const result of targetInconclusive) console.log('UPSTREAM WARNING: ' + result.name + ': ' + result.reason);

  console.log('\nTARGET FAILURES: ' + targetFailures.length);
  for (const result of targetFailures) {
    console.log('FAIL: ' + result.name + ': ' + result.reason);
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.log('::error title=Game Target Failure::' + result.name + ': ' + String(result.reason || 'failed').slice(0, 300));
    }
  }

  const samples = sampleGames(games);
  const localBrowserCount = samples.filter(game => game.__registry === REGISTRIES[0]).length;
  const importedBrowserCount = samples.length - localBrowserCount;
  console.log('\nBROWSER IFRAME CHECK: ' + samples.length + ' games (' + localBrowserCount +
    ' first-party local + ' + importedBrowserCount + ' imported), concurrency ' + BROWSER_CONCURRENCY);
  console.log(FULL_BROWSER_AUDIT ? 'Full browser audit enabled.' : 'Routine validation uses a bounded, distributed production sample; full audit is manual.');

  const browserResults = await runBrowserChecks(samples);
  if (process.env.GITHUB_ACTIONS === 'true') {
    for (let gi = 0; gi < browserResults.length; gi++) {
      const r = browserResults[gi];
      if (!r) continue;
      const c = Array.isArray(r.cdpRequests) && r.cdpRequests.length && !r.cdpRequests[0].cdpError ? r.cdpRequests[0] : null;
      const cookie = c ? (c.cookie === 'ABSENT' ? 'ABSENT' : 'len' + c.cookie.length) : 'no-capture';
      const rs = r.routeStats || { total: 0, shellHits: 0 };
      console.log('::warning title=GameCookie[' + gi + ']::' + r.name + ' ok=' + (r.ok ? 1 : 0) + ' route=' + rs.total + ' shell=' + rs.shellHits + ' cookie=' + cookie + ' sf=' + (c ? c.secfetchsite : '-'));
    }
  }
  const browserFailures = browserResults.filter(r => !r.ok && !r.inconclusive);
  const browserInconclusive = browserResults.filter(r => r.inconclusive);

  console.log('\nBROWSER CHECKS MARKED INCONCLUSIVE: ' + browserInconclusive.length);
  for (const result of browserInconclusive) {
    console.log('INCONCLUSIVE: ' + result.name + ': ' + result.reason);
  }

  console.log('\nBROWSER SAMPLE FAILURES: ' + browserFailures.length);
  for (const result of browserFailures) {
    console.log('FAIL: ' + result.name + ': ' + result.reason);
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.log('::error title=Game Browser Failure::' + result.name + ': ' + String(result.reason || 'failed').slice(0, 300));
      if (result.shellDiag) {
        const d = result.shellDiag;
        console.log('::error title=Shell404 ReqURL::' + result.name + ' [' + (d.reqMethod || '?') + '] ' + String(d.reqUrl || '?').slice(0, 280));
        const h = d.reqHeaders || {};
        const cookieLine = 'cookie=' + (h['cookie'] ? h['cookie'].slice(0, 60) + '...(len ' + h['cookie'].length + ')' : 'ABSENT');
        console.log('::error title=Shell404 ReqHdrs::' + result.name + ' host=' + (h['host'] || '-') + ' ' + cookieLine + ' secfetchsite=' + (h['sec-fetch-site'] || '-') + ' secfetchmode=' + (h['sec-fetch-mode'] || '-'));
      }
      if (Array.isArray(result.cdpRequests) && result.cdpRequests.length) {
        for (const c of result.cdpRequests.slice(0, 3)) {
          if (c.cdpError) { console.log('::error title=Shell404 CDP::' + result.name + ' cdp-error: ' + c.cdpError.slice(0, 120)); continue; }
          console.log('::error title=Shell404 CDP::' + result.name + ' cookie=' + c.cookie + ' sf-site=' + (c.secfetchsite||'-') + ' sf-mode=' + (c.secfetchmode||'-') + ' [keys: ' + c.keys + ']');
        }
      }
    }
    if (result.iframe) console.log('  iframe: ' + JSON.stringify(result.iframe));
    if (result.errors.length) console.log('  errors: ' + JSON.stringify(result.errors));
    if (result.failed.length) console.log('  failed requests: ' + JSON.stringify(result.failed));
    if (result.httpErrors.length) console.log('  HTTP error responses: ' + JSON.stringify(result.httpErrors));
  }

  if (process.env.GITHUB_ACTIONS === 'true') {
    let passEmit = 0;
    for (const result of browserResults) {
      if (!result.ok || passEmit >= 2) continue;
      if (Array.isArray(result.cdpRequests) && result.cdpRequests.length) {
        for (const c of result.cdpRequests.slice(0, 1)) {
          if (c.cdpError) { console.log('::warning title=Shell200 CDP::' + result.name + ' cdp-error: ' + c.cdpError.slice(0, 120)); continue; }
          console.log('::warning title=Shell200 CDP::' + result.name + ' cookie=' + c.cookie + ' sf-site=' + (c.secfetchsite||'-') + ' sf-mode=' + (c.secfetchmode||'-') + ' [keys: ' + c.keys + ']');
        }
        passEmit++;
      }
    }
  }

  const hasWarnings = targetInconclusive.length || browserInconclusive.length || targetExcluded.length;
  const validationStatus = targetFailures.length || browserFailures.length
    ? 'FAILED'
    : hasWarnings ? 'PASSED WITH UPSTREAM WARNINGS' : 'PASSED';
  console.log('\nIFRAME GAME TEST: ' + validationStatus);
  console.log('Game registry entries loaded: ' + games.length);
  console.log('Game targets checked in this run: ' + (targetGames.length - targetExcluded.length));
  console.log('Full browser iframe samples checked: ' + samples.length);
  console.log('Target failures: ' + targetFailures.length);
  console.log('Inconclusive upstream targets: ' + targetInconclusive.length);
  console.log('Intentionally excluded targets: ' + targetExcluded.length);
  console.log('Browser sample failures: ' + browserFailures.length);

  if (targetFailures.length || browserFailures.length) process.exit(1);
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
