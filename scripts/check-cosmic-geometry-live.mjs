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
  const destination=game+'/play/v5';
  await context.addInitScript(({cosmic,game})=>{
    if(location.origin===cosmic&&location.pathname.endsWith('/game-shell.html')) {
      localStorage.setItem('cosmic-panic-key','F8');
      localStorage.setItem('cosmic-panic-mode','decoy');
    }
    if(location.origin===game&&typeof navigator.getGamepads==='function') {
      window.cosmicProbeNativeGamepads=navigator.getGamepads.bind(navigator);
    }
  },{cosmic,game});
  if(denyGamepads) {
    await context.route(launch.href,async route=>{
      const document=await route.fetch({maxRedirects:0});
      await route.fulfill({response:document,headers:{...document.headers(),'permissions-policy':'gamepad=()'}});
    });
  }
  const [response,shell]=await Promise.all([
    page.waitForResponse(r=>r.url()===destination&&r.request().isNavigationRequest(),{timeout:30000}),
    page.goto(launch.href,{waitUntil:'domcontentloaded',timeout:30000})
  ]);
  assert.equal(shell?.status(),200);
  assert.equal(response.status(),200);
  assert.equal(response.headers()['x-cosmic-gd-playback'],'5');
  const iframe=await page.locator('#geometry-frame').elementHandle({timeout:10000});
  const frame=await iframe.contentFrame();
  assert.ok(frame);
  await frame.waitForURL(destination,{waitUntil:'domcontentloaded',timeout:30000});
  gamePage=frame;
  if(denyGamepads) {
    stage='reproduce native gamepad denial and verify guarded polling';
    assert.deepEqual(await gamePage.evaluate(()=>{
      let nativeError;
      try { window.cosmicProbeNativeGamepads(); } catch (error) { nativeError=error.name; }
      return {nativeError,pads:navigator.getGamepads().length};
    }),{nativeError:'SecurityError',pads:0});
  }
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
  stage='wait for the visible game canvas';
  await gamePage.locator('#canvas').waitFor({state:'visible',timeout:6000});
  stage='mute the running game';
  const sound=page.getByRole('button',{name:'Mute game sound',exact:true});
  await sound.click({timeout:6000});
  assert.equal(await sound.getAttribute('aria-pressed'),'true');
  await gamePage.waitForFunction(()=>document.querySelector('#cosmic-gd-mute')?.getAttribute('aria-pressed')==='true');
  stage='unmute the running game';
  await sound.click({timeout:6000});
  assert.equal(await sound.getAttribute('aria-pressed'),'false');
  await gamePage.waitForFunction(()=>document.querySelector('#cosmic-gd-mute')?.getAttribute('aria-pressed')==='false');
  for(const id of ['fsBtn','saveBtn','clearBtn']){
    stage='verify visible control '+id;
    await gamePage.locator('#'+id).waitFor({state:'visible',timeout:6000});
  }
  stage='verify Cosmic Games and Panic toolbar';
  const games=page.getByRole('link',{name:'← Games',exact:true});
  assert.equal(await games.getAttribute('href'),'/pages/lessons/lessons.html');
  const panic=page.getByRole('button',{name:'Panic',exact:true});
  const decoy=page.locator('#cosmic-panic-decoy');
  await panic.click({timeout:6000});
  await decoy.waitFor({state:'visible',timeout:5000});
  assert.equal(await decoy.evaluate(node=>getComputedStyle(node).position),'fixed');
  await page.keyboard.press('Alt+b');
  await decoy.waitFor({state:'hidden',timeout:5000});
  // Focus the running game before typing; a parent-only key listener would
  // fail here. First verify a same-origin spoof isn't accepted by the bridge.
  stage='panic shortcut while game has focus';
  await gamePage.locator('#canvas').click({timeout:6000});
  assert.equal(await page.evaluate(()=>document.activeElement.id),'geometry-frame');
  await page.evaluate(()=>new Promise(resolve=>{
    window.addEventListener('message',resolve,{once:true});
    window.postMessage({type:'cosmic-geometry-panic'},location.origin);
  }));
  assert.equal(await decoy.count(),0);
  await page.keyboard.press('F8');
  await decoy.waitFor({state:'visible',timeout:5000});
  await page.keyboard.press('Alt+b');
  await decoy.waitFor({state:'hidden',timeout:5000});
  stage='Games return navigation';
  const [catalog]=await Promise.all([
    page.waitForResponse(r=>{
      const url=new URL(r.url());
      return r.ok()&&r.request().isNavigationRequest()&&url.origin===cosmic&&/^\/pages\/lessons\/lessons(?:\.html)?$/.test(url.pathname);
    },{timeout:12000}),
    games.click({timeout:6000})
  ]);
  assert.match(await catalog.text(),/id="gamesearchinput"/);
  console.log(`::notice title=Geometry Dash live boot::Signed launcher opened the Cosmic Worker at source ${response.headers()['x-cosmic-source-commit']}; the real WASM and data loaded (${transfers.size} asset URLs), the in-game buttons were visible, mute/unmute worked, Panic ran from the toolbar and a real keystroke inside the game, and Games returned to the catalog.${forceManifestFallback?' The CDN manifest was deliberately stalled; the app timed out and loaded it from the upstream mirror.':''}${denyGamepads?' The browser’s native controller call threw SecurityError in the iframe; Cosmic returned an empty controller list, and the game still booted.':''}`);
} catch (error) {
  const reason=String(error?.message||error?.name).replace(/[\r\n%]/g,' ').slice(0,300);
  const state=await gamePage.evaluate(()=>({phase:document.querySelector('#gdLoadPhase')?.innerText,error:document.querySelector('#errOverlay')?.innerText,wasm:document.querySelector('#wasmPct')?.innerText,data:document.querySelector('#dataPct')?.innerText,jspi:typeof WebAssembly.Suspending==='function',sound:(()=>{const el=document.querySelector('#cosmic-gd-mute');return el?{html:el.outerHTML,display:getComputedStyle(el).display,visibility:getComputedStyle(el).visibility,opacity:getComputedStyle(el).opacity,rect:el.getBoundingClientRect().toJSON(),ancestors:[el.parentElement?.tagName,el.parentElement?.id,document.body.className]}:null;})()})).catch(()=>null);
  const details=JSON.stringify({state,transfers:transfers.size,failures:[...failures].slice(0,8)}).replace(/[\r\n%]/g,' ').slice(0,1200);
  console.error(`::error title=Geometry Dash live boot::${stage}; ${reason}; ${details}`);
  process.exitCode=1;
} finally { await browser.close(); }
