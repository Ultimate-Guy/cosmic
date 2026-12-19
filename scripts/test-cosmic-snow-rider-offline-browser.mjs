// Requires SNOW_RIDER_FIXTURE: the pinned public Snow Rider repository checkout.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright-core';

const fixture=process.env.SNOW_RIDER_FIXTURE;
if(!fixture)throw Error('Set SNOW_RIDER_FIXTURE to the pinned Snow Rider source fixture.');
const path='/pages/lessons/Snow%20Rider%203D/index.html';
const repo='Vrkids2009/snowrider3d';
const revision='6b7c2b9167b592528b221428414e63f06c4640b9';
const prefix=`/ugs-cdn/gh/${repo}@${revision}/`;
const mime=f=>({'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png'})[extname(f)]||'application/octet-stream';
let breakLoader=false, disconnected=false;
const fallbackFiles=new Set();
const browserNetwork=async input=>{
 const url=new URL(input);
 if(url.hostname==='cdn.jsdelivr.net') return new Response('simulated CDN outage',{status:503});
 const rawPrefix=`/${repo}/${revision}/`;
 if(url.hostname!=='raw.githubusercontent.com'||!url.pathname.startsWith(rawPrefix))return new Response(null,{status:404});
 const relative=decodeURIComponent(url.pathname.slice(rawPrefix.length));
 if(breakLoader&&relative==='Build/UnityLoader.js')return new Response(null,{status:404});
 try {
  const file=resolve(fixture,relative);
  if(!file.startsWith(resolve(fixture)+'/'))return new Response(null,{status:404});
  const bytes=await readFile(file);
  fallbackFiles.add(relative);
  // The raw GitHub fallback often labels scripts as text/plain nosniff.
  return new Response(bytes,{headers:{'content-type':extname(file)==='.js'?'text/plain':mime(file),'X-Content-Type-Options':'nosniff'}});
 }catch(_){return new Response(null,{status:404});}
};
globalThis.cosmicSnowFixtureFetch=browserNetwork;
const workerSource=await readFile('worker.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from('const fetch = globalThis.cosmicSnowFixtureFetch;\n'+workerSource).toString('base64'));
async function asset(pathname){
 const file=resolve('.'+decodeURIComponent(pathname));
 if(!file.startsWith(process.cwd()+'/'))return new Response(null,{status:403});
 try{return new Response(await readFile(file),{headers:{'content-type':mime(file)}});}catch(_){return new Response(null,{status:404});}
}
const env={ENTRY_ACCESS_CODE:'snow-entry-fixture',COSMIC_ADMIN_PASSWORD:'snow-owner-fixture',
 COSMIC_HOSTED_SOURCE_SYNC:'disabled',ASSETS:{fetch:req=>asset(new URL(req.url).pathname)}};
const server=http.createServer(async(req,res)=>{
 if(disconnected){req.socket.destroy();return;}
 const url=new URL(req.url,'http://'+req.headers.host);
 try{
  if(url.pathname==='/setup')return res.writeHead(200,{'content-type':'text/html'}).end('<script src="/scripts/cosmic-offline-packs.js"></script>');
  let result;
  if(url.pathname===path||url.pathname.startsWith(prefix))result=await worker.fetch(new Request(url,{headers:req.headers}),env);
  else result=await asset(url.pathname);
  res.writeHead(result.status,Object.fromEntries(result.headers));
  res.end(Buffer.from(await result.arrayBuffer()));
 }catch(_){if(!res.headersSent)res.writeHead(500);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const entry=await worker.fetch(new Request(origin+'/api/entry-auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:env.ENTRY_ACCESS_CODE,admin_password:env.COSMIC_ADMIN_PASSWORD})}),env);
assert.equal(entry.status,200);
const session=entry.headers.get('set-cookie').match(/study_session=([^;,]+)/)?.[1];
assert.ok(session);
let browser;
async function titleScreen(page){
 await page.waitForFunction(()=>window.gameInstance?.Module?.calledRun===true && !!document.querySelector('#gameContainer canvas')?.width,null,{timeout:55000});
 await page.locator('#snow-rider-status').waitFor({state:'hidden'});
 // A Unity canvas alone is not evidence that the game painted a frame.
 const deadline=Date.now()+18000;
 let menu;
 do{
  const png=(await page.screenshot()).toString('base64');
  menu=await page.evaluate(async png=>{
   const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
   const canvas=document.createElement('canvas');canvas.width=64;canvas.height=36;
   const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,64,36);
   const colors=ctx.getImageData(0,0,64,36).data;
   let light=0,orange=0;
   for(let i=0;i<colors.length;i+=4){const [r,g,b]=colors.subarray(i,i+3);if(r>95&&g>95&&b>95)light++;if(r>180&&g>65&&g<190&&b<90)orange++;}
   return {light,orange};
  },png);
  if(menu.light>500&&menu.orange>90)return;
 }while(Date.now()<deadline);
 assert.ok(false,`Snow Rider must paint its snow and title rather than a black canvas: ${JSON.stringify(menu)}`);
}
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 const setup=async()=>{
  const c=await browser.newContext({viewport:{width:1280,height:720}});
  await c.addCookies([{name:'study_session',value:session,url:origin}]);
  await c.route('https://**',route=>route.abort());
  return c;
 };
 const online=await setup();
 const live=await online.newPage();
 if(process.env.SNOW_RIDER_DEBUG){
  live.on('response',r=>console.log(r.status(),r.url(),r.headers()['content-type']));
  live.on('console',m=>console.log(m.type(),m.text()));
  live.on('pageerror',e=>console.error(e));
 }
 await live.goto(origin+path,{waitUntil:'domcontentloaded'});
 try{await titleScreen(live);}catch(error){
  console.error('Online page:',await live.title(),await live.locator('#snow-rider-message').allTextContents(),[...fallbackFiles]);
  throw error;
 }
 for(const ending of ['UnityLoader.js','.json','.data.unityweb','.wasm.code.unityweb','.wasm.framework.unityweb.js']){
  assert.ok([...fallbackFiles].some(file=>file.endsWith(ending)),ending+' must be served by the pinned raw fallback');
 }
 await online.close();
 console.log('Snow Rider: online title screen rendered through the actual Cosmic Worker with its CDN forced down.');

 const context=await setup();
 const prepare=await context.newPage();
 breakLoader=true;
 await prepare.goto(origin+path,{waitUntil:'domcontentloaded'});
 await prepare.locator('#snow-rider-retry').waitFor({timeout:8000});
 assert.match(await prepare.locator('#snow-rider-message').innerText(),/could not load/i);
 await prepare.goto(origin+'/setup');
 const failure=await prepare.evaluate(async path=>{
  try{await CosmicOfflinePacks.buildStandaloneOfflinePack(location.origin+path,{name:'Snow Rider 3D'},{cacheAssets:true});return '';}
  catch(error){return error.message;}
 },path);
 assert.match(failure,/Could not bundle required script: .*UnityLoader\.js/);
 breakLoader=false;
 const stats=await prepare.evaluate(async path=>{
  await navigator.serviceWorker.register('/sw.js');
  if(!await CosmicOfflinePacks.waitForPackController(navigator.serviceWorker))throw Error('Offline service worker not active');
  const url=location.origin+path;
  const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Snow Rider 3D'},{cacheAssets:true});
  const cache=await caches.open('cosmic-offline-packs-v1');
  const keys=await CosmicOfflinePacks.saveOfflinePackCache(cache,pack,[url]);
  if(await CosmicOfflinePacks.findMissingPackAsset(cache,keys))throw Error('Payloads not in the offline cache');
  return {files:pack.cachedUrls,bytes:pack.totalBytes};
 },path);
 assert.ok(stats.bytes>10*1024*1024);
 for(const ending of ['.json','.data.unityweb','.wasm.code.unityweb','.wasm.framework.unityweb.js'])assert.ok(stats.files.some(url=>url.includes('SnowRider3D-gd-1')&&url.endsWith(ending)),ending);
 await prepare.close();
 disconnected=true;
 await context.setOffline(true);
 const offline=await context.newPage();
 const errors=[];
 offline.on('pageerror',error=>errors.push(error.message));
 await offline.goto(origin+path+'?cosmicOfflinePack=1',{waitUntil:'domcontentloaded'});
 await titleScreen(offline);
 await offline.mouse.click(640,650);
 if(process.env.SNOW_RIDER_SCREENSHOT){await offline.waitForTimeout(1700);await offline.screenshot({path:process.env.SNOW_RIDER_SCREENSHOT});}
 assert.deepEqual(errors,[]);
 console.log(`Snow Rider: real Unity WASM and game data rendered from ${stats.files.length} files with the network down and no pre-run of the game in the install context.`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
