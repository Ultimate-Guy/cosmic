// Temporary bounded anonymous diagnostic; no credentials, Cosmic API, or production traffic.
import {chromium} from 'playwright-core';
const target='https://web.cloudmoonapp.com/game/com.roblox.client/';
const token=Buffer.from(target).toString('base64url');
const cases=[['direct',target],['route-1',`https://futurniture.site/api/notes/p/${token}/`],['route-2',`https://mnm.business/api/notes/p/${token}/`]];
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{await Promise.all(cases.map(async([name,url])=>{
 const context=await browser.newContext({viewport:{width:1280,height:800}});const page=await context.newPage();const failures=[];
 page.on('requestfailed',r=>{if(failures.length<10)try{failures.push({host:new URL(r.url()).hostname,type:r.resourceType(),error:r.failure()?.errorText})}catch{}});
 page.on('response',r=>{if(r.status()>=400&&failures.length<10)try{failures.push({host:new URL(r.url()).hostname,type:r.request().resourceType(),status:r.status()})}catch{}});
 async function snap(){return Promise.all(page.frames().map(async f=>{try{return {host:new URL(f.url()).hostname,...await f.evaluate(()=>({title:document.title,text:document.body?.innerText?.replace(/\s+/g,' ').slice(0,500),buttons:[...document.querySelectorAll('button,[role=button],a')].filter(e=>e.offsetWidth||e.offsetHeight||e.getClientRects().length).map(e=>(e.innerText||'').trim().slice(0,45)).filter(Boolean).slice(0,12),videos:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,width:v.videoWidth,height:v.videoHeight,paused:v.paused,kind:v.srcObject?'stream':v.currentSrc.startsWith('blob:')?'blob':v.currentSrc?'url':'none'}))}))}}catch{return {host:'unavailable'}}}));}
 let out={case:name};try{const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});out.status=res?.status();await page.waitForTimeout(10000);out.initial=await snap();
 const play=page.getByText(/^play$/i).first();if(await play.count()&&await play.isVisible()){await play.click({timeout:5000});out.clicked=true;await page.waitForTimeout(45000);out.after=await snap();}
 }catch(e){out.error=String(e.message).split('\n')[0].slice(0,100)}out.failures=failures;console.log('::notice title=CloudMoon probe '+name+'::'+JSON.stringify(out).replace(/%/g,'%25').replace(/\n/g,'%0A').replace(/\r/g,'%0D'));await context.close();
}));}finally{await browser.close()}
