import {chromium} from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  let file;
  try {file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch {res.writeHead(400).end();return;}
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{const body=await fs.readFile(file);const type={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css'}[path.extname(file)]||'application/octet-stream';res.writeHead(200,{'Content-Type':type}).end(body);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const results={requests:0,blocked:0,documentStatuses:[],frames:[],errors:0,errorKinds:{},errorExamples:[]};
try{
  const context=await browser.newContext({viewport:{width:1365,height:768}});
  await context.addInitScript(()=>{
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    const Original=window.RTCPeerConnection;
    if(!Original)return;
    window.__probeRtc=[];
    window.RTCPeerConnection=function(...args){const pc=new Original(...args),r={state:'new',ice:'new',srflx:false,relay:false};window.__probeRtc.push(r);pc.addEventListener('connectionstatechange',()=>r.state=pc.connectionState);pc.addEventListener('iceconnectionstatechange',()=>r.ice=pc.iceConnectionState);pc.addEventListener('icecandidate',event=>{const c=String(event.candidate?.candidate||'');if(/typ srflx/.test(c))r.srflx=true;if(/typ relay/.test(c))r.relay=true;});return pc;};
    window.RTCPeerConnection.prototype=Original.prototype;
  });
  await context.route('**/scripts/cosmic-required-account.js**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
  await context.route('https://**',r=>{results.requests++;if(results.requests>160){results.blocked++;return r.abort();}return r.continue();});
  const page=await context.newPage();page.on('pageerror',e=>{results.errors++;const kind=String(e.name||'Error').slice(0,40);results.errorKinds[kind]=(results.errorKinds[kind]||0)+1;const text=String(e.message||'').replace(/https?:\/\/\S+/g,'[url]').slice(0,110);if(results.errorExamples.length<5&&!results.errorExamples.includes(text))results.errorExamples.push(text);});
  page.on('response',r=>{if(r.request().resourceType()==='document' && results.documentStatuses.length<12) results.documentStatuses.push(r.status());});
  await page.goto(base+'/apps/app.html?url=cosmic-cloud-gaming%2Findex.html&name=Cloud',{waitUntil:'domcontentloaded'});
  const app=page.frameLocator('#appframe');
  await app.locator('#roblox').click();await app.locator('#show-game').click();
  await page.waitForTimeout(10000);
  const proxyFrame=page.frames().find(f=>f.url().startsWith('https://futurniture.site/'));
  if(proxyFrame){
    results.launchButtons=await proxyFrame.locator('button,input[type=submit]').count().catch(()=>0);
    results.controls=await proxyFrame.locator('button,input[type=submit],select').evaluateAll(els=>els.map(e=>({tag:e.tagName,label:(e.innerText||e.value||'').trim().slice(0,40),disabled:e.disabled})).slice(0,12)).catch(()=>[]);
    const consent=proxyFrame.getByRole('button',{name:/^agree$/i});
    if(await consent.count().catch(()=>0)){await consent.first().click({timeout:5000}).then(()=>{results.consentClicked=true}).catch(()=>{results.consentClicked=false});await page.waitForTimeout(5000);}
    const button=proxyFrame.getByRole('button',{name:/launch/i});
    if(await button.count().catch(()=>0)){await button.first().click({timeout:5000}).then(()=>{results.launchClicked=true}).catch(()=>{results.launchClicked=false});}
  }
  await page.waitForTimeout(6000);
  for(const f of page.frames()){
    const agree=f.getByRole('button',{name:/^agree$/i});
    if(await agree.count().catch(()=>0)){
      await agree.first().click({timeout:5000}).then(()=>{results.postLaunchConsentClicked=true}).catch(()=>{results.postLaunchConsentClicked=false});
      break;
    }
  }
  await page.waitForTimeout(20000);
  for(const f of page.frames()){
    const item=await f.evaluate(()=>({rtc:window.__probeRtc||[],body:(document.body?.innerText||'').toLowerCase().includes('disabled webrtc')?'webrtc-disabled':(/preparing to launch/i.test(document.body?.innerText||'')?'preparing':(/loading/i.test(document.body?.innerText||'')?'loading':'other')),controls:[...document.querySelectorAll('button,input[type=submit]')].map(e=>({label:(e.innerText||e.value||'').trim().slice(0,40),disabled:e.disabled})).slice(0,8),video:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,frames:v.getVideoPlaybackQuality?.().totalVideoFrames||0,width:v.videoWidth,height:v.videoHeight}))})).catch(()=>null);
    if(item)results.frames.push(item);
  }
  await context.close();
}catch(e){results.error=String(e?.message||e).split('\n')[0].slice(0,150);}finally{await browser.close();await new Promise(r=>server.close(r));}
console.log('::notice title=Anonymous nested cloud launch probe::'+JSON.stringify(results));
