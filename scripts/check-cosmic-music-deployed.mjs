// Opt-in deployed Music smoke: disposable browser and Entry session, no account
// data. Only the unrelated account UI is stubbed; assets and Music API are real.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {acquireLiveSessionCookie,liveSessionCookieHeader} from './cosmic-live-session.mjs';
const origin='https://cosmicv2.v75ultimate.workers.dev';
const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try {
 const selected=String(process.env.COSMIC_MUSIC_PROBE_TRACK_ID||'').trim();
 let probeError=null;
 if(selected)try{
  if(!/^[A-Za-z0-9_-]{1,80}$/.test(selected))throw Error('Invalid optional public track ID');
  const audio=await fetch(origin+'/api/music/audio?id='+encodeURIComponent(selected)+'&quality=LOSSLESS',{headers:{cookie:liveSessionCookieHeader(cookie),Range:'bytes=0-4095'}});
  if(audio.status!==206){let reason='';try{const data=await audio.json();if(/^[a-z-]{1,60}$/.test(data.error||''))reason=' '+data.error;}catch{}throw Error(`Deployed specified track: HTTP ${audio.status}${reason}`);}
  const reader=audio.body.getReader();const first=await reader.read();assert.ok(first.value?.length>0,'Deployed specified track returned no audio bytes');await reader.cancel();console.log('Deployed specified track returned ranged audio bytes.');
 }catch(e){probeError=e;console.log('::notice::'+String(e.message).replace(/[\r\n%]/g,' ').slice(0,200));}
 const context=await browser.newContext();await context.addCookies([cookie]);
 await context.addInitScript(()=>{sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');sessionStorage.setItem('cosmicGamesUnlocked','1');});
 await context.route('**/scripts/cosmic-required-account.js*',route=>route.fulfill({body:'',contentType:'text/javascript'}));
 const page=await context.newPage();let failed=[];
 page.on('pageerror',error=>{console.log('::notice::Music page JavaScript error: '+error.name);failed.push('pageerror');});
 page.on('response',async response=>{const url=new URL(response.url());if(url.origin!==origin)return;if(!(/^\/music\/(?:music\.js|music\.css|index\.html)$/.test(url.pathname)||url.pathname.startsWith('/api/music/')))return;
  let extra='';if(url.pathname.startsWith('/api/music/')&&!response.ok()){try{const data=await response.json();if(/^[a-z-]{1,50}$/.test(data.error||''))extra=' error='+data.error;}catch{}}
  console.log('::notice::Deployed '+url.pathname+' HTTP '+response.status()+' content-type='+(response.headers()['content-type']||'unknown').split(';')[0]+extra);
 });
 await page.goto(origin+'/music/index.html',{waitUntil:'domcontentloaded',timeout:30000});
 assert.match(new URL(page.url()).pathname,/^\/music\/(?:index\.html)?$/,'music navigation');
 assert.ok(await page.locator('#search').isVisible(),'music UI not visible');
 if(await page.locator('#music-source').count())await page.locator('#music-source').selectOption('legacy');
 await page.locator('#search').fill('Mozart');await page.locator('#search-form button').click();
 await Promise.race([page.locator('.row').first().waitFor({timeout:45000}),page.locator('#status').getByText(/unavailable|failed|entry/i).waitFor({timeout:45000}).then(async()=>{throw Error('Search failed: '+await page.locator('#status').textContent())})]);
 await page.locator('.row button').first().click();
 await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.1,null,{timeout:45000});
 assert.equal(await page.evaluate(()=>document.querySelector('#audio').paused),false);
 assert.equal(failed.length,0,'page JavaScript error');
 console.log('Deployed Music UI, assets, real Worker search and audible-stream playback advanced in disposable Chromium. Account UI was stubbed; no real account was used.');
 await context.close();
 if(probeError)throw probeError;
} catch(e){console.error('::error::Deployed Music diagnostic failed: '+String(e.message).replace(/[\r\n%]/g,' ').slice(0,300));process.exitCode=1;}
finally {await browser.close();}
