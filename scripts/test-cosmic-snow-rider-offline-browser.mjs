// Requires SNOW_RIDER_FIXTURE: the pinned public Snow Rider repository checkout.
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright-core';

const fixture=process.env.SNOW_RIDER_FIXTURE;
if(!fixture)throw Error('Set SNOW_RIDER_FIXTURE to the pinned Snow Rider source fixture.');
const path='/pages/lessons/Snow%20Rider%203D/index.html';
const prefix='/gh/Vrkids2009/snowrider3d@6b7c2b9167b592528b221428414e63f06c4640b9/';
const mime=f=>({'.js':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.png':'image/png'})[extname(f)]||'application/octet-stream';
const server=http.createServer(async(req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 try{
  if(pathname==='/setup')return res.writeHead(200,{'content-type':'text/html'}).end('<script src="/scripts/cosmic-offline-packs.js"></script>');
  const file=resolve('.'+pathname);if(!file.startsWith(process.cwd()+'/'))return res.writeHead(403).end();
  return res.writeHead(200,{'content-type':mime(file)}).end(await readFile(file));
 }catch(_){if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
 const context=await browser.newContext({viewport:{width:1280,height:720}});
 let downloading=true;
 await context.route('https://cdn.jsdelivr.net/**',async route=>{
  const pathname=decodeURIComponent(new URL(route.request().url()).pathname);
  if(!downloading||!pathname.startsWith(prefix))return route.abort();
  const file=resolve(fixture,pathname.slice(prefix.length));
  try{return await route.fulfill({contentType:mime(file),headers:{'Access-Control-Allow-Origin':'*'},body:await readFile(file)});}
  catch(_){return route.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'}});}
 });
 const page=await context.newPage();
 const errors=[], messages=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('console',msg=>{if(msg.type()==='error'||msg.type()==='warning')messages.push(msg.text());});
 await page.goto(origin+'/setup');
 const stats=await page.evaluate(async path=>{
  await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
  const url=location.origin+path;
  const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Snow Rider 3D'},{cacheAssets:true});
  await CosmicOfflinePacks.saveOfflinePackCache(await caches.open('cosmic-offline-packs-v1'),pack,[url]);
  return {files:pack.cachedUrls,bytes:pack.totalBytes};
 },path);
 assert.ok(stats.bytes>10*1024*1024);
 for(const ending of ['.json','.data.unityweb','.wasm.code.unityweb','.wasm.framework.unityweb.js'])assert.ok(stats.files.some(url=>url.includes('SnowRider3D-gd-1')&&url.endsWith(ending)),ending);
 downloading=false;await context.setOffline(true);
 await page.goto(origin+path+'?cosmicOfflinePack=1',{waitUntil:'domcontentloaded'});
 try{
  await page.waitForFunction(()=>window.gameInstance?.Module?.calledRun===true && !!document.querySelector('#gameContainer canvas')?.width,null,{timeout:45000});
 }catch(error){console.log({errors,messages:messages.slice(-35),state:await page.evaluate(()=>({body:document.body.innerText.slice(0,750),canvas:document.querySelector('canvas')?.width,module:!!window.gameInstance?.Module,run:window.gameInstance?.Module?.calledRun}))});throw error;}
 // A canvas can exist and even report a running Unity module while the
 // actual game is still black. Sample a real composited screenshot.
 const rendered=async()=>{
  const png=(await page.screenshot()).toString('base64');
  return page.evaluate(async png=>{
   const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
   const canvas=document.createElement('canvas');canvas.width=64;canvas.height=36;
   const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,64,36);
   const colors=ctx.getImageData(0,0,64,36).data;
   let light=0,orange=0;
   for(let i=0;i<colors.length;i+=4){const [r,g,b]=colors.subarray(i,i+3);if(r>95&&g>95&&b>95)light++;if(r>180&&g>65&&g<190&&b<90)orange++;}
   return {light,orange};
  },png);
 };
 const deadline=Date.now()+18000;let menu;
 do{menu=await rendered();if(menu.light>500&&menu.orange>90)break;}while(Date.now()<deadline);
 assert.ok(menu.light>500&&menu.orange>90,'Snow Rider title screen must paint snow and the colored title, not a black canvas');
 await page.mouse.click(640,650);
 if(process.env.SNOW_RIDER_SCREENSHOT){await page.waitForTimeout(1700);await page.screenshot({path:process.env.SNOW_RIDER_SCREENSHOT});}
 assert.deepEqual(errors,[]);
 console.log(`Snow Rider 3D: real Unity WASM and game data initialized from ${stats.files.length} files with networking disabled.`);
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
