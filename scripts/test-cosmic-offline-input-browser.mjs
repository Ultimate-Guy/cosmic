// Browser regression for the real Command Center offline player. Fixtures model
// native right-button and pointer-lock input; they are not ULTRAKILL gameplay or
// physical Chromebook touchpad tests. No real accounts or saves are used.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

const root = process.cwd();
let fixtureOffline=false;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/setup') return res.writeHead(200, {'content-type':'text/html'}).end('<!doctype html><title>Test setup</title>');
  if (url.pathname === '/host') return res.writeHead(200, {'content-type':'text/html', ...(url.searchParams.has('deny')?{'Permissions-Policy':'gamepad=()'}:{})}).end('<!doctype html><body data-offline-packs-page><script defer src="/scripts/cosmic-offline-packs.js"></script><script defer src="/scripts/cosmic-command-center.js"></script><script defer src="/scripts/calculus-learning.js"></script><div id="cc-root"></div>');
  if (url.pathname === '/game-a.html' || url.pathname === '/game-b.html') {
    if (fixtureOffline) return res.writeHead(503, {'cache-control':'no-store'}).end();
    const tag = url.pathname === '/game-a.html' ? 'canvas' : 'div';
    return res.writeHead(200, {'content-type':'text/html','cache-control':'no-store'}).end(`<!doctype html><style>html,body{margin:0;width:100%;height:100%}#game{display:block;width:100%;height:100%;background:#345}</style><${tag} id="game" tabindex="0"></${tag}><script>
    window.startupPads=navigator.getGamepads();document.documentElement.dataset.reloadReady='1';
    window.gameEvents=[];const game=document.querySelector('#game');
    for(const type of ['mousedown','mouseup','contextmenu','keydown','keyup']) game.addEventListener(type,e=>{gameEvents.push({type,button:e.button,buttons:e.buttons,key:e.key,defaultPrevented:e.defaultPrevented});if(type==='contextmenu')e.preventDefault();});
    game.addEventListener('click',()=>game.requestPointerLock());
    </script>`);
  }
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  try {
    const data = await fs.readFile(file);
    const type = ({'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css'})[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, {'content-type':type}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH, args:['--no-sandbox']});
  for (const [withServiceWorker,denyGamepad] of [[true,true],[false,true],[true,false]]) {
    const context = await browser.newContext({viewport:{width:900,height:700}, serviceWorkers:withServiceWorker?'allow':'block'});
    const page = await context.newPage();
    try {
      await page.goto(origin + '/setup');
      await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js'});
      await page.evaluate(async withServiceWorker => {
        localStorage.setItem('cosmicAutoCloakPromptV3','true');
        localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false}));
        const cache=await caches.open('cosmic-offline-packs-v1');
        for (const [name, path] of [['Canvas input','game-a.html'],['DOM input','game-b.html']]) {
          const url=location.origin+'/'+path;
          const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name},{origin:location.origin,apiOrigin:location.origin,basePath:'/',cacheAssets:true});
          if(path==='game-a.html')await CosmicOfflinePacks.saveOfflinePackCache(cache,pack,[url]);
          else {
            // Simulate an untouched pre-fix download without the guard.
            const oldHtml=pack.html.replace(/<script data-cosmic-offline-input="1">[\s\S]*?<\/script>/,'');
            await cache.put(url,new Response(oldHtml,{headers:{'Content-Type':'text/html; charset=UTF-8'}}));
          }
          await CosmicOfflinePacks.ManifestStore.upsert({name,path,url,sameOriginUrl:url,packVersion:4});
        }
        if (withServiceWorker) {
          await navigator.serviceWorker.register('/sw.js');
          await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller) await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
        }
      }, withServiceWorker);
      await page.goto(origin + '/host' + (denyGamepad?'?deny':''));
      await page.locator('[data-play-offline-pack="game-a.html"]').waitFor();
      // Also cut off the server: some Chromium versions still let a service
      // worker reach loopback while the page's network is emulated as offline.
      fixtureOffline=true;
      await context.setOffline(true);
      for (const path of ['game-a.html','game-b.html']) {
        await page.locator(`[data-play-offline-pack="${path}"]`).click();
        const frameElement=page.locator('#cc-player-frame');
        await page.waitForFunction(({withServiceWorker,path})=>{
          const src=document.querySelector('#cc-player-frame')?.src||'';
          return withServiceWorker ? src.includes(path) && src.includes('cosmicOfflinePack=1') : src.startsWith('blob:');
        }, {withServiceWorker,path});
        const frame=page.frameLocator('#cc-player-frame');
        const game=frame.locator('#game');
        await game.waitFor({state:'visible'});
        assert.deepEqual(await game.evaluate(()=>{
          let nativeError;
          try { Navigator.prototype.getGamepads.call(navigator); } catch(error) { nativeError=error.name; }
          return {ready:Array.isArray(window.startupPads),nativeError,fullscreen:document.fullscreenEnabled};
        }),{ready:true,nativeError:denyGamepad?'SecurityError':undefined,fullscreen:false});
        const playerWindow=page.getByRole('dialog');
        assert.ok(await playerWindow.evaluate(el=>{
          const rect=el.getBoundingClientRect();
          return !document.fullscreenElement && rect.left>0 && rect.top>0 && rect.right<innerWidth && rect.bottom<innerHeight;
        }), 'initial player must be bounded');
        await page.getByRole('button',{name:'Fullscreen',exact:true}).click();
        await page.getByRole('button',{name:'Exit fullscreen',exact:true}).waitFor();
        await page.waitForFunction(()=>document.fullscreenElement===document.querySelector('.cc-player-window'));
        await page.getByRole('button',{name:'Exit fullscreen',exact:true}).click();
        await page.getByRole('button',{name:'Fullscreen',exact:true}).waitFor();
        // Reload via the toolbar and confirm game JS starts again offline.
        await game.evaluate(()=>delete document.documentElement.dataset.reloadReady);
        await page.getByRole('button',{name:'Reload',exact:true}).click();
        await frame.locator('html[data-reload-ready]').waitFor({state:'attached',timeout:7000});

        // Context menu suppression belongs to the game; right-button events must
        // not be swallowed by the surrounding Command Center.
        await game.click({button:'right',position:{x:40,y:40}});
        const unlockedEvents=await game.evaluate(()=>window.gameEvents);
        assert.ok(unlockedEvents.some(e=>e.type==='contextmenu'&&e.button===2),`${path}: contextmenu must reach unlocked game`);
        // A real browser input click enters pointer lock and focuses the game.
        await game.click({position:{x:40,y:40}});
        await frame.locator('#game').evaluate(el=>new Promise((resolve,reject)=>{
          if (document.pointerLockElement===el) return resolve();
          document.addEventListener('pointerlockchange',()=>document.pointerLockElement===el&&resolve(),{once:true});
          setTimeout(()=>reject(new Error('Pointer lock not acquired')),3000);
        }));
        await game.evaluate(()=>{window.gameEvents=[];});
        await page.mouse.down({button:'right'});
        await page.waitForTimeout(100);
        await page.mouse.up({button:'right'});
        await page.keyboard.press('w');
        const events=await game.evaluate(()=>window.gameEvents);
        assert.ok(events.some(e=>e.type==='mousedown'&&e.button===2&&e.buttons===2&&!e.defaultPrevented),`${path}: right press must reach game`);
        assert.ok(events.some(e=>e.type==='mouseup'&&e.button===2&&e.buttons===0),`${path}: right release must reach game`);
        assert.ok(events.some(e=>e.type==='keydown'&&e.key==='w'),`${path}: keyboard input must reach game`);
        await game.evaluate(()=>document.exitPointerLock());
        await page.locator('#cc-player-close').click();
        await frameElement.waitFor({state:'hidden'});
      }
      if(withServiceWorker){
        await page.goto(origin+'/game-b.html');
        await page.locator('html[data-reload-ready]').waitFor({state:'attached',timeout:7000});
        assert.equal(await page.locator('script[data-cosmic-offline-input="1"]').count(),1,'offline top-level launch must add exactly one input guard');
        assert.equal(await page.evaluate(()=>Array.isArray(window.startupPads)),true,'offline top-level game must poll controllers without crashing');
      }
    } finally { fixtureOffline=false; await context.close(); }
  }
  console.log('Offline Command Center input: allowed and denied gamepad policy, old and new packs, service-worker and blob launches, bounded controls, offline reload, pointer lock and keyboard passed.');
} finally { await browser?.close(); await new Promise(resolve=>server.close(resolve)); }
