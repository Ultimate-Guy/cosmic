import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'cosmic-favicon-'));
const ext=path.join(tmp,'extension');await fs.mkdir(ext);
await fs.writeFile(path.join(ext,'manifest.json'),JSON.stringify({manifest_version:3,name:'Local favicon fixture',version:'1.0',permissions:['tabs'],background:{service_worker:'worker.js'}}));
await fs.writeFile(path.join(ext,'worker.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
await fs.writeFile(path.join(ext,'probe.html'),'<!doctype html><title>Favicon observer</title>');
const png=await fs.readFile('imgs/tab-icons/canvas.png');
const icon='data:image/png;base64,'+png.toString('base64');
const server=http.createServer((req,res)=>{
 if(req.url==='/icon.png'){res.writeHead(200,{'Content-Type':'image/png'}).end(png);return;}
 res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Opener</title>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let context;
try{
 const nativeEnabled=process.env.COSMIC_NATIVE_FAVICON==='1';
 context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.CHROME_PATH||chromium.executablePath(),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--no-sandbox',...(nativeEnabled?[`--disable-extensions-except=${ext}`,`--load-extension=${ext}`]:[])]});
 const page=context.pages()[0];
 let observer;
 if(nativeEnabled){
   const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000});
   const id=new URL(worker.url()).hostname;
   observer=await context.newPage();await observer.goto(`chrome-extension://${id}/probe.html`);
 }
 await page.goto(origin);
 for(const mode of ['initial','fragment','query','committed','blob','normal','initial-network','blob-network','normal-network']){
   const doc=`<!doctype html><html><head><title>Cloak probe ${mode}</title><link rel="icon" type="image/png" href="${mode.endsWith('-network')?origin+'/icon.png':icon}"></head><body>Fixture</body></html>`;
   const [popup]=await Promise.all([page.waitForEvent('popup'),page.evaluate(({mode,doc,origin})=>{
     mode=mode.replace('-network','');
     if(mode==='blob'){open(URL.createObjectURL(new Blob([doc],{type:'text/html'})));return;}
     const p=open(({initial:'about:blank',fragment:'about:blank#tab',query:'about:blank?tab'})[mode]||origin+'/?ready');
     if(!p)return;
     function write(){p.document.open();p.document.write(doc);p.document.close();}
     if(mode==='initial'){write();return;}
     if(mode==='normal'){const t=setInterval(()=>{if(p.location.search==='?ready'&&p.document.readyState==='complete'){clearInterval(t);write();}},20);return;}
     if(mode==='committed'){
       const t=setInterval(()=>{if(p.location.search!=='?ready')return;clearInterval(t);p.location.replace('about:blank');const t2=setInterval(()=>{if(p.location.href!=='about:blank')return;clearInterval(t2);write();},20);},20);return;
     }
     const expected=mode==='query'?'about:blank?tab':'about:blank#tab';
     const t=setInterval(()=>{if(p.location.href!==expected)return;clearInterval(t);write();},20);
   },{mode,doc,origin})]);
   await popup.waitForFunction(m=>document.title==='Cloak probe '+m,mode,{timeout:5000}).catch(()=>{});
   const child=await context.newCDPSession(popup);
   const history=await child.send('Page.getNavigationHistory');
   let native=null;
   if(observer){
     for(let i=0;i<20;i++){
       native=await observer.evaluate(async m=>{
         const t=(await chrome.tabs.query({})).find(item=>item.title==='Cloak probe '+m);
         return t?{url:t.url,icon:!!t.favIconUrl,inline:t.favIconUrl?.startsWith('data:image/png;')}:null;
       },mode);
       if(native?.icon)break;
       await new Promise(r=>setTimeout(r,100));
     }
   }
   console.log(`::notice title=Native favicon ${mode}::`+JSON.stringify({url:popup.url().slice(0,80),committed:history.entries[history.currentIndex]?.url.slice(0,80),title:await popup.title(),native}));
   await popup.close();
 }
}catch(error){console.error('::error title=Native favicon test::'+error.message);process.exitCode=1;}
finally{await context?.close();await new Promise(r=>server.close(r));await fs.rm(tmp,{recursive:true,force:true});}
