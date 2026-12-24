import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright-core';

const entryPath='/pages/lessons/lessons.html';
const canonicalEntryPath=entryPath.replace(/\.html$/,'');
const settingsPath='/settings/settings.html';
const workerSource=await readFile('worker.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(workerSource).toString('base64'));
async function asset(url){
 if(url.pathname===entryPath)return new Response(null,{status:307,headers:{Location:canonicalEntryPath+url.search}});
 const file=resolve('.'+(url.pathname==='/'?'/index.html':url.pathname===canonicalEntryPath?entryPath:decodeURIComponent(url.pathname)));
 if(!file.startsWith(process.cwd()+'/'))return new Response(null,{status:404});
 try{
  const data=await readFile(file);
  const type=({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css'})[extname(file)];
  return new Response(url.pathname===canonicalEntryPath
   ?String(data).replace("const WORKER_ORIGIN='https://cosmicv2.v75ultimate.workers.dev'",`const WORKER_ORIGIN=${JSON.stringify(origin)}`):data,
   {headers:{'content-type':type||'application/octet-stream'}});
 }catch(_){return new Response(null,{status:404});}
}
const env={ENTRY_ACCESS_CODE:'test-entry-code',COSMIC_ADMIN_PASSWORD:'test-owner-approval',
 ASSETS:{fetch:req=>asset(new URL(req.url))}};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,origin);
  const form=req.method==='POST'&&url.pathname==='/api/entry-auth';
  let response;
  if(form||url.searchParams.has('mathFixture')||([entryPath,canonicalEntryPath,'/','/index.html'].includes(url.pathname)&&req.headers.cookie?.includes('study_session='))){
   const chunks=[];
   if(form)for await(const chunk of req)chunks.push(chunk);
   response=await worker.fetch(new Request(url,{method:req.method,headers:req.headers,body:form?Buffer.concat(chunks):undefined}),env);
  }else response=await asset(url);
  const headers=Object.fromEntries(response.headers);
  const cookies=response.headers.getSetCookie();
  if(cookies.length)headers['set-cookie']=cookies;
  res.writeHead(response.status,headers).end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error(error);res.writeHead(500).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 async function fixture(username){
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('https://**',route=>route.abort());
  await context.route('**/api/**',route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/api/entry-auth'){
    if(route.request().headers()['content-type']?.startsWith('application/x-www-form-urlencoded'))return route.continue();
    assert.equal(route.request().postDataJSON().code,'test-entry-code');
   }
   if(url.pathname==='/api/accounts/login')assert.equal(route.request().postDataJSON().username,username);
   if(url.pathname==='/api/cosmic-profile'&&url.searchParams.get('username')!==username)
    return route.fulfill({status:401,json:{ok:false,error:'unauthorized'}});
   return route.fulfill({json:{ok:true,username,account_token:'local-fixture',preferred_name:'Fixture',profile:{username},global:{},notifications:[]},
    headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'}});
  });
  return context;
 }
 function traceInnerDocuments(context){
  const navigations=[];
  context.on('request',request=>{
   const url=new URL(request.url());
   if(url.origin!==origin||!request.isNavigationRequest())return;
   try{if(request.frame().parentFrame())navigations.push(url.pathname+url.search);}catch(_){}
  });
  return navigations;
 }
 async function signIn(page,username){
  await page.locator('#pass-field').fill('test-entry-code');
  await page.locator('#entry-submit').click();
  const form=page.locator('#cosmic-required-account');
  await form.locator('[data-mode=login]').click();
  await form.locator('[name=username]').fill(username);
  await form.locator('[name=password]').fill('fixture-password');
  await form.locator('button[type=submit]').click();
 }
 const fresh=await fixture('NewPlayer');
 const freshNavigations=traceInnerDocuments(fresh);
 const apiHeaders={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Credentials':'true'};
 await fresh.route('**/api/usernames/reserve',route=>route.fulfill({status:202,headers:apiHeaders,
  json:{ok:true,pending:true,username:'NewPlayer',request_id:'fixture-id',request_token:'fixture-request'}}));
 let approve;
 const approval=new Promise(resolve=>{approve=resolve;});
 await fresh.route('**/api/cosmic-features',async route=>{
  if(route.request().postDataJSON()?.action!=='account_request_status')return route.fallback();
  await approval;
  return route.fulfill({headers:apiHeaders,json:{ok:true,username:'NewPlayer',status:'approved'}});
 });
 // Emulate a real browser refusing popup creation once the submit gesture
 // has expired, even though Playwright normally disables popup blocking.
 await fresh.addInitScript(()=>{
  if(window!==window.top)return;
  const open=window.open;
  window.open=function(...args){
   if(window.testSignInPending)return null;
   return open.apply(this,args);
  };
 });
 await fresh.route('**/api/accounts/login',async route=>{
  const top=route.request().frame();
  await top.evaluate(()=>{window.testSignInPending=true;});
  await new Promise(resolve=>setTimeout(resolve,350));
  return route.fallback();
 });
 const google='https://www.google.com/';
 await fresh.route(google,route=>route.fulfill({body:'Google'}));
 const homeHops=[];
 fresh.on('request',request=>{if(request.isNavigationRequest()&&new URL(request.url()).origin===origin)homeHops.push(new URL(request.url()).pathname);});
 const original=await fresh.newPage();
 await original.goto(origin+'/?mathFixture=1');
 const mathForm=original.locator('#study-signin form');
 await mathForm.locator('[name=code]').fill('test-entry-code');
 await mathForm.locator('[name=admin_password]').fill('test-owner-approval');
 assert.equal(fresh.pages().length,1,'no cloak launches on the math page');
 await mathForm.getByRole('button',{name:'Enter',exact:true}).click();
 await original.waitForURL(origin+'/');
 const signup=original.locator('#cosmic-required-account');
 await signup.locator('[name=username]').fill('NewPlayer');
 await signup.locator('[name=password]').fill('fixture-password');
 await signup.locator('[name=confirm]').fill('fixture-password');
 await signup.getByRole('button',{name:'Send request for approval',exact:true}).click();
 await signup.getByText(/waiting for the Cosmic owner to approve it/).waitFor();
 assert.equal(fresh.pages().length,1,'the pending account request cannot launch a cloak');
 assert.equal(await original.locator('#cosmic-entry-cloak').count(),0,'no type picker on first visit');
 approve();
 await signup.getByText(/Your account request was approved/).waitFor();
 const opened=original.waitForEvent('popup');
 await signup.locator('[name=password]').fill('fixture-password');
 await signup.locator('button[type=submit]').click();
 const popup=await opened;
 await popup.locator('#cosmic-entry-frame').waitFor();
 assert.equal(popup.url(),'about:blank');
 const dashboard=popup.frameLocator('#cosmic-entry-frame');
 await dashboard.locator('#cc-root .cc-feature').waitFor();
 assert.deepEqual(freshNavigations,['/?cosmicCloakShell=1&cosmicCloakMode=blank'],'Home renders from the first cloak document');
 await original.waitForURL(google);
 assert.deepEqual(homeHops,['/','/api/entry-auth','/','/'],'Signed Home never requests Games before or inside the cloak');
 assert.equal(await dashboard.locator('.cc-no-cloak, #cc-auto-none, #cosmic-entry-cloak').count(),0);
 // Settings can change future launches to Blob but cannot disable cloak.
 const settings=await fresh.newPage();
 await settings.addInitScript(()=>{sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');});
 await settings.goto(origin+settingsPath);
 const blank=settings.locator('[data-auto-cloak=blank]');
 await blank.waitFor();
 assert.equal(await blank.getAttribute('aria-checked'),'true');
 assert.equal(await settings.locator('[data-auto-cloak=off]').isVisible(),false);
 assert.equal(await settings.evaluate(()=>{CosmicAutoCloak.setPreference('off');return CosmicAutoCloak.getPreference().enabled;}),true);
 await settings.locator('[data-auto-cloak=blob]').click();
 const returning=await fresh.newPage();
 // A new top-level tab shares signed Entry/account storage, but not sessionStorage.
 // Hold the iframe HTML itself and then its account verification. The
 // opener must reach Limit Lab before either finishes; the child must not
 // reveal Command Center before verification finishes.
 let releaseChild, requestChild, releaseAccount, requestAccount;
 const childBlock=new Promise(resolve=>releaseChild=resolve);
 const childRequested=new Promise(resolve=>requestChild=resolve);
 const accountBlock=new Promise(resolve=>releaseAccount=resolve);
 const accountRequested=new Promise(resolve=>requestAccount=resolve);
 const innerHome=url=>url.origin===origin&&url.pathname==='/'&&url.searchParams.get('cosmicCloakShell')==='1';
 const delayChild=async route=>{requestChild();await childBlock;return route.continue();};
 const delayAccount=async route=>{
  if(route.request().frame().parentFrame()){
   requestAccount();
   await accountBlock;
  }else if(route.request().frame().page()===returning){
   throw new Error('The original tab must not start a duplicate Cloud account check');
  }
  return route.fallback();
 };
 await fresh.route(innerHome,delayChild);
 await fresh.route('**/api/cosmic-profile?*',delayAccount);
 const study=origin+'/limit-lab/';
 await fresh.route(study,route=>route.fulfill({body:'Limit Lab'}));
 // Mimic a regular tab that is not script-closable and verify real navigation.
 await returning.addInitScript(()=>{
  if(window===window.top){
   window.close=()=>{};
   try{sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');}catch(_){}
  }
 });
 const handoff=returning.waitForURL(study,{waitUntil:'commit',timeout:8000});
 const expectedBlob=returning.waitForEvent('popup');
 await returning.goto(origin+'/',{waitUntil:'commit'});
 const blob=await expectedBlob;
 try{
  await blob.locator('#cosmic-entry-frame').waitFor();
  assert.match(blob.url(),/^blob:/);
  await Promise.all([childRequested,handoff]);
  assert.equal(await blob.frameLocator('#cosmic-entry-frame').locator('#cc-root').count(),0,
   'The opener leaves before the popup receives Home');
  releaseChild();
  await accountRequested;
  const protectedFrame=await (await blob.locator('#cosmic-entry-frame').elementHandle()).contentFrame();
  assert.equal(await protectedFrame.evaluate(()=>sessionStorage.getItem('cosmicGamesAccessGrantedV1')),null,
   'The returning shell does not inherit an old access-granted marker');
  assert.equal(await blob.frameLocator('#cosmic-entry-frame').locator('#cc-root').isVisible(),false,
   'The popup does not expose Command Center before the account is verified');
 }finally{releaseChild();releaseAccount();}
 await blob.frameLocator('#cosmic-entry-frame').locator('#cc-root .cc-feature').waitFor();
 await fresh.unroute(innerHome,delayChild);
 await fresh.unroute('**/api/cosmic-profile?*',delayAccount);
 // A browser that blocks automatic windows still retries straight to Home.
 const blockedHome=await fresh.newPage();
 await blockedHome.addInitScript(()=>{
  if(window!==window.top)return;
  const open=window.open;
  window.open=(...args)=>navigator.userActivation.isActive?open.apply(window,args):null;
 });
 await blockedHome.goto(origin+'/');
 const retryHome=blockedHome.getByRole('button',{name:'Open Cosmic',exact:true});
 await retryHome.waitFor();
 assert.equal(new URL(blockedHome.url()).pathname,'/');
 assert.equal(await blockedHome.locator('#cc-root').isVisible(),false);
 const reopened=blockedHome.waitForEvent('popup');
 await retryHome.click();
 const retriedHome=await reopened;
 await retriedHome.frameLocator('#cosmic-entry-frame').locator('#cc-root .cc-feature').waitFor();
 assert.equal(await retriedHome.frameLocator('#cosmic-entry-frame').locator('#site-content').count(),0);
 await retriedHome.close();
 // A signed-in account in a new Studio tab needs a fresh tab handoff.
 const studio=await fresh.newPage();
 freshNavigations.length=0;
 const studioLink='/cosmic-studio.html?view=fixture#offline';
 const studioOpened=studio.waitForEvent('popup');
 await studio.goto(origin+studioLink);
 const studioPopup=await studioOpened;
 await studioPopup.locator('#cosmic-entry-frame').waitFor();
 assert.match(studioPopup.url(),/^blob:/);
 const studioFrame=await (await studioPopup.locator('#cosmic-entry-frame').elementHandle()).contentFrame();
 await studioFrame.waitForURL(origin+studioLink);
 await studioFrame.locator('#pack-search').waitFor();
 assert.deepEqual(freshNavigations,['/cosmic-studio.html?view=fixture'],'Studio renders from the first cloak document');
 assert.equal(await studioFrame.evaluate(()=>sessionStorage.getItem('cosmicPendingProtectedDestinationV1')),null);
 await studioPopup.close();
 await studio.close();
 await fresh.close();

 // A saved Blob preference can also reuse the trusted sign-in click rather
 // than requiring a second popup permission after verification completes.
 const blobLogin=await fixture('BlobPlayer');
 await blobLogin.addInitScript(()=>{
  if(window!==window.top)return;
  localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:true,type:'blob'}));
  const open=window.open;
  window.open=(...args)=>window.testSignInPending?null:open.apply(window,args);
 });
 await blobLogin.route('**/api/accounts/login',async route=>{
  await route.request().frame().evaluate(()=>{window.testSignInPending=true;});
  return route.fallback();
 });
 const blobLoginPage=await blobLogin.newPage();
 await blobLoginPage.goto(origin+entryPath);
 const reserved=blobLoginPage.waitForEvent('popup');
 await signIn(blobLoginPage,'BlobPlayer');
 const blobCloak=await reserved;
 await blobCloak.waitForURL(/^blob:/);
 await blobCloak.frameLocator('#cosmic-entry-frame').locator('#cc-root .cc-feature').waitFor();
 await blobLogin.close();

 // An older disabled preference and skip flag can't bypass the launch even if
 // this browser blocks the automatic attempt. Retry opens the default cloak.
 const legacy=await fixture('ExistingPlayer');
 const legacyNavigations=traceInnerDocuments(legacy);
 const legacyPage=await legacy.newPage();
 await legacyPage.addInitScript(()=>{
  if(window.top!==window.self)return;
  localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blob'}));
  localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
  sessionStorage.setItem('cosmicAutoCloakSkipSessionV1','1');
  const open=window.open;
  window.open=(...args)=>window.allowFixturePopup?open.apply(window,args):null;
 });
 const deepLink='/offline-packs.html?view=fixture#cc-music-packs';
 await legacyPage.goto(origin+deepLink);
 await legacyPage.waitForURL('**'+canonicalEntryPath);
 await signIn(legacyPage,'ExistingPlayer');
 const retry=legacyPage.getByRole('button',{name:'Open Cosmic',exact:true});
 await retry.waitFor();
 assert.equal(await legacyPage.locator('#site-content').isVisible(),false,'blocked popup does not reveal an uncloaked catalog');
 assert.equal(await legacyPage.getByText(/continue without cloaking/i).count(),0);
 await legacyPage.evaluate(()=>window.allowFixturePopup=true);
 const retryPopup=legacyPage.waitForEvent('popup');
 await retry.click();
 const retried=await retryPopup;
 await retried.locator('#cosmic-entry-frame').waitFor();
 assert.equal(retried.url(),'about:blank');
 const deepFrame=await (await retried.locator('#cosmic-entry-frame').elementHandle()).contentFrame();
 await deepFrame.waitForURL(origin+deepLink);
 await deepFrame.getByRole('heading',{name:'Offline Packs',exact:true}).waitFor();
 assert.deepEqual(legacyNavigations,['/offline-packs.html?view=fixture'],'Offline Packs opens without an extra Entry document');
 assert.equal(await deepFrame.locator('#cosmic-required-account').count(),0);
 await legacy.close();

 // An owner preference is separate from the shared browser preference.
 const owner=await fixture('TheDevilAngel');
 const ownerPage=await owner.newPage();
 await ownerPage.addInitScript(()=>localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'})));
 await ownerPage.goto(origin+entryPath);
 const ownerOpening=ownerPage.waitForEvent('popup');
 await signIn(ownerPage,'TheDevilAngel');
 const ownerPopup=await ownerOpening;
 await ownerPopup.locator('#cosmic-entry-frame').waitFor();
 assert.equal(ownerPopup.url(),'about:blank','a legacy shared Off preference does not opt the owner out');
 const ownerSettings=await owner.newPage();
 await ownerSettings.addInitScript(()=>{sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');});
 await ownerSettings.goto(origin+settingsPath);
 const off=ownerSettings.locator('[data-auto-cloak=off]');
 await off.waitFor();
 assert.equal(await off.getAttribute('aria-checked'),'false');
 await off.click();
 assert.equal(await ownerSettings.evaluate(()=>JSON.parse(localStorage.getItem('cosmicOwnerAutoCloakV1')).enabled),false);
 await ownerSettings.goto(origin+'/');
 await ownerSettings.locator('.cc-no-cloak').waitFor();
 const settingsAgain=await owner.newPage();
 await settingsAgain.addInitScript(()=>{sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');});
 await settingsAgain.goto(origin+settingsPath);
 await settingsAgain.locator('[data-auto-cloak=off]').waitFor();
 // Replacing storage doesn't replace the verified identity in an open page.
 await ownerSettings.evaluate(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'OtherPlayer',account_token:'other-token'})));
 await settingsAgain.locator('[data-auto-cloak=off]').waitFor({state:'hidden'});
 await owner.close();
 console.log('Required Auto Cloak: real Worker math handoff, first signup and sign-in, About:Blank, saved Blob, legacy Off migration and popup retry, plus the verified owner exception passed.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
