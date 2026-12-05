// Temporary anonymous diagnostic of launcher capability detection; no user credentials.
import {chromium} from 'playwright-core';
const target='https://nowgg.fun/apps/a/19900/b.html',token=Buffer.from(target).toString('base64url');
const urls=[['direct',target],['proxied',`https://futurniture.site/api/notes/p/${token}/`]];
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{await Promise.all(urls.map(async ([name,url])=>{
 const context=await browser.newContext();let result={name};
 try{
  const response=await context.request.get(url,{timeout:30000,maxRedirects:0});const html=await response.text();result.http=response.status();result.staticSnippets=[];
  for(const needle of ['RTCPeerConnection','webkitRTCPeerConnection','disabled WebRTC','webrtc','WebRTC']){const i=html.toLowerCase().indexOf(needle.toLowerCase());if(i>=0)result.staticSnippets.push(html.slice(Math.max(0,i-150),Math.min(html.length,i+400)).replace(/\s+/g,' ').slice(0,550));}
  const page=await context.newPage();await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await page.waitForTimeout(8000);
  result.dom=await page.evaluate(async()=>{let offer='';try{const pc=new RTCPeerConnection({iceServers:[]});pc.createDataChannel('test');const s=await pc.createOffer();offer=s.type;pc.close();}catch(e){offer=e.name;}return {host:location.hostname,title:document.title,text:document.body?.innerText?.replace(/\s+/g,' ').slice(0,260),rtcType:typeof RTCPeerConnection,offer,inline:[...document.scripts].filter(s=>!s.src).map(s=>s.textContent).filter(s=>/webrtc|rtcpeerconnection/i.test(s)).map(s=>{let i=s.search(/webrtc|rtcpeerconnection/i);return s.slice(Math.max(0,i-150),i+400).replace(/\s+/g,' ')}).slice(0,4),scripts:[...document.scripts].filter(s=>s.src).map(s=>{try{return new URL(s.src).hostname}catch{return '?'}}).slice(0,15)}});
 }catch(e){result.error=String(e.message).split('\n')[0].slice(0,100)}
 console.log('::notice title=WebRTC diagnostic '+name+'::'+JSON.stringify(result).replace(/%/g,'%25').replace(/\n/g,'%0A').replace(/\r/g,'%0D'));await context.close();
}));}finally{await browser.close()}
