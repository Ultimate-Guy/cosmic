import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=path.resolve(process.env.COSMIC_TEST_SITE || process.cwd());
let internetUnavailable=false;
let denyPacks=false;
const server=http.createServer(async(req,res)=>{
  if(internetUnavailable){req.socket.destroy();return;}
  const url=new URL(req.url,'http://localhost');
  if(denyPacks&&['/offline-packs','/offline-packs.html'].includes(url.pathname))return res.writeHead(403).end('Access denied');
  // Match Cloudflare Static Assets' production canonical URL.
  if(url.pathname==='/offline-packs.html')return res.writeHead(307,{Location:'/offline-packs'+url.search}).end();
  if(url.pathname==='/setup')return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Fixture</title>');
  if(url.pathname==='/game-fixture.html')return res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><button id=game>Playable offline fixture</button><script>game.onclick=()=>game.textContent="Input received"</script>');
  if(url.pathname.startsWith('/api/'))return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true,account:{username:'TheDevilAngel'},profile:{username:'TheDevilAngel'},notifications:[],global:{}}));
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname==='/offline-packs'?'/offline-packs.html':url.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'}).end(data);}
  catch(_){res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext();
  await context.route('https://**',route=>route.abort());
  const google='https://www.google.com/';
  // Assert the actual navigation target without depending on external access.
  await context.route(google,route=>route.fulfill({contentType:'text/html',body:'<title>Google fixture</title>'}));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const mockCloud=ctx=>ctx.route('https://cosmicv2.v75ultimate.workers.dev/api/**',route=>route.fulfill({
    json:{ok:true,profile:{username:'TheDevilAngel'},preferred_name:'Fixture',notifications:[],global:{}},
    headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}
  }));
  await mockCloud(context);
  const offlinePacksURL=url=>url.origin===origin&&['/offline-packs','/offline-packs.html'].includes(url.pathname);
  const waitForNavigation=async(page,expected,step)=>{
    try{await page.waitForURL(expected,{waitUntil:'commit',timeout:15000});}
    catch(error){throw new Error(`${step}: ended at ${page.url()}; ${error.message}`,{cause:error});}
  };
  const page=await context.newPage();
  await page.goto(origin+'/setup');
  await page.evaluate(()=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
    localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
    localStorage.setItem('cosmicOfflinePacksTourV1',JSON.stringify({seen:true,dismissed:true}));
    sessionStorage.setItem('cosmicGamesUnlocked','1');
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
  });
  await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js'});
  await page.evaluate(async()=>{
    const url=location.origin+'/game-fixture.html';
    const game=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Fixture game'},{origin:location.origin,apiOrigin:location.origin,basePath:'/',cacheAssets:true});
    const cache=await caches.open('cosmic-offline-packs-v1');
    await cache.put(url,new Response(game.blob,{headers:{'Content-Type':'text/html'}}));
    await CosmicOfflinePacks.ManifestStore.upsert({name:'Fixture game',path:'game-fixture.html',url,sameOriginUrl:url,packVersion:4});
  });
  await page.goto(origin+'/');
  const link=page.getByRole('link',{name:'Offline Packs',exact:true});
  await link.waitFor({timeout:15000});
  await page.waitForFunction(()=>document.querySelector('#cc-offline-packs-link')?.getBoundingClientRect().height>=88);
  assert.equal(await page.locator('#cc-offline-packs').count(),0,'Command Center no longer owns the installed-pack row');
  await page.waitForFunction(async()=>!!navigator.serviceWorker.controller && !!(await caches.match('/offline-packs.html')),{},{timeout:20000});
  await link.click();
  await waitForNavigation(page,'**/offline-packs','Online Offline Packs link');
  await page.getByRole('heading',{name:'Offline Packs',exact:true}).waitFor();
  await page.locator('#cc-offline-packs b').waitFor({timeout:3000});
  assert.equal(await page.locator('#cc-offline-packs').getByText('Real Geometry Dash',{exact:true}).count(),0,'uninstalled Geometry Dash has no special row');
  assert.equal(await page.getByRole('link',{name:'Install Geometry Dash'}).count(),0);
  const wav=Buffer.alloc(32044);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  assert.equal(await page.locator('#cc-music-packs input[type=file]').count(),0,'Offline Packs never offers a download form');
  await page.getByRole('link',{name:'Download in Cosmic Studio'}).click();
  await waitForNavigation(page,'**/cosmic-studio.html#offline-music','Studio installer link');
  assert.equal(await page.locator('#offline .num').textContent(),'1A');
  assert.equal(await page.locator('#offline + #offline-music .num').textContent(),'1B');
  const form=page.locator('#studio-music-install');
  await form.getByLabel('Pack name').fill('Saved album');
  await form.getByLabel('Audio files').setInputFiles({name:'Broken.wav',mimeType:'audio/wav',buffer:Buffer.from('Not audio')});
  await form.getByRole('button',{name:'Download Music Pack'}).click();
  await page.getByText(/could not read/).waitFor();
  await form.getByLabel('Audio files').setInputFiles([{name:'Track one.wav',mimeType:'audio/wav',buffer:wav},{name:'Track two.wav',mimeType:'audio/wav',buffer:wav}]);
  await form.getByRole('button',{name:'Download Music Pack'}).click();
  await page.getByText('Music pack saved on this device.',{exact:true}).waitFor();
  await page.locator('#studio-music-list').getByText('Saved album',{exact:true}).waitFor();
  await page.locator('#offline-music').getByRole('link',{name:'Open Offline Packs'}).click();
  await waitForNavigation(page,'**/offline-packs#cc-music-packs','Studio return to saved music');
  await page.locator('#cc-music-packs').getByText('Saved album',{exact:true}).waitFor();
  // Disconnect with an already-open dashboard, then click the button.
  await page.goto(origin+'/');
  await link.waitFor();
  await page.evaluate(()=>localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:true,type:'blank'})));
  await page.waitForFunction(async()=>{
    const cache=await caches.open('cosmic-command-center-v1');
    return !!navigator.serviceWorker.controller&&!!await cache.match('/offline-packs');
  });
  await page.evaluate(async()=>{
    const cache=await caches.open('cosmic-command-center-v1');
    await cache.delete('/offline-packs.html'); // Exercise the canonical cache key on its own.
  });
  // The dashboard is already loaded. Install the popup fixture in this
  // document, not just in documents created by later navigations.
  const blockPopup=()=>{
    if(window===window.top){const open=window.open;window.open=(...args)=>window.allowTestPopup?open.apply(window,args):null;}
  };
  await page.evaluate(blockPopup);
  await page.addInitScript(blockPopup);
  internetUnavailable=true;
  // The test server drops all requests. Signal the network change in the
  // current page without Chromium's request emulation affecting the worker.
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false});
    window.dispatchEvent(new Event('offline'));
  });
  // The offline event redraws the dashboard. Wait for the new link before
  // activating it, so a rerender cannot swallow a click mid-gesture.
  await page.locator('.cc-offline-banner').waitFor();
  await link.click();
  await waitForNavigation(page,offlinePacksURL,'Offline Packs click after disconnection');
  const retry=page.getByRole('button',{name:'Open offline cloak'});
  await retry.waitFor();
  assert.ok(offlinePacksURL(new URL(page.url())),'a blocked popup keeps Cosmic open');
  await page.evaluate(()=>{window.allowTestPopup=true;});
  const popupPromise=page.waitForEvent('popup');
  await retry.click();
  const retryPopup=await popupPromise;
  await retryPopup.locator('#cosmic-frame').waitFor();
  assert.equal(retryPopup.url(),'about:blank');
  await retryPopup.frameLocator('#cosmic-frame').getByRole('heading',{name:'Offline Packs',exact:true}).waitFor();
  await waitForNavigation(page,google,'Google handoff after offline popup retry');
  await retryPopup.close();
  await page.close();
  // Simulate Wi-Fi that is connected without Internet access. The service
  // worker, not the browser's connection indicator, detects the failed load.
  await context.addInitScript(()=>Object.defineProperty(Navigator.prototype,'onLine',{configurable:true,get:()=>true}));
  // Cold opens load the cached Cosmic destination before handing the original
  // tab off to Google. The cloak itself never needs to load online Entry.
  for(const [mode,target] of [['blank','/'],['blob','/offline-packs']]){
    const opener=await context.newPage();
    await opener.addInitScript(mode=>{
      if(window===window.top){localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:true,type:mode}));localStorage.setItem('savedCloak','canvas');}
    },mode);
    const opened=opener.waitForEvent('popup');
    await opener.goto(origin+target);
    const cloaked=await opened;
    await cloaked.locator('#cosmic-frame').waitFor();
    assert.match(cloaked.url(),mode==='blank'?/^about:blank$/:/^blob:/);
    await cloaked.waitForFunction(()=>document.title==='Canvas LMS');
    const inside=cloaked.frameLocator('#cosmic-frame');
    if(mode==='blank')await inside.getByRole('link',{name:'Offline Packs',exact:true}).click();
    await inside.getByRole('heading',{name:'Offline Packs',exact:true}).waitFor();
    assert.equal(await inside.locator('html').getAttribute('data-cosmic-cached-offline'),'1');
    const cloakedMusic=inside.locator('#cc-music-packs');
    await cloakedMusic.getByText('Saved album',{exact:true}).waitFor();
    if(mode==='blob'){
      await cloakedMusic.getByRole('button',{name:'Play',exact:true}).click();
      await cloaked.frames().find(frame=>frame.parentFrame()===cloaked.mainFrame()).waitForFunction(
        ()=>document.querySelector('#cc-music-packs audio')?.currentTime>0
      );
      assert.ok(await cloakedMusic.locator('audio').evaluate(audio=>audio.currentTime>0),'saved audio plays inside an offline cloak');
    }
    await waitForNavigation(opener,google,'Google handoff after '+mode+' cold open');
    assert.equal(context.pages().length,2,'the cloaked iframe does not relaunch Auto Cloak');
    await inside.locator('html').evaluate(()=>localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'})));
    await cloaked.close();
    await opener.close();
  }
  // A new tab has no Entry sessionStorage: the stored account and narrowly
  // cached Offline Packs page must suffice without visiting Music or Studio.
  const cold=await context.newPage();
  const coldOpened=cold.waitForEvent('popup');
  await cold.goto(origin+'/');
  const offlinePopup=await coldOpened;
  const offline=await (await offlinePopup.locator('#cosmic-frame').elementHandle()).contentFrame();
  await offline.getByRole('link',{name:'Offline Packs',exact:true}).click();
  await offline.waitForURL(offlinePacksURL);
  assert.equal(await offline.locator('html').getAttribute('data-cosmic-cached-offline'),'1');
  assert.equal(context.pages().length,2,'a cached username cannot grant the owner opt-out offline');
  const music=offline.locator('#cc-music-packs');
  assert.equal(await music.locator('input[type=file]').count(),0);
  assert.equal(await music.getByRole('link',{name:'Download in Cosmic Studio'}).isVisible(),false);
  await music.getByRole('button',{name:'Play',exact:true}).click();
  await offline.waitForFunction(()=>document.querySelector('.cc-music-player audio').currentTime>.25);
  await music.getByLabel('Track',{exact:true}).selectOption({label:'Track two.wav'});
  await offline.waitForFunction(()=>document.querySelector('.cc-music-player audio').currentTime>.25);
  await offline.locator('[data-play-offline-pack="game-fixture.html"]').click();
  const game=offline.frameLocator('#cc-player-frame').locator('#game');
  await game.click();assert.equal(await game.textContent(),'Input received');
  assert.equal(await music.locator('audio').evaluate(audio=>audio.paused),true,'launching a game pauses music');
  await offline.locator('#cc-player-close').click();
  offlinePopup.once('dialog',dialog=>dialog.accept());
  await music.getByRole('button',{name:'Remove',exact:true}).click();
  await music.getByText('Music pack removed.',{exact:true}).waitFor();
  await offline.goto(offline.url(),{waitUntil:'domcontentloaded'});
  await offline.getByText('No offline music packs saved yet.').waitFor();
  // The music list and game manifest hydrate independently on a cold reload.
  await offline.locator('[data-play-offline-pack="game-fixture.html"]').waitFor();
  assert.equal(await offline.locator('[data-play-offline-pack]').count(),1,'music removal does not delete installed games');
  await offlinePopup.close();
  await cold.close();
  const direct=await context.newPage();
  const directOpened=direct.waitForEvent('popup');
  await direct.goto(origin+'/offline-packs');
  const directPopup=await directOpened;
  const innerDirect=await (await directPopup.locator('#cosmic-frame').elementHandle()).contentFrame();
  await innerDirect.locator('[data-play-offline-pack="game-fixture.html"]').waitFor();
  assert.equal(await innerDirect.locator('html').getAttribute('data-cosmic-cached-offline'),'1');
  internetUnavailable=false;
  denyPacks=true;
  await context.setOffline(false);
  const denied=await innerDirect.goto(origin+'/offline-packs');
  assert.equal(denied.status(),403,'an online denial takes precedence over the cached page');
  assert.deepEqual(await innerDirect.evaluate(async()=>{
    const cache=await caches.open('cosmic-command-center-v1');
    return Promise.all(['/offline-packs','/offline-packs.html'].map(async path=>!!(await cache.match(path))));
  }),[false,false],'the denial evicts both cached aliases');
  const unprepared=await browser.newContext({serviceWorkers:'block'});
  await unprepared.route('https://**',route=>route.abort());
  await mockCloud(unprepared);
  const notCached=await unprepared.newPage();
  await notCached.goto(origin+'/setup');
  await notCached.evaluate(()=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
    localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
    sessionStorage.setItem('cosmicGamesUnlocked','1');
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
  });
  await notCached.goto(origin+'/');
  const unpreparedLink=notCached.getByRole('link',{name:'Offline Packs',exact:true});
  await unpreparedLink.waitFor();
  await unprepared.setOffline(true);
  await unpreparedLink.click();
  await notCached.getByText(/Offline Packs isn’t ready on this device/).waitFor();
  assert.equal(notCached.url(),origin+'/','an unprepared browser stays on the dashboard instead of crashing');
  await unprepared.close();
  console.log('Offline Packs: connection loss before click, canonical cold reopen, cached reload, offline Blank/Blob cloak, Google handoff and popup retry, real local audio, game input, unprepared browser, and live denial passed.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
