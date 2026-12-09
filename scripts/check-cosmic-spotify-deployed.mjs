// Opt-in real browser check of the public Spotify iframe from deployed Music.
// Authenticate to Cosmic only. Spotify receives no account, token or proxy traffic.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {acquireLiveSessionCookie} from './cosmic-live-session.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const embed='https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M';
let browser;
try {
  const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.addCookies([cookie]);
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
  console.log('Deployed Music loaded the real Spotify Today’s Top Hits embed and direct playback link. No audio or Spotify sign-in tested.');
  const video='https://www.youtube-nocookie.com/embed/yKNxeF4KMsY?playsinline=1';
  const videoButton=page.locator('#music-video-featured');
  await videoButton.waitFor({state:'visible',timeout:15000});
  const [videoResponse]=await Promise.all([
    page.waitForResponse(r=>r.url()===video&&r.request().isNavigationRequest(),{timeout:25000}),
    videoButton.press('Enter',{timeout:15000})
  ]);
  assert.ok(videoResponse.ok(),'YouTube iframe HTTP '+videoResponse.status());
  assert.match(await videoResponse.text(),/Coldplay - Yellow/,'official video metadata');
  assert.equal(await page.locator('#music-video-open').getAttribute('href'),'https://www.youtube.com/watch?v=yKNxeF4KMsY');
  assert.equal(await page.locator('#spotify-frame iframe').count(),0,'switching players removes Spotify');
  console.log('Deployed YouTube music video iframe responded with the expected official video metadata. Playback was not asserted.');

} catch(e) {
  console.error('::error::Music embed diagnostic failed: '+String(e.message).replace(/[\r\n%]/g,' ').slice(-600));
  process.exitCode=1;
} finally { await browser?.close(); }
