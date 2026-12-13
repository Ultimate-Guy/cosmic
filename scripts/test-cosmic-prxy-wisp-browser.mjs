import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:https';
import {createServer as http} from 'node:http';
import net from 'node:net';
import {chromium} from 'playwright-core';
import {WebSocketServer} from '../.github/prxy-wisp/node_modules/ws/wrapper.mjs';
import shellWorker from '../.github/prxy-wisp/worker.mjs';

const temp = await mkdtemp(join(tmpdir(),'cosmic-wisp-'));
const token = randomBytes(32).toString('base64url');
const marker = 'cosmic-wisp-' + randomUUID();
const shellDir = join(temp,'shell');
const appDir = resolve('apps/cosmic-pr-xy');
const vendorDir = join(temp,'vendor');
const mime = path => path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.wasm')?'application/wasm':'text/javascript';
execFileSync(process.execPath,['.github/prxy-wisp/build.mjs',shellDir,vendorDir]);
execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=localhost','-keyout',join(temp,'key'),'-out',join(temp,'cert'),'-days','1'],{stdio:'ignore'});
const tls = {key:await readFile(join(temp,'key')),cert:await readFile(join(temp,'cert'))};
const listen = (server, host) => new Promise(resolve=>server.listen(0,host,()=>resolve(server.address().port)));
const send = async (res,r) => {res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));};
const assets = async (root,path) => {try {return new Response(await readFile(join(root,path)),{headers:{'Content-Type':mime(path)}});} catch {return new Response('Not found',{status:404});}};
const app = createServer(tls, async (req,res) => {
  const path = new URL(req.url,'https://localhost').pathname;
  if (path.startsWith('/apps/cosmic-pr-xy/wisp-vendor/')) return send(res,await assets(vendorDir,path.slice(path.lastIndexOf('/')+1)));
  if (path.startsWith('/apps/cosmic-pr-xy/')) return send(res,await assets(appDir,path.slice('/apps/cosmic-pr-xy/'.length)));
  res.writeHead(404).end();
});
const appOrigin = `https://127.0.0.1:${await listen(app,'127.0.0.1')}`;
let failFirstRetry = true;
const shell = createServer(tls,async(req,res)=>{
  const r = await shellWorker.fetch(new Request('https://localhost'+req.url),{COSMIC_PARENT_ORIGIN:appOrigin,ASSETS:{fetch:r=>assets(shellDir,new URL(r.url).pathname)}});
  await send(res,r);
});
const shellOrigin = `https://localhost:${await listen(shell,'localhost')}`;
let hits = 0, websocketAuth = 0, rejected = 0;
const destination = http((req,res)=>{
  assert.equal(req.headers['sec-websocket-protocol'],undefined);
  assert.ok(!JSON.stringify(req.headers).includes(token));
  hits++;
  if (req.url === '/retry' && failFirstRetry) { failFirstRetry=false; res.writeHead(502,{'Content-Type':'text/html','Connection':'close'}).end('Fixture failure'); return; }
  if (req.url === '/sub.js') res.writeHead(200,{'Content-Type':'text/javascript','Connection':'close'}).end(`document.body.dataset.sub='through-wisp';`);
  else res.writeHead(200,{'Content-Type':'text/html','Connection':'close'}).end(`<body><h1>${marker}</h1><a href="/again">Open another page</a><script src="/sub.js"></script>`);
});
const targetPort = await listen(destination,'127.0.0.1');
const relay = createServer(tls,(_req,res)=>res.writeHead(404).end());
const wss = new WebSocketServer({noServer:true,handleProtocols: protocols=>protocols.has('wisp') ? 'wisp' : false});
function packet(type,id,bytes=Buffer.alloc(0)) { const data=Buffer.alloc(5); data[0]=type; data.writeUInt32LE(id,1); return Buffer.concat([data,bytes]); }
relay.on('upgrade',(req,socket,head)=>{
  if (req.url !== '/wisp/' || req.headers['sec-websocket-protocol'] !== `wisp, member.${token}`) {
    rejected++;
    socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return;
  }
  websocketAuth++;
  wss.handleUpgrade(req,socket,head,ws=>{
    const streams = new Map();
    ws.send(packet(3,0,Buffer.from([64,0,0,0])));
    ws.on('message',data=>{
      const id=data.readUInt32LE(1), type=data[0];
      if (type===1) {
        // The fixture accepts only this one destination, never arbitrary traffic.
        if (data[5]!==1 || data.readUInt16LE(6)!==80 || data.subarray(8).toString()!=='approved-page.example') {
          ws.send(packet(4,id,Buffer.from([0x41])));return;
        }
        const tcp=net.connect(targetPort,'127.0.0.1'); streams.set(id,tcp);
        tcp.on('data',b=>{if(ws.readyState===1) ws.send(packet(2,id,b));});
        tcp.on('error',()=>tcp.destroy());
        tcp.on('close',()=>{streams.delete(id);if(ws.readyState===1)ws.send(packet(4,id,Buffer.from([0x02])));});
      } else if (type===2) {
        streams.get(id)?.write(data.subarray(5));
        ws.send(packet(3,id,Buffer.from([64,0,0,0])));
      } else if (type===4) streams.get(id)?.destroy();
    });
    ws.on('close',()=>{for (const tcp of streams.values()) tcp.destroy();});
  });
});
const relayUrl = `wss://127.0.0.1:${await listen(relay,'127.0.0.1')}/wisp/`;
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH, headless:true,args:['--no-sandbox','--ignore-certificate-errors']});
  const context=await browser.newContext({ignoreHTTPSErrors:true});
  const page=await context.newPage();
  if (process.env.PRXY_TEST_DEBUG==='1') {
    page.on('pageerror',e=>console.log(e.stack?.replaceAll(token,'<redacted>')));
    page.on('console',m=>console.log(m.type(),m.text().replaceAll(token,'<redacted>')));
    page.on('response',async r=>{if (r.url().includes('/session/'))console.log(r.status(),new URL(r.url()).pathname.split('/').slice(-2, -1)[0],r.status()===502?await r.text().catch(()=>null):'');});
  }
  const dest='http://approved-page.example/marker?x=one%20two#check';
  const path=appOrigin+'/apps/cosmic-pr-xy/index.html';
  await page.addInitScript(({shellOrigin,relayUrl})=>{
    const storage=localStorage;
    if (!storage.getItem('privacy-fixture')) {
      storage.setItem('privacy-fixture','1');
      storage.setItem('cosmicPrxySessionV1',JSON.stringify({tabs:[{url:'https://old-history.example/',title:'Private past title'}]}));
      storage.setItem('cosmicPrxyBookmarksV1',JSON.stringify([{url:'https://example.org/',label:'Saved bookmark'}]));
      storage.setItem('cosmicPrxyMemberRouteV1',JSON.stringify({runtime:shellOrigin,relay:relayUrl}));
    }
  },{shellOrigin,relayUrl});
  const direct=[]; page.on('request',r=>{if(r.url().includes('://approved-page.example'))direct.push(r.url());});
  await page.goto(path+'?'+new URLSearchParams({url:dest}));
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent.includes('Configure the member'));
  assert.equal(await page.locator('#cn-address').inputValue(),dest);
  assert.equal(page.url(),path);
  assert.equal(hits,0);
  await page.locator('#cn-proxy-settings-toggle').click();
  assert.equal(await page.locator('#cn-wisp-endpoint').inputValue(),relayUrl);
  await page.locator('#cn-wisp-member').fill('member.'+token);
  await page.locator('#cn-wisp-form button').click();
  await page.locator('#cn-settings-back').click();
  await page.frameLocator('iframe[title="Cosmic Wisp runtime"]').frameLocator('iframe').getByText(marker,{exact:true}).waitFor({timeout:30000});
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent==='Viewing through scramjet',{},{timeout:15000});
  await page.frameLocator('iframe[title="Cosmic Wisp runtime"]').frameLocator('iframe').locator('body[data-sub="through-wisp"]').waitFor();
  assert.ok(hits>=2 && websocketAuth>=1);
  assert.deepEqual(direct,[]);
  assert.equal(page.url(),path);
  const stored=await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}));
  for (const value of [token,marker,'approved-page.example','old-history.example','Private past title','cosmicPrxySessionV1']) assert.ok(!stored.includes(value));
  assert.ok(stored.includes('Saved bookmark'));
  const address=page.locator('#cn-address');
  await address.fill('http://approved-page.example/retry');
  await address.press('Enter');
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent==='Viewing through ultraviolet',{},{timeout:30000});
  await page.frameLocator('iframe[title="Cosmic Wisp runtime"]').frameLocator('iframe').getByText(marker,{exact:true}).waitFor();
  assert.deepEqual(direct,[]);
  await page.frameLocator('iframe[title="Cosmic Wisp runtime"]').frameLocator('iframe').getByRole('link',{name:'Open another page'}).click();
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent==='Viewing through scramjet',{},{timeout:15000});
  assert.equal(await address.inputValue(),'http://approved-page.example/again');
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('#cn-wisp-member').fill('member.'+randomBytes(32).toString('base64url'));
  await page.locator('#cn-wisp-form button').click();
  await page.locator('#cn-settings-back').click();
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent.includes('Both proxy runtimes failed'),{},{timeout:28000});
  assert.ok(rejected>=2);
  assert.deepEqual(direct,[]);
  await page.reload();
  assert.equal(await page.locator('#cn-address').inputValue(),'');
  assert.equal(await page.locator('iframe[title="Cosmic Wisp runtime"]').count(),0);
  await page.goto(path+'?'+new URLSearchParams({url:'https://member:invalid@approved-page.example/'}));
  await page.waitForFunction(()=>document.querySelector('#cn-status')?.textContent.includes('Invalid launch URL'));
  assert.equal(await page.locator('iframe').count(),0);
  assert.deepEqual(direct,[]);
  console.log('Fresh Chromium rendered a unique page through real authenticated local Wisp TCP with Scramjet and Ultraviolet. No external direct request or persisted visit.');
} finally {
  if (process.env.PRXY_TEST_DEBUG==='1') console.log({websocketAuth,rejected,hits});
  await browser?.close();
  for (const ws of wss.clients) ws.terminate();
  for (const server of [app,shell,relay,destination]) {server.closeAllConnections();server.close();}
  await rm(temp,{recursive:true,force:true});
}
