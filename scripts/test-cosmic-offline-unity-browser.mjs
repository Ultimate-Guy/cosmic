// Synthetic legacy Unity-style loader: build and launch in the real Command
// Center with the network disabled. This is not a real Unity game or provider.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const assets=new Map([
  ['/derby/index.html', ['text/html', `<!doctype html><html><head><base href="/derby/"><script>
window.fileMergerConfig={files:[{name:'RSD 1.data.unityweb',parts:2}],basePath:'Build/'};
window.config={unityWebglBuildUrl:'Build/RSD 1.json'};
</script><script src="merge.js"></script></head><body><script src="master-loader.js"></script></body></html>`]],
  ['/derby/merge.js', ['text/javascript', `window.originalFetch=window.fetch;window.partsReady=new Promise((resolve,reject)=>document.addEventListener('DOMContentLoaded',async()=>{try{const out=[];for(let i=1;i<=2;i++){const r=await window.originalFetch('Build/RSD 1.data.unityweb.part'+i);if(!r.ok)throw Error('missing part');out.push((await r.arrayBuffer()).byteLength);}resolve(out);}catch(e){reject(e);}}));`]],
  ['/derby/master-loader.js', ['text/javascript', `var scripts=document.getElementsByTagName('script'),root=scripts[scripts.length-1].src.split('master-loader.js')[0];var s=document.createElement('script');s.src='poki-sdk.js';s.onload=function(){var l=document.createElement('script');l.src=root+'unity.js';document.body.appendChild(l)};document.body.appendChild(s);`]],
  ['/derby/unity.js', ['text/javascript', `Promise.all([PokiSDK.init(),fetch(window.config.unityWebglBuildUrl).then(r=>r.json()),window.partsReady]).then(([,manifest,parts])=>{if(parts.join(',')!=='70000,70000'||manifest.dataUrl!=='RSD 1.data.unityweb')throw Error('bad pack');document.body.innerHTML='<button id="play" disabled>Play</button><output id="status">loading offline SDK</output>';window.GD_OPTIONS={onEvent:event=>{if(event.name==='SDK_GAME_START')window.sdkResumed=true;}};const sdk=document.createElement('script');sdk.src='js/main.min.js?//html5.api.gamedistribution.com/main.min.js';sdk.onload=()=>{const play=document.getElementById('play');document.getElementById('status').textContent='ready offline';play.disabled=false;play.onclick=async()=>{window.sdkResumed=false;await gdsdk.showAd(gdsdk.AdType.Interstitial);if(window.sdkResumed)document.getElementById('status').textContent='playing offline';};};document.head.appendChild(sdk);}).catch(e=>{document.body.textContent='FAILED '+e.message});`]],
  ['/derby/Build/RSD 1.json', ['application/json', JSON.stringify({dataUrl:'RSD 1.data.unityweb',wasmCodeUrl:'code.unityweb',wasmFrameworkUrl:'framework.unityweb'})]],
  ['/derby/Build/RSD 1.data.unityweb.part1', ['application/octet-stream', Buffer.alloc(70000,1)]],
  ['/derby/Build/RSD 1.data.unityweb.part2', ['application/octet-stream', Buffer.alloc(70000,2)]],
  ['/derby/Build/code.unityweb', ['application/octet-stream', 'synthetic code']],
  ['/derby/Build/framework.unityweb', ['application/octet-stream', 'synthetic framework']]
]);
const refreshPath = 'pages/lessons/Snow%20Rider%203D/index.html';
assets.set('/'+decodeURIComponent(refreshPath), assets.get('/derby/index.html'));
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/setup')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Test setup</title>');
  if(url.pathname==='/host')return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><body data-offline-packs-page><script defer src="/scripts/cosmic-offline-packs.js"></script><script defer src="/scripts/cosmic-command-center.js"></script><div id="cc-root"></div>');
  const asset=assets.get(decodeURIComponent(url.pathname));
  if(asset)return res.writeHead(200,{'content-type':asset[0]}).end(asset[1]);
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'})[path.extname(file)]||'application/octet-stream'}).end(data);}catch{return res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext();const page=await context.newPage();
  await page.goto(origin+'/setup');await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js'});
  const stats=await page.evaluate(async()=>{
    localStorage.setItem('cosmicAutoCloakPromptV3','true');localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false}));
    await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const url=location.origin+'/derby/index.html';
    const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Synthetic Derby'},{origin:location.origin,apiOrigin:location.origin,basePath:'/',cacheAssets:true});
    const cache=await caches.open('cosmic-offline-packs-v1');
    const installedAssets=await CosmicOfflinePacks.saveOfflinePackCache(cache,pack,[url]);
    await CosmicOfflinePacks.ManifestStore.upsert({name:'Synthetic Derby',path:'derby/index.html',url,sameOriginUrl:url,assets:installedAssets,packVersion:CosmicOfflinePacks.PACK_VERSION});
    return {urls:pack.cachedUrls,cached:pack.cacheEntries.length};
  });
  assert.ok(stats.urls.some(url=>url.includes('RSD%201.json')),'manifest with spaces bundled');
  assert.equal(stats.cached,2,'large split files use real pack cache');
  await page.goto(origin+'/host');await page.locator('[data-play-offline-pack="derby/index.html"]').waitFor();
  await context.setOffline(true);await page.locator('[data-play-offline-pack="derby/index.html"]').click();
  const game=page.frameLocator('#cc-player-frame');
  await game.getByText('ready offline').waitFor({timeout:15000});
  assert.equal(await game.locator('#status').innerText(),'ready offline');
  await game.locator('#play').click();await game.getByText('playing offline').waitFor();assert.equal(await game.locator('#status').innerText(),'playing offline');
  // An older affected download refreshes in place when opened online.
  await page.locator('#cc-player-close').click();
  await context.setOffline(false);
  await page.evaluate(async path=>{
    const url=new URL('/'+path,location.origin).href;
    const cache=await caches.open('cosmic-offline-packs-v1');
    await cache.put(url,new Response('<html>Outdated pack</html>',{headers:{'Content-Type':'text/html','X-Cosmic-Pack-Entry':'1'}}));
    await CosmicOfflinePacks.ManifestStore.upsert({name:'Snow Rider fixture',path,url,sameOriginUrl:url,packVersion:4});
    localStorage.setItem('offline-unity-fixture-save','keep this save');
  },refreshPath);
  await page.reload();
  const repairedRow=page.locator(`[data-play-offline-pack="${refreshPath}"]`);
  await repairedRow.click();
  await game.getByText('ready offline').waitFor({timeout:15000});
  assert.deepEqual(await page.evaluate(path=>({version:CosmicOfflinePacks.ManifestStore.findSync({path}).packVersion,save:localStorage.getItem('offline-unity-fixture-save')}), refreshPath),{version:7,save:'keep this save'});
  await page.locator('#cc-player-close').click();
  await context.setOffline(true);
  await repairedRow.click();
  await game.getByText('ready offline').waitFor({timeout:15000});
  await game.locator('#play').click();
  await game.getByText('playing offline').waitFor();
  // An evicted payload cannot silently open an incomplete game or a live URL.
  await page.locator('#cc-player-close').click();
  const evicted=await page.evaluate(async path=>{
    const cache=await caches.open('cosmic-offline-packs-v1');
    const key=CosmicOfflinePacks.ManifestStore.findSync({path}).assets.find(url=>url.includes('/__cosmic_offline_pack__/'));
    return {key,deleted:await cache.delete(key)};
  },refreshPath);
  assert.ok(evicted.deleted);
  await repairedRow.click();
  await page.getByText(/some saved files.*are missing/i).waitFor();
  assert.equal(await page.locator('#cc-offline-player').evaluate(el=>el.classList.contains('show')),false);
  await context.setOffline(false);
  // An explicit pack navigation must never fall through to the live game.
  const uncached=await context.newPage();
  const uncachedResponse=await uncached.goto(origin+'/host?cosmicOfflinePack=1');
  assert.equal(uncachedResponse.status(),503);
  await uncached.getByRole('heading',{name:'Offline pack missing'}).waitFor();
  await uncached.close();
  await repairedRow.click();
  await game.getByText('ready offline').waitFor({timeout:15000});
  assert.equal(await page.evaluate(()=>localStorage.getItem('offline-unity-fixture-save')),'keep this save');
  await page.locator('#cc-player-close').click();
  await context.setOffline(true);
  await repairedRow.click();
  await game.getByText('ready offline').waitFor({timeout:15000});
  await context.close();
  console.log('Synthetic split Unity-style pack: dynamic SDK, spaced manifest, cache-backed parts, targeted refresh, evicted-file repair, save preservation and Command Center offline play passed.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
