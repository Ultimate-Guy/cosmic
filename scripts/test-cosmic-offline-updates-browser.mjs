import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

const root=process.cwd(), entry='/pages/lessons/pack-fixture/index.html';
const fixture=`<!doctype html><head><script data-cosmic-game-audio-receiver src="/scripts/cosmic-game-audio.js"></script></head><body>
<audio id="sample"></audio><audio id="already-muted" muted></audio><button id="start">Start audio</button><output id="version"></output>
<script>
const audioContext=new AudioContext();
const makeGain=audioContext.createGain.bind(audioContext);
audioContext.createGain=()=>window.gameOutput=makeGain();
const oscillator=audioContext.createOscillator();
oscillator.connect(audioContext.destination);
document.querySelector('#start').onclick=()=>{audioContext.resume();oscillator.start();};
fetch('game.wasm').then(r=>r.arrayBuffer()).then(buf=>document.querySelector('#version').textContent='Version '+new Uint8Array(buf)[0]);
</script>`;
let version=1, assetUnavailable=false, rejectReport=false, assetRequests=0;
const reports=[];
const host=`<!doctype html><body data-offline-packs-page><div id="cc-root"></div>${['game-audio','offline-packs','offline-reports','command-center'].map(n=>`<script defer src="/scripts/cosmic-${n}.js"></script>`).join('')}</body>`;
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const respond=(type,value,status=200)=>res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'}).end(value);
  if(url.pathname==='/setup')return respond('text/html','<!doctype html><title>Setup</title>');
  if(url.pathname==='/offline-packs.html')return respond('text/html',host);
  if(url.pathname==='/online-fixture')return respond('text/html',`<!doctype html><iframe id="game" src="${entry}"></iframe><script src="/scripts/cosmic-game-audio.js"></script><script src="/scripts/cosmic-wrapper-controls.js"></script>`);
  if(url.pathname===entry)return respond('text/html',fixture);
  if(url.pathname===entry.replace('index.html','game.wasm')){
    assetRequests++;
    return assetUnavailable?respond('text/plain','unavailable',503):respond('application/wasm',Buffer.alloc(70000,version));
  }
  if(url.pathname==='/offline-pack-revisions.json')return respond('application/json',JSON.stringify({'pack-fixture':String(version).repeat(64)}));
  if(url.pathname==='/api/community/reviews'&&req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;
    reports.push({auth:req.headers.authorization,body:JSON.parse(raw)});
    return respond('application/json',JSON.stringify({ok:!rejectReport}),rejectReport?503:201);
  }
  if(url.pathname.startsWith('/api/'))return respond('application/json','{"ok":true}');
  const file=path.resolve(root,'.'+url.pathname);
  if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
  try{return respond(({'.js':'text/javascript','.html':'text/html','.json':'application/json'})[path.extname(file)]||'text/plain',await readFile(file));}
  catch(_){return res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=`http://127.0.0.1:${server.address().port}`;
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext();
  await context.route('https://**',route=>route.abort());
  const page=await context.newPage();
  page.on('pageerror',error=>console.error(error));
  await page.goto(origin+'/setup');
  await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js'});
  await page.evaluate(async entry=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Alice',account_token:'alice'}));
    localStorage.setItem('cosmicOfflinePacksTourV1',JSON.stringify({seen:true,dismissed:true}));
    localStorage.setItem('offline-fixture-save','level 7');
    await navigator.serviceWorker.register('/sw.js?v=19');
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const url=location.origin+entry;
    const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Pack Fixture'},{cacheAssets:true});
    const cache=await caches.open('cosmic-offline-packs-v1');
    const assets=await CosmicOfflinePacks.saveOfflinePackCache(cache,pack,[url]);
    if(!assets.some(x=>x.includes('/__cosmic_offline_pack__/')))throw new Error('Expected a cache-backed asset');
    await CosmicOfflinePacks.ManifestStore.upsert({path:entry,name:'Pack Fixture',url,sameOriginUrl:url,assets,packVersion:CosmicOfflinePacks.PACK_VERSION,
      entryRevision:pack.entryRevision,folderRevision:'1'.repeat(64),installedAt:'2026-11-01T00:00:00.000Z'});
  },entry);
  await page.goto(origin+'/offline-packs.html');
  const play=page.getByRole('button',{name:'Play',exact:true});
  const game=page.frameLocator('#cc-player-frame');
  const report=page.getByRole('button',{name:'Report this game',exact:true});
  const sound=page.getByRole('button',{name:'Mute game sound',exact:true});
  const saveVersion=()=>page.evaluate(entry=>CosmicOfflinePacks.ManifestStore.findSync({path:entry}).folderRevision,entry);
  await play.click();
  await game.getByText('Version 1').waitFor();
  await game.locator('#start').click();
  await sound.click();
  assert.equal(await sound.getAttribute('aria-pressed'),'true');
  const audioValues=frame=>frame.locator('body').evaluate(()=>({media:sample.muted,original:document.querySelector('#already-muted').muted,gain:gameOutput.gain.value}));
  assert.deepEqual(await audioValues(game),{media:true,original:true,gain:0});
  const renderedSample=await game.locator('body').evaluate(async()=>{
    const offline=new OfflineAudioContext(1,256,8000);
    const tone=offline.createOscillator();tone.connect(offline.destination);tone.start();
    const buffer=await offline.startRendering();
    return buffer.getChannelData(0).some(value=>Math.abs(value)>0.1);
  });
  assert.ok(renderedSample,'mute affects the speaker only, never audio assets rendered offscreen');
  await sound.click();
  assert.deepEqual(await audioValues(game),{media:false,original:true,gain:1});
  // Reconnecting with a new release must not interrupt an active game.
  version=2;assetUnavailable=true;
  await context.setOffline(true);
  await report.click();
  await page.getByLabel('Describe the issue').fill('A level would not start.');
  await page.getByRole('button',{name:'Submit report'}).click();
  await page.getByText('Report saved on this device.',{exact:false}).waitFor();
  assert.equal(reports.length,0);
  await page.getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#cc-player-close').click();
  // Reload from the real cached shell while offline, then change accounts.
  await page.reload();
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cosmicOfflineReportV1:')).length),1);
  await page.evaluate(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Bob',account_token:'bob'})));
  const attempts=assetRequests;
  await context.setOffline(false);
  await page.waitForFunction(async()=>{const v=await fetch('/offline-pack-revisions.json');return v.ok;});
  await new Promise(resolve=>setTimeout(resolve,500));
  assert.ok(assetRequests>attempts,'reconnect attempted to stage the updated pack');
  assert.equal(await saveVersion(),'1'.repeat(64),'failed staging kept the existing entry');
  assert.equal(reports.length,0,'a different account cannot deliver an offline report');
  await play.click();
  await game.getByText('Version 1').waitFor();
  assetUnavailable=false;
  await context.setOffline(true);
  await page.evaluate(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Alice',account_token:'alice'})));
  rejectReport=true;
  const failure=page.waitForResponse(response=>response.url().endsWith('/api/community/reviews')&&response.status()===503);
  await context.setOffline(false);
  await failure;
  assert.equal(await saveVersion(),'1'.repeat(64),'reconnect did not replace a game in progress');
  assert.equal(reports.length,1);
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cosmicOfflineReportV1:')).length),1,'retryable delivery failure leaves the report durable');
  rejectReport=false;
  const retried=page.waitForResponse(response=>response.url().endsWith('/api/community/reviews')&&response.status()===201);
  await page.evaluate(async()=>{await CosmicOfflineReports.flush();if(Object.keys(localStorage).some(k=>k.startsWith('cosmicOfflineReportV1:')))await CosmicOfflineReports.flush();});
  await retried;
  assert.equal(reports.length,2);
  assert.deepEqual(reports[0],reports[1]);
  assert.equal(reports[1].auth,'Bearer alice');
  assert.equal(reports[1].body.username,'Alice');
  assert.match(reports[1].body.text,/A level would not start/);
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('cosmicOfflineReportV1:')).length),0);
  await page.locator('#cc-player-close').click();
  await page.waitForFunction(entry=>CosmicOfflinePacks.ManifestStore.findSync({path:entry})?.folderRevision==='2'.repeat(64),entry);
  const updated=await page.evaluate(entry=>CosmicOfflinePacks.ManifestStore.findSync({path:entry}),entry);
  assert.equal(updated.installedAt,'2026-11-01T00:00:00.000Z');
  assert.ok(updated.generation);
  await context.setOffline(true);
  await play.click();
  await game.getByText('Version 2').waitFor();
  assert.equal(await game.locator('body').evaluate(()=>localStorage.getItem('offline-fixture-save')),'level 7');
  await context.setOffline(false);
  await page.goto(origin+'/online-fixture');
  const online=page.frameLocator('#game');
  await online.getByText('Version 2').waitFor();
  await sound.click();
  assert.deepEqual(await audioValues(online),{media:true,original:true,gain:0});
  await sound.click();
  assert.deepEqual(await audioValues(online),{media:false,original:true,gain:1});
  console.log('Automatic in-place pack updates, failure/active-play safety, offline report retries, and online/offline audio passed.');
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
