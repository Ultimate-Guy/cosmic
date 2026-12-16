import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const relayOrigin='https://cosmicpr0xy.p-5778.workers.dev';
const username=process.env.COSMIC_FEATURES_TEST_USERNAME?.trim();
const accountToken=process.env.COSMIC_FEATURES_TEST_TOKEN;
const launch=new URL('/apps/app.html',origin);
launch.searchParams.set('url',relayOrigin+'/');
launch.searchParams.set('name','Cosmic Pr-xy');
const isRelayFrame=frame=>frame.url().startsWith(relayOrigin+'/');
let browser, stage='retrieve live session and relay readiness';
try {
  const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
  const state=await fetch(origin+'/api/cosmic-pr-xy/session-config',{
    headers:{Cookie:liveSessionCookieHeader(cookie)},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)
  });
  if (!state.ok) throw new Error('Configuration request failed');
  const ready=(await state.json()).ready===true;
  const expectedEnabled=/"COSMIC_PRXY_EMBED_ENABLED"\s*:\s*"enabled"/.test(readFileSync('wrangler.jsonc','utf8'));
  if (expectedEnabled && !ready) throw new Error('Enabled release is not ready');
  stage='launch Chromium';
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage']});
  stage='public Pr-xy login and invalid-credentials handling';
  const loginContext=await browser.newContext({serviceWorkers:'block'});
  const loginPage=await loginContext.newPage();
  for(const path of ['/apps/cosmic-pr-xy/login.html','/apps/cosmic-pr-xy/login']) {
    const response=await loginPage.goto(origin+path,{waitUntil:'domcontentloaded',timeout:12000});
    if(response?.status()!==200 || loginPage.url()!==origin+path) throw new Error('Public login URL redirected or failed');
    await loginPage.getByRole('button',{name:'Log in',exact:true}).waitFor({timeout:6000});
    if (/cloak|global\s+notice|choose how cosmic opens/i.test(await loginPage.locator('body').innerText())) {
      throw new Error('Unexpected overlay text on the public login page');
    }
  }
  await loginPage.getByLabel('Username').fill('cosmic_validation_probe_'+Date.now().toString(36));
  await loginPage.getByLabel('Password').fill('not-a-real-account-password');
  await loginPage.getByRole('button',{name:'Log in',exact:true}).click();
  await loginPage.getByText('Username or password is incorrect.',{exact:true}).waitFor({timeout:12000});
  if (loginPage.url()!==origin+'/apps/cosmic-pr-xy/login' || (await loginContext.cookies()).some(c=>c.name==='study_session')) {
    throw new Error('Invalid credentials navigated or created an Entry session');
  }
  await loginContext.close();
  console.log('::notice title=Cosmic Pr-xy public login::Both production URLs rendered without overlays. Invalid credentials showed the expected error without navigating or creating an Entry session.');
  // Use the deployed document and real Entry status, but do not require a
  // production account password or create an account to test the two branches.
  for (const withEntry of [false,true]) {
    stage=withEntry?'public Pr-xy login with valid Entry':'public Pr-xy login without Entry';
    const context=await browser.newContext({serviceWorkers:'block'});
    if (withEntry) await context.addCookies([cookie]);
    const status=await context.request.get(origin+'/api/entry-auth',{maxRedirects:0,timeout:8000});
    if (!status.ok()||(await status.json()).authenticated!==withEntry) throw new Error('Unexpected live Entry status');
    const fixtureUsername='prxy-login-ui-fixture';
    await context.route(origin+'/api/accounts/login',route=>route.fulfill({json:{ok:true,username:fixtureUsername,account_token:'test-fixture-only'}}));
    await context.route(origin+'/api/cosmic-profile?*',route=>route.fulfill({json:{ok:true,profile:{}}}));
    const page=await context.newPage();
    const url=origin+'/apps/cosmic-pr-xy/login.html';
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:12000});
    await page.getByLabel('Username').fill(fixtureUsername);
    await page.getByLabel('Password').fill('test-fixture-only');
    const checked=page.waitForResponse(r=>r.url()===origin+'/api/entry-auth'&&r.request().method()==='GET',{timeout:10000});
    const navigation=withEntry?page.waitForRequest(r=>r.isNavigationRequest()&&r.url()===origin+'/apps/cosmic-pr-xy/',{timeout:10000}):Promise.resolve();
    stage+= ' (verify login checks Entry and requests the expected destination)';
    const [entry]=await Promise.all([checked,navigation,page.getByRole('button',{name:'Log in',exact:true}).click()]);
    if (!entry.ok()) throw new Error('Live Entry check returned an error');
    if (withEntry) {
      stage='protected Pr-xy page accepts the signed Entry cookie';
      const destination=await context.request.get(origin+'/apps/cosmic-pr-xy/',{timeout:8000});
      if (!destination.ok() || !(await destination.text()).includes('id="cn-browser"')) {
        throw new Error('Live Pr-xy content was not served to a valid Entry session');
      }
    } else {
      await page.getByText("You're signed in, but Cosmic Entry is required to open Cosmic Pr-xy.",{exact:true}).waitFor({timeout:10000});
      const link=page.getByRole('link',{name:'Open Cosmic Entry'});
      if (page.url()!==url || await link.getAttribute('href')!=='/pages/lessons/lessons.html' || !(await link.isVisible())) {
        throw new Error('Missing Entry did not stay on the public login page with an Entry link');
      }
    }
    await context.close();
  }
  console.log('::notice title=Cosmic Pr-xy Entry gate::Deployed sign-in UI with fixture account responses and real Entry status opened Pr-xy with Entry and stayed on sign-in without it.');
  async function openContext(account) {
    const context=await browser.newContext();
    await context.addCookies([cookie]);
    await context.addInitScript(({origin,account})=>{
      if (location.origin!==origin || window!==window.top) return;
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      if (account) localStorage.setItem('cosmicCloudAccountV1',JSON.stringify(account));
    },{origin,account});
    return context;
  }
  stage='signed-out direct launch is gated';
  const denied=await openContext(null);
  const deniedPage=await denied.newPage();
  let openedWhileSignedOut=false;
  deniedPage.on('framenavigated',frame=>{if(isRelayFrame(frame))openedWhileSignedOut=true;});
  await deniedPage.goto(launch.href,{waitUntil:'domcontentloaded',timeout:15000});
  // Entry can redirect an account-less browser back to the sign-in page,
  // or keep it on the wrapper with the account overlay mounted.
  await deniedPage.waitForFunction(()=>{
    if (/^\/pages\/lessons\/lessons(?:\.html)?\/?$/.test(location.pathname)) return true;
    return !!document.getElementById('cosmic-required-account') ||
      (window.CosmicAccount?.isSignedIn()===false && window.__COSMIC_ACCOUNT_AUTHENTICATED__!==true &&
       !document.querySelector('#appframe')?.getAttribute('src'));
  },null,{timeout:12000});
  if (openedWhileSignedOut || deniedPage.frames().some(isRelayFrame)) throw new Error('Signed-out launch reached the relay');
  await denied.close();
  console.log('::notice title=Cosmic Pr-xy browser handoff::Signed-out launch is gated and does not load the companion iframe.');

  if (!ready) {
    console.log('::notice title=Cosmic Pr-xy browser handoff::The release leaves launch disabled; signed-in verification did not run.');
  } else if (!username || !accountToken) {
    console.log('::warning title=Cosmic Pr-xy browser handoff::Signed-in launch not tested: no dedicated CI account is configured.');
  } else {
    stage='signed-in account and Apps catalog';
    const context=await openContext({username,account_token:accountToken});
    const page=await context.newPage();
    await page.goto(origin+'/apps/apps.html',{waitUntil:'domcontentloaded',timeout:15000});
    await page.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true,null,{timeout:10000});
    stage='open registered iframe from the Cosmic Apps entry';
    await page.locator('.app-card').filter({hasText:'Cosmic Pr-xy'}).getByRole('button',{name:'Open',exact:true}).click({timeout:10000});
    await page.waitForURL(url=>url.pathname==='/apps/app.html'||url.pathname==='/apps/app',{timeout:10000});
    const frameElement=page.locator('#appframe[data-cosmic-prxy]');
    await page.waitForFunction(url=>document.querySelector('#appframe[data-cosmic-prxy]')?.src===url,relayOrigin+'/',{timeout:12000});
    const frame=await (await frameElement.elementHandle()).contentFrame();
    await frame.waitForURL(url=>url.origin===relayOrigin,{waitUntil:'domcontentloaded',timeout:12000});

    stage='receive a matching ticket in the registered production iframe';
    // Exercise the documented request from the actual companion browsing context.
    // Observe only a boolean; never return, decode, persist, or log the ticket.
    const gotTicket=await frame.evaluate(origin=>new Promise(resolve=>{
      const nonce=crypto.randomUUID();
      const timeout=setTimeout(()=>done(false),10000);
      function done(ok) {clearTimeout(timeout);window.removeEventListener('message',onMessage);resolve(ok);}
      function onMessage(event) {
        if (event.source===parent && event.origin===origin && event.data?.type==='cosmic-pr-xy:session-response' &&
            event.data.nonce===nonce && typeof event.data.ticket==='string' && event.data.ticket.split('.').length===3) done(true);
      }
      window.addEventListener('message',onMessage);
      parent.postMessage({type:'cosmic-pr-xy:session-request',app:'cosmic-pr-xy',audience:'cosmic-pr-xy-relay',nonce},origin);
    }),origin);
    if (!gotTicket) throw new Error('No corresponding ticket returned to iframe');
    await context.close();
    console.log('::notice title=Cosmic Pr-xy browser handoff::Signed-in Apps launch and matching production iframe ticket verified. Relay browsing was not tested.');
  }
} catch (_) {
  // Browser/network errors can contain request metadata. Output only the stage.
  console.error(`::error title=Cosmic Pr-xy browser handoff::Verification failed at stage: ${stage}.`);
  process.exitCode=1;
} finally {
  await browser?.close();
}
