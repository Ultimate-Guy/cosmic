// One-time anonymous provider comparison. No Cosmic production traffic or credentials.
import {chromium} from 'playwright-core';
const target='https://www.easyfun.gg/cloud-games/roblox.html';const token=Buffer.from(target).toString('base64url');
const cases=[['direct',target],['option1',`https://futurniture.site/api/notes/p/${token}/`],['option2',`https://mnm.business/api/notes/p/${token}/`]];
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
try{await Promise.all(cases.map(async([name,url])=>{
 const context=await browser.newContext({viewport:{width:1280,height:800}});const page=await context.newPage(),failures=[];
 page.on('requestfailed',r=>{if(failures.length<12)failures.push({host:new URL(r.url()).hostname,type:r.resourceType(),error:r.failure()?.errorText})});
 page.on('response',r=>{if(r.status()>=400&&failures.length<12)failures.push({host:new URL(r.url()).hostname,type:r.request().resourceType(),status:r.status()})});
 async function snapshot(){return Promise.all(page.frames().map(async f=>{try{return {host:new URL(f.url()).hostname,...await f.evaluate(()=>({title:document.title,text:document.body?.innerText?.replace(/\s+/g,' ').slice(0,600),buttons:[...document.querySelectorAll('button,[role=button]')].filter(e=>e.offsetWidth||e.offsetHeight||e.getClientRects().length).map(e=>(e.innerText||'').trim().slice(0,60)).filter(Boolean).slice(0,15),videos:[...document.querySelectorAll('video')].map(v=>({ready:v.readyState,width:v.videoWidth,height:v.videoHeight,paused:v.paused,kind:v.srcObject?'stream':v.currentSrc.startsWith('blob:')?'blob':v.currentSrc?'url':'none'}))}))}}catch{return {host:'unavailable'}}}));}
 const out={case:name};try{const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:35000});out.status=response?.status();await page.waitForTimeout(7000);out.initial=await snapshot();
 const play=page.getByText(/^PLAY\s*30-min trial$/i).first();if(await play.count()&&await play.isVisible()){await play.click({timeout:5000});out.clicked=true;await page.waitForTimeout(45000);out.after=await snapshot();}else{const b=page.getByText(/^Play now$/i).first();if(await b.count()&&await b.isVisible()){await b.click({timeout:5000});out.clicked=true;await page.waitForTimeout(45000);out.after=await snapshot();}}
 }catch(e){out.error=String(e.message).split('\n')[0].slice(0,120)}out.failures=failures;console.log('::notice title=Alternative cloud '+name+'::'+JSON.stringify(out).replace(/%/g,'%25').replace(/\n/g,'%0A').replace(/\r/g,'%0D'));await context.close();
}));}finally{await browser.close()}
