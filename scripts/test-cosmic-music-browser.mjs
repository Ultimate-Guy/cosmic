import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});await context.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await context.route('**/scripts/cosmic-required-account.js*',route=>route.fulfill({body:'',contentType:'text/javascript'}));
 await context.route('**/api/music/search',async route=>{const body=route.request().postDataJSON();await route.fulfill({json:{[body.type]:{items:body.type==='artists'?[{id:123,name:'Actual artist',title:'Untitled'}]:body.type==='albums'?[{id:100,title:'Actual album',artist:{name:'Test artist'}}]:[{id:123,title:'<img src=x onerror="window.musicXss=1">',artist:{name:'Test artist'}},{id:456,title:'Second',artist:{name:'Someone'}}]}}})});
 const wav=Buffer.alloc(44+44100*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 await context.route('**/api/music/album*',route=>route.fulfill({json:[{items:[{id:789,title:'Album track',artist:{name:'Test artist'}}]}]}));
 await context.route('**/api/music/lyrics',route=>route.fulfill({json:{lyrics:'<img src=x onerror=window.musicXss=1>\nSample lyric'}}));
 let audioAttempts=0;
 await context.route('**/api/music/audio*',route=>{audioAttempts++;return audioAttempts===1?route.fulfill({status:502,body:'temporary failure'}):route.fulfill({status:200,body:wav,headers:{'content-type':'audio/wav','accept-ranges':'bytes'}});});
 const spotifyLoads=[];
 await context.route('https://open.spotify.com/embed/**',route=>{spotifyLoads.push(route.request().url());return route.fulfill({contentType:'text/html',body:'<p>Spotify fixture</p>'});});
 const videoLoads=[];
 await context.route('https://www.youtube-nocookie.com/embed/**',route=>{videoLoads.push(route.request().url());return route.fulfill({contentType:'text/html',body:'<p>YouTube fixture</p>'});});
 const page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/music/index.html`);
 assert.equal(await page.locator('#spotify-frame iframe').count(),0,'no third-party iframe until requested');
 const spotifyFrame=page.frameLocator('#spotify-frame iframe');
 await page.locator('#spotify-hits').click();await spotifyFrame.getByText('Spotify fixture').waitFor();
 assert.deepEqual(spotifyLoads,['https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M']);
 const spotifyUrl=page.locator('#spotify-url'),spotifySubmit=page.locator('#spotify-form button');
 for(const url of ['https://open.spotify.com.evil.example/track/abcdefghijk12345678901','https://open.spotify.com@evil.example/track/abcdefghijk12345678901','http://open.spotify.com/track/abcdefghijk12345678901','https://open.spotify.com/artist/abcdefghijk12345678901','javascript:alert(1)']){
   await spotifyUrl.fill(url);await spotifySubmit.click();assert.match(await page.locator('#spotify-status').textContent(),/Paste an open\.spotify\.com/);
 }
 assert.equal(spotifyLoads.length,1,'invalid links never navigate the iframe');
 await spotifyUrl.fill('https://open.spotify.com/intl-en/track/abcdefghijk12345678901?si=tracking#discard');await spotifySubmit.click();
 await spotifyFrame.getByText('Spotify fixture').waitFor();
 assert.equal(spotifyLoads.at(-1),'https://open.spotify.com/embed/track/abcdefghijk12345678901');
 assert.equal(await page.locator('#spotify-open').getAttribute('href'),'https://open.spotify.com/track/abcdefghijk12345678901');
 await page.locator('#spotify-close').click();assert.equal(await page.locator('#spotify-frame iframe').count(),0);
 const videoUrl=page.locator('#music-video-url'),videoSubmit=page.locator('#music-video-form button');
 for(const url of ['https://www.youtube.com.example.org/watch?v=yKNxeF4KMsY','https://youtu.be/yKNxeF4KMsY/extra','https://www.youtube.com/watch?v=%3Ciframe%3E']){
   await videoUrl.fill(url);await videoSubmit.click();assert.match(await page.locator('#music-video-status').textContent(),/valid YouTube/);
 }
 assert.equal(videoLoads.length,0,'invalid video links never navigate the iframe');
 await page.locator('#spotify-hits').click();
 await videoUrl.fill('https://youtu.be/yKNxeF4KMsY?si=tracking');await videoSubmit.click();
 await page.frameLocator('#music-video-frame iframe').getByText('YouTube fixture').waitFor();
 assert.equal(await page.locator('#spotify-frame iframe').count(),0,'only one provider player runs');
 assert.equal(videoLoads.at(-1),'https://www.youtube-nocookie.com/embed/yKNxeF4KMsY?playsinline=1');
 assert.equal(await page.locator('#music-video-frame iframe').getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');
 assert.equal(await page.locator('#music-video-open').getAttribute('href'),'https://www.youtube.com/watch?v=yKNxeF4KMsY');
 await page.locator('#music-video-close').click();assert.equal(await page.locator('#music-video-frame iframe').count(),0);
 await page.locator('#search').fill('Artist & track');
 assert.equal(await page.locator('#spotify-search').getAttribute('href'),'https://open.spotify.com/search/Artist%20%26%20track');
 await page.locator('#search').fill('test');await page.locator('#search-form button').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.musicXss),undefined,'metadata is rendered as text, not executed');
 await page.locator('[data-type=artists]').click();await page.getByText('Actual artist',{exact:true}).waitFor();await page.locator('[data-type=albums]').click();await page.getByText('Actual album',{exact:true}).waitFor();await page.getByRole('button',{name:'Explore album'}).click();await page.getByText('Album track',{exact:true}).waitFor();await page.locator('[data-type=tracks]').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Save or remove <img src=x onerror="window.musicXss=1">'}).click();await page.locator('[data-view="library"]').click();assert.equal(await page.locator('.row').count(),1);
 await page.getByRole('button',{name:'Play <img src=x onerror="window.musicXss=1">'}).click();assert.equal(await page.locator('#current-artist').textContent(),'Test artist');await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,{},{timeout:5000});assert.ok(audioAttempts>=2,'temporary stream failure is retried once');await page.locator('#play').click();assert.equal(await page.evaluate(()=>document.querySelector('#audio').paused),true);await page.locator('#lyrics').click();await page.getByText('Sample lyric',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>window.musicXss),undefined,'lyrics are never executed');await page.locator('#lyrics-close').click();
 await page.locator('[data-view="playlists"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Create playlist'}).click();await page.getByRole('button',{name:'Open My stars'}).click();
 await page.locator('[data-view="discover"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Add <img src=x onerror="window.musicXss=1"> to playlist'}).click();
 await page.locator('[data-view="playlists"]').click();assert.equal(await page.locator('.row').count(),1);assert.equal(await page.locator('#section-title').textContent(),'My stars');
 await page.locator('[data-view="queue"]').click();assert.equal(await page.locator('.row').count(),1);assert.equal(await page.locator('#tabs').isVisible(),false);
 // Recent and favorites use the existing relay and persist only locally.
 await page.locator('[data-view="recent"]').click();assert.equal(await page.locator('.row').count(),1);
 assert.equal(await page.locator('#section-title').textContent(),'Recently played');
 await page.locator('#cosmic-mix').click();await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,{},{timeout:5000});
 await page.locator('#play').click();await page.locator('#glow').click();assert.equal(await page.locator('#glow').getAttribute('aria-pressed'),'true');
 await page.reload();await page.waitForSelector('[data-view="browse"].active');
 assert.equal(await page.locator('#glow').getAttribute('aria-pressed'),'true','glow setting stays on this device');
 assert.equal(await page.locator('.row').count(),1,'recent and favorite tracks survive reload without duplicates');
 await page.locator('[data-view="playlists"]').click();await page.getByRole('button',{name:'Open My stars'}).click();assert.equal(await page.locator('.row').count(),1,'existing playlist survives reload');
 await page.locator('[data-view="search"]').click();assert.equal(await page.locator('#search').evaluate(e=>document.activeElement===e),true);
 await page.locator('#search').fill('test');await page.locator('#search-form button').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 await page.locator('[data-view="search"]').click();await page.locator('[data-type="artists"]').click();await page.getByText('Actual artist',{exact:true}).waitFor();
 await page.locator('[data-view="queue"]').click();
 await fs.mkdir('.cache',{recursive:true});await page.screenshot({path:'.cache/music-browser.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'mobile layout avoids horizontal overflow');
 // A synthetic about:blank wrapper exercises a real click and autoplay policy
 // with the same iframe permission as the cloak, not the real provider.
 const [popup]=await Promise.all([page.waitForEvent('popup'),page.evaluate(()=>{
   const shell=window.open('about:blank','_blank');
   shell.document.write('<!doctype html><style>html,body{margin:0;height:100%}iframe{width:100%;height:100%;border:0}</style><iframe id=music-frame allow="fullscreen; autoplay; gamepad" src="/music/index.html"></iframe>');shell.document.close();
 })]);
 const framed=popup.frameLocator('#music-frame');
 await framed.locator('#spotify-hits').click();
 await framed.frameLocator('#spotify-frame iframe').getByText('Spotify fixture').waitFor();
 await framed.locator('#search').fill('test');await framed.locator('#search-form button').click();
 await framed.getByRole('button',{name:'Play <img src=x onerror="window.musicXss=1">'}).click();
 await framed.locator('#audio').evaluate(async audio=>{await new Promise((resolve,reject)=>{const until=Date.now()+5000;const check=()=>audio.currentTime>.05?resolve():Date.now()>until?reject(Error('No playback inside cloak fixture')):setTimeout(check,50);check();});});
 assert.equal(await framed.locator('#spotify-frame iframe').count(),0,'playing a Cosmic stream closes the Spotify iframe');
 await popup.close();
 await context.close();console.log('Music browser UI: Spotify embed routing/link validation and controls, plus legacy search/retry/queue and synthetic audio in normal and about:blank fixtures passed; no real streaming provider tested.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
