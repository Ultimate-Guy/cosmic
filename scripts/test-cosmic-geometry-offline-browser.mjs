// Real, pinned Webport shell and binary fixtures only; no online game visit.
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright-core';
import {attachLiveSession} from './cosmic-live-session.mjs';

const shell=process.env.GEOMETRY_SHELL_FIXTURE, payload=process.env.GEOMETRY_PAYLOAD_FIXTURE;
const live=process.env.COSMIC_GEOMETRY_OFFLINE_LIVE==='1';
assert.ok(live||(shell&&payload),'Set GEOMETRY_SHELL_FIXTURE and GEOMETRY_PAYLOAD_FIXTURE to the pinned source checkouts');
const revision=(await readFile('.github/source-release/geometry-dash-commit','utf8')).trim();
const env={SOURCE:'geometry-dash',SOURCE_COMMIT:revision,SOURCE_RELEASE:'fixture-v1',SOURCE_PATHS:'["index.html","sw.js"]'};
if(!live)globalThis.fetch=async url=>{
 const source=new URL(url);
 assert.equal(source.origin,'https://raw.githubusercontent.com');
 assert.ok(source.pathname.startsWith('/Ultimate-Guy/Geometry-Dash-Webport/'+revision+'/'));
 return new Response(await readFile(resolve(shell,source.pathname.split('/').pop())));
};
let games, clientScript, audioScript, geometryLaunch;
const studio=live?null:http.createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname;
 if(path==='/geometry-launch-fixture'){
  const response=geometryLaunch({});
  return res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());
 }
 if(path.startsWith('/api/'))return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({ok:true,profile:{username:'TheDevilAngel'},notifications:[],global:{}}));
 try{
  const file=resolve('.'+path);
  if(!file.startsWith(process.cwd()+'/'))return res.writeHead(404).end();
  const type=path.endsWith('.html')?'text/html':path.endsWith('.js')?'text/javascript':path.endsWith('.json')?'application/json':'text/plain';
  const body=path==='/scripts/cosmic-offline-packs.js'?clientScript:path==='/scripts/cosmic-game-audio.js'?audioScript:await readFile(file);
  res.writeHead(200,{'content-type':type}).end(body);
 }catch(_){res.writeHead(404).end();}
});
const server=live?null:http.createServer(async(req,res)=>{
 try{
  if(req.url.startsWith('/offline-install?studio=')&&req.headers['sec-fetch-dest']==='iframe')assert.equal(req.headers['sec-fetch-site'],'same-site');
  const url=new URL(req.url,'http://127.0.0.1:'+server.address().port);
  const response=await games.fetch(new Request(url),env);
  let body=await response.text();
  if(url.pathname==='/sw.js' && url.searchParams.has('legacy-fixture'))body=body.replace(/const key = [^\n]+;/,'const key = base;');
  res.writeHead(response.status,Object.fromEntries(response.headers)).end(body);
 }catch(error){res.writeHead(500).end(error.message);}
});
const listen=server=>new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
if(server)await Promise.all([listen(server),listen(studio)]);
const origin=live?'https://cosmic-source-geometry-dash.v75ultimate.workers.dev':'http://127.0.0.1:'+server.address().port;
const studioOrigin=live?'https://cosmicv2.v75ultimate.workers.dev':'http://127.0.0.1:'+studio.address().port;
if(!live){
 const source=(await readFile('.github/source-release/games.mjs','utf8')).replace('https://cosmicv2.v75ultimate.workers.dev',studioOrigin);
 ({default:games}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64')));
 clientScript=(await readFile('scripts/cosmic-offline-packs.js','utf8')).replaceAll('https://cosmic-source-geometry-dash.v75ultimate.workers.dev',origin);
 audioScript=(await readFile('scripts/cosmic-game-audio.js','utf8')).replaceAll('https://cosmic-source-geometry-dash.v75ultimate.workers.dev',origin);
 const workerSource=await readFile('worker.js','utf8');
 const launchSource=workerSource.slice(workerSource.indexOf('function geometryCosmicShell('),workerSource.indexOf('// These game documents belong to their original hosts'));
 // Use the exact production outer shell with the installed pinned assets as its
 // local game source. Never send account data to the isolated origin.
 geometryLaunch=runInNewContext(launchSource.replace('/play/v5','/play/v5?offline=1')+';geometryCosmicShell',{
  Response,crypto,base64url:bytes=>Buffer.from(bytes).toString('base64url'),COSMIC_SOURCE_ORIGINS:{geometry:origin}
 });
}
const profile=await mkdtemp(tmpdir()+'/cosmic-geometry-');
let context;
try{
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle']});
 if(live)await attachLiveSession(context,studioOrigin,process.env.COSMIC_ENTRY_ACCESS_CODE);
 const downloads=new Set(),fallback=new Set();let online=true, payloadRequests=0;
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(!online)return route.abort();
  if(url.hostname==='cosmicv2.v75ultimate.workers.dev'&&url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,profile:{username:'TheDevilAngel'},preferred_name:'Fixture',notifications:[]},headers:{'access-control-allow-origin':studioOrigin,'access-control-allow-credentials':'true'}});
  if(url.origin===origin||url.origin===studioOrigin)return route.continue();
  const match=url.pathname.match(/\/(gd_assets\.json|payload\/(?:data|loader|wasm)-[0-9a-f]{24}\.gz)$/);
  if(!match)return route.abort();
  // Force a CDN failure to prove the pinned mirror is used instead.
  if(url.hostname==='cdn.jsdelivr.net' && (match[1]==='gd_assets.json'||match[1].includes('wasm-'))){fallback.add(match[1]);return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}});}
  assert.match(url.pathname,/4fd7c3c3176cf4063174cc467135772231c847c6/);
  downloads.add(match[1]);payloadRequests++;
  return live?route.continue():route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path:resolve(payload,match[1])});
 });
 const page=context.pages()[0];
 page.on('pageerror',error=>console.error('Installer JavaScript error:',error.message));
 await page.exposeFunction('packStatus',text=>{if(!/^Saving/.test(text)||/^Saving (?:1|20|40|60|79) of /.test(text))console.log(text);});
 const installUrl=studioOrigin+'/cosmic-studio.html#offline';
 const pageStatus='#pack-status';
 const studioCard=page.locator('#pack-list .item').filter({hasText:'Real Geometry Dash'});
 await page.addInitScript(({studioOrigin})=>{
  if(location.origin!==studioOrigin)return;
  localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'fixture'}));
  localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({type:'blank',enabled:false}));
  localStorage.setItem('cosmicOfflinePacksTourV1',JSON.stringify({seen:true,dismissed:true}));
  sessionStorage.setItem('cosmicGamesUnlocked','1');
  sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
 },{studioOrigin});
 const start=await page.goto(installUrl);assert.equal(start.status(),200);
 const studioPageUrl=page.url();
 await page.locator('#pack-search').fill('Real Geometry Dash');
 await page.evaluate(selector=>{const status=document.querySelector(selector);new MutationObserver(()=>packStatus(status.textContent)).observe(status,{childList:true});},pageStatus);
 await page.waitForFunction(()=>Array.from(document.querySelector('#pack-game').options).some(x=>x.value==='https://gd-webport.pages.dev/'));
 await page.locator('#pack-game').selectOption('https://gd-webport.pages.dev/');
 assert.equal(downloads.size,0,'selecting the game does not start a download');
 await page.getByRole('button',{name:'Install offline pack'}).click();
 try{await studioCard.waitFor({timeout:240000});}
 catch(error){console.error(await page.locator(pageStatus).innerText());throw error;}
 assert.equal(downloads.size,80,'manifest plus all 79 verified-size payloads');
 assert.equal(fallback.size,2);
 assert.equal(page.url(),studioPageUrl,'installation never navigates away from the Studio page');
 assert.equal(context.pages().length,1,'installation never opens a second tab');
 assert.equal(await page.locator('iframe[title="Geometry Dash offline storage"]').count(),0,'the completed background installer is removed');
 const play='/play/v5?offline=1';
 const total=[...downloads].filter(x=>x!== 'gd_assets.json').length;
 let card;
 {
  await studioCard.getByRole('button',{name:'Open in Command Center'}).click();
  card=page.locator('#cc-offline-packs article').filter({hasText:'Real Geometry Dash'});
  await page.waitForFunction(()=>{
   const row=document.querySelector('#cc-offline-packs article');
   const count=document.querySelector('#cc-offline-pack-count');
   return row?.innerText.includes('Real Geometry Dash') && row.innerText.includes('285.8 MB') &&
    count?.innerText.includes('(1)') && getComputedStyle(row).visibility==='visible';
  });
  // The Studio link opens its normal card/player. Close before the cold boot.
  await page.locator('#cc-offline-player.show').waitFor();
  await page.locator('#cc-player-close').click();
  if(!live){
   // The fixture-only migration case drops the manifest record, not the source
   // cache. Production keeps the already-verified test session for cold play.
   const beforeAdoption=payloadRequests;
   await page.evaluate(()=>CosmicOfflinePacks.ManifestStore.remove('https://gd-webport.pages.dev/'));
   await page.reload();
   await card.waitFor();
   assert.equal(payloadRequests,beforeAdoption,'adopting an existing install does not fetch its payloads again');
   const probe=await context.newPage();
   await probe.goto(origin+'/__cosmic_revision');
   await probe.evaluate(async()=>{
    localStorage.setItem('fixtureSave','retained');
    const legacy='/sw.js?legacy-fixture=1';
    const registration=await navigator.serviceWorker.register(legacy,{updateViaCache:'none'});
    const worker=[registration.installing,registration.waiting,registration.active].find(item=>item?.scriptURL===location.origin+legacy);
    if(!worker)throw new Error('Could not activate the legacy fixture worker');
    if(worker.state!=='activated')await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(new Error('Legacy worker did not activate')),8000);
     worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timeout);resolve();}});
     if(worker.state==='activated'){clearTimeout(timeout);resolve();}
    });
    const assets=await caches.open('gdwasm-assets');
    const key='/__cosmic_gd_offline_manifest';
    const manifest=await (await assets.match(key)).json();
    const shell=await caches.open('gd-shell-cosmic-v5');
    await shell.put('/play/v5?offline=1',await shell.match(manifest.cosmicShell));
    await shell.delete(manifest.cosmicShell);
    delete manifest.cosmicShell;
    delete manifest.cosmicRevision;
    await assets.put(key,Response.json(manifest));
   });
   const packPath='https://gd-webport.pages.dev/';
   await page.waitForFunction(path=>!!CosmicOfflinePacks.ManifestStore.findSync({path}),packPath);
   env.SOURCE_RELEASE='fixture-v2';
   await page.reload();
   await page.waitForFunction(path=>!!CosmicOfflinePacks.ManifestStore.findSync({path})?.upgradedAt,packPath,{timeout:60000});
   const installed=await probe.evaluate(async()=>{
    const cache=await caches.open('gdwasm-assets');
    const manifest=await (await cache.match('/__cosmic_gd_offline_manifest')).json();
    const worker=(await navigator.serviceWorker.getRegistration('/')).active;
    return {revision:manifest.cosmicRevision,save:localStorage.getItem('fixtureSave'),workerRelease:new URL(worker.scriptURL).searchParams.get('release')};
   });
   assert.deepEqual(installed,{revision:'fixture-v2',save:'retained',workerRelease:'fixture-v2'},'the automatic shell update retained the live pack and its saves');
   assert.equal(payloadRequests,beforeAdoption+1,'a shell-only update checks the manifest without redownloading the 79 saved payloads');
   await probe.goto(studioOrigin+'/geometry-launch-fixture');
   const speaker=probe.getByRole('button',{name:'Mute game sound',exact:true});
   const innerSpeaker=probe.frameLocator('#geometry-frame').locator('#cosmic-gd-mute');
   await speaker.click();
   assert.equal(await speaker.getAttribute('aria-pressed'),'true');
   const onlineGame=await (await probe.locator('#geometry-frame').elementHandle()).contentFrame();
   await onlineGame.waitForFunction(()=>document.querySelector('#cosmic-gd-mute')?.getAttribute('aria-pressed')==='true',null,{timeout:10000});
   assert.equal(await innerSpeaker.isVisible(),false,'online Geometry exposes one speaker in the Cosmic toolbar');
   await speaker.click();
   assert.equal(await speaker.getAttribute('aria-pressed'),'false');
   await probe.close();
  }
 }
 const storageProbe=await context.newPage();
 await storageProbe.goto(origin+'/__cosmic_revision');
 // The storage audit opens a second tab. Trusted click/fullscreen activation
 // belongs to the foreground Offline Packs tab, including in live Chromium.
 await page.bringToFront();
 online=false;await context.setOffline(true);
 const loaded=page.waitForResponse(response=>response.url()===origin+play && response.request().isNavigationRequest());
 await card.getByRole('button',{name:'Play',exact:true}).click();
 assert.ok((await loaded).fromServiceWorker(),'the normal Play button opens the saved shell offline');
 const frame=page.locator('#cc-player-frame');
 let game=await (await frame.elementHandle()).contentFrame();
 await page.frameLocator('#cc-player-frame').locator('body.playing').waitFor({timeout:125000});
 await game.waitForFunction(()=>window.__gdGotFrame===true&&document.body.classList.contains('playing'),null,{timeout:125000}).catch(async error=>{
  console.error({body:(await game.locator('body').innerText()).slice(0,1500)});throw error;
 });
 if(!live){
  // Drive the pinned WASM game, not a synthetic save. Use a fresh local test
  // profile, then compare the real game manager file before and after playing.
  const tap=async(x,y)=>{
   const box=await game.locator('#canvas').boundingBox();
   assert.ok(box);
   await page.mouse.click(box.x+box.width*x,box.y+box.height*y,{delay:160});
  };
  const savedProfile=frame=>frame.evaluate(async()=>{
   const req=indexedDB.open('gdwasm_saves',1);
   const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
   try{
    const read=db.transaction('files','readonly').objectStore('files').get('AppData/CCGameManager.dat');
    const bytes=await new Promise((resolve,reject)=>{read.onsuccess=()=>resolve(read.result);read.onerror=()=>reject(read.error);});
    return bytes?Array.from(new Uint8Array(bytes)):null;
   }finally{db.close();}
  });
  const before=await savedProfile(game);
  // The first tap can unlock the canvas/audio before the notice accepts input.
  await tap(.5,.733);
  await page.waitForTimeout(350);
  await tap(.5,.733);
  await page.waitForTimeout(550);
  await tap(.5,.48); // Main Play button
  await page.waitForTimeout(1500); // Menu animation before the level can receive a tap.
  await tap(.5,.31); // Stereo Madness
  await game.waitForFunction(()=>window.gdInLevel===true,null,{timeout:15000}).catch(async error=>{
   if(process.env.COSMIC_GEOMETRY_DIAG==='1')await page.screenshot({path:'/tmp/cosmic-gd-roundtrip-timeout.png'});
   throw error;
  });
  await game.evaluate(()=>{window.__gdTestStartFrame=Module._gd_frames_get();});
  await game.waitForFunction(()=>Module._gd_frames_get()-window.__gdTestStartFrame>220,null,{timeout:30000});
  await page.keyboard.press('Escape');
  await game.locator('#saveBtn').waitFor({timeout:10000});
  await tap(.58,.595); // Exit to the level selection menu.
  await game.waitForFunction(()=>window.gdInLevel===false,null,{timeout:10000});
  let committed;
  for(let attempt=0;attempt<30;attempt++){
   committed=await savedProfile(game);
   if(committed?.length && (!before || committed.length!==before.length || committed.some((byte,index)=>byte!==before[index])))break;
   await page.waitForTimeout(250);
  }
  assert.ok(committed?.length,'autosave persisted a native profile');
  assert.notDeepEqual(committed,before,'leaving the run automatically committed changed progress');
  await game.locator('#saveBtn').click();
  await game.locator('#cosmic-gd-save-status[data-state="saved"]').waitFor({timeout:15000}).catch(async error=>{
   console.error('Manual save result:',await game.locator('#cosmic-gd-save-status').getAttribute('data-state'));
   throw error;
  });
  const expected=await savedProfile(game);
  await page.locator('#cc-player-close').click();
  await card.getByRole('button',{name:'Play',exact:true}).click();
  await page.frameLocator('#cc-player-frame').locator('body.playing').waitFor({timeout:125000});
  game=await (await frame.elementHandle()).contentFrame();
  const restored=await game.evaluate(()=>Array.from(Module.FS.readFile('/AppData/CCGameManager.dat')));
  assert.deepEqual(restored,expected,'reopening offline restored the same real profile into the game filesystem');
  console.log('Geometry Dash native gameplay save: autosave changed the profile, the manual save committed, and offline reopen restored the committed bytes.');
 }
 // The canvas must fit between the outer play toolbar and the inner game
 // toolbar without cropping or stretching at either desktop or mobile sizes.
 const originalViewport=page.viewportSize();
 const fullscreen=page.locator('#cc-player-fullscreen');
 await fullscreen.click();
 await page.waitForFunction(()=>document.fullscreenElement?.classList.contains('cc-player-window'),null,{timeout:10000}).catch(async error=>{
  const fullscreenState=await page.evaluate(()=>({focused:document.hasFocus(),hidden:document.hidden,enabled:document.fullscreenEnabled,element:document.fullscreenElement?.id||null}));
  console.error('Offline game rendered, but the fullscreen request did not complete:',fullscreenState);
  throw error;
 });
 for(const viewport of [{width:1366,height:768},{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(viewport);
  await game.waitForFunction(()=>{
   const canvas=document.querySelector('#canvas'), stage=document.querySelector('#stage');
   const c=canvas.getBoundingClientRect(), s=stage.getBoundingClientRect();
   return c.width>0 && c.height>0 && Math.abs(c.width/c.height-16/9)<0.015 &&
     c.top>=Math.max(0,s.top)-1 && c.left>=Math.max(0,s.left)-1 &&
     c.bottom<=Math.min(innerHeight,s.bottom)+1 && c.right<=Math.min(innerWidth,s.right)+1 &&
     Math.abs(c.width-Math.min(s.width,s.height*16/9))<2;
  },null,{timeout:5000});
 }
 if(originalViewport)await page.setViewportSize(originalViewport);
 await fullscreen.click();
 await page.waitForFunction(()=>!document.fullscreenElement);
 {
  const mute=page.locator('#cc-player-mute');
  await mute.waitFor();
  assert.equal(await game.locator('#cosmic-gd-mute').isVisible(),false,'embedded Geometry uses the single host speaker');
  await mute.click();
  await game.waitForFunction(()=>document.querySelector('#cosmic-gd-mute').getAttribute('aria-pressed')==='true');
  await mute.click();
  await game.waitForFunction(()=>document.querySelector('#cosmic-gd-mute').getAttribute('aria-pressed')==='false');
  if(!live)assert.equal(await game.evaluate(()=>localStorage.getItem('fixtureSave')),'retained');
  await game.evaluate(()=>localStorage.setItem('fixtureSave','retained'));
  await page.locator('#cc-player-close').click();
  await card.getByRole('button',{name:'Remove'}).click();
  await card.waitFor({state:'detached',timeout:20000});
  await page.reload();
  await page.locator('#cc-offline-packs').waitFor();
  assert.equal(await card.count(),0,'removed pack does not reappear offline');
  const removedState=await storageProbe.evaluate(async()=>({
   save:localStorage.getItem('fixtureSave'),
   installed:!!await (await caches.open('gdwasm-assets')).match('/__cosmic_gd_offline_manifest'),
   shells:(await (await caches.open('gd-shell-cosmic-v5')).keys()).filter(key=>new URL(key.url).searchParams.get('offline')==='1').length
  }));
  assert.equal(removedState.installed,false,'the isolated manifest was removed too');
  assert.equal(removedState.shells,0,'the isolated shell was removed too');
  assert.equal(removedState.save,'retained','removal preserves game-origin saves');

 }
 console.log(`Real Geometry Dash installed ${total} payloads in Cosmic Studio without opening a separate page or tab and rendered its first frame on a disconnected cold boot.`);
}catch(error){
 const current=context?.pages()[0];
 if(current){
  const url=new URL(current.url());
  const state=await current.evaluate(()=>({ready:window.__COSMIC_ACCOUNT_AUTHENTICATED__===true,
   verifyPending:window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__===true,
   entry:sessionStorage.getItem('cosmicGamesUnlocked')==='1',access:sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1',
   cloak:window.__COSMIC_ENTRY_CLOAK_HANDLED__===true,offline:window.__COSMIC_OFFLINE_MODE__===true,
   root:document.querySelector('#cc-root')?.style.visibility, boot:document.querySelector('#cc-boot-status')?.innerText,
   card:document.querySelector('#cc-offline-packs article')?.textContent})).catch(()=>null);
  console.error(`Smoke stopped at ${url.pathname}: ${JSON.stringify(state)}`);
 }
 throw error;
}finally{await context?.close();if(server)await Promise.all([server,studio].map(server=>new Promise(resolve=>server.close(resolve))));await rm(profile,{recursive:true,force:true});}
