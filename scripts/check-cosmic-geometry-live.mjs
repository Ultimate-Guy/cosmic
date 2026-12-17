import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { attachLiveSession } from './cosmic-live-session.mjs';

const cosmic = 'https://cosmicv2.v75ultimate.workers.dev';
const game = 'https://cosmic-source-geometry-dash.v75ultimate.workers.dev';
const launch = new URL('/pages/lessons/game-shell.html', cosmic);
launch.searchParams.set('game', 'https://gd-webport.pages.dev/');
const browser = await chromium.launch({executablePath:process.env.CHROME_PATH, args:[
  '--no-sandbox', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'
]});
const context = await browser.newContext({viewport:{width:1000,height:650}});
const page = await context.newPage();
const denyGamepads=process.env.COSMIC_GEOMETRY_DENY_GAMEPADS==='1';
const forceManifestFallback=process.env.COSMIC_GEOMETRY_SIMULATE_CDN_FAILURE==='1';
let blockedManifests=0, releasedManifest=false;
if(forceManifestFallback) {
  await context.route('https://cdn.jsdelivr.net/gh/Ale7208/geometry-dash-wasm/gd_assets.json?*',async route=>{
    blockedManifests++;
    // Leave the CDN manifest pending so the app must enforce its own deadline.
    const stall=setTimeout(()=>{releasedManifest=true; void route.abort().catch(()=>{});},25000);
    page.once('close',()=>clearTimeout(stall));
  });
}
const failures = new Set();
const transfers = new Map();
let mirrorBeatStall=false;
let stage='Entry session';
let gamePage=page;
function asset(url) {
  const {hostname,pathname}=new URL(url);
  return ['cdn.jsdelivr.net','raw.githubusercontent.com',new URL(game).hostname].includes(hostname)
    && (/\/payload\//.test(pathname)||/gd_assets\.json|gd_web\./.test(pathname)) ? hostname+pathname : '';
}
page.on('requestfailed',r=>{const key=asset(r.url());if(key)failures.add(`${key}: ${r.failure()?.errorText}`);});
page.on('response',r=>{
  const key=asset(r.url());
  if(!key)return;
  transfers.set(key,r.status());
  if(r.status()>=400)failures.add(`${key}: HTTP ${r.status()}`);
  if(key==='raw.githubusercontent.com/Ale7208/geometry-dash-wasm/main/gd_assets.json'&&r.ok()&&!releasedManifest)mirrorBeatStall=true;
});
try {
  await attachLiveSession(context, cosmic, process.env.COSMIC_ENTRY_ACCESS_CODE);
  stage='open signed Cosmic launcher';
  let response;
  if(denyGamepads) {
    const redirect=await context.request.get(launch.href,{maxRedirects:0,timeout:12000});
    assert.equal(redirect.status(),302);
    const destination=redirect.headers().location;
    assert.equal(destination,game+'/play/v3');
    await context.addInitScript(origin=>{
      if(location.origin===origin&&typeof navigator.getGamepads==='function') {
        window.cosmicProbeNativeGamepads=navigator.getGamepads.bind(navigator);
      }
    },game);
    const parent=cosmic+'/__geometry-policy-fixture';
    await context.route(parent,route=>route.fulfill({
      contentType:'text/html',headers:{'permissions-policy':'gamepad=()'},
      body:`<!doctype html><iframe id="game" src="${destination}" style="width:100%;height:90vh;border:0"></iframe>`
    }));
    [response]=await Promise.all([
      page.waitForResponse(r=>r.url()===destination&&r.request().isNavigationRequest(),{timeout:30000}),
      page.goto(parent,{waitUntil:'domcontentloaded',timeout:30000})
    ]);
    stage='wait for the denied game iframe to commit';
    const iframe=await page.locator('#game').elementHandle({timeout:10000});
    const frame=await iframe.contentFrame();
    assert.ok(frame);
    await frame.waitForURL(destination,{waitUntil:'domcontentloaded',timeout:30000});
    gamePage=frame;
    stage='reproduce native gamepad denial and verify guarded polling';
    const served=await response.text();
    console.log(`::notice title=Geometry Dash iframe document::HTTP ${response.status()}; guard header ${response.headers()['x-cosmic-gd-playback']}; served guard ${served.includes('data-cosmic-gd-playback')}; service worker ${response.fromServiceWorker()}.`);
    const polling=await gamePage.evaluate(()=>{
      let nativeError, guardedError, pads;
      try { window.cosmicProbeNativeGamepads(); } catch (error) { nativeError=error.name; }
      try { pads=navigator.getGamepads().length; } catch (error) { guardedError=error.name; }
      return {nativeError,guardedError,pads,guard:!!document.querySelector('script[data-cosmic-gd-playback]'),allowed:document.featurePolicy?.allowsFeature('gamepad'),headLength:document.head.innerHTML.length,hasPatch:typeof window.cosmicGeometryManifest==='function'};
    });
    assert.equal(polling.nativeError,'SecurityError',JSON.stringify(polling));
    assert.equal(polling.pads,0,JSON.stringify(polling));
  } else {
    response=await page.goto(launch.href,{waitUntil:'domcontentloaded',timeout:30000});
    assert.equal(page.url(),game+'/play/v3');
  }
  assert.equal(response?.status(),200);
  assert.equal(response.headers()['x-cosmic-gd-playback'],'3');
  stage='wait for WebAssembly game boot';
  const result=await gamePage.waitForFunction(()=>{
    const error=document.querySelector('#errOverlay');
    if(error?.classList.contains('on'))return {error:error.innerText};
    if(document.body?.classList.contains('playing'))return {playing:true};
  },null,{timeout:165000});
  assert.deepEqual(await result.jsonValue(),{playing:true});
  if(forceManifestFallback) {
    assert.ok(blockedManifests>0,'intercepted the CDN manifest');
    assert.ok(mirrorBeatStall,'raw manifest loaded before the stalled CDN request was released');
  }
  stage='check game controls';
  await gamePage.locator('#canvas').waitFor({state:'visible',timeout:6000});
  await gamePage.getByRole('button',{name:'Mute game',exact:true}).click({timeout:6000});
  await gamePage.getByRole('button',{name:'Unmute game',exact:true}).click({timeout:6000});
  console.log(`::notice title=Geometry Dash live boot::Signed launcher opened the Cosmic Worker at source ${response.headers()['x-cosmic-source-commit']}; the real WASM and data loaded (${transfers.size} asset URLs), canvas is visible, and mute/unmute worked.${forceManifestFallback?' The CDN manifest was deliberately stalled; the app timed out and loaded it from the upstream mirror.':''}${denyGamepads?' The browser’s native controller call threw SecurityError in the iframe; Cosmic returned an empty controller list, and the game still booted.':''}`);
} catch (error) {
  const reason=error?.name==='AssertionError' ? String(error.message).replace(/[\r\n%]/g,' ').slice(0,300) : error?.name;
  const state=await gamePage.evaluate(()=>({phase:document.querySelector('#gdLoadPhase')?.innerText,error:document.querySelector('#errOverlay')?.innerText,wasm:document.querySelector('#wasmPct')?.innerText,data:document.querySelector('#dataPct')?.innerText,jspi:typeof WebAssembly.Suspending==='function'})).catch(()=>null);
  const details=JSON.stringify({state,transfers:transfers.size,failures:[...failures].slice(0,8)}).replace(/[\r\n%]/g,' ').slice(0,1200);
  console.error(`::error title=Geometry Dash live boot::${stage}; ${reason}; ${details}`);
  process.exitCode=1;
} finally { await browser.close(); }
