import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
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
 let audiusStreams=0;
 const audiusFixture={id:'Music42',title:'Independent track',user:{name:'Independent artist'},is_streamable:true,is_stream_gated:false,access:{stream:true}};
 await context.route('https://api.audius.co/v1/tracks/**',route=>{
   const url=new URL(route.request().url());
   if(url.pathname.endsWith('/stream')){
     assert.equal(url.pathname,'/v1/tracks/Music42/stream');audiusStreams++;
     return route.fulfill({status:200,body:wav,headers:{'content-type':'audio/wav','accept-ranges':'bytes'}});
   }
   assert.ok(['/v1/tracks/search','/v1/tracks/trending'].includes(url.pathname));
   if(url.pathname.endsWith('/search')&&!['indie & soul','An Actual Song & An Artist'].includes(url.searchParams.get('query')))return route.fulfill({json:{data:[]}});
   return route.fulfill({json:{data:[{...audiusFixture,id:'Gated01',title:'Private track',is_stream_gated:true},{...audiusFixture,id:'NoAccess',access:{stream:false}},audiusFixture,audiusFixture]}});
 });
 const appleLoads=[];
 const appleItem={title:'An Actual Song',artist:'An Artist',album:'Studio Album',releaseDate:'2004-05-10',path:'/us/album/studio-album/123',trackId:'456'};
 let directSearches=0;
 await context.route('https://itunes.apple.com/search?*',route=>{
   const query=new URL(route.request().url()).searchParams.get('term');
   const request=route.request();
   assert.equal(request.headers().cookie,undefined,'Cosmic credentials are not sent to Apple');
   assert.equal(request.headers().referer,undefined,'no referrer is sent to Apple');
   directSearches++;
   const track={kind:'song',trackName:appleItem.title,artistName:appleItem.artist,collectionName:appleItem.album,trackId:456,releaseDate:'2004-05-10T00:00:00Z',trackViewUrl:'https://music.apple.com/us/album/studio-album/123?i=456'};
   const headers={'access-control-allow-origin':'*'};
   return query==='Unavailable'?route.fulfill({status:502,headers}):route.fulfill({headers,json:{results:!query.startsWith('An Actual Song')?[]:[track,{...track,trackName:'An Actual Song (Remix)',trackId:457,trackViewUrl:'https://music.apple.com/us/album/studio-album/123?i=457'},{...track,trackName:'Offsite',trackViewUrl:'https://evil.example'}]}});
 });
 await context.route('https://embed.music.apple.com/**',route=>{
   appleLoads.push(route.request().url());
   return route.fulfill({contentType:'text/html',body:'<p>Apple Music fixture</p>'});
 });
 const youtubeLoads=[];
 await context.route('https://ytsearch.leelive2021.workers.dev/**',route=>{
   const query=new URL(route.request().url()).searchParams.get('q');
   assert.ok(query.endsWith(' music'));
   assert.equal(route.request().headers().cookie,undefined);
   return route.fulfill({json:{data:{items:query.startsWith('An Actual Song')?[
     {id:{videoId:'abcdefghijk'},snippet:{title:'An Actual Song (Official Video)',channelTitle:'An Artist'}},
     {id:{videoId:'ABCDEFGHIJK'},snippet:{title:'An Actual Song (Remix)',channelTitle:'Remixer'}},
     {id:{videoId:'abcdefghijk'},snippet:{title:'Duplicate'}},
     {id:{videoId:'not/an/embed'},snippet:{title:'Invalid ID'}}
   ]:[]}}});
 });
 await context.route('https://www.youtube-nocookie.com/embed/**',route=>{
   youtubeLoads.push(route.request().url());
   return route.fulfill({contentType:'text/html',body:'<button>Visible YouTube fixture</button>'});
 });
 const page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/music/index.html`);
 assert.equal(await page.locator('#spotify-frame iframe').count(),0,'no third-party iframe until requested');
 assert.equal(await page.locator('#originals-frame iframe').count(),0,'no Apple iframe before user action');
 assert.equal(directSearches,0,'catalog is not contacted until a search');
 const appleQuery=page.locator('#search'),appleSubmit=page.locator('#search-form button');
 await appleQuery.fill('Unavailable');await appleSubmit.click();
 await page.getByText('Unavailable: Apple Music.',{exact:false}).waitFor();
 await appleQuery.fill('No match');await appleSubmit.click();
 await page.getByText('No results found.',{exact:false}).waitFor();
 await appleQuery.fill('An Actual Song & An Artist');await appleSubmit.click();
 const applePlay=page.getByRole('button',{name:'Listen on Apple Music: An Actual Song by An Artist'});
 await applePlay.waitFor();
 assert.equal(await page.locator('#results article').count(),5,'one list contains Apple, YouTube originals/remixes and a native stream; invalid/duplicate entries omitted');
 assert.equal(await page.getByRole('button',{name:'Listen on Apple Music: An Actual Song (Remix) by An Artist'}).count(),1);
 assert.equal(await page.locator('.hero').isVisible(),false,'no hero between search and results');
 assert.equal(youtubeLoads.length,0,'searching does not load the YouTube player');
 const video=page.getByRole('button',{name:'Watch on YouTube: An Actual Song (Official Video)'});
 await video.click();
 await page.frameLocator('#youtube-music-frame iframe').getByRole('button',{name:'Visible YouTube fixture'}).waitFor();
 assert.match(youtubeLoads.at(-1),/\/embed\/abcdefghijk\?playsinline=1$/);
 assert.ok((await page.locator('#youtube-music-frame iframe').boundingBox()).height>=200);
 assert.equal(await page.locator('#youtube-music-open').getAttribute('href'),'https://www.youtube.com/watch?v=abcdefghijk');
 assert.equal(appleLoads.length,0,'search results alone do not load the player');
 await applePlay.click();await page.frameLocator('#originals-frame iframe').getByText('Apple Music fixture').waitFor();
 assert.equal(await page.locator('#youtube-music-frame iframe').count(),0,'switching to Apple closes YouTube');
 assert.equal(appleLoads.at(-1),'https://embed.music.apple.com/us/album/studio-album/123?i=456');
 assert.equal(await page.locator('#originals-open').getAttribute('href'),'https://music.apple.com/us/album/studio-album/123?i=456');
 await page.locator('#originals-close').click();assert.equal(await page.locator('#originals-frame iframe').count(),0);
 await applePlay.click();
 const spotifyFrame=page.frameLocator('#spotify-frame iframe');
 await page.locator('#spotify-hits').click();await spotifyFrame.getByText('Spotify fixture').waitFor();
 assert.equal(await page.locator('#originals-frame iframe').count(),0,'Spotify closes the Apple player');
 assert.deepEqual(spotifyLoads,['https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M']);
 const spotifyUrl=page.locator('#spotify-url'),spotifySubmit=page.locator('#spotify-form button');
 for(const url of ['https://open.spotify.com.evil.example/track/abcdefghijk12345678901','https://open.spotify.com@evil.example/track/abcdefghijk12345678901','http://open.spotify.com/track/abcdefghijk12345678901','https://open.spotify.com/artist/abcdefghijk12345678901','javascript:alert(1)']){
   await spotifyUrl.fill(url);await spotifySubmit.click();assert.match(await page.locator('#spotify-status').textContent(),/copy a supported track/);
 }
 assert.equal(spotifyLoads.length,1,'invalid links never navigate the iframe');
 await spotifyUrl.fill('https://open.spotify.com/intl-en/track/abcdefghijk12345678901?si=tracking#discard');await spotifySubmit.click();
 await spotifyFrame.getByText('Spotify fixture').waitFor();
 assert.equal(spotifyLoads.at(-1),'https://open.spotify.com/embed/track/abcdefghijk12345678901');
 assert.equal(await page.locator('#spotify-open').getAttribute('href'),'https://open.spotify.com/track/abcdefghijk12345678901');
 await page.locator('#spotify-close').click();assert.equal(await page.locator('#spotify-frame iframe').count(),0);
 await page.locator('#search').fill('Artist & track');
 assert.equal(await page.locator('#spotify-search').getAttribute('href'),'https://open.spotify.com/search/Artist%20%26%20track');
 await page.locator('#music-source').selectOption('legacy');
 await page.locator('#search').fill('test');await page.locator('#search-form button').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.musicXss),undefined,'metadata is rendered as text, not executed');
 await page.locator('[data-type=artists]').click();await page.getByText('Actual artist',{exact:true}).waitFor();await page.locator('[data-type=albums]').click();await page.getByText('Actual album',{exact:true}).waitFor();await page.getByRole('button',{name:'Explore album'}).click();await page.getByText('Album track',{exact:true}).waitFor();await page.locator('[data-type=tracks]').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Save or remove <img src=x onerror="window.musicXss=1">'}).click();await page.locator('[data-view="library"]').click();assert.equal(await page.locator('#results .row').count(),1);
 await page.getByRole('button',{name:'Play <img src=x onerror="window.musicXss=1">'}).click();assert.equal(await page.locator('#current-artist').textContent(),'Test artist');await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,{},{timeout:5000});assert.ok(audioAttempts>=2,'temporary stream failure is retried once');await page.locator('#play').click();assert.equal(await page.evaluate(()=>document.querySelector('#audio').paused),true);await page.locator('#lyrics').click();await page.getByText('Sample lyric',{exact:false}).waitFor();assert.equal(await page.evaluate(()=>window.musicXss),undefined,'lyrics are never executed');await page.locator('#lyrics-close').click();
 await page.locator('[data-view="playlists"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Create playlist'}).click();await page.getByRole('button',{name:'Open My stars'}).click();
 await page.locator('[data-view="discover"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Add <img src=x onerror="window.musicXss=1"> to playlist'}).click();
 await page.locator('[data-view="playlists"]').click();assert.equal(await page.locator('#results .row').count(),1);assert.equal(await page.locator('#section-title').textContent(),'My stars');
 await page.locator('[data-view="queue"]').click();assert.equal(await page.locator('#results .row').count(),1);assert.equal(await page.locator('#tabs').isVisible(),false);
 // Recent and favorites use the existing relay and persist only locally.
 await page.locator('[data-view="recent"]').click();assert.equal(await page.locator('#results .row').count(),1);
 assert.equal(await page.locator('#section-title').textContent(),'Recently played');
 await page.locator('#cosmic-mix').click();await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,{},{timeout:5000});
 await page.locator('#play').click();await page.locator('#glow').click();assert.equal(await page.locator('#glow').getAttribute('aria-pressed'),'true');
 await page.reload();await page.waitForSelector('[data-view="browse"].active');
 assert.equal(await page.locator('#glow').getAttribute('aria-pressed'),'true','glow setting stays on this device');
 assert.equal(await page.locator('#results .row').count(),1,'recent and favorite tracks survive reload without duplicates');
 await page.locator('[data-view="playlists"]').click();await page.getByRole('button',{name:'Open My stars'}).click();assert.equal(await page.locator('#results .row').count(),1,'existing playlist survives reload');
 await page.locator('[data-view="search"]').click();assert.equal(await page.locator('#search').evaluate(e=>document.activeElement===e),true);
 await page.locator('#music-source').selectOption('legacy');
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
 await framed.locator('#search').fill('An Actual Song');
 await framed.locator('#search-form button').click();
 await framed.getByRole('button',{name:'Listen on Apple Music: An Actual Song by An Artist'}).click();
 await framed.frameLocator('#originals-frame iframe').getByText('Apple Music fixture').waitFor();
 await framed.locator('#spotify-hits').click();
 await framed.frameLocator('#spotify-frame iframe').getByText('Spotify fixture').waitFor();
 await framed.locator('#music-source').selectOption('legacy');
 await framed.locator('#search').fill('test');await framed.locator('#search-form button').click();
 await framed.getByRole('button',{name:'Play <img src=x onerror="window.musicXss=1">'}).click();
 await framed.locator('#audio').evaluate(async audio=>{await new Promise((resolve,reject)=>{const until=Date.now()+5000;const check=()=>audio.currentTime>.05?resolve():Date.now()>until?reject(Error('No playback inside cloak fixture')):setTimeout(check,50);check();});});
 assert.equal(await framed.locator('#spotify-frame iframe').count(),0,'playing a Cosmic stream closes the Spotify iframe');
 await page.locator('#trending-tracks').click();
 const audiusPlay=page.getByRole('button',{name:'Play Independent track'});
 await audiusPlay.waitFor();
 assert.equal(await page.locator('#results .row').count(),1,'only unique, public live tracks are shown');
 await page.locator('#search').fill('indie & soul');await page.locator('#search-form button').click();
 await audiusPlay.click();
 await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,null,{timeout:5000});
 assert.ok(audiusStreams>0,'Audius audio uses its own official stream and the Cosmic audio element');
 assert.equal(await page.locator('#player-source').textContent(),'Discover');
 assert.doesNotMatch(await page.locator('main').innerText(),/\baudius\b/i,'public feature copy does not name the streaming implementation');
 await page.locator('#favorite').click();
 await page.reload();await page.locator('[data-view="library"]').click();
 await audiusPlay.waitFor();
 await popup.close();
 await context.close();console.log('Music browser UI: Audius public track filtering, native audio and favorites, unified originals/remixes, YouTube/Spotify/Apple embed routing, plus legacy search/retry and cloak passed with fixtures.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
