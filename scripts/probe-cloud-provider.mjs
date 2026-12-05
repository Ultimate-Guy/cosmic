// One-time anonymous diagnostics: no Cosmic production traffic or credentials.
import { chromium } from 'playwright-core';
const token=Buffer.from('https://nowgg.fun/apps/a/19900/b.html').toString('base64url');
const cases=[['direct','https://nowgg.fun/apps/a/19900/b.html'],['option1',`https://futurniture.site/api/notes/p/${token}/`],['option2',`https://mnm.business/api/notes/p/${token}/`]];
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try {
 await Promise.all(cases.map(async ([name,url])=>{
  const context=await browser.newContext({viewport:{width:1200,height:800}});const page=await context.newPage();
  const failures=[];page.on('requestfailed',r=>{if(failures.length<12)failures.push({host:new URL(r.url()).hostname,type:r.resourceType(),error:r.failure()?.errorText})});
  page.on('response',r=>{if(r.status()>=400&&failures.length<12)failures.push({host:new URL(r.url()).hostname,type:r.request().resourceType(),status:r.status()});});
  const snapshot=async()=>Promise.all(page.frames().map(async f=>{try{return {host:new URL(f.url()).hostname,...await f.evaluate(()=>({title:document.title,text:document.body?.innerText?.replace(/\s+/g,' ').slice(0,300),buttons:[...document.querySelectorAll('button,input[type=submit]')].filter(e=>e.offsetWidth||e.offsetHeight||e.getClientRects().length).map(e=>({text:(e.innerText||e.value||'').slice(0,50),disabled:e.disabled})).slice(0,8),videos:[...document.querySelectorAll('video')].map(v=>({readyState:v.readyState,width:v.videoWidth,height:v.videoHeight,paused:v.paused,currentTime:Math.round(v.currentTime),duration:Number.isFinite(v.duration)?Math.round(v.duration):null,srcType:v.srcObject?'stream':v.currentSrc.startsWith('blob:')?'blob':v.currentSrc?'url':'none'}))}))}}catch{return {host:'unavailable'}}}));
  let result={case:name};try {
   const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});result.status=response?.status();await page.waitForTimeout(10000);result.initial=await snapshot();
   const launch=page.getByRole('button',{name:/^launch in browser$/i});
   if(await launch.count()&&await launch.first().isVisible()) {await launch.first().click({timeout:5000}); result.clicked=true;}
   await page.waitForTimeout(20000);result.after30=await snapshot();
   if(name==='direct'){await page.waitForTimeout(105000);result.after135=await snapshot();}
  }catch(e){result.error=String(e.message).split('\n')[0].slice(0,150)}
  result.failures=failures;console.log('::notice title=Cloud follow-up '+name+'::'+JSON.stringify(result).replace(/%/g,'%25').replace(/\n/g,'%0A').replace(/\r/g,'%0D'));await context.close();
 }));
}finally{await browser.close()}
