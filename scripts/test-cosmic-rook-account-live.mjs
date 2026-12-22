// Manual, non-deploying test. Only candidate wrapper and login.js bytes are
// served from the checkout. Accounts, Entry, Pages status, CDN and Rook are live.
// Never emit raw browser network data, API bodies, credentials or tokens.
import {createHash,randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {acquireLiveSessionCookie} from './cosmic-live-session.mjs';

const deployed=process.env.COSMIC_ROOK_DEPLOYED==='true';
let companion;
try{companion=new URL(process.env.COSMIC_PRXY_WORKER_URL);}
catch(_){throw Error('Missing or invalid configured Pr-xy Worker address');}
if(companion.protocol!=='https:'||companion.username||companion.password||companion.hash)throw Error('Invalid configured Pr-xy Worker address');
const origin='https://cosmicv2.v75ultimate.workers.dev';
const originLogin=origin+'/apps/cosmic-pr-xy/login.html';
const loginJs=origin+'/apps/cosmic-pr-xy/login.js';
const statusPath=origin+'/apps/cosmic-pr-xy/session-check.html';
const rook='wss://rook.hciledcloud.com/sync/';
// Distinct saved string, same public endpoint (443 is the default WSS port).
const savedWisp='wss://rook.hciledcloud.com:443/sync/';
const target='https://www.iana.org/domains/reserved';
const cdnBase='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@';
const catalog=JSON.parse(await readFile('apps/apps.json','utf8'));
const candidate=catalog.find(app=>app.name==='Cosmic Pr-xy')?.path;
if(candidate!==cdnBase+'main/index.svg')throw Error('Unexpected candidate launcher');
const main=cdnBase+'main/index.svg';
const isMain=raw=>{
 try{
  const url=new URL(raw);
  const bare=new URL(url);bare.search='';
  return bare.href===main&&(!url.search||(url.searchParams.size===1&&url.searchParams.get('cosmic_wrapper_return')===companion?.href));
 }catch(_){return false;}
};
const rollback=cdnBase+'86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg';
const retired='https://cosmicpr0xy.p-5778.workers.dev/';
const launcher=(url,name='Cosmic Pr-xy')=>origin+'/apps/app.html?'+new URLSearchParams({url,name});
const savedLaunchers=new Map([
 [launcher(retired),'retired root'], [launcher(retired+'legacy','DogeHub'),'retired path with old label'],
 [launcher(main,'DogeHub'),'stable target with old label'], [launcher(main)+'&saved=1','stable target with extra fields'],
 [launcher(main).split('&name=')[0],'stable target without a label'],
 [launcher(cdnBase+'ed711ffd25eac12377e9b64b7a4d463291600981/index.svg','DogeHub'),'former Apps pin']
]);
const base=new URL('.',main).href;
const routes=['sj2-route','q/r','k'];
const proxyRoute=url=>routes.find(route=>url.startsWith(`${base}${route}/`));
const runtimeFiles=['index.svg','chunks/DBPK3IxI.js','sj2/adapter.js'];
async function stableRuntimeTree(){
 const res=await fetch('https://api.github.com/repos/Ultimate-Guy/dogehub-staticv2/git/trees/main?recursive=1',{
  redirect:'error',signal:AbortSignal.timeout(10000)
 });
 if(!res.ok)throw Error('Could not verify upstream main');
 const tree=await res.json();
 return new Map(tree.tree.filter(item=>item.type==='blob'&&runtimeFiles.includes(item.path)).map(item=>[item.path,item.sha]));
}
const worker=deployed?null:(await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'))).default;
const candidateLogin=deployed?null:await readFile('apps/cosmic-pr-xy/login.js');
const requireThat=(pass,message)=>{if(!pass)throw Error(message);};

let username=process.env.COSMIC_PRXY_TEST_USERNAME?.trim();
let password=process.env.COSMIC_PRXY_TEST_PASSWORD;
let device=process.env.COSMIC_PRXY_TEST_DEVICE_ID?.trim();
let adminSession, managed=false;
async function send(path,input,token){
  const response=await fetch(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',
    'X-Cosmic-Device':device,...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(10000)});
  return {status:response.status,data:await response.json().catch(()=>({}))};
}
async function rotate(next){
 const result=await send('/api/admin/test-account',{password:next},adminSession);
 requireThat([200,201].includes(result.status)&&result.data.ok===true&&result.data.username==='testuser',`Managed test account HTTP ${result.status}`);
}
async function prepare(){
 if(username&&password&&/^[a-f0-9]{32}$/i.test(device||''))return;
 requireThat(!username&&!password&&!device,'Dedicated test-account configuration is incomplete');
 requireThat(process.env.COSMIC_PRXY_MANAGED_ACCOUNT==='true','No dedicated or authorized managed test account available');
 device=randomBytes(16).toString('hex');
 const result=await send('/api/admin/session',{username:'TheDevilAngel',password:process.env.COSMIC_ENTRY_OWNER_PASSWORD});
 requireThat(result.status===200&&result.data.ok&&typeof result.data.token==='string',`Managed test-account authorization HTTP ${result.status}`);
 adminSession=result.data.token;
 username='testuser';password=randomBytes(32).toString('hex');
 await rotate(password);
 managed=true;
}

async function wispStorage(frame,custom){
 return frame.evaluate(async value=>{
  const db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('dub-opt');
   req.onupgradeneeded=()=>req.result.createObjectStore('kv');
   req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
  });
  try{
   return await new Promise((resolve,reject)=>{
    const tx=db.transaction('kv',value===undefined?'readonly':'readwrite');
    const store=tx.objectStore('kv');const req=store.get('options');let server;
    req.onsuccess=()=>{
     const opts=typeof req.result==='string'?JSON.parse(req.result):req.result;
     server=opts?.wServer;
     if(value!==undefined)store.put({...opts,wServer:value},'options');
    };
    tx.oncomplete=()=>resolve(server);tx.onerror=tx.onabort=()=>reject(tx.error);
   });
  }finally{db.close();}
 },custom);
}

const bareAddress=raw=>{
 try{
  const url=new URL(raw);
  if(url.href===launcher(main)||url.href===companion.href||url.href===main)return url.href;
  if(url.href===origin+'/apps/apps.json')return url.href;
  if(isMain(url.href))return `${main}?cosmic_wrapper_return=<configured Worker root>`;
  if(url.origin===origin&&/^\/apps\/(?:apps|app)(?:\.html)?$/.test(url.pathname))return url.origin+url.pathname;
  if(url.href==='about:blank')return url.href;
 }catch(_){}
 return '<other URL withheld>';
};
function watchPrxy(page){
 const responses=new Map();
 const navigations=[];
 const onResponse=r=>{
  const url=r.url();
  const file=url.startsWith(base)?url.slice(base.length).split(/[?#]/,1)[0]:null;
  if(runtimeFiles.includes(file))responses.set(file,r);
  if(url===companion.href)responses.set('worker',r);
  if(r.request().isNavigationRequest()||url===origin+'/apps/apps.json'){
   const chain=[];
   for(let req=r.request();req;req=req.redirectedFrom())chain.unshift(bareAddress(req.url()));
   const responseHeaders=r.headers();
   const cache=responseHeaders['x-cache']?.match(/^(HIT|MISS)(?:[, ]|$)/)?.[1];
   const age=/^\d{1,9}$/.test(responseHeaders.age||'')?responseHeaders.age:undefined;
   navigations.push({chain,status:r.status(),sw:r.fromServiceWorker(),cache,age,
    noStore:/\bno-store\b/i.test(responseHeaders['cache-control']||''),
    commit:/^[a-f0-9]{40}$/.test(responseHeaders['x-cosmic-commit']||'')?responseHeaders['x-cosmic-commit']:undefined});
  }
 };
 page.on('response',onResponse);
 return {responses,navigations,stop:()=>page.off('response',onResponse)};
}
async function reportPrxy(label,page,frame,trace){
 // Let the live engine finish its first render, without requiring the Cosmic
 // theme to be present: a missing theme is itself a diagnostic result.
 await frame.waitForFunction(()=>document.readyState==='complete'&&
   Array.from(document.images).some(img=>img.complete&&img.naturalWidth>0),null,{timeout:4000}).catch(()=>{});
 const stack=[];
 for(let child=frame;child;child=child.parentFrame()){
  const parent=child.parentFrame();
  stack.unshift({document:bareAddress(child.url()),src:parent?bareAddress(await (await child.frameElement()).getAttribute('src')):undefined});
 }
 const render=await frame.evaluate(()=>{
  const stamp=document.getElementById('cosmic-theme-style');
  const logo=Array.from(document.images).find(img=>img.alt==='Cosmic Pr-xy');
  const search=document.querySelector('input[placeholder="Search Google or type URL"]');
  const hiddenLabels=new Set(['games','discord','bookmarks','support us','disable ads','about:blank']);
  const legacyControls=Array.from(document.querySelectorAll('a,button,span,h1,h2,h3')).some(el=>
    hiddenLabels.has(el.textContent.trim().replace(/\s+/g,' ').toLowerCase())&&
    el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible');
  return {theme:window.__COSMIC_LOOK_RAN__===true&&!!stamp,css:stamp?.textContent||'',
   brandedTitle:document.title==='Cosmic Pr-xy',logo:!!logo&&logo.complete&&logo.naturalWidth>0,
   legacyControls,background:getComputedStyle(document.body).backgroundColor,
   searchColor:search?getComputedStyle(search).color:null,controller:!!navigator.serviceWorker?.controller};
 });
 const {css,controller,...appearance}=render;
 appearance.cssSha=createHash('sha256').update(css).digest('hex');
 const bytes={};
 for(const [key,response] of trace.responses){
  if(response.status()===200){
   const headers=response.headers();
   bytes[key]={sha:createHash('sha256').update(await response.body()).digest('hex'),sw:response.fromServiceWorker(),
    noStore:/\bno-store\b/i.test(headers['cache-control']||''),
    edgeCache:headers['x-cache']?.match(/^(HIT|MISS)(?:[, ]|$)/)?.[1],
    age:/^\d{1,9}$/.test(headers.age||'')?headers.age:undefined};
  }
 }
 const localWorker=await page.evaluate(()=>!!navigator.serviceWorker?.controller).catch(()=>null);
 console.log(`::notice title=Pr-xy ${label} routing::${JSON.stringify({stack,navigations:trace.navigations,localWorker,svgController:controller})}`);
 console.log(`::notice title=Pr-xy ${label} render and bytes::${JSON.stringify({appearance,bytes})}`);
 return {appearance,bytes};
}
async function comparePrxy(context,tab,entry,snapshot,setStage){
 const direct=await context.newPage();
 const directTrace=watchPrxy(direct);
 try{
  setStage('direct Worker: opening the configured root in a second tab of the same signed-in profile');
  const [svg]=await Promise.all([
   direct.waitForResponse(r=>r.request().isNavigationRequest()&&isMain(r.url())),
   direct.goto(companion.href,{waitUntil:'domcontentloaded'}),
  ]);
  const frame=svg.request().frame();
  await frame.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
  await frame.waitForFunction(()=>document.readyState==='complete');
  const baseline=await reportPrxy('direct',direct,frame,directTrace);
  const diff=observed=>['worker',...runtimeFiles].filter(key=>!baseline.bytes[key]||baseline.bytes[key].sha!==observed.bytes[key]?.sha);
  setStage('warm Apps: repeat the real tile click without clearing saved data or caches');
  const warmTrace=watchPrxy(tab);
  try{
   await tab.goto(origin+'/apps/apps.html',{waitUntil:'domcontentloaded'});
   await entry.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true);
   const tile=entry.locator('.app-card').filter({has:entry.getByText('Cosmic Pr-xy',{exact:true})});
   const [warmSvg]=await Promise.all([
    tab.waitForResponse(r=>r.request().isNavigationRequest()&&isMain(r.url())),
    tile.getByRole('button',{name:'Open',exact:true}).click(),
   ]);
   const warmApp=warmSvg.request().frame();
   await warmApp.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
   await warmApp.waitForFunction(()=>document.readyState==='complete');
   const warm=await reportPrxy('warm tile',tab,warmApp,warmTrace);
   const summary={tileByteDifferences:diff(snapshot),warmByteDifferences:diff(warm),
    tileRenderMatches:JSON.stringify(snapshot.appearance)===JSON.stringify(baseline.appearance),
    warmRenderMatches:JSON.stringify(warm.appearance)===JSON.stringify(baseline.appearance)};
   console.log(`::notice title=Pr-xy direct vs. tile::${JSON.stringify(summary)}`);
   return warmApp;
  }finally{warmTrace.stop();}
 }finally{directTrace.stop();await direct.close();}
}

// Use the real Games Entry UI, Apps catalog and tile. Follow the default
// Auto Cloak popup if it opens; do not preseed account or Entry UI flags.
async function clickSignedInTile(context,page,setStage){
 const entryPath=/^\/(?:index\.html|pages\/lessons\/lessons(?:\.html)?)?$/;
 const appsPath=/^\/apps\/apps(?:\.html)?$/;
 const button=frame=>frame.getByRole('button',{name:'Apps',exact:true});
 const homeHops=[];
 const traceHome=r=>{
  if(!r.isNavigationRequest())return;
  const url=new URL(r.url());
  if(url.origin===origin)homeHops.push(url.pathname);
 };
 if(deployed)context.on('request',traceHome);
 setStage('signed-in Apps: workspace accepts the server-issued Entry cookie');
 await page.goto(deployed?origin+'/':origin+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
 // The workspace restores Entry from the server-confirmed cookie and
 // re-verifies the stored account without a password form or injected flags.
 setStage('signed-in Apps: wait for the workspace or its Auto Cloak shell');
 let entry, clickedRetry=false;
 for(let i=0;i<140&&!entry;i++){
  for(const p of context.pages())for(const f of p.frames()){
   try{
    const url=new URL(f.url());
    if(url.origin===origin&&entryPath.test(url.pathname)&&
       (await button(f).isVisible()||await f.locator('#cc-root .cc-feature').first().isVisible()))entry=f;
   }catch(_){}
  }
  if(!entry&&!clickedRetry&&!page.isClosed()){
   const retry=page.getByRole('button',{name:'Open Cosmic',exact:true});
   if(await retry.isVisible()){
    await retry.click({timeout:4000});
    clickedRetry=true;
   }
  }
  if(!entry)await new Promise(resolve=>setTimeout(resolve,200));
 }
 requireThat(entry,'Workspace did not reveal an authenticated app launch surface');
 setStage('signed-in Apps: verify the real workspace account');
 await entry.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true);
 if(deployed){
  context.off('request',traceHome);
  requireThat(entry.url().startsWith(origin+'/?') && !homeHops.some(path=>path.startsWith('/pages/lessons/lessons')),
    'Signed Home went through Games instead of cloaking Command Center directly');
  console.log('::notice title=Real Home Auto Cloak::Returning account reached Command Center in the cloak; no Games or Entry documents were requested.');
 }
 // Open the real catalog in a normal Cosmic tab, matching the reported
 // address-bar case. Reuse the tab so the verified Entry UI state is intact.
 setStage('signed-in Apps: live catalog with the same verified session');
 const catalogPage=entry.page();
 const embedTrace=deployed?watchPrxy(catalogPage):null;
 await catalogPage.goto(origin+'/apps/apps.html',{waitUntil:'domcontentloaded'});
 entry=catalogPage.mainFrame();
 await entry.waitForURL(url=>url.origin===origin&&appsPath.test(url.pathname));
 setStage('signed-in Apps: verify the account on the catalog itself');
 await entry.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true);
 const tile=entry.locator('.app-card').filter({has:entry.getByText('Cosmic Pr-xy',{exact:true})});
 const tab=entry.page();
 const assets=new Map();
 let companionResponse;
 tab.on('response',r=>{
  if(r.url()===companion.href&&r.request().isNavigationRequest())companionResponse=r;
  const path=r.url().startsWith(base)?r.url().slice(base.length).split(/[?#]/,1)[0]:null;
  if(runtimeFiles.includes(path))assets.set(path,r);
 });
 setStage('signed-in Apps: actual tile click and exact nested iframe');
 const [svg]=await Promise.all([
  entry.page().waitForResponse(r=>r.request().isNavigationRequest()&&isMain(r.url())),
  tile.getByRole('button',{name:'Open',exact:true}).click(),
 ]);
 await entry.waitForURL(url=>url.origin===origin && /^\/apps\/app(?:\.html)?$/.test(url.pathname) &&
   url.searchParams.getAll('url').length===1 && url.searchParams.get('url')===main &&
   url.searchParams.get('name')==='Cosmic Pr-xy' && url.searchParams.size===2);
 requireThat(await entry.locator('#appframe').getAttribute('src')===companion.href,'Tile did not assign the configured Worker');
 const app=svg.request().frame();
 requireThat(svg.status()===200 && app.parentFrame()?.parentFrame()===entry &&
   app.parentFrame()?.url()===companion.href,'Tile did not load the exact SVG inside the configured Worker');
 requireThat(companionResponse?.status()===200 && !companionResponse.request().redirectedFrom() &&
   !svg.request().redirectedFrom() && !svg.fromServiceWorker(),'The live tile shell redirected or was served by a service worker');
 const cache=(svg.headers()['x-cache']||'').match(/^(HIT|MISS)(?:[, ]|$)/)?.[1]||'not reported';
 const age=svg.headers().age;
 console.log(`::notice title=Signed-in tile frames::Cosmic /apps/app → configured Worker → exact @main/index.svg; HTTP 200; cache=${cache}; age=${/^\d{1,9}$/.test(age||'')?age:'not reported'}; service worker=${svg.fromServiceWorker()}.`);
 setStage('signed-in Apps: final SVG branding');
 await app.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
 await app.waitForFunction(()=>window.__COSMIC_LOOK_RAN__===true&&!!document.getElementById('cosmic-theme-style')&&
   document.title==='Cosmic Pr-xy'&&Array.from(document.images).some(img=>img.alt==='Cosmic Pr-xy'));
 const shown=await app.evaluate(()=>{
  const hiddenLabels=new Set(['games','discord','bookmarks','support us','disable ads','about:blank']);
  return Array.from(document.querySelectorAll('a,button,span,h1,h2,h3')).some(el=>
    hiddenLabels.has(el.textContent.trim().replace(/\s+/g,' ').toLowerCase())&&
    el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible');
 });
 requireThat(!shown,'A DogeHub Games or footer control remained visible');
 console.log('::notice title=Signed-in tile appearance::Theme script and style ran inside the real signed-in tile. Cosmic logo and title displayed; DogeHub Games and footer controls were hidden.');
 const snapshot=embedTrace?await reportPrxy('tile',tab,app,embedTrace):null;
 embedTrace?.stop();
 const runtimeApp=snapshot?await comparePrxy(context,tab,entry,snapshot,setStage):app;
 setStage('signed-in Apps: latest DogeHub asset bytes and Scram-jet runtime');
 const shownPage=tab.waitForResponse(r=>proxyRoute(r.url())==='sj2-route'&&r.request().isNavigationRequest()&&r.fromServiceWorker()&&r.status()===200);
 const address=runtimeApp.getByPlaceholder('Search Google or type URL',{exact:true});
 await address.fill(target);
 await Promise.all([shownPage,address.press('Enter')]);
 await runtimeApp.waitForFunction(()=>window.$scramjet?.versionInfo?.version==='2.1.0');
 const stable=await stableRuntimeTree();
 for(const name of runtimeFiles){
  const response=assets.get(name);
  requireThat(response?.status()===200 && stable.has(name),'Missing reviewed DogeHub asset');
  const bytes=await response.body();
  // Git blob IDs identify the exact upstream bytes, not merely the @main URL.
  const sha=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  requireThat(sha===stable.get(name),'Served DogeHub asset was not the current upstream blob');
 }
 console.log('::notice title=Signed-in tile version::Actual SVG, launcher chunk, and Scram-jet adapter matched DogeHub main. Scram-jet 2.1.0 handled the public navigation through its scoped service worker.');

}

const temp=await mkdtemp(join(tmpdir(),'cosmic-rook-account-'));
const netLog=join(temp,'netlog.json');
let browser, stage='obtain approved Entry and test account', failed=false, navigated=false;
try{
 console.log(deployed?'Checking deployed Worker and login assets without interception.':'Checking candidate Worker and login assets against live services.');
 const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
 await prepare();
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox',`--log-net-log=${netLog}`]});
 for(const [label,custom] of [['fresh profile',undefined],['saved custom Wisp',savedWisp]]){
  const context=await browser.newContext({serviceWorkers:'allow'});
  const page=await context.newPage();
  page.setDefaultTimeout(22000);
  const findApp=async()=>{
   const deadline=Date.now()+22000;
   while(Date.now()<deadline){
    const found=page.frames().find(frame=>isMain(frame.url()));
    if(found)return found;
    await new Promise(resolve=>setTimeout(resolve,150));
   }
   throw Error('Configured Worker did not iframe the exact DogeHub @main URL');
  };
  const navs=[];
  let statusChecks=0;
  page.on('response',response=>{
   const url=response.url();
   if(url===statusPath&&response.status()===200)statusChecks++;
   const path=proxyRoute(url);
   if(path&&response.request().isNavigationRequest())
    navs.push({status:response.status(),worker:response.fromServiceWorker(),path});
  });
  try{
   await context.addCookies([{...cookie,httpOnly:true,secure:true,sameSite:'None'}]);
   // Only this identifier is preseeded. Account and status cookies must come
   // from production's real first-party sign-in, not from the test harness.
   await context.addInitScript(({firstParty,id})=>{
    if(location.origin===firstParty&&window===window.top)localStorage.setItem('cosmicDeviceIdV1',id);
   },{firstParty:origin,id:device});
   if(!deployed){
   for(const url of [launcher(candidate),launcher(rollback),...savedLaunchers.keys()]){
     const res=await worker.fetch(new Request(url),{COSMIC_PRXY_WORKER_URL:companion.href});
    requireThat(res.status===200&&res.headers.has('Content-Security-Policy'),'Candidate Worker did not allow the exact launcher');
    const html=await res.text();
    const expected=url===launcher(rollback)?rollback:companion.href.replaceAll('&','&amp;');
    requireThat(html.includes(`src="${expected}"`),'Candidate Worker emitted an unexpected iframe');
    await context.route(url,route=>route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:html}));
   }
   await context.route(loginJs,route=>route.fulfill({contentType:'text/javascript',body:candidateLogin}));
   const configUrl=origin+'/api/cosmic-pr-xy/return-config';
   await context.route(configUrl,async route=>{
    const res=await worker.fetch(new Request(configUrl),{COSMIC_PRXY_WORKER_URL:companion.href});
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
   });
   await context.route(statusPath,async route=>{
    const response=await route.fetch({maxRedirects:0});
    const headers={...response.headers()};
    const policy=headers['content-security-policy']||'';
    // Use the deployed endpoint and signed cookies; only test the staged
    // addition to its framing policy. Preserve the live nonce and body.
    if(!policy.includes('frame-ancestors ')||!policy.includes(origin)||!response.ok())return route.abort();
    headers['content-security-policy']=policy.replace(/(frame-ancestors [^;]+)/,`$1 ${companion.origin}`);
    return route.fulfill({response,headers});
   });
   }
   stage=`${label}: signed-out launcher and saved preference`;
   const direct=custom!==undefined;
   const launch=await page.goto(direct?companion.href:launcher(candidate),{waitUntil:'domcontentloaded'});
   requireThat(launch?.status()===200,'Exact launcher did not return HTTP 200');
   if(!direct)requireThat(await page.locator('#appframe').getAttribute('src')===companion.href,'Active wrapper did not serve the exact reviewed target');
   let frame=await findApp();
   const link=frame.locator('#cg-continue');
   await link.waitFor({state:'visible'});
   requireThat(await wispStorage(frame,custom)===undefined,'Signed-out launcher seeded a setting or profile not clean');
   stage=`${label}: real Cosmic login and exact launcher return`;
   const expectedReturn=companion.href;
   const expectedLogin=originLogin+'?'+new URLSearchParams({return:expectedReturn});
   const rawLogin=await link.getAttribute('href');
   const allowedTargets=[main,companion.href];
   requireThat(allowedTargets.some(url=>rawLogin===originLogin+'?'+new URLSearchParams({return:url})),'Candidate did not offer the exact first-party login link');
   await Promise.all([link.click(),page.waitForURL(expectedLogin,{waitUntil:'domcontentloaded'})]).catch(()=>{
    const current=new URL(page.url());
    if(current.href===rawLogin)throw Error('Login loaded, but the candidate return was not rewritten to the remembered wrapper');
    throw Error('Candidate link did not reach the exact first-party login URL');
   });
   await page.getByLabel('Username').fill(username);
   await page.getByLabel('Password').fill(password);
   const result=page.waitForResponse(res=>res.url()===origin+'/api/accounts/login'&&res.request().method()==='POST');
   const verify=page.waitForResponse(res=>res.url().startsWith(origin+'/api/cosmic-profile?')&&res.status()===200).catch(()=>null);
   await page.getByRole('button',{name:'Log in',exact:true}).click();
   const login=await result;
   requireThat(login.status()===200,`Real account login HTTP ${login.status()}`);
   requireThat(await verify,'Real Cloud profile verification did not return HTTP 200');
   await page.waitForURL(expectedReturn,{waitUntil:'domcontentloaded'});
   frame=await findApp();
   const address=frame.getByPlaceholder('Search Google or type URL',{exact:true});
   await address.waitFor({state:'visible'});
   requireThat(statusChecks>=2,'Real embedded Cosmic status was not reached before and after sign-in');
   requireThat(await wispStorage(frame)=== (custom??rook),'Candidate changed the saved custom Wisp or did not seed Rook when empty');
   console.log(`PASS ${label}: real Cosmic login HTTP 200, verified Cloud profile, exact Worker return, live embedded status, ${custom?'saved custom Wisp preserved':'fresh Rook default'}.`);
   for(const route of custom?['default']:['default','k']){
    stage=`${label}: real Rook on ${route}`;
    const before=navs.length;
    try{
     if(route==='default'){
      await address.fill(target);await address.press('Enter');
     }else{
      // Exercise the same bundled existing controller as the local legacy
      // route test. No replacement controller or 2.1.0 assets are loaded.
      await frame.waitForFunction(()=>!!window.scr?.db);
      await frame.waitForFunction(async()=> (await navigator.serviceWorker.getRegistrations()).some(r=>r.active?.scriptURL.endsWith('/s_sw.js')));
      await frame.evaluate(url=>{
       const view=window.scr.createFrame();view.frame.id='cosmic-review-engine';
       Object.assign(view.frame.style,{position:'fixed',inset:'0',width:'100%',height:'100%',zIndex:'2147483647'});
       document.body.append(view.frame);view.go(url);
      },target);
     }
     const matching=path=>route==='default'?['sj2-route','q/r'].includes(path):path===route;
     const deadline=Date.now()+28000;
     let rendered=false;
     while(Date.now()<deadline&&!rendered){
      for(const child of page.frames())if(matching(proxyRoute(child.url()))){
       try{
        rendered=await child.getByRole('heading',{name:'IANA-managed Reserved Domains',exact:true}).isVisible() &&
          await child.getByText(/example\.com/i).first().isVisible();
       }catch(_){}
      }
      if(!rendered)await new Promise(r=>setTimeout(r,180));
     }
     const observed=navs.slice(before).filter(n=>matching(n.path));
     requireThat(rendered&&observed.some(n=>n.status===200&&n.worker)&&!observed.some(n=>n.status>=500),
      `Missing visible page/clean service-worker navigation; HTTP ${observed.map(n=>n.status).join(',')||'none'}`);
     navigated=true;
     console.log(`PASS ${stage}: expected public page rendered through the actual candidate service worker.`);
    }catch(err){failed=true;console.error(`::error title=Candidate route::${stage}: ${err.message.startsWith('Missing visible')?err.message:'browser did not complete the route'}`);}
   }
   stage=`${label}: rollback launcher with the same browser storage`;
   await page.goto(launcher(rollback),{waitUntil:'domcontentloaded'});
   frame=await (await page.locator('#appframe').elementHandle()).contentFrame();
   requireThat(frame.url()===rollback||await frame.waitForURL(rollback,{waitUntil:'domcontentloaded'}).then(()=>true),'Wrong rollback pin');
   await frame.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
   await page.goto(companion.href,{waitUntil:'domcontentloaded'});
   frame=await findApp();
   await frame.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
   requireThat(await wispStorage(frame)===(custom??rook),'Rollback changed the active saved Wisp setting');
   console.log(`PASS ${stage}: old pin opened while signed in, ${custom?'custom Wisp':'Rook selection'} remained saved.`);
   if(!custom){
    for(const [url,label] of savedLaunchers){
     stage=`saved launcher: ${label}`;
     const res=await page.goto(url,{waitUntil:'domcontentloaded'});
     requireThat(res?.status()===200&&await page.locator('#appframe').getAttribute('src')===companion.href,
       'Saved launcher did not load the configured iframe');
     await findApp();
    }
    console.log('::notice title=Saved and retired launchers::All reviewed variants selected the configured Worker and nested exact @main SVG.');
    await clickSignedInTile(context,page,value=>{stage=value;});
   }
  }catch(err){
   failed=true;
   const detail=/^(?:Configured Worker did not iframe the exact DogeHub @main URL|Candidate did not offer the exact first-party login link|Login loaded, but the candidate return was not rewritten to the remembered wrapper|Candidate link did not reach the exact first-party login URL|Real account login HTTP \d+|Real Cloud profile verification did not return HTTP 200|Real embedded Cosmic status was not reached before and after sign-in|Candidate changed the saved custom Wisp or did not seed Rook when empty|Rollback changed the active saved Wisp setting|Could not verify upstream main|Missing reviewed DogeHub asset|Served DogeHub asset was not the current upstream blob|Signed Home went through Games instead of cloaking Command Center directly|Saved launcher did not load the configured iframe|The live tile shell redirected or was served by a service worker)$/.test(err.message)?err.message:'Browser check did not reach the expected state';
   console.error(`::error title=Real account Rook check::${stage}: ${detail}`);
  }finally{await context.close();}
 }
}catch(err){
 failed=true;
 const allowed=/^(?:Entry session acquisition failed with HTTP \d+|Managed test[- ]account.*HTTP \d+|No dedicated or authorized managed test account available|Dedicated test-account configuration is incomplete|COSMIC_ENTRY_[A-Z_]+ is not set; live validation requires the .+)$/;
 console.error(`::error title=Rook pre-deploy setup::${stage}: ${allowed.test(err.message)?err.message:'setup failed'}`);
}finally{
 await browser?.close();
 try{
  if(navigated){
   const {constants,events}=JSON.parse(await readFile(netLog,'utf8'));
   const types=constants.logEventTypes;
   const ids=new Set(events.filter(e=>e.type===types.URL_REQUEST_START_JOB&&e.params?.url===rook).map(e=>e.source.id));
   const frames=type=>events.filter(e=>ids.has(e.source.id)&&e.type===type&&[1,2].includes(e.params?.opcode)&&e.params.payload_length>0).length;
   const sent=frames(types.WEBSOCKET_SENT_FRAME_HEADER),received=frames(types.WEBSOCKET_RECV_FRAME_HEADER);
   if(!sent||!received){failed=true;console.error('::error title=Rook socket::No bidirectional Rook payload evidence');}
   else console.log(`PASS real Rook WebSocket: ${sent} data frames sent, ${received} received.`);
  }
 }catch(_){failed=true;console.error('::error title=Rook socket::Unable to read transport evidence');}
 finally{
  await rm(temp,{recursive:true,force:true});
  if(managed){
   try{await rotate(randomBytes(32).toString('hex'));console.log('Managed test password rotated; prior test sessions revoked.');}
   catch(_){failed=true;console.error('::error title=Managed test cleanup::Could not confirm test-password rotation');}
  }
 }
}
if(failed||!navigated)process.exitCode=1;
