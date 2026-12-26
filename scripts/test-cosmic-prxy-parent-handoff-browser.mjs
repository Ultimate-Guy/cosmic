import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';

const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const wrapper='https://prxy-wrapper.test';
const cdn='https://cdn.jsdelivr.net';
const target=cdn+'/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const app=cosmic+'/apps/cosmic-pr-xy/embed';
const check=cosmic+'/apps/cosmic-pr-xy/session-check.html';
const shell=wrapper+'/?cosmic_cloak_shell=1';
const google='https://www.google.com/';
const ownerId='53fb61e5-95a1-4dc8-8c6c-68a3548fc279', otherId='cbcf1159-bcff-4269-9191-990102db68c1';
const workerFile=process.env.COSMIC_PRXY_WORKER_TEST_FILE||'worker.js';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile(workerFile)).toString('base64'));
const candidateDir=process.env.COSMIC_DOGEHUB_CANDIDATE_DIR;
const candidateFile=candidateDir?join(candidateDir,'release-worker.mjs'):process.env.COSMIC_DOGEHUB_CANDIDATE_FILE;
const relayOrigin='https://ultimate-guy.github.io';
const candidateGate=candidateDir?await readFile(join(candidateDir,'cosmic-gate.js'),'utf8'):null;
const candidateLook=candidateDir?await readFile(join(candidateDir,'cosmic-look.js'),'utf8'):null;
const candidateRelay=candidateDir?await readFile(join(candidateDir,'index.html'),'utf8'):null;
const candidate=candidateFile?(await import('data:text/javascript;base64,'+(await readFile(candidateFile)).toString('base64'))).default:null;
const config={CDN_URL:target,ALLOWED_EMBED_ORIGIN:cosmic};
let revoked=false;
const env={COSMIC_PRXY_WORKER_URL:wrapper+'/',ENTRY_ACCESS_CODE:'entry-fixture', COSMIC_ADMIN_PASSWORD:'approval-fixture',
  ASSETS:{async fetch(request){
    const path=new URL(request.url).pathname;
    const types={'/apps/cosmic-pr-xy/login':'text/html','/apps/cosmic-pr-xy/login.js':'text/javascript','/apps/cosmic-pr-xy/login.css':'text/css'};
    return types[path]?new Response(await readFile('.'+path+(path.endsWith('/login')?'.html':'')),{headers:{'Content-Type':types[path]}}):new Response(null,{status:404});
  }},USERNAME_REGISTRY:{idFromName:()=>0,get:()=>({async fetch(request){
    const path=new URL(request.url).pathname;
    if(path==='/prxy-status-session'){
      const id=await request.text();
      return !revoked&&[ownerId,otherId].includes(id)?new Response(null,{status:204,headers:{'X-Cosmic-Prxy-Allow-Auto-Cloak':id===ownerId?'1':'0'}}):new Response(null,{status:404});
    }
    if(path==='/login'){
      const {username}=await request.json();
      return Response.json({ok:true,username,account_token:'fixture-account-token',session:{id:username==='TheDevilAngel'?ownerId:otherId}});
    }
    return Response.json({ok:true,profile:{}});
  }})}};
const request=(path,body)=>new Request(cosmic+path,{method:'POST',headers:{Origin:cosmic,'Content-Type':'application/json','X-Cosmic-Device':'a'.repeat(32)},body:JSON.stringify(body)});
const entry=(await worker.fetch(request('/api/entry-auth',{code:env.ENTRY_ACCESS_CODE,admin_password:env.COSMIC_ADMIN_PASSWORD}),env)).headers.get('set-cookie').match(/^study_session=([^;]+)/)[1];
async function statusCookie(username){
  const response=await worker.fetch(request('/api/accounts/login',{username,password:'fixture'}),env);
  return response.headers.get('set-cookie').match(/__Secure-cosmic_prxy_status=([^;]+)/)[1];
}
// Fixture substitutes only the companion or its CDN child, never Cosmic's
// launcher HTML/JS, authorization endpoint, account signature, or popup logic.
function fixtureWrapper(url){
  const opened=url.href===shell;
  return new Response(`<!doctype html><iframe id="appframe" src="${target}${opened?'?cosmic_cloak_shell=1':''}" sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation allow-forms"></iframe><script>
  window.results=[];window.lastId=null;
  addEventListener('message',e=>{
    if(e.origin===${JSON.stringify(cosmic)}&&e.source===parent&&e.data?.type==='dogehub-cloak-parent-result'&&e.data.requestId===lastId){results.push(e.data.status);return;}
    if(e.origin!==${JSON.stringify(cdn)}||e.source!==document.querySelector('iframe').contentWindow)return;
    if(e.data?.type==='dogehub-cloak-app-ready'&&${opened})parent.postMessage({type:'dogehub-cloak-shell-ready'},${JSON.stringify(cosmic)});
    if(e.data?.type==='dogehub-auto-cloak'&&!${opened}){lastId=crypto.randomUUID();parent.postMessage({type:'dogehub-cloak-parent-request',requestId:lastId,mode:e.data.mode},${JSON.stringify(cosmic)});}
  });</script>`,{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':`frame-ancestors 'self' ${cosmic}`}});
}
let candidateRoot,candidateShell;
if(candidate){
  // Execute the unmodified reviewed companion with a fixture CDN response;
  // its actual CSP, message relay, sandbox and ready hop run in Chromium.
  const realFetch=globalThis.fetch;
  try{
    globalThis.fetch=async url=>new URL(typeof url==='string'?url:url.url||url.href).origin===cdn?new Response('fixture cdn bytes'):new Response(null,{status:503});
    candidateRoot=await candidate.fetch(new Request(wrapper+'/'),config);
    candidateShell=await candidate.fetch(new Request(shell),config);
    assert.equal(candidateRoot.status,200);assert.equal(candidateShell.status,200);
  }finally{globalThis.fetch=realFetch;}
}
const deniedPost=await worker.fetch(new Request(check+'?parent-handoff=1',{method:'POST',headers:{Origin:wrapper}}),env);
assert.equal(deniedPost.status,403);
assert.equal(deniedPost.headers.get('access-control-allow-origin'),null);
const launch={headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']};
const browser=await chromium.launch(launch);
try{
  async function setup({username='TheDevilAngel',withEntry=true,profile,fullChain=false,firstUrl=app,delayShell}={}){
    const context=profile?await chromium.launchPersistentContext(profile,{...launch,serviceWorkers:'block'}):await browser.newContext();
    await context.addInitScript(()=>{
      if(window===window.top&&location.hostname==='cosmicv2.v75ultimate.workers.dev')localStorage.setItem('cosmicDeviceIdV1','a'.repeat(32));
      window.parentReplies=[];
      window.addEventListener('message',e=>{
        if(e.data?.type==='dogehub-cloak-parent-result'||e.data?.type==='dogehub-cloak-result')window.parentReplies.push(e.data.status);
      });
    });
    if(withEntry)await context.addCookies([{name:'study_session',value:entry,url:cosmic,expires:Math.floor(Date.now()/1000)+3600,httpOnly:true,secure:true,sameSite:'None'}]);
    if(username)await context.addCookies([{name:'__Secure-cosmic_prxy_status',value:await statusCookie(username),domain:new URL(cosmic).hostname,path:new URL(check).pathname,httpOnly:true,secure:true,sameSite:'None'}]);
    const checks=[],shells=[],forms=[];
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      const send=async res=>route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
      if(url.origin===cosmic){
        const response=await worker.fetch(new Request(url,{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()||undefined}),env);
        if(url.search==='?parent-handoff=1'){
          assert.equal(response.status,200,JSON.stringify({origin:(await req.allHeaders()).origin}));
          assert.equal(response.headers.get('access-control-allow-origin'),null);
          const answer=await response.clone().json();
          assert.deepEqual(Object.keys(answer),['allowAutoCloak']);checks.push(answer.allowAutoCloak);
        }
        return send(response);
      }
      if(url.origin===wrapper){
        assert.ok([wrapper+'/',shell].includes(url.href),'only the configured root or exact shell loads');
        if(url.href===shell)shells.push(url.href);
        return send(candidate?(url.href===shell?candidateShell:candidateRoot).clone():fixtureWrapper(url));
      }
      if(fullChain && url.href===relayOrigin+'/dogehub-staticv2/'){
        return route.fulfill({contentType:'text/html; charset=utf-8',body:candidateRelay});
      }
      if(fullChain && url.origin===cdn){
        if(url.pathname.endsWith('/index.svg'))return route.fulfill({contentType:'text/html; charset=utf-8',body:`
          <div id="cosmic-gate"><p id="cg-status"></p><a id="cg-continue">Continue with Cosmic</a></div><main id="root"></main>
          <script src="./cosmic-gate.js"></script><script src="./cosmic-look.js"></script>`});
        if(url.pathname.endsWith('/cosmic-gate.js'))return route.fulfill({contentType:'text/javascript',body:candidateGate});
        if(url.pathname.endsWith('/cosmic-look.js'))return route.fulfill({contentType:'text/javascript',body:candidateLook});
        if(url.pathname.endsWith('/UqXob4bh.js')){
          if(new URL(req.frame().url()).searchParams.get('cosmic_cloak_shell')==='1' && delayShell)await delayShell;
          return route.fulfill({contentType:'text/javascript',body:'const fixture=document.createElement("p");fixture.textContent="Fixture engine mounted";document.getElementById("root").append(fixture);'});
        }
        return route.abort();
      }
      if(url.origin===cdn){
        if(url.pathname==='/cosmic-form-fixture'){
          forms.push({method:req.method(),data:req.method()==='GET'?url.searchParams.get('sample'):new URLSearchParams(req.postData()).get('sample')});
          return route.fulfill({contentType:'text/html',body:'<p>Fixture form received</p>'});
        }
        const returning=cosmic+'/apps/cosmic-pr-xy/login.html?'+new URLSearchParams({return:wrapper+'/'});
        return route.fulfill({contentType:'text/html',body:`<!doctype html><a target="_top" href="${returning}">Continue with Cosmic</a><p>Fixture launcher</p>
          <form action="/cosmic-form-fixture" method="post"><input type="hidden" name="sample" value="post-fixture"><button>Submit fixture POST</button></form>
          <form action="/cosmic-form-fixture" method="get"><input type="hidden" name="sample" value="get-fixture"><button>Submit fixture GET</button></form>`});
      }
      if(url.href===google)return route.fulfill({contentType:'text/html',body:'<h1>Redirect destination</h1>'});
      return route.abort();
    });
    const page=context.pages()[0]||await context.newPage();
    page.on('pageerror',error=>console.error('Page error:',error.message));
    await page.goto(firstUrl);
    const wrap=page.frame({url:wrapper+'/'});
    assert.ok(wrap);
    const child=()=>wrap.childFrames().find(frame=>frame.url().startsWith(cdn));
    const requestMode=mode=>child().evaluate(value=>parent.postMessage({type:'dogehub-auto-cloak',mode:value},'*'),mode);
    const waitResult=status=>wrap.waitForFunction(value=>window.parentReplies?.includes(value),status);
    const prompt=page.getByRole('region',{name:'Cosmic Pr-xy Auto Cloak'});
    const open=page.getByRole('button',{name:'Open Cosmic Pr-xy',exact:true});
    const cancel=page.getByRole('button',{name:'Cancel',exact:true});
    assert.equal(await page.locator('#appframe').getAttribute('sandbox'),'allow-scripts allow-same-origin allow-top-navigation-by-user-activation');
    return {context,page,wrap,child,requestMode,waitResult,prompt,open,cancel,checks,shells,forms};
  }
  for(const mode of ['blank','blob']){
    const t=await setup();
    await t.child().evaluate(target=>top.postMessage({type:'dogehub-cloak-parent-request',requestId:crypto.randomUUID(),mode:'blank'},target),cosmic);
    await t.wrap.evaluate(target=>parent.postMessage({type:'dogehub-cloak-parent-request',requestId:crypto.randomUUID(),mode:'blob',url:'https://example.com'},target),cosmic);
    // A sibling Worker frame matches the origin but not appframe's WindowProxy.
    await t.page.evaluate(url=>{
      const sibling=document.createElement('iframe');sibling.id='forged-worker';sibling.src=url;document.body.append(sibling);
    },wrapper+'/');
    const sibling=t.page.frameLocator('#forged-worker');
    await sibling.locator('#appframe').waitFor();
    await sibling.locator('body').evaluate((el,target)=>parent.postMessage({type:'dogehub-cloak-parent-request',requestId:crypto.randomUUID(),mode:'blank'},target),cosmic);
    await t.page.locator('#forged-worker').evaluate(el=>el.remove());
    await t.requestMode(mode);
    await t.waitResult('prompted');
    assert.deepEqual(t.checks,[true],'forgeries did not reach authorization');
    await t.open.evaluate(button=>button.click());
    assert.equal(t.context.pages().length,1,'synthetic click cannot reserve a popup');
    assert.deepEqual(t.shells,[],'no shell before a trusted click');
    const [popup]=await Promise.all([t.page.waitForEvent('popup'),t.open.click()]);
    await popup.waitForURL(mode==='blank'?'about:blank':/^blob:/);
    const popupFrame=popup.frameLocator('#cosmic-cloak-worker');
    await popupFrame.locator('#appframe').waitFor();
    assert.equal(await popup.locator('#cosmic-cloak-worker').getAttribute('sandbox'),'allow-scripts allow-same-origin allow-top-navigation-by-user-activation');
    const popupChild=popupFrame.frameLocator('#appframe');
    await popupChild.getByText('Fixture launcher').waitFor();
    await popupChild.locator('body').evaluate((el,target)=>top.postMessage({type:'dogehub-cloak-shell-ready'},target),cosmic);
    await t.wrap.evaluate(target=>parent.postMessage({type:'cosmic-prxy-popup-ready',requestId:crypto.randomUUID()},target),cosmic);
    await t.page.waitForTimeout(250);
    assert.equal(t.page.url(),app,'forged ready and unready shell must not redirect');
    assert.equal(t.checks.length,2);
    assert.deepEqual(t.shells,[shell]);
    await popupChild.locator('body').evaluate((el,target)=>parent.postMessage({type:'dogehub-cloak-app-ready'},target),wrapper);
    await t.page.waitForURL(google);
    assert.deepEqual(t.checks,[true,true,true]);
    assert.equal(await popup.evaluate(()=>window.opener===null),true);
    assert.match(await popupFrame.locator('#appframe').getAttribute('sandbox'),/\ballow-forms\b/);
    // The trusted click is real, but the outer popup sandbox is inherited by
    // the CDN child. Check Chromium's denial as well as zero network traffic.
    for(const method of ['POST','GET']){
      await Promise.all([
        popup.waitForEvent('console',{predicate:msg=>/blocked form submission.*allow-forms/i.test(msg.text()),timeout:8000}),
        popupChild.getByRole('button',{name:'Submit fixture '+method}).click()
      ]);
    }
    assert.deepEqual(t.forms,[],`${mode} must not send a native form request through the outer sandbox`);
    await t.context.close();
  }
  for(const kind of ['blocked','cancelled','closed','revoked']){
    const t=await setup();
    await t.requestMode('blank');await t.waitResult('prompted');
    if(kind==='blocked'){
      await t.page.evaluate(()=>{window.open=()=>null;});await t.open.click();
    }else if(kind==='cancelled')await t.cancel.click();
    else {
      const [popup]=await Promise.all([t.page.waitForEvent('popup'),t.open.click()]);
      const child=popup.frameLocator('#cosmic-cloak-worker').frameLocator('#appframe');
      // Exercise close/revocation after the shell attaches, not a race with
      // the separate opening authorization check.
      await child.getByText('Fixture launcher').waitFor();
      if(kind==='closed')await popup.close();
      else{
        revoked=true;
        await child.locator('body').evaluate((el,target)=>parent.postMessage({type:'dogehub-cloak-app-ready'},target),wrapper);
      }
    }
    await t.waitResult(kind==='revoked'?'failed':kind==='closed'?'cancelled':kind);
    revoked=false;
    assert.equal(t.page.url(),app);
    assert.equal(t.context.pages().length,1);
    assert.equal(await t.prompt.isVisible(),false);
    await t.context.close();
  }
  for(const profile of [{username:'Other'},{username:null},{withEntry:false}]){
    const t=await setup(profile);
    await t.requestMode('blank');await t.waitResult('failed');
    assert.deepEqual(t.checks,[false]);
    assert.equal(await t.prompt.isVisible(),false);
    assert.deepEqual(t.shells,[]);
    await t.context.close();
  }
  // Dismiss the browser's beforeunload confirmation to simulate blocked
  // navigation after readiness. Keep both tabs and expose the fixed fallback.
  const fallback=await setup();
  await fallback.requestMode('blank');await fallback.waitResult('prompted');
  await fallback.page.evaluate(()=>addEventListener('beforeunload',event=>{
    event.preventDefault();event.returnValue='';
  }));
  fallback.page.on('dialog',dialog=>dialog.dismiss());
  const [kept]=await Promise.all([fallback.page.waitForEvent('popup'),fallback.open.click()]);
  const readyChild=kept.frameLocator('#cosmic-cloak-worker').frameLocator('#appframe');
  await readyChild.locator('body').evaluate((el,target)=>parent.postMessage({type:'dogehub-cloak-app-ready'},target),wrapper);
  await fallback.waitResult('navigation-blocked');
  assert.equal(fallback.page.url(),app);
  assert.equal(kept.isClosed(),false);
  assert.equal(await fallback.page.getByRole('link',{name:'Continue to Google'}).getAttribute('href'),google);
  await fallback.context.close();
  // The ordinary Cosmic embed also keeps the same inherited restriction.
  const ordinaryEmbed=await setup();
  await Promise.all([
    ordinaryEmbed.page.waitForEvent('console',{predicate:msg=>/blocked form submission.*allow-forms/i.test(msg.text()),timeout:8000}),
    ordinaryEmbed.child().getByRole('button',{name:'Submit fixture POST'}).click()
  ]);
  assert.deepEqual(ordinaryEmbed.forms,[]);
  await ordinaryEmbed.context.close();
  // Control: navigate directly to the companion so there is no Cosmic outer
  // sandbox. Its existing inner allow-forms must send both fixture requests.
  const directForms=await setup();
  for(const method of ['POST','GET']){
    await directForms.page.goto(wrapper+'/');
    const child=directForms.page.frameLocator('#appframe');
    await child.getByRole('button',{name:'Submit fixture '+method}).click();
    await child.getByText('Fixture form received').waitFor();
  }
  assert.deepEqual(directForms.forms,[{method:'POST',data:'post-fixture'},{method:'GET',data:'get-fixture'}]);
  await directForms.context.close();
  // The official Apps open the existing authorized launcher. Verify the
  // configured Worker and CDN frame load without a copied, stale SJ2 route.
  const daily=await setup();
  await daily.context.grantPermissions(['clipboard-read','clipboard-write'],{origin:cosmic});
  for(const [game,address] of [['krillion','http://krillion.io/'],['nokrillion','http://playdaily.org/noillirk']]) {
    // Actual redirects are covered by test-cosmic-asset-routing (Wrangler).
    await daily.page.goto(app+'?game='+game);
    assert.equal(daily.page.url(),app+'?game='+game);
    const cdnLauncher=daily.page.frameLocator('#appframe').frameLocator('#appframe');
    await cdnLauncher.getByText('Fixture launcher').waitFor();
    assert.equal(await daily.page.getByRole('textbox',{name:'Official game address'}).inputValue(),address);
    await daily.page.getByRole('button',{name:'Copy game address'}).click();
    assert.equal(await daily.page.evaluate(()=>navigator.clipboard.readText()),address);
  }
  await daily.context.close();
  const login=await setup({username:null});
  await login.page.goto(wrapper+'/');
  const direct=login.page.frame({url:new RegExp('^'+cdn)});
  await direct.getByRole('link',{name:'Continue with Cosmic'}).click();
  assert.equal(new URL(login.page.url()).searchParams.get('return'),wrapper+'/');
  await login.page.getByLabel('Username').fill('TheDevilAngel');
  await login.page.getByLabel('Password').fill('fixture');
  await Promise.all([login.page.waitForURL(wrapper+'/'),login.page.getByRole('button',{name:'Log in',exact:true}).click()]);
  await login.context.close();
  if(candidateDir){
    await browser.close();
    // Only temporary test profiles are used. Preserve their sign-in cookie and
    // saved options across Chrome restarts; never open a real user's profile.
    async function preferences(frame,mode){
      return frame.evaluate(async mode=>{
        const db=await new Promise((resolve,reject)=>{
          const r=indexedDB.open('dub-opt');r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);
        });
        try{return await new Promise((resolve,reject)=>{
          const tx=db.transaction('kv',mode?'readwrite':'readonly'),store=tx.objectStore('kv'),request=store.get('options');
          let value;
          request.onsuccess=()=>{
            value=request.result;
            if(mode){value={...value,cosmicCloakMode:mode,wServer:'wss://profile-fixture.invalid/sync/'};store.put(value,'options');}
          };
          tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);
        });}finally{db.close();}
      },mode);
    }
    for(const [label,mode,username] of [['eligible blank','blank','TheDevilAngel'],['eligible blob','blob','TheDevilAngel'],['ordinary','blank','Other']]){
      const profile=await mkdtemp(join(tmpdir(),'cosmic-stage-fixture-'));
      let current;
      let release;
      try{
        current=await setup({profile,fullChain:true,username:null});
        const loginLink=current.child().getByRole('link',{name:'Continue with Cosmic'});
        await loginLink.waitFor();
        assert.equal(new URL(await loginLink.getAttribute('href')).searchParams.get('return'),wrapper+'/');
        await loginLink.click();
        await current.page.getByLabel('Username').fill(username);
        await current.page.getByLabel('Password').fill('fixture');
        await Promise.all([current.page.waitForURL(wrapper+'/'),current.page.getByRole('button',{name:'Log in',exact:true}).click()]);
        await current.page.goto(app);
        const oldChild=current.page.frameLocator('#appframe').frameLocator('#appframe');
        await oldChild.getByText('Fixture engine mounted').waitFor();
        const saved=await preferences(current.page.frames().find(frame=>frame.url().startsWith(target)),mode);
        await current.context.close();current=null;
        const waitForMount=new Promise(resolve=>{release=resolve;});
        current=await setup({profile,fullChain:true,username:null,withEntry:false,delayShell:waitForMount});
        const engine=current.child();
        await engine.getByText('Fixture engine mounted').waitFor();
        assert.deepEqual(await preferences(engine),saved);
        const allowed=label!=='ordinary';
        assert.equal(await engine.evaluate(()=>window.__COSMIC_ALLOW_AUTO_CLOAK__),allowed);
        if(!allowed){
          // Barrier: the same old saved mode allowed both eligible fixtures;
          // the actual candidate client must not ask Cosmic for this account.
          await current.page.waitForTimeout(500);
          assert.deepEqual(current.checks,[]);
          assert.equal(await current.prompt.isVisible(),false);
          assert.equal(current.context.pages().length,1);
        }else{
          await current.waitResult('prompted');
          await current.cancel.click();
          await current.waitResult('cancelled');
          assert.equal(current.page.url(),app);
          assert.equal(current.context.pages().length,1);

          await current.page.reload();
          await current.open.waitFor();
          // Model the browser returning null for a blocked popup, without
          // persisting any changes to the profile or platform settings.
          await current.page.evaluate(()=>{window.open=()=>null;});
          await current.open.click();
          await current.page.frame({url:wrapper+'/'}).waitForFunction(()=>window.parentReplies?.includes('blocked'));
          assert.equal(current.page.url(),app);
          assert.equal(current.context.pages().length,1);

          current.checks.length=0;
          await current.page.reload();
          await current.open.waitFor();
          const [popup]=await Promise.all([current.page.waitForEvent('popup'),current.open.click()]);
          await popup.waitForURL(mode==='blank'?'about:blank':/^blob:/);
          const child=popup.frameLocator('#cosmic-cloak-worker').frameLocator('#appframe');
          await child.getByText('Opening Cosmic Pr-xy...',{exact:true}).waitFor();
          assert.equal(current.page.url(),app,'the real candidate gate has not mounted the engine yet');
          assert.deepEqual(current.checks,[true,true]);
          release();
          await child.getByText('Fixture engine mounted').waitFor();
          await current.page.waitForURL(google);
          assert.deepEqual(current.checks,[true,true,true]);
          assert.equal(await popup.evaluate(()=>window.opener===null),true);
        }
        console.log(`PASS retained fixture profile (${label}): signed-in Pages relay, exact Worker-root return, saved preferences, and account-scoped handoff.`);
      }finally{
        release?.();
        await current?.context.close();
        await rm(profile,{recursive:true,force:true});
      }
    }
  }
  console.log(`Pr-xy top-level handoff passed in Chromium (${candidate?'reviewed DogeHub Worker candidate':'companion protocol fixture'}): both modes, user gesture, forgery, denial, sign-out, blocked/closed/cancelled popup, in-frame form policy, official Apps, and exact sign-in return.`);
} finally {await browser.close();}
