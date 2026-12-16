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
  const response=await page.goto(launch.href,{waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(response?.status(),200);
  assert.equal(new URL(page.url()).origin,game);
  assert.ok(response.headers()['x-cosmic-gd-playback']);
  stage='wait for WebAssembly game boot';
  const result=await page.waitForFunction(()=>{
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
  await page.locator('#canvas').waitFor({state:'visible',timeout:6000});
  await page.getByRole('button',{name:'Mute game',exact:true}).click({timeout:6000});
  await page.getByRole('button',{name:'Unmute game',exact:true}).click({timeout:6000});
  console.log(`::notice title=Geometry Dash live boot::Signed launcher opened the Cosmic Worker at source ${response.headers()['x-cosmic-source-commit']}; the real WASM and data loaded (${transfers.size} asset URLs), canvas is visible, and mute/unmute worked.${forceManifestFallback?' The CDN manifest was deliberately stalled; the app timed out and loaded it from the upstream mirror.':''}`);
} catch (_) {
  const state=await page.evaluate(()=>({phase:document.querySelector('#gdLoadPhase')?.innerText,error:document.querySelector('#errOverlay')?.innerText,wasm:document.querySelector('#wasmPct')?.innerText,data:document.querySelector('#dataPct')?.innerText,jspi:typeof WebAssembly.Suspending==='function'})).catch(()=>null);
  const details=JSON.stringify({state,transfers:transfers.size,failures:[...failures].slice(0,8)}).replace(/[\r\n%]/g,' ').slice(0,1200);
  console.error(`::error title=Geometry Dash live boot::${stage}; ${details}`);
  process.exitCode=1;
} finally { await browser.close(); }
