// Opt-in real browser check of Spotify embeds and native Audius playback.
// Authenticate to Cosmic only. Spotify receives no account, token or proxy traffic.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {acquireLiveSessionCookie} from './cosmic-live-session.mjs';

const checkout=process.argv.includes('--checkout');
const origin=checkout?'http://cosmic-music.test':'https://cosmicv2.v75ultimate.workers.dev';
const embed='https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M';
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({serviceWorkers:'block'});
  if(checkout){
    const files={'/music/':['index.html','text/html'],'/music/music.css':['music.css','text/css'],'/music/music.js':['music.js','text/javascript']};
    await context.route(origin+'/**',async route=>{
      const file=files[new URL(route.request().url()).pathname];
      if(!file)return route.fulfill({status:404,body:''});
      return route.fulfill({body:await readFile(new URL('../music/'+file[0],import.meta.url)),contentType:file[1]});
    });
  } else {
    const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
    await context.addCookies([cookie]);
  }
  await context.addInitScript(() => { sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'); });
  await context.route(origin+'/scripts/cosmic-required-account.js*',route=>route.fulfill({body:'',contentType:'text/javascript'}));
  const page=await context.newPage();
  await page.goto(origin+'/music/',{waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(await page.locator('#spotify-frame iframe').count(),0,'Spotify is opt-in');
  await page.addLocatorHandler(page.locator('#cosmic-global-notice-banner'),banner=>
    banner.getByRole('button',{name:'Dismiss global notice'}).click({timeout:5000}));
  const hits=page.locator('#spotify-hits');
  await hits.waitFor({state:'visible',timeout:15000});
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===embed&&r.request().isNavigationRequest(),{timeout:25000}),
    hits.press('Enter',{timeout:15000})
  ]);
  assert.ok(response.ok(),'Spotify iframe HTTP '+response.status());
  await page.frameLocator('#spotify-frame iframe').getByText(/Today.s Top Hits/i).first().waitFor({timeout:20000});
  assert.equal(await page.locator('#spotify-open').getAttribute('href'),embed.replace('/embed/','/'));
  console.log('Cosmic Music loaded the real Spotify Today’s Top Hits embed and direct playback link. No audio or Spotify sign-in tested.');
  await page.locator('#search').fill('electronic');
  await page.locator('#search').press('Enter');
  await page.locator('#results .row').first().waitFor({timeout:20000});
  const rows=page.locator('#results .row');
  const played=()=>{
    const audio=document.getElementById('audio');
    return audio.currentTime>.35&&!audio.paused&&document.getElementById('player-source').textContent==='Discover';
  };
  let success=false;
  for(let i=0;i<Math.min(await rows.count(),3);i++){
    await rows.nth(i).getByRole('button',{name:/^Play /}).press('Enter');
    if(await page.waitForFunction(played,null,{timeout:12000}).then(()=>true,()=>false)){
      success=true;break;
    }
  }
  assert.ok(success,'Real Audius media did not play: '+await page.locator('#status').textContent());
  assert.equal(await page.locator('#spotify-frame iframe').count(),0,'Audius playback closes Spotify');
  console.log('Real Audius search and native audio playback advanced in Cosmic Music. No Audius account, proxy, or YouTube player used.');
} catch(e) {
  console.error('::error::Music playback diagnostic failed: '+String(e.message).replace(/[\r\n%]/g,' ').slice(-600));
  process.exitCode=1;
} finally { await browser?.close(); }
