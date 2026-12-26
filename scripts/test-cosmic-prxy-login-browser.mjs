import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import {askPrxyStatus,mountPrxyStatus,verifyBlockedPrxyCookies,verifyCdnStatusChain,verifyDirectCdnStatusIgnored,verifyUnlistedPrxySender} from './test-cosmic-prxy-status-harness.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net';
const loginPath='/apps/cosmic-pr-xy/login.html';
const appPath='/apps/cosmic-pr-xy/';
const canonical=origin+'/apps/app.html?'+new URLSearchParams({url:'https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg',name:'Cosmic Pr-xy'});
const allowed=cdn+'/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const pinned=allowed.replace('@main','@cca11018c097d5dc4aa0ea4a080262618c96e580');
const prior=allowed.replace('@main','@0b0da010966226a94147d6fcb54f6577d7a4c0eb');
const previous=allowed.replace('@main','@c1709d73b3d13e352e222bac4e98dc0486dad839');
const rollback=allowed.replace('@main','@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb');
const current=allowed.replace('@main','@ed711ffd25eac12377e9b64b7a4d463291600981');
const companion='https://cosmic-wrapper.test/';
const username='Cosmic fixture', password='fixture-only-password', token='fixture-only-account-token';
const statusId='cbcf1159-bcff-4269-9191-990102db68c1';
const owner='TheDevilAngel',ownerId='53fb61e5-95a1-4dc8-8c6c-68a3548fc279';
const workerSource=await readFile('worker.js');
const {default:worker,UsernameRegistry}=await import('data:text/javascript;base64,'+workerSource.toString('base64'));
const sql=new DatabaseSync(':memory:');
sql.exec('CREATE TABLE accounts(username TEXT PRIMARY KEY); CREATE TABLE account_sessions(id TEXT PRIMARY KEY,username TEXT,revoked_at INTEGER)');
for(const [name,id] of [[username,statusId],[owner,ownerId]]){
  sql.prepare('INSERT INTO accounts VALUES (?)').run(name.toLowerCase());
  sql.prepare('INSERT INTO account_sessions VALUES (?,?,NULL)').run(id,name.toLowerCase());
}
const registryStatus=request=>UsernameRegistry.prototype.prxyStatusSession.call({state:{storage:{
  sql:{exec:(query,...params)=>({toArray:()=>sql.prepare(query).all(...params)})}
}}},request);
const publicFiles=new Set([loginPath.slice(0,-5),'/apps/cosmic-pr-xy/login.js','/apps/cosmic-pr-xy/login.css']);
const calls=[];
const env={
  ENTRY_ACCESS_CODE:'fixture-entry-code', COSMIC_ADMIN_PASSWORD:'fixture-entry-owner',
  ASSETS:{async fetch(request){
    const path=new URL(request.url).pathname;
    if(path===appPath) return new Response('<main id="prxy-fixture">Protected Pr-xy app</main>',{headers:{'Content-Type':'text/html'}});
    if(!publicFiles.has(path)) return new Response(null,{status:404});
    const type=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html';
    return new Response(await readFile('.'+(type==='text/html'?loginPath:path)),{headers:{'Content-Type':type}});
  }},
  USERNAME_REGISTRY:{idFromName:()=>0,get:()=>({async fetch(request){
    const url=new URL(request.url);
    if(url.pathname==='/prxy-status-session') {
      assert.equal(url.origin,'https://internal');
      return registryStatus(request);
    }
    assert.equal(url.origin,origin);
    if(url.pathname==='/site-ban-check') return Response.json({ok:true,banned:false});
    assert.match(request.headers.get('X-Cosmic-Device'),/^[a-f0-9]{32}$/);
    calls.push(url.pathname);
    if(url.pathname==='/login'){
      const body=await request.json();
      assert.deepEqual(Object.keys(body).sort(),['password','username']);
      if(body.username==='Awaiting approval') return Response.json({ok:true,pending:true},{status:202});
      if(![username,owner].includes(body.username) || body.password!==password) return Response.json({ok:false,error:'invalid-credentials'},{status:401});
      return Response.json({ok:true,username:body.username,account_token:token,session:{id:body.username===owner?ownerId:statusId}});
    }
    assert.equal(url.pathname,'/profile');
    assert.ok([username,owner].includes(url.searchParams.get('username')));
    assert.equal(request.headers.get('Authorization'),'Bearer '+token);
    return Response.json({ok:true,profile:{}});
  }})}
};
for(const path of ['/api/accounts/login','/api/cosmic-profile']){
  const preflight=await worker.fetch(new Request(origin+path,{method:'OPTIONS',headers:{Origin:cdn}}),env);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),null);
}
const gatedApps=await worker.fetch(new Request(origin+'/apps/apps.html'),env);
assert.match(await gatedApps.text(),/Calculus/,'Apps stays behind the existing Entry gate');
const gatedLegacy=await worker.fetch(new Request(origin+appPath),env);
assert.doesNotMatch(await gatedLegacy.text(),/cn-browser/,'login does not make the protected app public');

const entryAuth=await worker.fetch(new Request(origin+'/api/entry-auth',{
  method:'POST', headers:{'Content-Type':'application/json'},
  body:JSON.stringify({code:env.ENTRY_ACCESS_CODE,admin_password:env.COSMIC_ADMIN_PASSWORD})
}),env);
assert.equal(entryAuth.status,200);
const entryCookie=entryAuth.headers.get('set-cookie').match(/^study_session=([^;]+)/)[1];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
try {
  let nonCosmicCredentialRequests=0;
  async function open({entry=false,entryUnavailable=false,loginResponse,profileResponse,companionReturn,withCompanion=false}={}){
    const page=await browser.newPage();
    if(entry) await page.context().addCookies([{url:origin,name:'study_session',value:entryCookie,httpOnly:true,secure:true,sameSite:'None'}]);
    await page.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url()), body=req.postData();
      if(url.origin!==origin){
        if(body?.includes(password) || (await req.allHeaders()).authorization) nonCosmicCredentialRequests++;
        if(withCompanion && url.href===companion) return route.fulfill({contentType:'text/html',body:`<iframe src="${allowed}"></iframe>`});
        if(withCompanion && url.href===allowed) {
          const login=origin+loginPath+'?'+new URLSearchParams({return:companionReturn});
          return route.fulfill({contentType:'text/html',body:`<a style="display:block;margin:100px" target="_top" href="${login}">Continue</a>`});
        }
        if([allowed,pinned,prior,previous,current,rollback].includes(url.href)||url.href==='https://ultimate-guy.github.io/dogehub-staticv2/index.svg') return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
        if(url.href===cdn+'/sandbox-test') return route.fulfill({contentType:'text/html',body:`<iframe sandbox="allow-top-navigation-by-user-activation" src="/button"></iframe>`});
        if(url.href===cdn+'/button') return route.fulfill({contentType:'text/html',body:`<a target="_top" href="${origin+loginPath}">Continue with Cosmic</a>`});
        return route.abort();
      }
      if(loginResponse && url.pathname==='/api/accounts/login') {
        return loginResponse==='offline'?route.abort('failed'):route.fulfill(loginResponse);
      }
      if(profileResponse && url.pathname==='/api/cosmic-profile') return route.fulfill(profileResponse);
      if(entryUnavailable && url.pathname==='/api/entry-auth') return route.fulfill({status:503,body:''});
      const result=await worker.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(body?{body}:{})}),withCompanion?{...env,COSMIC_PRXY_WORKER_URL:companion}:env);
      return route.fulfill({status:result.status,headers:Object.fromEntries([...result.headers].filter(([key])=>key!=='set-cookie').concat(result.headers.getSetCookie().length?[['set-cookie',result.headers.getSetCookie().join('\n')]]:[])),body:Buffer.from(await result.arrayBuffer())});
    });
    return page;
  }
  const submit=async(page,user,pass)=>{
    await page.getByLabel('Username').fill(user);
    await page.getByLabel('Password').fill(pass);
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  };
  const fresh=await open();
  await fresh.goto(origin+loginPath);
  assert.equal(await fresh.getByRole('button').count(),1);
  await submit(fresh,username,'wrong');
  await fresh.getByText('Username or password is incorrect.').waitFor();
  assert.equal(fresh.url(),origin+loginPath);
  assert.equal(await fresh.getByRole('link',{name:'Open Cosmic Entry'}).isVisible(),false);
  await submit(fresh,'Awaiting approval',password);
  await fresh.getByText('This browser is waiting for owner approval.',{exact:false}).waitFor();
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('cosmicCloudAccountV1')),null);
  await submit(fresh,username,password);
  await fresh.getByText("You're signed in, but Cosmic Entry is required to open Cosmic Pr-xy.",{exact:true}).waitFor();
  assert.equal(fresh.url(),origin+loginPath);
  const entryLink=fresh.getByRole('link',{name:'Open Cosmic Entry'});
  assert.ok(await entryLink.isVisible());
  assert.equal(await entryLink.getAttribute('href'),'/pages/lessons/lessons.html');
  assert.ok(!(await fresh.context().cookies()).some(cookie=>cookie.name==='study_session'));
  assert.deepEqual(await fresh.evaluate(()=>JSON.parse(localStorage.getItem('cosmicCloudAccountV1'))),{username,account_token:token});
  assert.equal(await fresh.evaluate(()=>sessionStorage.getItem('cosmicGamesAccessGrantedV1')),null);
  assert.deepEqual(calls,['/login','/login','/login','/profile']);
  await fresh.close();

  const json=(status,body,headers)=>({status,json:body,headers});
  for(const [response,message] of [
    ['offline','Could not reach Cosmic. Check your connection and try again.'],
    [{status:503,body:'<h1>Service unavailable</h1>'},'Could not reach Cosmic. Check your connection and try again.'],
    [json(429,{ok:false,error:'rate-limited'}),'Too many attempts. Wait and try again.'],
    [{status:429,body:'Rate limit',headers:{'Retry-After':'90'}},'Too many attempts. Try again in 2 minutes.'],
    [json(429,{ok:false,error:'rate-limited',retry_after_ms:2500}),'Too many attempts. Try again in 3 seconds.'],
    [json(429,{ok:false,error:'rate-limited',retry_after:1}),'Too many attempts. Try again in 1 second.'],
    [json(409,{ok:false,error:'cloud-login-not-enabled'}),'Cosmic could not verify this password here. Try the browser where you originally signed in, or ask the Cosmic owner to help recover the account.'],
    [json(428,{ok:false,error:'device-id-required'}),'Cosmic could not identify this browser. Reload the page and try again.'],
    [json(403,{ok:false,error:'site-banned'}),'This account is blocked from Cosmic.'],
    [json(400,{ok:false,error:'missing-fields'}),'Enter a valid Cosmic username and password.'],
    [json(200,{ok:true}),'Cosmic returned an unexpected sign-in response. Try again.']
  ]) {
    const page=await open({entry:true,loginResponse:response});
    const checked=[];
    page.on('request',request=>{if(request.url()===origin+'/api/entry-auth')checked.push(request.url());});
    await page.goto(origin+loginPath);
    await submit(page,username,password);
    await page.getByText(message,{exact:true}).waitFor();
    assert.equal(page.url(),origin+loginPath);
    assert.equal(checked.length,0,'account failures never proceed to Entry');
    assert.ok(await page.getByRole('button',{name:'Log in'}).isEnabled());
    assert.equal(await page.evaluate(()=>localStorage.getItem('cosmicCloudAccountV1')),null);
    await page.close();
  }
  // Successful legacy setup is attempted only with a matching original
  // password and saved token. It retries normal login and cannot grant Entry.
  for (const entered of ['wrong',password]) {
    const page=await open();
    let repaired=false, setupCalls=0, loginCalls=0;
    await page.route('**/api/accounts/login',route=>{
      loginCalls++;
      return repaired?route.fallback():route.fulfill(json(409,{ok:false,error:'cloud-login-not-enabled'}));
    });
    await page.route('**/api/accounts/password',route=>{
      setupCalls++;
      assert.deepEqual(route.request().postDataJSON(),{username,password,account_token:token,setup_only:true});
      repaired=true;
      return route.fulfill(json(200,{ok:true}));
    });
    await page.goto(origin+loginPath);
    await page.evaluate(async ({username,password,token})=>{
      const salt='original-browser-salt', encoder=new TextEncoder();
      const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
      const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256);
      const hash=Array.from(new Uint8Array(bits),b=>b.toString(16).padStart(2,'0')).join('');
      localStorage.setItem('cosmicAccountsV1',JSON.stringify({[username.toLowerCase()]:{salt,hash,accountToken:token}}));
    },{username,password,token});
    await submit(page,username,entered);
    if (entered===password) await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor();
    else await page.getByText(/Cosmic could not verify this password here/).waitFor();
    assert.equal(setupCalls,entered===password?1:0);
    assert.equal(loginCalls,entered===password?2:1);
    assert.equal(page.url(),origin+loginPath);
    await page.close();
  }

  const deniedProfile=await open({entry:true,profileResponse:json(401,{ok:false,error:'unauthorized'})});
  await deniedProfile.goto(origin+loginPath);
  await submit(deniedProfile,username,password);
  await deniedProfile.getByText('Cosmic could not verify your account session. Log in again to continue.',{exact:true}).waitFor();
  assert.equal(deniedProfile.url(),origin+loginPath);
  assert.equal(await deniedProfile.evaluate(()=>localStorage.getItem('cosmicCloudAccountV1')),null);
  await deniedProfile.close();

  const approved=await open({entry:true});
  await approved.goto(origin+loginPath);
  await submit(approved,username,password);
  await approved.waitForURL(canonical);
  await approved.getByText('Cosmic Pr-xy is temporarily unavailable.',{exact:false}).waitFor();
  await approved.close();

  // A return URL must not bypass the Entry requirement, and a failed Entry
  // request must not be treated as approval.
  for (const entryUnavailable of [false,true]) {
    const page=await open({entryUnavailable});
    const intended=origin+loginPath+'?return='+encodeURIComponent(allowed);
    await page.goto(intended);
    await submit(page,username,password);
    await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor();
    assert.equal(page.url(),intended);
    if (entryUnavailable) await page.getByText(/Cosmic Entry could not be verified/).waitFor();
    await page.close();
  }

  const frameTest=await open();
  await frameTest.goto(cdn+'/sandbox-test');
  await frameTest.frameLocator('iframe').getByRole('link',{name:'Continue with Cosmic'}).click();
  await frameTest.waitForURL(origin+loginPath);
  await frameTest.getByLabel('Password').waitFor();
  assert.equal(frameTest.frames().length,1);
  await frameTest.close();

  // A missing binding cannot send stable launches directly to the CDN. Explicit pins stay exact.
  for (const target of [allowed,pinned,prior,previous,current,rollback]) {
    const page=await open({entry:true});
    await page.route(origin+'/api/cosmic-pr-xy/return-config',route=>route.abort('failed'));
    await page.goto(origin+loginPath+'?return='+encodeURIComponent(target));
    await submit(page,username,password);
    await page.waitForURL(target===allowed?canonical:target,{waitUntil:'commit',timeout:5000});
    await page.close();
  }

  const exactLauncher=origin+'/apps/app.html?url='+allowed+'&name=Cosmic%20Pr-xy';
  const pinnedLauncher=origin+'/apps/app.html?'+new URLSearchParams({url:current,name:'Cosmic Pr-xy'});
  const rollbackLauncher=origin+'/apps/app.html?'+new URLSearchParams({url:rollback,name:'Cosmic Pr-xy'});
  for(const [value,entry,accepted] of [
    [allowed,true,true], [companion,true,true], [allowed,false,true],
    [allowed+'?other=1',true,false], [companion+'other',true,false],
    [companion.replace('.test/','.test.evil.invalid/'),true,false]
  ]){
    const page=await open({entry,withCompanion:true,companionReturn:value});
    await page.goto(pinnedLauncher);
    await page.frameLocator('#appframe').frameLocator('iframe').getByRole('link',{name:'Continue',exact:true}).click();
    await page.getByLabel('Username').waitFor();
    const expected=accepted?companion:value;
    await page.waitForURL(url=>url.searchParams.get('return')===expected);
    assert.equal(new URL(page.url()).searchParams.get('return'),expected);
    await submit(page,username,password);
    if(!entry) await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor();
    else if(accepted) await page.waitForURL(companion);
    else {
      await page.getByRole('link',{name:'Retry DogeHub launcher'}).waitFor();
      await page.locator('form').waitFor({state:'hidden'});
    }
    await page.close();
  }

  for(const value of [null,allowed,companion,canonical,canonical.replace(/name=.*/,'name=DogeHub')]){
    const page=await open({entry:true,withCompanion:true,companionReturn:allowed});
    await page.goto(origin+loginPath+(value?'?'+new URLSearchParams({return:value}):''));
    await submit(page,username,password);
    await page.waitForURL(companion);
    await page.close();
  }
  for (const [value,want] of [[rollback,rollback],[rollbackLauncher,rollbackLauncher],[allowed,canonical],[pinned,pinned],[prior,prior],[previous,previous],[current,current],[pinnedLauncher,canonical],[exactLauncher,canonical],['https://example.com/',origin+appPath],[allowed.replace('@main','@'+'a'.repeat(40)),origin+appPath],['https://ultimate-guy.github.io/dogehub-staticv2/index.svg','https://ultimate-guy.github.io/dogehub-staticv2/index.svg'],
    ['https://cdn.jsdelivr.net/gh/Other/dogehub-staticv2@main/index.svg',origin+appPath],
    ['https://ultimate-guy.github.io/other/index.svg',origin+appPath],
    ['https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg?next=https://evil.test',origin+appPath],
    ['https://cdn.jsdelivr.net.evil.test/',origin+appPath],['javascript:alert(1)',origin+appPath]]) {
    const page=await open({entry:true});
    await page.goto(origin+loginPath+'?return='+encodeURIComponent(value));
    await submit(page,username,password);
    if (want===origin+appPath) {
      await page.getByRole('link',{name:'Retry DogeHub launcher'}).waitFor();
      await page.locator('form').waitFor({state:'hidden'});
      assert.equal(page.url(),origin+loginPath+'?return='+encodeURIComponent(value));
    } else {
      await page.waitForURL(want,{waitUntil:'domcontentloaded'});
    }
    await page.close();
  }
  const duplicate=await open({entry:true});
  await duplicate.goto(origin+loginPath+'?return='+encodeURIComponent(allowed)+'&return='+encodeURIComponent(allowed));
  await duplicate.getByRole('link',{name:'Retry DogeHub launcher'}).waitFor();
  await submit(duplicate,username,password);
  await duplicate.locator('form').waitFor({state:'hidden'});
  assert.equal(new URL(duplicate.url()).pathname,loginPath);
  await duplicate.close();
  for (const [signedIn,entry] of [[false,false],[true,false],[true,true]]) {
    const page=await open({entry});
    if (signedIn) {
      await page.goto(origin+loginPath);
      await submit(page,username,password);
      if (entry) await page.waitForURL(canonical);
      else await page.getByRole('link',{name:'Open Cosmic Entry'}).waitFor();
      const cookies=await page.context().cookies(origin+'/apps/cosmic-pr-xy/session-check.html');
      const statusCookie=cookies.find(cookie=>cookie.name==='__Secure-cosmic_prxy_status');
      assert.ok(statusCookie?.httpOnly && statusCookie?.secure && statusCookie?.sameSite==='None');
      assert.ok(!statusCookie.value.includes(token));
    }
    await mountPrxyStatus(page,origin);
    await askPrxyStatus(page,origin,{signedIn,entry,allowAutoCloak:false},{username:owner,allowAutoCloak:true,entry:true});
    if (!signedIn) await verifyUnlistedPrxySender(page,origin,{expected:{signedIn:false,entry:false,allowAutoCloak:false}});
    if (signedIn && entry) await verifyBlockedPrxyCookies(page,origin,url=>worker.fetch(new Request(url),env),{requireCapability:true});
    if (signedIn && !entry) {
      // A forged proof and a valid proof for a revoked session both fail closed.
      const path=origin+'/apps/cosmic-pr-xy/session-check.html';
      const cookie=(await page.context().cookies(path)).find(c=>c.name==='__Secure-cosmic_prxy_status');
      const tampered=cookie.value.replace(/\.([A-Za-z0-9_-])([A-Za-z0-9_-]{42})$/,(_,first,rest)=>'.'+(first==='a'?'b':'a')+rest);
      await page.context().addCookies([{...cookie,value:tampered}]);
      await page.reload({waitUntil:'load'});
      await askPrxyStatus(page,origin,{signedIn:false,entry:false,allowAutoCloak:false});
      await page.context().addCookies([cookie]);
      sql.prepare('UPDATE account_sessions SET revoked_at=1 WHERE id=?').run(statusId);
      await page.reload({waitUntil:'load'});
      await askPrxyStatus(page,origin,{signedIn:false,entry:false,allowAutoCloak:false});
      sql.prepare('UPDATE account_sessions SET revoked_at=NULL WHERE id=?').run(statusId);
      await page.goto(origin+loginPath);
      assert.equal(await page.evaluate(async path=>(await fetch(path,{method:'POST'})).status,path),204);
      assert.ok(!(await page.context().cookies(path)).some(c=>c.name===cookie.name));
    }
    await page.close();
  }
  const noEntryOwner=await open();
  await noEntryOwner.goto(origin+loginPath);
  await submit(noEntryOwner,owner,password);
  await noEntryOwner.getByRole('link',{name:'Open Cosmic Entry'}).waitFor();
  await mountPrxyStatus(noEntryOwner,origin);
  await askPrxyStatus(noEntryOwner,origin,{signedIn:true,entry:false,allowAutoCloak:false});
  await noEntryOwner.close();

  const chain=await open({entry:true});
  await chain.goto(origin+loginPath);
  await submit(chain,owner,password);
  await chain.waitForURL(canonical);
  await verifyCdnStatusChain(chain,origin,{signedIn:true,entry:true,allowAutoCloak:true},{relayFixture:true});
  await mountPrxyStatus(chain,origin,{sameOriginSibling:true});
  await verifyUnlistedPrxySender(chain,origin,{sameOriginSibling:true,expected:{signedIn:true,entry:true,allowAutoCloak:true}});
  // Keep the profile and Entry cookie, but serve a correctly signed proof
  // whose status lifetime has elapsed. This is distinct from tampering.
  const statusUrl=origin+'/apps/cosmic-pr-xy/session-check.html';
  const originalCookie=(await chain.context().cookies(statusUrl)).find(item=>item.name==='__Secure-cosmic_prxy_status');
  const realTime=Date.now;
  let oldLogin;
  try{
    Date.now=()=>realTime()-31*24*60*60*1000;
    oldLogin=await worker.fetch(new Request(origin+'/api/accounts/login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Cosmic-Device':'a'.repeat(32)},body:JSON.stringify({username:owner,password})}),env);
  }finally{Date.now=realTime;}
  const expired=oldLogin.headers.get('set-cookie').match(/__Secure-cosmic_prxy_status=([^;]+)/)?.[1];
  assert.ok(expired);
  await chain.context().addCookies([{...originalCookie,value:expired}]);
  await chain.reload({waitUntil:'load'});
  await askPrxyStatus(chain,origin,{signedIn:false,entry:true,allowAutoCloak:false},{username:owner,allowAutoCloak:true});
  await chain.context().addCookies([originalCookie]);
  sql.prepare('UPDATE account_sessions SET revoked_at=1 WHERE id=?').run(ownerId);
  await chain.reload({waitUntil:'load'});
  await askPrxyStatus(chain,origin,{signedIn:false,entry:true,allowAutoCloak:false});
  sql.prepare('UPDATE account_sessions SET revoked_at=NULL WHERE id=?').run(ownerId);
  // A valid owner session cannot compensate for a correctly signed but
  // expired Entry cookie, even when the client claims both are valid.
  const originalEntry=(await chain.context().cookies(origin)).find(item=>item.name==='study_session');
  let oldEntry;
  try{
    Date.now=()=>realTime()-366*24*60*60*1000;
    oldEntry=await worker.fetch(new Request(origin+'/api/entry-auth',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({code:env.ENTRY_ACCESS_CODE,admin_password:env.COSMIC_ADMIN_PASSWORD})
    }),env);
  }finally{Date.now=realTime;}
  const expiredEntry=oldEntry.headers.get('set-cookie').match(/^study_session=([^;]+)/)?.[1];
  assert.ok(expiredEntry);
  await chain.context().addCookies([{...originalEntry,value:expiredEntry}]);
  await chain.reload({waitUntil:'load'});
  await askPrxyStatus(chain,origin,{signedIn:true,entry:false,allowAutoCloak:false},{username:owner,entry:true,allowAutoCloak:true});
  await verifyDirectCdnStatusIgnored(chain,origin);
  await chain.close();
  const deniedFrame=await open();
  await mountPrxyStatus(deniedFrame,origin,{unlisted:true});
  assert.equal(deniedFrame.frame({url:origin+'/apps/cosmic-pr-xy/session-check.html'}),null);
  await deniedFrame.close();
  assert.equal(nonCosmicCredentialRequests,0);
  console.log('Pr-xy browser checks passed: sign-in and Entry, return restrictions, iframe handoff, CDN CORS, status-only replies, cookie blocking, and account-scoped capability (including forged claims, revocation, and expired session/Entry).');
} finally { await browser.close(); }
