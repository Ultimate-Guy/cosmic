// Manual production check. Do not record traces, screenshots, or raw API errors.
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import {askPrxyStatus,dogehubCdnFixture,dogehubPages,mountPrxyStatus,verifyBlockedPrxyCookies,verifyCdnStatusChain,verifyDirectCdnStatusIgnored,verifyUnlistedPrxySender} from './test-cosmic-prxy-status-harness.mjs';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const login=origin+'/apps/cosmic-pr-xy/login.html';
const loginScript=origin+'/apps/cosmic-pr-xy/login.js';
const expectedLoginScriptDigest=createHash('sha256').update(readFileSync('apps/cosmic-pr-xy/login.js')).digest('hex');
const clean=origin+'/apps/cosmic-pr-xy/login';
const app=origin+'/apps/cosmic-pr-xy/';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const rollbackCdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg';
const previousCdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@c1709d73b3d13e352e222bac4e98dc0486dad839/index.svg';
const priorCdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@0b0da010966226a94147d6fcb54f6577d7a4c0eb/index.svg';
const originalMain='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const unlisted='https://example.com/';
const priorLoginDigest='c3c36f62ca334d335d288cde41f9196fe564847b645eba406a44323813a91d7f'; // production source at 177a989
const pinnedRef='cca11018c097d5dc4aa0ea4a080262618c96e580';
const originalPinned=originalMain.replace('@main',`@${pinnedRef}`);
const dogehubLauncher=origin+'/apps/app.html?url='+encodeURIComponent(cdn)+'&name=Cosmic+Pr-xy';
const dogehubModule=cdn.replace('/index.svg','/UqXob4bh.js');
const dogehubSandbox='allow-scripts allow-same-origin allow-top-navigation-by-user-activation';
const statusUrl=origin+'/apps/cosmic-pr-xy/session-check.html';
const chainUrls=`${dogehubCdnFixture} (intercepted CDN fixture) → ${dogehubPages} (live Pages) → ${statusUrl} (live Worker)`;
const returning=target=>login+'?return='+encodeURIComponent(target);
const loginTitle='Log in to Cosmic Pr-xy';
const entryRequired="You're signed in, but Cosmic Entry is required to open Cosmic Pr-xy.";
const incorrect='Username or password is incorrect.';
const unreachable='Could not reach Cosmic. Check your connection and try again.';
const rejected='The return link could not be verified.';
const publicText=[loginTitle,entryRequired,rejected,incorrect,unreachable,
  'This browser is waiting for owner approval. Log in again after it is approved.',
  'Could not complete Cosmic sign-in. Please try again.', 'Could not sign in. Try again.',
  'Too many attempts. Wait and try again.', 'Cosmic Pr-xy','AP Calculus AB','Not found'];
let username=process.env.COSMIC_PRXY_TEST_USERNAME?.trim();
let password=process.env.COSMIC_PRXY_TEST_PASSWORD;
let device=process.env.COSMIC_PRXY_TEST_DEVICE_ID?.trim();
const managed=process.env.COSMIC_PRXY_MANAGED_ACCOUNT==='true';
let adminToken, managedReady=false;
let browser, cookie, failed=false, accountDenied=false;

function requireThat(value,label){ if(!value) throw new Error(label); }
function notice(label,message){
  console.log(/^(DogeHub embed|DogeHub normal profile|Pr-xy deployed revision|Pr-xy login bytes|DogeHub configured origins|DogeHub verified returns|DogeHub CDN return - unlisted|DogeHub status - signed out)/.test(label)?`::notice title=${label}::${message}`:`${label}: ${message}`);
  if(process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,`- **${label}:** ${message}\n`);
}
async function accountApi(path,body,token){
  const response=await fetch(origin+path,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{Origin:origin,'Content-Type':'application/json','X-Cosmic-Device':device,...(token?{Authorization:`Bearer ${token}`}:{})},
    body:JSON.stringify(body)
  });
  return {status:response.status,data:await response.json().catch(()=>({}))};
}
async function rotateManagedPassword(newPassword){
  const response=await accountApi('/api/admin/test-account',{password:newPassword},adminToken);
  if(![200,201].includes(response.status)||response.data.ok!==true||response.data.username!=='testuser') {
    const collision=response.data.error==='existing-unmanaged-account'?' Existing unmanaged account; not modified.':'';
    console.log(`::error title=Pr-xy managed account::Unable to provision testuser (HTTP ${response.status}).${collision}`);
    throw new Error('managed account unavailable');
  }
  return response.data.status;
}
async function prepareManagedAccount(){
  username='testuser';
  password=randomBytes(32).toString('hex');
  device=randomBytes(16).toString('hex');
  const admin=await accountApi('/api/admin/session',{username:'TheDevilAngel',password:process.env.COSMIC_ENTRY_OWNER_PASSWORD});
  requireThat(admin.status===200&&admin.data.ok&&typeof admin.data.token==='string','admin session for test provisioning');
  adminToken=admin.data.token;
  const cleanup=await accountApi('/api/admin/test-account',{action:'cleanup-legacy-prxy-fixtures'},adminToken);
  if(cleanup.status!==200 || cleanup.data.ok!==true) {
    failed=true;
    console.log(`::error title=Temporary account cleanup::The fixed-name cleanup could not verify all records (HTTP ${cleanup.status}).`);
  }
  const absent=[];
  for(const name of ['prxytest496926790541','prxytest496966369481']){
    const legacy=await fetch(origin+'/api/admin/account?username='+encodeURIComponent(name),{
      headers:{Authorization:`Bearer ${adminToken}`},redirect:'error',signal:AbortSignal.timeout(8000)
    });
    const body=await legacy.json();
    if(legacy.status===404&&body.error==='not-found') absent.push(name);
    else {
      failed=true;
      console.log(`::error title=Temporary account cleanup::Could not confirm absence of ${name} (HTTP ${legacy.status}).`);
    }
  }
  if(absent.length)notice('Temporary account cleanup',`${absent.join(' and ')}: owner account lookup HTTP 404 not-found after cleanup.`);
  const state=await rotateManagedPassword(password);
  managedReady=true;
  const reserved=await accountApi('/api/usernames/reserve',{username:' TestUser ',password});
  requireThat(reserved.status===409 && reserved.data.error==='username-reserved','public signups must reject the reserved name');
  notice('Pr-xy managed account',`testuser ${state==='created'?'created':'reused'}; mixed-case public signup rejected (HTTP 409 username-reserved).`);
}
async function test(label,fn,options={}){
  let context, page, documentStatus, loginStatus, targetStatus;
  try {
    context=await browser.newContext({serviceWorkers:options.serviceWorkers?'allow':'block'});
    if(options.entry) await context.addCookies([{...cookie,httpOnly:true,secure:true,sameSite:'None'}]);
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
        if([cdn,rollbackCdn,previousCdn,priorCdn,originalMain,originalPinned].includes(response.url())) targetStatus=response.status();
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
async function submitLogin(page,user,pass){
  await page.getByLabel('Username').fill(user);
  await page.getByLabel('Password').fill(pass);
  const [response]=await Promise.all([
    page.waitForResponse(r=>r.url()===origin+'/api/accounts/login'&&r.request().method()==='POST'),
    page.getByRole('button',{name:'Log in',exact:true}).click()
  ]);
  const request=response.request(), sent=request.postDataJSON(), headers=request.headers();
  requireThat(Object.keys(sent).sort().join(',')==='password,username' && sent.username===user && sent.password===pass &&
    headers['content-type']==='application/json' && headers['x-cosmic-device']===device,'request format');
  const data=await response.json();
  return {status:response.status(),data};
}
async function signIn(page){
  const {status,data}=await submitLogin(page,username,password);
  if(status!==200){
    await page.locator('#login-status').filter({hasText:/incorrect|waiting|could not|too many/i}).waitFor({timeout:2500}).catch(()=>{});
    accountDenied=[202,401,403,429].includes(status);
    throw new Error('Account API did not authorize the test browser');
  }
  requireThat(data.ok===true && data.username===username && typeof data.account_token==='string' && data.account_token.length>0 &&
    typeof data.session?.id==='string' && data.session.device_label==='Login session' &&
    typeof data.session.created_at==='number' && typeof data.session.last_seen_at==='number','successful response shape');
  return `login API HTTP 200 ${JSON.stringify({ok:true,username:'[test account]',account_token:'[redacted]',session:{id:'[redacted]',device_label:'Login session',created_at:data.session.created_at,last_seen_at:data.session.last_seen_at}})}`;
}
function observeEntry(page){
  return page.waitForResponse(r=>r.url()===origin+'/api/entry-auth'&&r.request().method()==='GET').then(r=>r.status());
}
async function verifyEntry(context,expected){
  const r=await context.request.get(origin+'/api/entry-auth',{maxRedirects:0,timeout:8000});
  requireThat(r.ok() && (await r.json()).authenticated===expected,'server Entry state');
}
async function openDogeHubEmbed(page){
  const wrapper=await page.goto(dogehubLauncher,{waitUntil:'domcontentloaded'});
  requireThat(wrapper?.status()===200 && page.url()===dogehubLauncher,'DogeHub wrapper document');
  const iframe=page.locator('#appframe');
  requireThat(await iframe.getAttribute('src')===cdn && await iframe.getAttribute('sandbox')===dogehubSandbox,'DogeHub iframe source and sandbox');
  await page.getByRole('button',{name:'Return to Cosmic Games',exact:true}).waitFor({state:'visible'});
  requireThat(await page.locator('script:not([data-dogehub-return],[data-cosmic-games-button]),meta[http-equiv]').count()===0,'DogeHub launcher must not load unrelated scripts or redirect');
  const frame=await (await iframe.elementHandle()).contentFrame();
  await frame.waitForURL(cdn,{waitUntil:'domcontentloaded'});
  return frame;
}
async function verifyDogeHubShell(frame){
  await frame.waitForURL(cdn,{waitUntil:'domcontentloaded'});
  await frame.waitForFunction(()=>document.querySelector('#root')?.childElementCount>0 && !document.querySelector('#cosmic-gate'),null,{timeout:16000});
  requireThat(frame.url()===cdn,'exact pinned iframe URL');
  await frame.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
  await frame.waitForFunction(()=>{
    const style=getComputedStyle(document.body);
    return !!document.getElementById('cosmic-theme-style') && style.backgroundColor==='rgb(1, 5, 23)' &&
      style.color==='rgb(234, 244, 255)' && style.backgroundImage.includes('40, 110, 255');
  });
  for (const label of ['Games','Discord','Bookmarks','Support us','Disable Ads','about:blank']) {
    await frame.getByText(label,{exact:true}).filter({visible:true}).first().waitFor({state:'hidden'});
    await frame.getByRole('link',{name:label,exact:true}).filter({visible:true}).first().waitFor({state:'hidden'});
    await frame.getByRole('button',{name:label,exact:true}).filter({visible:true}).first().waitFor({state:'hidden'});
  }
  await frame.waitForFunction(()=>{
    const labels=/discord|bookmarks|support us|disable ads|about:blank/i;
    return ![...document.querySelectorAll('#root :is(div,footer,nav,section,aside)')].some(el=>{
      const style=getComputedStyle(el);
      return ['fixed','sticky'].includes(style.position) && labels.test(el.textContent.replace(/[\s\u200b]+/g,' ')) &&
        el.getClientRects().length && style.visibility==='visible';
    });
  });
  const browserSupport=await frame.evaluate(()=>{
    const key='cosmic-dogehub-embed-fixture';
    localStorage.setItem(key,'ok');
    const storage=localStorage.getItem(key)==='ok';
    localStorage.removeItem(key);
    return storage && self.origin==='https://cdn.jsdelivr.net' && typeof navigator.serviceWorker?.register==='function';
  });
  requireThat(browserSupport,'DogeHub origin, storage, and service worker API');
  requireThat(!/Page fallback:|Ultraviolet exhausted its retries/i.test(await frame.evaluate(()=>document.querySelector('#root')?.textContent||'')),'old fallback text must not appear when the DogeHub engine renders');
}

async function verifyApp(page){
  await page.waitForURL(app,{waitUntil:'domcontentloaded'});
  requireThat(await page.title()==='Cosmic Pr-xy','protected title');
  await page.getByPlaceholder('Search or enter a website address',{exact:true}).waitFor({state:'visible'});
  await page.getByRole('button',{name:'New tab',exact:true}).waitFor({state:'visible'});
}

async function verifyNormalProfile(warmed){
  const label=`DogeHub normal profile - ${warmed?'existing Cosmic session':'clean profile'}`;
  const dir=await mkdtemp(join(tmpdir(),'cosmic-prxy-profile-'));
  let context, page, stage='start Chromium', returned, scriptEvidence='not observed';
  const launch=()=>chromium.launchPersistentContext(dir,{
    executablePath:process.env.CHROME_PATH,headless:false,args:['--no-sandbox','--disable-dev-shm-usage'],
    viewport:{width:1366,height:768},serviceWorkers:'allow'
  });
  try {
    context=await launch();
    await context.addCookies([{...cookie,httpOnly:true,secure:true,sameSite:'None',expires:Math.floor(Date.now()/1000)+3600}]);
    page=context.pages()[0];
    page.setDefaultTimeout(12000);
    if(warmed){
      stage='warm existing session and real service-worker caches';
      await verifyForm(page,login);
      await page.evaluate(id=>localStorage.setItem('cosmicDeviceIdV1',id),device);
      await signIn(page);
      await verifyApp(page);
      await page.evaluate(()=>navigator.serviceWorker.register('/sw.js?v=18',{updateViaCache:'none'}));
      await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:25000});
      const frame=await openDogeHubEmbed(page);
      await verifyDogeHubShell(frame);
      await context.close();
      stage='reopen the same profile without clearing state';
      context=await launch();
      page=context.pages()[0];
      page.setDefaultTimeout(12000);
    }
    stage='load exact return URL and inspect served login.js';
    await verifyEntry(context,true);
    const [script]=await Promise.all([
      page.waitForResponse(response=>response.url()===loginScript),
      verifyForm(page,returning(cdn))
    ]);
    const digest=createHash('sha256').update(await script.body()).digest('hex');
    scriptEvidence=digest===expectedLoginScriptDigest?'current bytes':'different bytes';
    const state=await page.evaluate(async ()=>({
      signedIn:!!JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null')?.account_token,
      worker:!!navigator.serviceWorker.controller,
      warmCache:(await caches.keys()).includes('cosmic-command-center-v1'),
      returnValue:new URLSearchParams(location.search).get('return'),
      rejected:document.getElementById('login-status').textContent.includes('return link could not be verified')
    }));
    requireThat(state.signedIn===warmed && state.worker===warmed && state.warmCache===warmed,'expected retained or clean session/cache state');
    requireThat(state.returnValue===cdn && !state.rejected,'exact return query was preserved and accepted');
    await page.evaluate(id=>localStorage.setItem('cosmicDeviceIdV1',id),device);
    stage='sign in and observe the first destination';
    const destination=page.waitForURL(url=>url.href===cdn||url.href===app,{waitUntil:'commit'});
    await Promise.all([destination,signIn(page)]);
    returned=page.url();
    requireThat(returned===cdn && scriptEvidence==='current bytes','address bar must match CDN and script must match checkout');
    notice(label,`PASS. Address bar after sign-in: ${returned}. Exact return preserved; login.js matched deployed bytes (${script.headers()['cache-control']||'no cache header'}). ${warmed?'Existing account, Entry cookie, service worker and cache storage survived restart.':'Fresh disk-backed profile had no prior account or caches.'}`);
    if(warmed){
      stage='check full-page launcher and embedded engine for overlays';
      const frame=await openDogeHubEmbed(page);
      await verifyDogeHubShell(frame);
      const overlay='#cosmic-gate,#cosmic-entry-cloak,#cosmic-global-notice-banner,#cosmic-required-account,[data-cosmic-overlay]';
      requireThat(await page.locator(overlay).count()===0 && await frame.locator(overlay).count()===0,'no Cosmic overlay in wrapper or DogeHub frame');
      requireThat(await page.locator('#appframe').evaluate(el=>{
        const rect=el.getBoundingClientRect();
        return rect.x===0 && rect.y===0 && rect.width===innerWidth && rect.height===innerHeight;
      }),'launcher iframe fills the viewport');
      notice('DogeHub normal profile - launcher',`PASS. ${dogehubLauncher} opened ${cdn} in the full viewport, with no Cosmic overlay after the app shell mounted.`);
    }
  } catch (_) {
    failed=true;
    const observed=returned||page?.url();
    const safe=[returning(cdn),cdn,app,login].includes(observed)?observed:'other or unavailable';
    console.log(`::error title=${label}::FAIL at ${stage}. Address bar: ${safe}. Browser login.js: ${scriptEvidence}.`);
  } finally {
    await context?.close();
    await rm(dir,{recursive:true,force:true});
  }
}

try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try {
    cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
    const version=await fetch(origin+'/deployment.json',{headers:{Cookie:liveSessionCookieHeader(cookie)},cache:'no-store',signal:AbortSignal.timeout(8000)});
    const sha=version.ok && (await version.json()).source_commit;
    requireThat(/^[a-f0-9]{40}$/.test(sha),'deployment marker');
    notice('Pr-xy deployed revision',sha);
  } catch (_) {
    if (managed) throw new Error('Could not verify the deployed revision');
    notice('Pr-xy deployed revision','Could not read the deployed SHA using the authorized Entry session.');
  }

  await test('DogeHub configured origins',async (page,context)=>{
    const corsOrigin='https://cdn.jsdelivr.net';
    const configUrl=origin+'/api/cosmic-pr-xy/return-config';
    const configResponse=await context.request.get(configUrl,{headers:{Origin:corsOrigin},maxRedirects:0});
    requireThat(configResponse.status()===200 && !configResponse.headers()['access-control-allow-origin'],'return config CORS');
    const config=await configResponse.json();
    requireThat(config.copies?.length===1 && config.copies[0]==='Ultimate-Guy/dogehub-staticv2','only the intended DogeHub copy');
    requireThat(config.pages?.length===1 && config.pages[0]?.origin==='https://ultimate-guy.github.io' && config.pages[0]?.repo==='dogehub-staticv2','only the intended Pages parent');
    const status=await context.request.get(statusUrl,{headers:{Origin:corsOrigin},maxRedirects:0});
    requireThat(status.status()===200 && !status.headers()['access-control-allow-origin'] &&
      status.headers()['content-security-policy']?.split('; frame-ancestors ')[1]===`https://ultimate-guy.github.io ${corsOrigin} ${origin}`,'status iframe ancestor policy');
    const preflight=await context.request.fetch(origin+'/api/accounts/login',{method:'OPTIONS',headers:{Origin:corsOrigin,'Access-Control-Request-Method':'POST'},maxRedirects:0});
    requireThat(preflight.status()===204 && !preflight.headers()['access-control-allow-origin'],'jsDelivr login CORS preflight');
    return `${configUrl} returned HTTP ${configResponse.status()} ${JSON.stringify(config)}. ${statusUrl} has the exact ancestor policy. No jsDelivr CORS, including OPTIONS ${origin}/api/accounts/login.`;
  });

  await test('Pr-xy test 4 - framing',async page=>{
    const baseline=readFileSync(new URL('../apps/cosmic-pr-xy/login.html',import.meta.url));
    requireThat(createHash('sha256').update(baseline).digest('hex')===priorLoginDigest,'checkout login HTML differs from the prior production baseline');
    for(const url of [login,clean]){
      const response=await verifyForm(page,url);
      requireThat((await response.body()).equals(baseline),'live login HTML differs from the prior production baseline');
      requireThat(/(?:^|;)\s*frame-ancestors 'none'\s*(?:;|$)/i.test(response.headers()['content-security-policy']||''),'CSP');
    }
    notice('Pr-xy login bytes',`PASS. ${login} and ${clean} both match the previous production login bytes; SHA-256 ${priorLoginDigest}.`);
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

  await test('DogeHub status - signed out and unlisted messages',async page=>{
    await mountPrxyStatus(page,origin);
    await askPrxyStatus(page,origin,{signedIn:false,entry:false});
    await verifyUnlistedPrxySender(page,origin);
    await verifyCdnStatusChain(page,origin,{signedIn:false,entry:false});
    await verifyDirectCdnStatusIgnored(page,origin);
    return `${chainUrls}: signedIn=false, entry=false, status frame blank. Unlisted sibling and direct CDN parent got no reply.`;
  });
  await test('DogeHub status - unlisted frame',async page=>{
    await mountPrxyStatus(page,origin,{unlisted:true});
    requireThat(!page.frame({url:origin+'/apps/cosmic-pr-xy/session-check.html'}),'unlisted frame blocked');
    await verifyCdnStatusChain(page,origin,null,{unlisted:true});
    return `https://prxy-unlisted.example/relay-test → ${dogehubPages} → ${statusUrl}: Chromium blocked the innermost frame with CSP, and the Pages relay sent no reply.`;
  });

  for (const offline of [true,false]) {
    await test(offline?'Pr-xy simulated API outage':'Pr-xy simulated API throttle',async page=>{
      const expected=offline?unreachable:'Too many attempts. Try again in 30 seconds.';
      // Exercise the deployed JS, but do not send traffic to the live account
      // API or generate real owner-approval notices to trigger a rate limit.
      await page.route(origin+'/api/accounts/login',route=>offline?route.abort('failed'):route.fulfill({
        status:429,headers:{'Retry-After':'30'},json:{ok:false,error:'rate-limited'}
      }));
      await verifyForm(page,clean);
      await page.getByLabel('Username').fill('prxy-ui-fixture');
      await page.getByLabel('Password').fill('fixture-not-a-real-password');
      await page.getByRole('button',{name:'Log in',exact:true}).click();
      await page.getByText(expected,{exact:true}).waitFor({state:'visible'});
      requireThat(page.url()===clean && await page.title()===loginTitle,'failed login must stay on form');
      const setup=offline?'Simulated network failure':'Simulated HTTP 429 {"ok":false,"error":"rate-limited"}, Retry-After: 30';
      return `${clean}, title ${loginTitle}. ${setup}. ${expected}`;
    });
  }

  if (managed) { requireThat(cookie,'signed Entry session needed for managed account testing'); await prepareManagedAccount(); }
  if (!username || !password || !/^[a-f0-9]{32}$/.test(device||'') || !cookie) {
    console.log('::warning title=Pr-xy tests 1-3::NOT RUN. An authorized dedicated username, password, approved browser device ID, and signed Entry session are required. No account login was attempted.');
    if(process.env.COSMIC_PRXY_REQUIRE_ACCOUNT==='true') failed=true;
  } else {
    if (process.env.COSMIC_PRXY_NORMAL_PROFILES==='true') {
      await verifyNormalProfile(true);
      if (!accountDenied) await verifyNormalProfile(false);
    }
    await test('DogeHub embed - signed in with Entry',async (page,context)=>{
      await verifyEntry(context,true);
      await verifyForm(page,login);
      await signIn(page);
      await verifyApp(page);
      const appTarget=await page.evaluate(async ()=>{
        const apps=await (await fetch('/apps/apps.json',{cache:'no-store'})).json();
        return apps.find(app=>app.name==='Cosmic Pr-xy')?.path;
      });
      requireThat(appTarget===cdn,'live Cosmic Pr-xy Apps catalog target');
      const module=page.waitForResponse(r=>r.url()===dogehubModule);
      const frame=await openDogeHubEmbed(page);
      requireThat((await module).status()===200,'DogeHub engine module HTTP status');
      await verifyDogeHubShell(frame);
      return `${dogehubLauncher} → iframe ${cdn}; ${dogehubModule} HTTP 200, app shell mounted without the old fallback text; local storage and service-worker API available. Sandbox: ${dogehubSandbox}.`;
    },{account:true,entry:true,serviceWorkers:true});
    const appsUrl=origin+'/apps/apps.html';
    async function openCard(page){
      // This journey begins after Entry was completed in the current tab.
      // The browser context also has the signed production Entry cookie.
      await page.evaluate(()=>{
        localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
        localStorage.setItem('cosmicAutoCloakPromptV3','true');
        sessionStorage.setItem('cosmicGamesUnlocked','1');
        sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      });
      await page.goto(appsUrl,{waitUntil:'domcontentloaded'});
      const appsAddress=page.url();
      requireThat([appsUrl,origin+'/apps/apps'].includes(appsAddress),'Apps address');
      await page.locator('.app-card').filter({hasText:'Cosmic Pr-xy'}).getByRole('button',{name:'Open',exact:true}).click();
      await page.waitForURL(dogehubLauncher);
      await page.getByRole('button',{name:'Return to Cosmic Games',exact:true}).waitFor({state:'visible'});
      const iframe=page.locator('#appframe');
      requireThat(await iframe.getAttribute('src')===cdn,'live card uses exact pin');
      return {appsAddress,frame:await (await iframe.elementHandle()).contentFrame()};
    }
    await test('DogeHub embed - signed in Apps card',async (page,context)=>{
      await verifyEntry(context,true);
      await verifyForm(page,returning(dogehubLauncher));
      await signIn(page);
      await page.waitForURL(dogehubLauncher,{waitUntil:'domcontentloaded'});
      const {appsAddress,frame}=await openCard(page);
      await verifyDogeHubShell(frame);
      const games=page.getByRole('button',{name:'Return to Cosmic Games',exact:true});
      requireThat(await games.innerText()==='← g-mes','Pr-xy button shows the requested label');
      const start=await games.boundingBox();
      await page.mouse.move(start.x+10,start.y+10);
      await page.mouse.down();
      await page.mouse.move(start.x+120,start.y+95,{steps:8});
      await page.mouse.up();
      const moved=await games.boundingBox();
      requireThat(moved.x>start.x && moved.y>start.y && page.url()===dogehubLauncher,'Games button drags without leaving Pr-xy');
      await Promise.all([page.waitForURL(url=>/\/pages\/lessons\/lessons(?:\.html)?$/.test(url.pathname)),games.click()]);
      return `${appsAddress} → ${dogehubLauncher}; exact DogeHub iframe ${cdn}, without signing in again. DogeHub Games link and bottom-bar items hidden; Cosmic Games button dragged without navigating, then opened ${page.url()} on click.`;
    },{account:true,entry:true,serviceWorkers:true});
    await test('DogeHub embed - signed out and sign-in return',async (page,context)=>{
      await verifyEntry(context,true);
      await verifyForm(page,returning(dogehubLauncher));
      await signIn(page);
      await page.waitForURL(dogehubLauncher,{waitUntil:'domcontentloaded'});
      const {appsAddress,frame}=await openCard(page);
      await verifyDogeHubShell(frame);
      const opened=page.url();
      // Use Chromium's shared cookie jar without relaxing the launcher CSP.
      const signOut=await context.request.post(statusUrl,{headers:{Origin:origin},maxRedirects:0});
      requireThat(signOut.status()===204,'DogeHub sign-out status cookie');
      await page.evaluate(()=>{
        localStorage.removeItem('cosmicCloudAccountV1');
        localStorage.removeItem('cosmicCurrentUserV1');
      });
      await page.reload({waitUntil:'domcontentloaded'});
      const signedOut=page.url();
      const button=page.frameLocator('#appframe').getByRole('link',{name:'Continue with Cosmic',exact:true});
      await button.waitFor({state:'visible'});
      requireThat(await button.getAttribute('target')==='_top' && await button.getAttribute('href')===returning(cdn),'unmodified DogeHub sign-in link');
      await Promise.all([page.waitForURL(returning(opened),{waitUntil:'domcontentloaded'}),button.click()]);
      const atLogin=page.url();
      await signIn(page);
      await page.waitForURL(opened,{waitUntil:'domcontentloaded'});
      const returnedFrame=await (await page.locator('#appframe').elementHandle()).contentFrame();
      await verifyDogeHubShell(returnedFrame);
      return `Apps: ${appsAddress} → card: ${opened} → signed out: ${signedOut} → login: ${atLogin} → after sign-in: ${page.url()}; DogeHub shell loaded at ${returnedFrame.url()}.`;
    },{account:true,entry:true,serviceWorkers:true});
    await test('DogeHub embed - signed in without Entry',async (page,context)=>{
      await verifyEntry(context,false);
      await verifyForm(page,login);
      await signIn(page);
      await page.getByText(entryRequired,{exact:true}).waitFor();
      const modules=[];
      page.on('request',request=>{if(request.url()===dogehubModule)modules.push(request.url());});
      const frame=await openDogeHubEmbed(page);
      await frame.getByText('You are signed in to Cosmic, but Cosmic Entry is required to open Cosmic Pr-xy.',{exact:true}).waitFor({state:'visible'});
      requireThat(modules.length===0,'engine must not be requested without Entry');
      return `${dogehubLauncher} → iframe ${cdn}; visible Cosmic Entry required message. ${dogehubModule} was not requested.`;
    },{account:true,serviceWorkers:true});
    for (const wrong of [true,false]) {
      await test(wrong?'Pr-xy wrong password':'Pr-xy unknown username',async page=>{
        await verifyForm(page,wrong?login:clean);
        const entryChecks=[];
        page.on('request',r=>{if(r.url()===origin+'/api/entry-auth')entryChecks.push(r.url());});
        const {status,data}=await submitLogin(page,wrong?username:`prxyunknown${randomBytes(6).toString('hex')}`,wrong?randomBytes(24).toString('hex'):password);
        requireThat(status===401 && Object.keys(data).sort().join(',')==='error,ok' && data.ok===false && data.error==='invalid-credentials','invalid credential response');
        await page.getByText(incorrect,{exact:true}).waitFor({state:'visible'});
        requireThat(page.url()===(wrong?login:clean) && await page.title()===loginTitle && entryChecks.length===0,'failed login must stay put without checking Entry');
        return `${page.url()} (HTTP 200, ${loginTitle}); POST application/json {username,password}, X-Cosmic-Device (values omitted). Login API HTTP ${status} ${JSON.stringify(data)}. ${incorrect} No Entry request.`;
      },{account:true});
    }
    await test('Pr-xy test 1 - Entry sign-in',async (page,context)=>{
      await verifyEntry(context,true);
      await verifyForm(page,login);
      const [entryStatus,evidence]=await Promise.all([observeEntry(page),signIn(page)]);
      requireThat(entryStatus===200,'Entry response');
      await verifyApp(page);
      await mountPrxyStatus(page,origin);
      await askPrxyStatus(page,origin,{signedIn:true,entry:true});
      const chain=await context.newPage();
      await verifyCdnStatusChain(chain,origin,{signedIn:true,entry:true});
      await chain.close();
      notice('DogeHub status - signed in with Entry',`PASS. ${chainUrls}: signedIn=true, entry=true, status frame blank.`);
      const blocked=await verifyBlockedPrxyCookies(page,origin,url=>fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)}));
      notice('Pr-xy third-party cookies blocked',`PASS (${blocked}). Public HTTP 200 iframe replied signedIn=false, entry=false within the bounded test window.`);

      return `${login} → ${app}; title Cosmic Pr-xy, visible address input and New tab button; ${evidence}. Browser Entry GET HTTP ${entryStatus}; server Entry state authenticated=true.`;
    },{account:true,entry:true});
    if (!accountDenied) await test('Pr-xy test 2 - no Entry',async (page,context)=>{
      await verifyEntry(context,false);
      await verifyForm(page,login);
      const [entryStatus,evidence]=await Promise.all([observeEntry(page),signIn(page)]);
      requireThat(entryStatus===200,'Entry response');
      await page.getByText(entryRequired,{exact:true}).waitFor({state:'visible'});
      await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor({state:'visible'});
      requireThat(page.url()===login && await page.title()===loginTitle,'must stay at the original URL');
      if (managed) {
        const chat=await page.evaluate(async ()=>{
          const account=JSON.parse(localStorage.getItem('cosmicCloudAccountV1'));
          const result=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+account.account_token,'X-Cosmic-Device':localStorage.getItem('cosmicDeviceIdV1')},body:JSON.stringify({action:'bootstrap',username:account.username})});
          return {status:result.status,error:(await result.json()).error};
        });
        requireThat(chat.status===403&&chat.error==='test-account-chat-disabled','managed account must not join chat');
        notice('Pr-xy managed account Chat','HTTP 403 test-account-chat-disabled; no Chat presence established.');
      }
      await verifyEntry(context,false);
      await mountPrxyStatus(page,origin);
      await askPrxyStatus(page,origin,{signedIn:true,entry:false});
      await verifyCdnStatusChain(page,origin,{signedIn:true,entry:false});
      notice('DogeHub status - signed in without Entry',`PASS. ${chainUrls}: signedIn=true, entry=false, status frame blank.`);
      return `${login} remained active (HTTP 200, ${loginTitle}); ${entryRequired} Visible Open Cosmic Entry link. ${evidence}. Browser Entry GET HTTP ${entryStatus}; server Entry state authenticated=false.`;
    },{account:true});
    const verifiedReturns=[];
    for (const [label,target] of [['original main',originalMain],['original commit',originalPinned],['earlier pin',priorCdn],['previous pin',previousCdn],['rollback pin',rollbackCdn],['current pin',cdn]]) {
      if (!accountDenied) await test(`DogeHub CDN return - ${label}`,async (page,context,targetStatus)=>{
        await verifyEntry(context,true);
        const [script]=await Promise.all([
          page.waitForResponse(response=>response.url()===loginScript),
          verifyForm(page,returning(target))
        ]);
        const loginScriptCache=script.headers()['cache-control']||'';
        requireThat(script.status()===200 && /\bno-store\b/.test(loginScriptCache),'login.js must be served uncached');
        requireThat(createHash('sha256').update(await script.body()).digest('hex')===expectedLoginScriptDigest,'browser received stale login.js bytes');
        await signIn(page);
        await page.waitForURL(target,{waitUntil:'commit'});
        requireThat(targetStatus()===200,'allowlisted return must reach the SVG with HTTP 200');
        verifiedReturns.push(target);
        return `${returning(target)} → address bar ${page.url()}; destination HTTP ${targetStatus()}. Browser login.js matched the deployed source (Cache-Control: ${loginScriptCache}).`;
      },{account:true,entry:true});
    }
    if (verifiedReturns.length===6) notice('DogeHub verified returns',`PASS. Top-level login returned to all six allowed CDN URLs (HTTP 200): ${verifiedReturns.join(' | ')}.`);
    if (!accountDenied) await test('DogeHub CDN return - unlisted',async (page,context)=>{
      await verifyEntry(context,true);
      let escaped=false;
      page.on('request',r=>{if(r.isNavigationRequest()&&r.url()===unlisted)escaped=true;});
      await verifyForm(page,returning(unlisted));
      await page.locator('#login-status').getByRole('link',{name:'Retry DogeHub launcher'}).waitFor();
      requireThat((await page.locator('#login-status').textContent()).startsWith(rejected),'unlisted return warning');
      await signIn(page);
      await page.locator('form').waitFor({state:'hidden'});
      await page.getByRole('link',{name:'Retry DogeHub launcher'}).waitFor();
      requireThat(page.url()===returning(unlisted) && !escaped,'no navigation to unlisted host');
      return `${returning(unlisted)} displayed ${rejected} Stayed on login with a visible Retry DogeHub launcher link.`;
    },{account:true,entry:true});
    if (accountDenied) console.log('::warning title=Pr-xy account test::Remaining account checks were skipped after the live login API denied the designated test browser.');
  }
} catch (_) {
  console.log('::error title=Pr-xy browser verification::Could not complete the browser checks.');
  failed=true;
} finally {
  await browser?.close();
  if(managedReady) {
    try {
      await rotateManagedPassword(randomBytes(32).toString('hex'));
      notice('Pr-xy managed account teardown','testuser retained; run password and sessions invalidated.');
    } catch (_) { failed=true;console.log('::error title=Pr-xy managed account teardown::Could not invalidate the run credentials.'); }
  }
  if(failed) process.exitCode=1;
}
