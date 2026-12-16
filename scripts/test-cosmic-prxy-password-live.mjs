// Manual production check. Do not record traces, screenshots, or raw API errors.
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const login=origin+'/apps/cosmic-pr-xy/login.html';
const clean=origin+'/apps/cosmic-pr-xy/login';
const app=origin+'/apps/cosmic-pr-xy/';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const unlisted='https://example.com/';
const returning=target=>login+'?return='+encodeURIComponent(target);
const loginTitle='Log in to Cosmic Pr-xy';
const entryRequired="You're signed in, but Cosmic Entry is required to open Cosmic Pr-xy.";
const rejected='The return link is not allowed. Cosmic Pr-xy will open instead.';
const publicText=[loginTitle,entryRequired,rejected,'Username or password is incorrect.',
  'This browser is waiting for owner approval. Log in again after it is approved.',
  'Could not complete Cosmic sign-in. Please try again.', 'Could not sign in. Try again.',
  'Too many attempts. Wait and try again.', 'Cosmic Pr-xy','AP Calculus AB','Not found'];
const username=process.env.COSMIC_PRXY_TEST_USERNAME?.trim();
const password=process.env.COSMIC_PRXY_TEST_PASSWORD;
const device=process.env.COSMIC_PRXY_TEST_DEVICE_ID?.trim();
let browser, cookie, failed=false, accountDenied=false;

function requireThat(value,label){ if(!value) throw new Error(label); }
function notice(label,message){ console.log(`::notice title=${label}::${message}`); }
async function test(label,fn,options={}){
  let context, page, documentStatus, loginStatus, targetStatus;
  try {
    context=await browser.newContext({serviceWorkers:'block'});
    if(options.entry) await context.addCookies([cookie]);
    if(options.account){
      await context.addInitScript(({origin,device})=>{
        if(location.origin===origin && window===window.top) localStorage.setItem('cosmicDeviceIdV1',device);
      },{origin,device});
    }
    page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('response',response=>{
      const req=response.request();
      if (!req.isNavigationRequest() && response.url()===origin+'/api/accounts/login') loginStatus=response.status();
      let mainDocument=false;
      try { mainDocument=req.isNavigationRequest()&&req.frame()===page.mainFrame(); } catch (_) {}
      if (mainDocument) {
        documentStatus=response.status();
        if(response.url()===cdn) targetStatus=response.status();
      }
    });
    const evidence=await fn(page,context,()=>targetStatus);
    notice(label,`PASS. ${evidence}`);
  } catch (_) {
    failed=true;
    const body=page && await page.locator('body').innerText({timeout:1200}).catch(()=> '');
    const title=page && await page.title().catch(()=> '');
    const known=publicText.filter(text=>body?.includes(text) || title===text);
    const url=page?.url();
    const knownUrl=[login,clean,app,returning(cdn),returning(unlisted),cdn,unlisted].includes(url)?url:'other or unavailable';
    console.log(`::error title=${label}::FAIL at ${knownUrl}; document HTTP ${documentStatus??'unavailable'}, login API HTTP ${loginStatus??'not observed'}; visible text: ${known.join(' | ')||'no recognized text'}.`);
  } finally { await context?.close(); }
}

async function verifyForm(page,url){
  const response=await page.goto(url,{waitUntil:'domcontentloaded'});
  requireThat(response?.status()===200 && page.url()===url && await page.title()===loginTitle,'login document');
  await page.getByRole('button',{name:'Log in',exact:true}).waitFor({state:'visible'});
  return response;
}
async function signIn(page){
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+'/api/accounts/login'&&r.request().method()==='POST'),
    page.getByRole('button',{name:'Log in',exact:true}).click()
  ]);
  if(response.status()!==200){
    await page.locator('#login-status').filter({hasText:/incorrect|waiting|could not|too many/i}).waitFor({timeout:2500}).catch(()=>{});
    accountDenied=[202,401,403,429].includes(response.status());
    throw new Error('Account API did not authorize the test browser');
  }
}
async function verifyEntry(context,expected){
  const r=await context.request.get(origin+'/api/entry-auth',{maxRedirects:0,timeout:8000});
  requireThat(r.ok() && (await r.json()).authenticated===expected,'server Entry state');
}
async function verifyApp(page){
  await page.waitForURL(app,{waitUntil:'domcontentloaded'});
  requireThat(await page.title()==='Cosmic Pr-xy','protected title');
  await page.getByPlaceholder('Search or enter a website address',{exact:true}).waitFor({state:'visible'});
  await page.getByRole('button',{name:'New tab',exact:true}).waitFor({state:'visible'});
}

try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
    const version=await fetch(origin+'/deployment.json',{headers:{Cookie:liveSessionCookieHeader(cookie)},cache:'no-store',signal:AbortSignal.timeout(8000)});
    const sha=version.ok && (await version.json()).source_commit;
    requireThat(/^[a-f0-9]{40}$/.test(sha),'deployment marker');
    notice('Pr-xy deployed revision',sha);
  } catch (_) { notice('Pr-xy deployed revision','Could not read the deployed SHA using the authorized Entry session.'); }

  await test('Pr-xy test 4 - framing',async page=>{
    for(const url of [login,clean]){
      const response=await verifyForm(page,url);
      requireThat(/(?:^|;)\s*frame-ancestors 'none'\s*(?:;|$)/i.test(response.headers()['content-security-policy']||''),'CSP');
    }
    // These test-only documents are fulfilled locally by Chromium, on origins
    // different from Cosmic. The Cosmic document is always fetched from production.
    const outer='https://prxy-frame-test.example/';
    const child='https://prxy-link-test.example/';
    await page.route(outer,route=>route.fulfill({contentType:'text/html',body:
      `<iframe title="Blocked login" src="${login}"></iframe><iframe title="External link" sandbox="allow-scripts allow-top-navigation-by-user-activation" src="${child}"></iframe>`}));
    await page.route(child,route=>route.fulfill({contentType:'text/html',body:
      `<a href="${login}" target="_top">Continue with Cosmic</a>`}));
    const [blocked]=await Promise.all([
      page.waitForEvent('console',{predicate:message=>message.type()==='error'&&message.text().includes("frame-ancestors 'none'")&&message.text().includes(origin)}),
      page.goto(outer,{waitUntil:'domcontentloaded'})
    ]);
    requireThat(blocked.type()==='error','browser blocked the framed login');
    const [top]=await Promise.all([
      page.waitForResponse(r=>r.url()===login&&r.request().isNavigationRequest()&&r.request().frame()===page.mainFrame()),
      page.frameLocator('iframe[title="External link"]').getByRole('link',{name:'Continue with Cosmic'}).click()
    ]);
    await page.waitForURL(login,{waitUntil:'domcontentloaded'});
    requireThat(top.status()===200 && await page.title()===loginTitle,'top navigation');
    await page.getByRole('button',{name:'Log in',exact:true}).waitFor({state:'visible'});
    return `${login} and ${clean} sent frame-ancestors 'none'. Chromium blocked the frame on ${outer}; the sandboxed ${child} target=_top click landed on ${login} (HTTP 200, ${loginTitle}, visible Log in button).`;
  });

  if (!username || !password || !/^[a-f0-9]{32}$/.test(device||'') || !cookie) {
    console.log('::warning title=Pr-xy tests 1-3::NOT RUN. An authorized dedicated username, password, approved browser device ID, and signed Entry session are required. No account login was attempted.');
    if(process.env.COSMIC_PRXY_REQUIRE_ACCOUNT==='true') failed=true;
  } else {
    await test('Pr-xy test 1 - Entry sign-in',async (page,context)=>{
      await verifyEntry(context,true);
      await verifyForm(page,login);
      await signIn(page);
      await verifyApp(page);
      return `${login} → ${app}; title Cosmic Pr-xy, visible address input and New tab button.`;
    },{account:true,entry:true});
    if (!accountDenied) await test('Pr-xy test 2 - no Entry',async (page,context)=>{
      await verifyEntry(context,false);
      await verifyForm(page,login);
      await signIn(page);
      await page.getByText(entryRequired,{exact:true}).waitFor({state:'visible'});
      await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor({state:'visible'});
      requireThat(page.url()===login && await page.title()===loginTitle,'must stay at the original URL');
      await verifyEntry(context,false);
      return `${login} remained active (HTTP 200, ${loginTitle}); ${entryRequired} Visible Open Cosmic Entry link.`;
    },{account:true});
    if (!accountDenied) await test('Pr-xy test 3a - allowed return',async (page,context,targetStatus)=>{
      await verifyEntry(context,true);
      await verifyForm(page,returning(cdn));
      await signIn(page);
      await page.waitForURL(cdn,{waitUntil:'commit'});
      return `${returning(cdn)} → ${cdn}; destination HTTP ${targetStatus()??'not observed'}. The assertion checks navigation, not the remote SVG contents.`;
    },{account:true,entry:true});
    if (!accountDenied) await test('Pr-xy test 3b - unlisted return',async (page,context)=>{
      await verifyEntry(context,true);
      let escaped=false;
      page.on('request',r=>{if(r.isNavigationRequest()&&r.url()===unlisted)escaped=true;});
      await verifyForm(page,returning(unlisted));
      await page.getByText(rejected,{exact:true}).waitFor({state:'visible'});
      await signIn(page);
      await verifyApp(page);
      requireThat(!escaped,'no navigation to unlisted host');
      return `${returning(unlisted)} displayed ${rejected} Then ${app} (Cosmic Pr-xy title, visible address input and New tab button).`;
    },{account:true,entry:true});
    if (accountDenied) console.log('::warning title=Pr-xy account test::Remaining account checks were skipped after the live login API denied the designated test browser.');
  }
} catch (_) {
  console.log('::error title=Pr-xy browser verification::Could not complete the browser checks.');
  failed=true;
} finally {
  await browser?.close();
  if(failed) process.exitCode=1;
}
