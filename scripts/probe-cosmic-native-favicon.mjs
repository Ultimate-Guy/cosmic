import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {openNativeFaviconObserver} from './cosmic-native-favicon-observer.mjs';

const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'cosmic-favicon-'));
const png=await fs.readFile('imgs/tab-icons/canvas.png');
const icon='data:image/png;base64,'+png.toString('base64');
const server=http.createServer((req,res)=>{
 if(req.url==='/icon.png'){res.writeHead(200,{'Content-Type':'image/png'}).end(png);return;}
 if(req.url.startsWith('/?control=')){
   const mode=req.url.endsWith('normal-network')?'normal-network':'normal';
   const href=mode.endsWith('-network')?'/icon.png':icon;
   res.writeHead(200,{'Content-Type':'text/html'}).end(`<!doctype html><title>Cloak probe ${mode}</title><link rel="icon" href="${href}">`);return;
 }
 res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Opener</title>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let context;
try{
 const nativeEnabled=process.env.COSMIC_NATIVE_FAVICON==='1';
 context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{executablePath:process.env.CHROME_PATH||chromium.executablePath(),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--no-sandbox',...(nativeEnabled?['--enable-unsafe-extension-debugging']:[])]});
 const page=context.pages()[0];
 const observer=nativeEnabled?await openNativeFaviconObserver(context,tmp):null;
 await page.goto(origin);
 for(const mode of ['normal-network','normal','initial','fragment','query','committed','initial-dom','fragment-dom','committed-dom','blob','initial-network','blob-network']){
   const doc=`<!doctype html><html><head><title>Cloak probe ${mode}</title><link rel="icon" type="image/png" href="${mode.endsWith('-network')?origin+'/icon.png':icon}"></head><body>Fixture</body></html>`;
   const [popup]=await Promise.all([page.waitForEvent('popup'),page.evaluate(({mode,doc,origin})=>{
     if(mode.startsWith('normal')){open(origin+'/?control='+mode);return;}
     const preserveDocument=mode.endsWith('-dom');
     mode=mode.replace(/-(network|dom)$/,'');
     if(mode==='blob'){open(URL.createObjectURL(new Blob([doc],{type:'text/html'})));return;}
     const p=open(({initial:'about:blank',fragment:'about:blank#tab',query:'about:blank?tab'})[mode]||origin+'/?ready');
     if(!p)return;
     function write(){
       if(preserveDocument){
         const parsed=new DOMParser().parseFromString(doc,'text/html');
         p.document.title=parsed.title;
         p.document.head.append(p.document.importNode(parsed.querySelector('link'),true));
       }else{p.document.open();p.document.write(doc);p.document.close();}
     }
     if(mode==='initial'){
       if(preserveDocument)setTimeout(write,100);else write();
       return;
     }
     if(mode==='committed'){
       const t=setInterval(()=>{if(p.location.search!=='?ready')return;clearInterval(t);p.location.replace('about:blank');const t2=setInterval(()=>{if(p.location.href!=='about:blank'||p.document.readyState!=='complete')return;clearInterval(t2);write();},20);},20);return;
     }
     const expected=mode==='query'?'about:blank?tab':'about:blank#tab';
     const t=setInterval(()=>{if(p.location.href!==expected||p.document.readyState!=='complete')return;clearInterval(t);write();},20);
   },{mode,doc,origin})]);
   await popup.waitForFunction(m=>document.title==='Cloak probe '+m,mode,{timeout:5000});
   const child=await context.newCDPSession(popup);
   const history=await child.send('Page.getNavigationHistory');
   const expected=mode.endsWith('-network')?origin+'/icon.png':icon;
   const native=observer?await observer(popup,expected):null;
   console.log(`::notice title=Native favicon ${mode}::`+JSON.stringify({url:popup.url().slice(0,80),committed:history.entries[history.currentIndex]?.url.slice(0,80),title:await popup.title(),native}));
   await popup.close();
   if(observer&&mode==='normal-network'&&!native?.matches)throw new Error('HTTP positive control never reported the expected Canvas favicon');
 }
}catch(error){console.error('::error title=Native favicon test::'+error.message);process.exitCode=1;}
finally{await context?.close();await new Promise(r=>server.close(r));await fs.rm(tmp,{recursive:true,force:true});}
