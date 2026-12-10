// Opt-in smoke check: exercise the real search handler against Apple, without
// credentials or consuming full audio. --deployed additionally checks the
// signed Cosmic UI and attempts anonymous Apple preview playback in Chrome.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const deployed = process.argv.includes('--deployed');
const providers = [['Billie Jean', 'Michael Jackson'], ['Rolling in the Deep', 'Adele'], ['Blinding Lights', 'The Weeknd']];

async function checkCheckout() {
  const worker = await fs.readFile('worker.js', 'utf8');
  const start = worker.indexOf('const COSMIC_MUSIC_INSTANCES =');
  const end = worker.indexOf('\nexport default {', start);
  assert.ok(start > 0 && end > start);
  const handle = vm.runInNewContext(worker.slice(start, end) + ';handleCosmicMusic', {
    URL, URLSearchParams, Response, TextDecoder, Uint8Array, AbortController, setTimeout, clearTimeout,
    hasValidEntrySession: async () => true,
    fetch: (target, options) => {
      assert.equal(new URL(target).origin, 'https://itunes.apple.com');
      return fetch(target, options);
    },
  });
  for (const [title, artist] of providers) {
    const url = new URL('https://cosmic.test/api/music/originals');
    const request = new Request(url, {method: 'POST', headers: {'CF-Connecting-IP': '192.0.2.1'}, body: JSON.stringify({query: `${title} ${artist}`})});
    const response = await handle(request, {MUSIC_RATE_LIMITER: {limit: async () => ({success: true})}}, url);
    assert.equal(response.status, 200, `live catalog search for ${title}`);
    const {tracks} = await response.json();
    const match = tracks.find(track => track.title.toLowerCase() === title.toLowerCase() && track.artist.toLowerCase() === artist.toLowerCase());
    assert.ok(match, `expected exact catalog match for ${title} by ${artist}`);
    const embed = await fetch(`https://embed.music.apple.com${match.path}?i=${match.trackId}`, {redirect: 'manual', signal: AbortSignal.timeout(10000)});
    assert.equal(embed.status, 200, `official embed returned a document for ${title}`);
    assert.match(embed.headers.get('Content-Type') || '', /text\/html/i);
    await embed.body?.cancel();
    console.log(`Verified live Apple catalog match and embed response: ${title} — ${artist}`);
  }
}

async function checkDeployed() {
  const {chromium} = await import('playwright-core');
  const {acquireLiveSessionCookie, liveSessionCookieHeader} = await import('./cosmic-live-session.mjs');
  const origin = 'https://cosmicv2.v75ultimate.workers.dev';
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox']});
  try {
    const context = await browser.newContext({serviceWorkers: 'block'});
    const cookie = await acquireLiveSessionCookie(origin, process.env.COSMIC_ENTRY_ACCESS_CODE);
    await context.addCookies([cookie]);
    const api = origin+'/api/music/originals';
    const corsProbe = await fetch('https://itunes.apple.com/search?term=Billie+Jean+Michael+Jackson&media=music&entity=song&country=US&limit=5', {
      headers:{Origin:origin}, redirect:'manual', signal:AbortSignal.timeout(8000),
    });
    const perms = corsProbe.headers.get('access-control-allow-origin');
    console.log(`::notice::Apple direct-CORS probe HTTP ${corsProbe.status}; documented catalog response is browser-readable: ${perms==='*'||perms===origin}.`);
    await corsProbe.body?.cancel();
    const catalog = await fetch(api, {
      method:'POST', headers:{'Content-Type':'application/json', Cookie:liveSessionCookieHeader(cookie)},
      body:JSON.stringify({query:'Billie Jean Michael Jackson'}), signal:AbortSignal.timeout(15000),
    });
    if (!catalog.ok) {
      const error = (await catalog.json().catch(()=>null))?.error;
      throw Error(`Direct signed search on production returned HTTP ${catalog.status}${/^[a-z-]{1,60}$/.test(error || '') ? ' ('+error+')' : ''}`);
    }
    assert.ok((await catalog.json()).tracks.some(track => track.title === 'Billie Jean' && track.artist === 'Michael Jackson'), 'direct production search returned exact match');
    console.log('::notice::Signed production Original Releases API returned Billie Jean by Michael Jackson.');
    await context.route(origin+'/scripts/cosmic-required-account.js*', route => route.fulfill({body:'', contentType:'text/javascript'}));
    // Observe real media progress even when the provider creates an audio
    // element off-DOM. Do not expose URLs or sign into an Apple account.
    await context.addInitScript(() => {
      if (location.origin === 'https://cosmicv2.v75ultimate.workers.dev') {
        sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
        sessionStorage.setItem('cosmicGamesUnlocked','1');
      }
      if (location.hostname !== 'embed.music.apple.com') return;
      const observed = new Set();
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function(...args) {
        observed.add(this);
        return Reflect.apply(play, this, args);
      };
      window.applePreviewAdvanced = () => [...observed, ...document.querySelectorAll('audio, video')]
        .some(media => media.currentTime > 0.35 && !media.paused);
    });
    const page = await context.newPage();
    page.on('pageerror', error => console.log('::notice::Production Music page JavaScript exception: '+error.name));
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin === origin && ['/music/music.js','/api/music/originals'].includes(url.pathname)) {
        console.log(`::notice::Production browser ${url.pathname} returned HTTP ${response.status()} (${(response.headers()['content-type'] || 'unknown').split(';')[0]}).`);
      }
    });
    await page.goto(origin+'/music/index.html', {waitUntil:'domcontentloaded', timeout:20000});
    await page.addLocatorHandler(page.locator('#cosmic-global-notice-banner'), banner =>
      banner.getByRole('button', {name:'Dismiss global notice'}).click({timeout:5000}));
    assert.equal(await page.locator('#originals-frame iframe').count(), 0, 'the Apple player must be opt-in');
    let played = false;
    for (const [title, artist] of providers.slice(0, 2)) {
      await page.locator('#originals-query').fill(`${title} ${artist}`);
      const [search] = await Promise.all([
        page.waitForResponse(r => r.url() === api, {timeout:14000}),
        page.locator('#originals-query').press('Enter'),
      ]).catch(async error => {
        const status = await page.locator('#originals-status').textContent({timeout:2000}).catch(()=>'status unavailable');
        throw Error(`${error.message.split('\n')[0]} (UI: ${status || 'no status'})`);
      });
      assert.equal(search.status(), 200, 'signed production catalog request');
      const {tracks} = await search.json();
      const match = tracks.find(track => track.title.toLowerCase() === title.toLowerCase() && track.artist.toLowerCase() === artist.toLowerCase());
      assert.ok(match, `expected production match for ${title} by ${artist}`);
      const expected = `https://embed.music.apple.com${match.path}?i=${match.trackId}`;
      const [embed] = await Promise.all([
        page.waitForResponse(r => r.url() === expected && r.request().isNavigationRequest(), {timeout:20000}),
        page.getByRole('button', {name:`Listen on Apple Music: ${match.title}`, exact:true}).click(),
      ]);
      assert.ok(embed.ok(), `official embedded player responded for ${title}`);
      assert.equal(await page.locator('#originals-open').getAttribute('href'), expected.replace('embed.music.apple.com', 'music.apple.com'));
      console.log(`::notice::Verified deployed catalog match and embedded player response for ${title} by ${artist}.`);
      if (played) continue;
      const frame = await page.locator('#originals-frame iframe').elementHandle().then(handle => handle.contentFrame());
      const play = frame.getByRole('button', {name:/^(play|preview)\b/i}).first();
      if (!await play.click({timeout:6000}).then(() => true, () => false)) {
        console.log(`::notice::No available preview control observed for ${title}.`);
        continue;
      }
      played = await frame.waitForFunction(() => window.applePreviewAdvanced?.(), null, {timeout:10000}).then(() => true, () => false);
      if (played) console.log(`::notice::Real Apple media advanced in the deployed player without an Apple login (${title}).`);
    }
    if (!played) console.warn('::warning::The deployed Apple embed loaded, but the anonymous browser could not verify advancing audio. Subscriber playback was not tested.');
  } finally {
    await browser.close();
  }
}

try {
  await (deployed ? checkDeployed() : checkCheckout());
} catch (error) {
  console.error('::error title=Original Releases live check::'+String(error.message).split('\n')[0].replace(/%/g,'%25').slice(0,500));
  process.exitCode = 1;
}
