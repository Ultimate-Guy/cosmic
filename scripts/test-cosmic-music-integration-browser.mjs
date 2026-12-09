// Actual browser + real relay code with synthetic provider and Entry session.
// This never contacts a third-party service and does not prove live playback.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import {Readable} from 'node:stream';
import {chromium} from 'playwright-core';
const root=process.cwd(),worker=await fs.readFile('worker.js','utf8');
const start=worker.indexOf('const COSMIC_MUSIC_INSTANCES ='),end=worker.indexOf('\nexport default {',start);
const wav=Buffer.alloc(44+44100*4);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
let upstream=0,denied=0;
const mockFetch=async(target,opts)=>{
 const url=new URL(target);
 if(url.pathname.startsWith('/search/'))return Response.json({tracks:[{trackId:'182280561442770944',title:'Test track',artistNames:['Test artist'],playable:true}]});
 if(url.pathname.endsWith('/403')){denied++;return new Response('restricted',{status:403});}
 assert.equal(url.hostname,'tracks.monochrome.st');assert.equal(opts.redirect,'manual');
 if(++upstream===1)return new Response('temporary provider error',{status:503});
 const range=opts.headers.get('Range');
 if(range){const match=/^bytes=(\d+)-(\d*)$/.exec(range);const from=Number(match[1]),to=match[2]?Math.min(Number(match[2]),wav.length-1):wav.length-1;
  if(from>=wav.length)return new Response(null,{status:416});const data=wav.subarray(from,to+1);return new Response(data,{status:206,headers:{'content-type':'audio/wav','content-length':String(data.length),'content-range':`bytes ${from}-${to}/${wav.length}`,'accept-ranges':'bytes'}});
 }
 return new Response(wav,{status:200,headers:{'content-type':'audio/wav','content-length':String(wav.length),'accept-ranges':'bytes'}});
};
const relay=vm.runInNewContext(worker.slice(start,end)+';handleCosmicMusic',{URL,URLSearchParams,Headers,Response,Request,TextDecoder,Uint8Array,TransformStream,AbortController,setTimeout,clearTimeout,atob,JSON,Object,Set,Number,String,Error,Math,fetch:mockFetch,hasValidEntrySession:async()=>true});
const env={MUSIC_RATE_LIMITER:{limit:async()=>({success:true})}};
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,`http://127.0.0.1:${server.address().port}`);
 if(url.pathname.startsWith('/api/music/')){const chunks=[];for await(const c of req)chunks.push(c);const headers=new Headers(req.headers);headers.set('CF-Connecting-IP','192.0.2.1');const body=Buffer.concat(chunks);const request=new Request(url,{method:req.method,headers,...(body.length?{body}:{})});const response=await relay(request,env,url);res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body){const stream=Readable.fromWeb(response.body);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}else res.end();return;}
 if(url.pathname.includes('cosmic-required-account.js'))return res.writeHead(200,{'content-type':'text/javascript'}).end('');
 const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript'})[path.extname(file)]||'application/octet-stream'}).end(data);
}catch(e){if(!res.headersSent)res.writeHead(500);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({serviceWorkers:'block'});await page.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await page.goto(`http://127.0.0.1:${server.address().port}/music/index.html`);await page.locator('#music-source').selectOption('legacy');await page.locator('#search').fill('test');await page.locator('#search-form button').click();
 await page.getByRole('button',{name:'Play Test track'}).click();await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,null,{timeout:8000});
 assert.ok(upstream>=2,'real relay recovers from a transient 503');
 const error=await page.evaluate(async()=>{const r=await fetch('/api/music/audio?id=403&quality=LOSSLESS',{headers:{Range:'bytes=0-4'}});return {status:r.status,body:await r.json()};});
 assert.equal(error.status,502);assert.equal(error.body.error,'music-provider-denied');assert.equal(denied,1,'provider denial is not retried by the relay');
 console.log('Browser-to-relay integration: synthetic audio playback, transient recovery and explicit provider denial passed.');
 await page.close();
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
