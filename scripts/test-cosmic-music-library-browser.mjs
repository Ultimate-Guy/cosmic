import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmic.example',library=origin+'/music/index.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:365,height:820}});
 const page=await context.newPage();
 const external=[];
 const recordingVersion='a'.repeat(40);
 let cloudProfile={};
 let syncedAudio,recordingGets=0,providerGets=0,providerDenied=false,approved=false,verificationFrames=0,verificationRequests=0;
 const allowed=new Map([
   ['/music/index.html','text/html'],['/music/listening-room.css','text/css'],['/music/library.js','text/javascript'],['/music/monochrome-download.js','text/javascript'],
   ['/scripts/cosmic-cloud-profile.js','text/javascript'],['/scripts/cosmic-offline-music.js','text/javascript'],['/scripts/cosmic-music-player.js','text/javascript'],
   ['/scripts/cosmic-global-state.js','text/javascript'],['/scripts/cosmic-music-popup.js','text/javascript'],
   ['/music/mini-player.css','text/css'],['/scripts/cosmic-site-exit.js','text/javascript'],['/settings/settings.html','text/html']
 ]);
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin==='https://apiv2.monochrome.st'&&url.pathname==='/default/proxy/mi/fixture.png'){
     return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mP8/x8AAwMCAO+aO1sAAAAASUVORK5CYII=','base64')});
   }
   if(url.origin==='https://challenges.cloudflare.com'&&url.pathname==='/turnstile/v0/api.js')return route.fulfill({contentType:'text/javascript',body:`window.turnstile={render(box,opts){const f=document.createElement('iframe');f.src='https://challenges.cloudflare.com/fixture';box.append(f);f.onload=()=>opts.callback('fixture-proof');return 'widget';},remove(){}}`});
   if(url.origin==='https://challenges.cloudflare.com'&&url.pathname==='/fixture'){
     verificationFrames++;
     return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Fixture verification</title>'});
   }
   if(url.origin==='https://apiv2.monochrome.st'&&url.pathname==='/session'){
     if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'content-type'}});
     assert.deepEqual(route.request().postDataJSON(),{token:'fixture-proof'});
     verificationRequests++;
     return route.fulfill({json:{session:'fixture-session',expires:Math.floor(Date.now()/1000)+3600},headers:{'Access-Control-Allow-Origin':'*'}});
   }
   if(url.origin==='https://apiv2.monochrome.st'&&url.pathname==='/listen/123456789012345678'){
     providerGets++;
     assert.equal(route.request().headers().range,undefined);
     assert.equal(route.request().headers().cookie,undefined);
     if(providerDenied&&url.searchParams.get('s')!=='fixture-session')return route.fulfill({status:401,headers:{'Access-Control-Allow-Origin':'*'}});
     return route.fulfill({contentType:'audio/wav',body:syncedAudio,headers:{'Access-Control-Allow-Origin':'*','Content-Length':String(syncedAudio.length)}});
   }
   if(url.origin===origin&&url.pathname==='/api/music/download-config')return route.fulfill({json:{playbackSiteKey:approved?'fixture_cosmic_site_key':null}});
   if(url.origin===origin&&url.pathname==='/api/music/catalog')return route.fulfill({json:{ok:true,tracks:url.searchParams.get('q')==='fixture song'?[{id:'123456789012345678',title:'Fixture Song',artist:'Provider Artist',album:'Provider Album',artwork:'https://apiv2.monochrome.st/default/proxy/mi/fixture.png'}]:[]}});
   if(url.origin!==origin){external.push(url.origin);return route.abort();}
   if(url.pathname==='/api/cosmic-profile'){
     if(route.request().method()==='POST')cloudProfile=route.request().postDataJSON().profile;
     return route.fulfill({json:{ok:true,profile:cloudProfile}});
   }
   if(url.pathname==='/api/cosmic-features')return route.fulfill({json:{ok:true}});
   if(url.pathname==='/api/music/library')return route.fulfill({json:{ok:true,tracks:syncedAudio?['Catalog tone','Second signal'].map((title,i)=>({id:i?'signal':'tone',version:recordingVersion,bytes:syncedAudio.length,extension:'wav',title,artist:'Cosmic',license:'CC0-1.0',credit:'Test fixture'})):[]}});
   if(['tone','signal'].some(id=>url.pathname===`/api/music/recording/${id}/${recordingVersion}`)){
     recordingGets++;
     return route.fulfill({contentType:'audio/wav',headers:{'Content-Length':String(syncedAudio.length)},body:syncedAudio});
   }
   if (url.pathname.startsWith('/ordinary-page')) return route.fulfill({contentType:'text/html',body:`<!doctype html><title>Cosmic page fixture</title><script defer data-cosmic-site-music src="/scripts/cosmic-music-popup.js"></script><script defer src="/scripts/cosmic-site-exit.js"></script><p>Ordinary page</p><a href="/ordinary-page-two.html">Internal link</a><button onclick="location.assign('/ordinary-page-three.html')">Internal script</button><a href="https://elsewhere.example/">Leave Cosmic</a>`});
   if (url.pathname==='/pages/lessons/mini-player-test.html') return route.fulfill({contentType:'text/html',body:`<button id="home">Home</button><canvas></canvas><iframe id="runtime" src="/ordinary-page.html"></iframe><script src="/scripts/cosmic-global-state.js"></script>`});
   const type=allowed.get(url.pathname);
   if(type)return route.fulfill({contentType:type,body:await fs.readFile('.'+url.pathname)});
   return route.fulfill({contentType:'text/html',body:''});
 });
 const warningPage=await context.newPage();
 await warningPage.goto(origin+'/ordinary-page.html');
 await warningPage.evaluate(()=>{
   localStorage.setItem('cosmic-close-guard','true');
   window.dispatchEvent(new Event('cosmic-exit-warning-changed'));
 });
 const unexpected=[];
 const catchUnexpected=async dialog=>{unexpected.push(dialog.type());await dialog.dismiss();};
 warningPage.on('dialog',catchUnexpected);
 await warningPage.getByRole('link',{name:'Internal link'}).click();
 await warningPage.waitForURL('**/ordinary-page-two.html');
 await warningPage.getByRole('button',{name:'Internal script'}).click();
 await warningPage.waitForURL('**/ordinary-page-three.html');
 assert.deepEqual(unexpected,[],'internal navigations must not warn');
 warningPage.off('dialog',catchUnexpected);
 const warning=warningPage.waitForEvent('dialog');
 const leaving=warningPage.getByRole('link',{name:'Leave Cosmic'}).click();
 const dialog=await warning;
 assert.equal(dialog.type(),'beforeunload');
 await dialog.dismiss();
 await leaving;
 assert.equal(warningPage.url(),origin+'/ordinary-page-three.html');
 assert.equal(await warningPage.evaluate(()=>{
   localStorage.setItem('cosmicLastPanicAt',String(Date.now()));
   try{return window.dispatchEvent(new Event('beforeunload',{cancelable:true}));}
   finally{localStorage.removeItem('cosmicLastPanicAt');}
 }),true,'a panic transition must not be blocked by the exit warning');
 const onClose=warningPage.waitForEvent('dialog');
 await warningPage.close({runBeforeUnload:true});
 const closeDialog=await onClose;
 assert.equal(closeDialog.type(),'beforeunload');
 // Complete the close after confirming the warning. Some Chromium versions
 // leave a canceled close pending even when the dismiss command returns.
 await Promise.all([warningPage.waitForEvent('close'),closeDialog.accept()]);
 await page.goto(origin+'/unrelated');
 await page.evaluate(()=>localStorage.removeItem('cosmic-close-guard'));
 await page.goto(library);
 await page.waitForURL('**/pages/lessons/lessons.html');
 await page.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await page.goto(library);
 await page.getByText('No saved music yet.',{exact:false}).waitFor();
 await page.evaluate(async()=>{
   const audio=new Uint8Array(32044), view=new DataView(audio.buffer);
   audio.set(new TextEncoder().encode('RIFF'));view.setUint32(4,audio.length-8,true);
   audio.set(new TextEncoder().encode('WAVEfmt '),8);view.setUint32(16,16,true);view.setUint16(20,1,true);
   view.setUint16(22,1,true);view.setUint32(24,8000,true);view.setUint32(28,16000,true);view.setUint16(32,2,true);
   view.setUint16(34,16,true);audio.set(new TextEncoder().encode('data'),36);view.setUint32(40,audio.length-44,true);
   for(let i=0;i<16000;i++) view.setInt16(44+2*i,Math.sin(2*Math.PI*440*i/8000)*4000,true);
   const blob=new Blob([audio],{type:'audio/wav'});
   const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('cosmic-offline-music-v1',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
   await new Promise((resolve,reject)=>{
     const transaction=db.transaction('packs','readwrite');
     transaction.objectStore('packs').put({id:'existing',name:'Home recordings',tracks:[{name:'Café.wav',blob},{name:'Second <Track>.wav',blob}],bytes:audio.length*2,savedAt:1});
     transaction.oncomplete=resolve;transaction.onerror=reject;
   });
   db.close();
 });
 await page.reload();
 const first=page.getByRole('button',{name:'Café.wav',exact:true});
 const second=page.getByRole('button',{name:'Second <Track>.wav',exact:true});
 await second.waitFor();
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(await page.getByRole('link',{name:/online streaming/i}).count(),0);
 assert.equal(await page.locator('.hero, #music-import, input[type=file]').count(),0);
 const search=page.getByRole('searchbox',{name:'Search your library'});
 await search.fill('cafe');
 assert.equal(await second.count(),0);
 await first.click();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(await first.getAttribute('aria-current'),'true');
 await page.getByRole('button',{name:'Next',exact:true}).click();
 assert.equal(await page.locator('#current-track').textContent(),'Second <Track>.wav');
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 await page.getByRole('button',{name:'Previous',exact:true}).click();
 assert.equal(await page.locator('#current-track').textContent(),'Café.wav');
 await search.press('Escape');
 assert.equal(await second.count(),1);
 await page.waitForFunction(()=>document.querySelector('#current-track').textContent==='Second <Track>.wav');
 assert.equal(await second.getAttribute('aria-current'),'true');
 await page.evaluate(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Fixture',account_token:'media-test-device'})));
 const favoriteSynced=page.waitForResponse(res=>res.url()===origin+'/api/cosmic-profile'&&res.request().method()==='POST');
 await page.getByRole('button',{name:'Favorite current track'}).click();
 await favoriteSynced;
 assert.ok(JSON.parse(cloudProfile.syncBundle['cosmic-music-room-favorites']).some(key=>key.includes('Second <Track>.wav')));
 assert.ok(JSON.parse(cloudProfile.syncBundle['cosmic-music-room-recent']).length>0);
 await page.getByRole('button',{name:/Favorites/}).click();
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await search.fill('home CAFÉ');
 await search.press('Enter');
 await page.getByRole('heading',{name:'Search results'}).waitFor();
 assert.equal(await first.count(),1);
 assert.equal(await second.count(),0);
 await search.press('Escape');
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await page.getByRole('button',{name:/Recent/}).click();
 assert.equal(await first.count(),1);
 assert.equal(await second.count(),1);
 await page.getByRole('button',{name:/Queue/}).click();
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await page.locator('[data-view=library]').click();
 await search.fill('no such song');
 await page.getByText('No matching tracks or packs.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await search.press('Enter');
 assert.equal(page.url(),library,'a missing local track must not open any online provider');
 const audioBytes=await page.evaluate(async()=>{
   const [pack]=await window.CosmicSavedMusic.readPacks();
   return Array.from(new Uint8Array(await pack.tracks[0].blob.arrayBuffer()));
 });
 syncedAudio=Buffer.from(audioBytes);
 await page.reload();
 const playRemote=page.getByRole('button',{name:'Play Catalog tone by Cosmic',exact:true});
 await playRemote.waitFor();
 await search.fill('unrelated query');
 assert.equal(await playRemote.count(),0);
 await search.fill('catalog tone');
 await playRemote.click();
 await page.getByText('Catalog tone is saved for offline playback.').waitFor();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(await page.locator('#current-track').textContent(),'Cosmic - Catalog tone.wav');
 assert.equal(recordingGets,1);
 await search.fill('');
 await page.getByRole('checkbox',{name:/Second signal/}).check();
 await page.getByRole('button',{name:'Save selected offline'}).click();
 await page.getByText('Saved 1 track for offline playback.').waitFor();
 assert.equal(await page.evaluate(async()=>{
   const packs=(await CosmicSavedMusic.readPacks()).filter(pack=>pack.catalog);
   const [pack]=packs;
   return packs.length===1&&pack.tracks.map(track=>track.sourceKey.split('/')[0]).join(',')==='tone,signal';
 }),true,'individual and bulk saves share a pack without reordering earlier tracks');
 await page.reload();
 assert.equal(await page.getByRole('checkbox',{name:/Catalog tone/}).isEnabled(),false);
 await context.setOffline(true);
 await playRemote.click();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(recordingGets,2,'playing the saved catalog song does not re-fetch it');
 await context.setOffline(false);
 await search.fill('fixture song');
 const providerPlay=page.getByRole('button',{name:'Play Fixture Song by Provider Artist',exact:true});
 await providerPlay.waitFor();
 assert.equal(await page.locator('#provider-results img').getAttribute('src'),'https://apiv2.monochrome.st/default/proxy/mi/fixture.png');
 providerDenied=true;
 await providerPlay.click();
 await page.getByText(/no site key is configured for Cosmic/).waitFor();
 assert.equal(await page.getByRole('button',{name:'Provider Artist - Fixture Song.wav',exact:true}).count(),0);
 approved=true;
 await providerPlay.click();
 await page.getByText('Fixture Song is saved for offline playback.').waitFor();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(await page.locator('#current-track').textContent(),'Provider Artist - Fixture Song.wav');
 assert.equal(await page.locator('iframe').count(),0);
 await context.setOffline(true);
 await providerPlay.click();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(verificationFrames,1,'only the configured verification widget may open');
 assert.equal(verificationRequests,1,'provider issued a session only after verification');
 assert.equal(providerGets,3,'saved provider song replays without another request');
 await context.setOffline(false);
 assert.deepEqual(external,[],'library import and playback must not contact another site');
 assert.equal(context.pages().length,1);
 const settings=origin+'/settings/settings.html';
 const game=origin+'/pages/lessons/mini-player-test.html';
 await page.goto(settings);
 const preference=page.getByRole('checkbox',{name:/continue saved music/i});
 assert.equal(await preference.isChecked(),false);
 await preference.check();
 await page.getByText('Background playback enabled for saved tracks.').waitFor();
 await page.goto(library);
 await first.click();
 await page.waitForFunction(()=>document.querySelector('.player audio').currentTime>.2);
 await page.goto(game);
 const music=page.locator('#cosmic-music-button');
 await music.click();
 const popup=page.getByRole('region',{name:'Cosmic Music'});
 await popup.getByText('Café.wav',{exact:true}).waitFor();
 await page.waitForFunction(()=>document.querySelector('#cosmic-saved-audio').currentTime>.15);
 if (await popup.getByRole('button',{name:'Play',exact:true}).count()) await popup.getByRole('button',{name:'Play',exact:true}).click();
 assert.ok(await music.evaluate(button=>button.getBoundingClientRect().bottom>innerHeight-30),'the game keeps the bottom Music button');
 assert.equal(await page.frameLocator('#runtime').locator('#cosmic-music-overlay').count(),0,'an embedded game does not add a second button');
 const other=await context.newPage();
 await other.goto(origin+'/unrelated');
 await page.waitForFunction(()=>document.querySelector('#cosmic-saved-audio').currentTime>.4);
 await other.close();
 await popup.getByRole('button',{name:'Next',exact:true}).click();
 await popup.getByText('Second <Track>.wav',{exact:true}).waitFor();
 await popup.getByRole('button',{name:'Pause',exact:true}).click();
 await page.keyboard.press('Escape');
 assert.equal(await music.getAttribute('aria-expanded'),'false');
 const box=await music.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+45,box.y-250,{steps:8});await page.mouse.up();
 assert.equal(await music.getAttribute('aria-expanded'),'false','dragging doesn’t toggle the popup');
 const moved=await music.boundingBox();assert.ok(moved.y<box.y-150);
 await page.goto(settings);
 await music.waitFor();const restored=await music.boundingBox();assert.ok(restored && Math.abs(restored.y-moved.y)<3,'button position is remembered across pages');
 await music.click();
 await popup.getByText('Second <Track>.wav',{exact:true}).waitFor();
 assert.equal(await popup.getByRole('button',{name:'Play',exact:true}).count(),1,'a paused track must not start on a new page');
 await popup.getByRole('button',{name:'Close Music'}).click();
 await preference.uncheck();
 await page.getByText('Background playback turned off.').waitFor();
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('cosmic-music-session-v1')),null);
 await page.goto(game);
 assert.equal(await page.locator('#cosmic-saved-audio').count(),0,'the player is lazy when background playback is off');
 await page.addInitScript(()=>{
   if (!location.search.includes('block-autoplay')) return;
   const original=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){
     if (!navigator.userActivation.isActive) return Promise.reject(new DOMException('Test autoplay restriction','NotAllowedError'));
     return original.call(this);
   };
 });
 await page.evaluate(()=>{
   localStorage.setItem('cosmic-music-continue-v1','true');
   sessionStorage.setItem('cosmic-music-session-v1',JSON.stringify({key:JSON.stringify(['existing',0,'Café.wav']),time:.6,volume:.42,playing:true}));
 });
 await page.goto(game+'?block-autoplay');
 await music.click();
 await popup.getByText('Press Play to resume.').waitFor();
 await page.waitForFunction(()=>document.querySelector('#cosmic-saved-audio').currentTime>=.59);
 assert.equal(await popup.getByRole('slider',{name:'Volume'}).inputValue(),'42');
 await popup.getByRole('button',{name:'Play',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('#cosmic-saved-audio').paused);
 await page.evaluate(()=>sessionStorage.removeItem('cosmicGamesAccessGrantedV1'));
 await page.goto(origin+'/ordinary-page.html');
 await music.click();
 await popup.getByText('Café.wav',{exact:true}).waitFor();
 assert.equal(await music.count(),1,'a server-injected page needs no global-state script or browser flag');
 await page.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await page.goto(library);
 await music.click();
 await popup.getByRole('button',{name:'Close Music'}).click();
 assert.equal(await page.locator('audio').count(),1,'the popup and Listening Room share one audio element');
 console.log('Cosmic Music Library: download import, offline WAV playback, existing packs, search, queue controls, mobile layout, background playback, cross-page handoff and popup passed.');
}finally{await browser.close();}
