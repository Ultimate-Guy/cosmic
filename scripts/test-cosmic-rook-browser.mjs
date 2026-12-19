// Pre-deploy smoke test: use the candidate Worker wrapper, a test-only Cosmic
// auth reply and the real pinned CDN, Rook WebSocket, and public destination.
// Do not use account credentials, intercept the transport, or infer success
// from a socket opening or a frame load alone.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmic-predeploy.example';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ecf14fac8401b4ee5256481f428bac2cf0ac1789/index.svg';
const pages='https://ultimate-guy.github.io/dogehub-staticv2/';
const rook='wss://rook.hciledcloud.com/sync/';
const target='https://example.com/';
const apps=JSON.parse(await readFile('apps/apps.json','utf8'));
assert.equal(apps.find(app=>app.name==='Cosmic Pr-xy')?.path,cdn);
const wrapper=origin+'/apps/app.html?'+new URLSearchParams({url:cdn,name:'Cosmic Pr-xy'});
const source=await readFile('worker.js');
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const response=await worker.fetch(new Request(wrapper),{});
assert.equal(response.status,200);
const html=await response.text();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
let stage='load actual pinned CDN inside candidate wrapper';
let opened=0, sent=0, received=0, socketErrors=0;
try {
  const context=await browser.newContext({serviceWorkers:'allow'});
  await context.route(wrapper,route=>route.fulfill({status:200,headers:Object.fromEntries(response.headers),body:html}));
  await context.route(pages,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><script>
    addEventListener('message',event=>{
      if(event.source===parent && event.origin==='https://cdn.jsdelivr.net' && event.data?.type==='dogehub-cosmic-check-request') {
        event.source.postMessage({type:'dogehub-cosmic-check',signedIn:true,entry:true},event.origin);
      }
    });
  </script>`}));
  const page=await context.newPage();
  page.on('websocket',socket=>{
    if(socket.url()!==rook) return;
    opened++;
    socket.on('framesent',()=>sent++);
    socket.on('framereceived',()=>received++);
    socket.on('socketerror',()=>socketErrors++);
  });
  await page.goto(wrapper,{waitUntil:'domcontentloaded',timeout:20000});
  const embed=await (await page.locator('#appframe').elementHandle()).contentFrame();
  await embed.waitForURL(cdn,{waitUntil:'domcontentloaded',timeout:15000});
  const address=embed.getByPlaceholder('Search Google or type URL',{exact:true});
  await address.waitFor({state:'visible',timeout:20000});
  stage='verify the fresh profile selected the Rook default';
  const configured=await embed.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('dub-opt');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('kv','readonly');
      const get=tx.objectStore('kv').get('options');
      get.onsuccess=()=>resolve(get.result?.wServer);
      get.onerror=()=>reject(get.error);
      tx.oncomplete=()=>db.close();
    };
  }));
  assert.equal(configured,rook);
  console.log('Fresh profile: the pinned DogeHub stored the Rook default.');
  stage='navigate a public page through Rook and verify rendered content';
  await address.fill(target);
  await address.press('Enter');
  const pinnedBase=new URL('.',cdn).href;
  const deadline=Date.now()+35000;
  let rendered=false;
  while(Date.now()<deadline && !(rendered && sent>0 && received>0)) {
    for(const frame of page.frames()) {
      if(!frame.url().startsWith(pinnedBase) || frame===embed) continue;
      const path=frame.url().slice(pinnedBase.length);
      if(!/^(?:q\/r\/|k\/)/.test(path)) continue;
      try {
        if(await frame.getByRole('heading',{name:'Example Domain',exact:true}).isVisible() &&
           await frame.getByText(/for use in documentation examples/).isVisible()) rendered=true;
      } catch (_) { /* A navigation may replace the frame during this poll. */ }
    }
    if(!(rendered && sent>0 && received>0)) await new Promise(resolve=>setTimeout(resolve,300));
  }
  assert.ok(rendered && sent>0 && received>0,`rendered=${rendered}; Rook sockets=${opened}, sent=${sent}, received=${received}, errors=${socketErrors}`);
  console.log('::notice title=Rook browser smoke::Public Example Domain content rendered in the pinned proxy frame, with real Rook WebSocket traffic in both directions. Only the sign-in reply and candidate Cosmic wrapper were fixtures.');
} catch (error) {
  console.error(`::error title=Rook browser smoke::Failed to ${stage}. Rook sockets=${opened}, sent=${sent}, received=${received}, errors=${socketErrors}.`);
  throw error;
} finally {
  await browser.close();
}
