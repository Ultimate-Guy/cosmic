// Manual production check. Do not record traces, screenshots, or raw API errors.
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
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
const incorrect='Username or password is incorrect.';
const unreachable='Could not reach Cosmic. Check your connection and try again.';
const rejected='The return link is not allowed. Cosmic Pr-xy will open instead.';
const publicText=[loginTitle,entryRequired,rejected,incorrect,unreachable,
  'This browser is waiting for owner approval. Log in again after it is approved.',
  'Could not complete Cosmic sign-in. Please try again.', 'Could not sign in. Try again.',
  'Too many attempts. Wait and try again.', 'Cosmic Pr-xy','AP Calculus AB','Not found'];
let username=process.env.COSMIC_PRXY_TEST_USERNAME?.trim();
let password=process.env.COSMIC_PRXY_TEST_PASSWORD;
let device=process.env.COSMIC_PRXY_TEST_DEVICE_ID?.trim();
let signup, signupApproved=false;
const ephemeral=process.env.COSMIC_PRXY_EPHEMERAL_ACCOUNT==='true';
let browser, cookie, failed=false, accountDenied=false;

function requireThat(value,label){ if(!value) throw new Error(label); }
function notice(label,message){ console.log(`::notice title=${label}::${message}`); }
async function accountApi(path,body,token){
  const response=await fetch(origin+path,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{Origin:origin,'Content-Type':'application/json','X-Cosmic-Device':device,...(token?{Authorization:`Bearer ${token}`}:{})},
    body:JSON.stringify(body)
  });
  return {status:response.status,data:await response.json().catch(()=>({}))};
}
async function requestEphemeralAccount(){
  const run=process.env.GITHUB_RUN_ID;
  const attempt=process.env.GITHUB_RUN_ATTEMPT||'1';
  requireThat(/^\d{1,14}$/.test(run||'')&&/^\d{1,3}$/.test(attempt),'GitHub run identity');
  username=`prxytest${run}${attempt}`;
  password=randomBytes(24).toString('hex');
  device=randomBytes(16).toString('hex');
  const created=await accountApi('/api/usernames/reserve',{username,password,request_message:'Disposable Pr-xy sign-in verification. Please approve this request for the active CI run.'});
  if(created.status!==200||!created.data.pending||!created.data.request_id||!created.data.request_token){
    console.log(`::error title=Pr-xy temporary account::Signup request did not return pending approval (HTTP ${created.status}).`);
    throw new Error('could not create request');
  }
  signup={request_id:created.data.request_id,request_token:created.data.request_token};
  notice('Pr-xy temporary account',`Approve ${username} in the Cosmic owner account-request queue while this run is active (up to 12 minutes).`);
  for(let i=0;i<60;i++){
    const poll=await accountApi('/api/cosmic-features',{action:'account_request_status',...signup}).catch(()=>null);
    if(poll?.data.status==='approved'){signupApproved=true;notice('Pr-xy temporary account',`${username} was approved.`);return;}
    if(['cancelled','blocked','denied','rejected'].includes(poll?.data.status)) break;
    await delay(12000);
  }
  console.log(`::error title=Pr-xy temporary account::${username} was not approved during this run; the live account tests could not proceed.`);
  throw new Error('approval not received');
}
async function cleanEphemeralAccount(){
  if(!signup) return;
  if(!signupApproved){
    const cancel=await accountApi('/api/cosmic-features',{action:'account_request_cancel',...signup});
    if(cancel.data.ok===true){ notice('Pr-xy temporary account','Unapproved signup request cancelled.');return; }
    // If owner approval landed exactly at the time limit, clean up only our account.
    const poll=await accountApi('/api/cosmic-features',{action:'account_request_status',...signup});
    if(poll.data.status!=='approved') return;
  }
  const auth=await accountApi('/api/accounts/login',{username,password});
  if(auth.status!==200||auth.data.username!==username||!auth.data.account_token) throw new Error('could not authenticate disposable account for cleanup');
  const deleted=await accountApi('/api/accounts/delete',{username,confirm_username:username,password},auth.data.account_token);
  requireThat(deleted.data.ok===true,'could not delete disposable account');
  notice('Pr-xy temporary account',`${username} was removed after the test attempt.`);
}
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

  if (ephemeral) { requireThat(cookie,'signed Entry session needed before requesting a disposable account'); await requestEphemeralAccount(); }
  if (!username || !password || !/^[a-f0-9]{32}$/.test(device||'') || !cookie) {
    console.log('::warning title=Pr-xy tests 1-3::NOT RUN. An authorized dedicated username, password, approved browser device ID, and signed Entry session are required. No account login was attempted.');
    if(process.env.COSMIC_PRXY_REQUIRE_ACCOUNT==='true') failed=true;
  } else {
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
      await verifyEntry(context,false);
      return `${login} remained active (HTTP 200, ${loginTitle}); ${entryRequired} Visible Open Cosmic Entry link. ${evidence}. Browser Entry GET HTTP ${entryStatus}; server Entry state authenticated=false.`;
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
  if(ephemeral) {
    try { await cleanEphemeralAccount(); }
    catch (_) { console.log(`::warning title=Pr-xy temporary account::Could not confirm cleanup of ${username}.`); }
  }
  if(failed) process.exitCode=1;
}
