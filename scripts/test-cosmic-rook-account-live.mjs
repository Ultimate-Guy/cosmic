// Manual, non-deploying test. Only candidate wrapper and login.js bytes are
// served from the checkout. Accounts, Entry, Pages status, CDN and Rook are live.
// Never emit raw browser network data, API bodies, credentials or tokens.
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright-core';
import {acquireLiveSessionCookie} from './cosmic-live-session.mjs';

const deployed=process.env.COSMIC_ROOK_DEPLOYED==='true';
const useCompanion=process.env.COSMIC_ROOK_WORKER==='true';
let companion;
if(useCompanion){
 try{companion=new URL(process.env.COSMIC_PRXY_WORKER_URL);}
 catch(_){throw Error('Missing or invalid configured Pr-xy Worker address');}
 if(companion.protocol!=='https:'||companion.username||companion.password||companion.hash)throw Error('Invalid configured Pr-xy Worker address');
}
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
const launcher=url=>origin+'/apps/app.html?'+new URLSearchParams({url,name:'Cosmic Pr-xy'});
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

// Use the real Games Entry UI, Apps catalog and tile. Follow the default
// Auto Cloak popup if it opens; do not preseed account or Entry UI flags.
async function clickSignedInTile(context,page,setStage){
 const entryPath=/^\/pages\/lessons\/lessons(?:\.html)?$/;
 const appsPath=/^\/apps\/apps(?:\.html)?$/;
 const button=frame=>frame.getByRole('button',{name:'Apps',exact:true});
 setStage('signed-in Apps: Games accepts the server-issued Entry cookie');
 await page.goto(origin+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
 // Games restores Entry from the server-confirmed cookie and re-verifies
 // the stored account. A fresh password submission would race that UI.
 setStage('signed-in Apps: wait for Games or its Auto Cloak shell');
 let entry, clickedRetry=false;
 for(let i=0;i<140&&!entry;i++){
  for(const p of context.pages())for(const f of p.frames()){
   try{
    const url=new URL(f.url());
    if(url.origin===origin&&entryPath.test(url.pathname)&&await button(f).isVisible())entry=f;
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
 requireThat(entry,'Games Entry did not reveal the Apps control');
 setStage('signed-in Apps: verify the real Games account');
 await entry.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true);
 // Open the real catalog in a normal Cosmic tab, matching the reported
 // address-bar case. Reuse the tab so the verified Entry UI state is intact.
 setStage('signed-in Apps: live catalog with the same verified session');
 const catalogPage=entry.page();
 await catalogPage.goto(origin+'/apps/apps.html',{waitUntil:'domcontentloaded'});
 entry=catalogPage.mainFrame();
 await entry.waitForURL(url=>url.origin===origin&&appsPath.test(url.pathname));
 setStage('signed-in Apps: verify the account on the catalog itself');
 await entry.waitForFunction(()=>window.__COSMIC_ACCOUNT_AUTHENTICATED__===true);
 const tile=entry.locator('.app-card').filter({has:entry.getByText('Cosmic Pr-xy',{exact:true})});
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
  const base=new URL('.',useCompanion?main:candidate).href;
  const findApp=async()=>{
   if(!useCompanion)return (await page.locator('#appframe').elementHandle()).contentFrame();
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
   if(url.startsWith(base)&&/^(?:q\/r\/|k\/)/.test(url.slice(base.length))&&response.request().isNavigationRequest())
    navs.push({status:response.status(),worker:response.fromServiceWorker(),path:url.slice(base.length).split('?')[0].startsWith('k/')?'k':'q/r'});
  });
  try{
   await context.addCookies([{...cookie,httpOnly:true,secure:true,sameSite:'None'}]);
   // Only this identifier is preseeded. Account and status cookies must come
   // from production's real first-party sign-in, not from the test harness.
   await context.addInitScript(({firstParty,id})=>{
    if(location.origin===firstParty&&window===window.top)localStorage.setItem('cosmicDeviceIdV1',id);
   },{firstParty:origin,id:device});
   if(!deployed){
   for(const pin of useCompanion?[candidate,rollback,retired]:[candidate,rollback]){
    const url=launcher(pin);
     const res=await worker.fetch(new Request(url),useCompanion?{COSMIC_PRXY_WORKER_URL:companion.href}:{});
    requireThat(res.status===200&&res.headers.has('Content-Security-Policy'),'Candidate Worker did not allow the exact launcher');
    const html=await res.text();
    const expected=useCompanion&&pin!==rollback?companion.href.replaceAll('&','&amp;'):pin;
    requireThat(html.includes(`src="${expected}"`),'Candidate Worker emitted an unexpected iframe');
    await context.route(url,route=>route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:html}));
   }
   await context.route(loginJs,route=>route.fulfill({contentType:'text/javascript',body:candidateLogin}));
   if(useCompanion){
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
   }
   stage=`${label}: signed-out launcher and saved preference`;
   const direct=useCompanion&&custom!==undefined;
   const launch=await page.goto(direct?companion.href:launcher(candidate),{waitUntil:'domcontentloaded'});
   requireThat(launch?.status()===200,'Exact launcher did not return HTTP 200');
   if(!direct)requireThat(await page.locator('#appframe').getAttribute('src')===(useCompanion?companion.href:candidate),'Active wrapper did not serve the exact reviewed target');
   let frame=await findApp();
   const link=frame.locator('#cg-continue');
   await link.waitFor({state:'visible'});
   requireThat(await wispStorage(frame,custom)===undefined,'Signed-out launcher seeded a setting or profile not clean');
   stage=`${label}: real Cosmic login and exact launcher return`;
   const expectedReturn=useCompanion?companion.href:launcher(candidate);
   const expectedLogin=originLogin+'?'+new URLSearchParams({return:expectedReturn});
   const rawLogin=await link.getAttribute('href');
   const allowedTargets=useCompanion?[main,companion.href]:[candidate];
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
   console.log(`PASS ${label}: real Cosmic login HTTP 200, verified Cloud profile, exact ${useCompanion?'Worker':'launcher'} return, live embedded status, ${custom?'saved custom Wisp preserved':'fresh Rook default'}.`);
   for(const route of custom?['q/r']:['q/r','k']){
    stage=`${label}: real Rook on ${route}`;
    const before=navs.length;
    try{
     if(route==='q/r'){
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
     const deadline=Date.now()+28000;
     let rendered=false;
     while(Date.now()<deadline&&!rendered){
      for(const child of page.frames())if(child.url().startsWith(base+route+'/')){
       try{
        rendered=await child.getByRole('heading',{name:'IANA-managed Reserved Domains',exact:true}).isVisible() &&
          await child.getByText(/example\.com/i).first().isVisible();
       }catch(_){}
      }
      if(!rendered)await new Promise(r=>setTimeout(r,180));
     }
     const observed=navs.slice(before).filter(n=>n.path===route);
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
   if(useCompanion){
    await page.goto(companion.href,{waitUntil:'domcontentloaded'});
    frame=await findApp();
    await frame.getByPlaceholder('Search Google or type URL',{exact:true}).waitFor({state:'visible'});
   }
   requireThat(await wispStorage(frame)===(custom??rook),'Rollback changed the active saved Wisp setting');
   console.log(`PASS ${stage}: old pin opened while signed in, ${custom?'custom Wisp':'Rook selection'} remained saved.`);
   if(useCompanion&&!custom){
    stage='retired saved tile link: exact current Worker';
    await page.goto(launcher(retired),{waitUntil:'domcontentloaded'});
    const migrated=await page.locator('#appframe').getAttribute('src')===companion.href;
    console.log(`::notice title=Retired tile link::Configured Worker selected: ${migrated}.`);
    requireThat(migrated,'Retired tile link did not load the configured iframe');
    await clickSignedInTile(context,page,value=>{stage=value;});
   }
  }catch(err){
   failed=true;
   const detail=/^(?:Configured Worker did not iframe the exact DogeHub @main URL|Candidate did not offer the exact first-party login link|Login loaded, but the candidate return was not rewritten to the remembered wrapper|Candidate link did not reach the exact first-party login URL|Real account login HTTP \d+|Real Cloud profile verification did not return HTTP 200|Real embedded Cosmic status was not reached before and after sign-in|Candidate changed the saved custom Wisp or did not seed Rook when empty|Rollback changed the active saved Wisp setting)$/.test(err.message)?err.message:'Browser check did not reach the expected state';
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
