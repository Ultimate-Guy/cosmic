// Real, pinned Webport shell and binary fixtures only; no online game visit.
import assert from 'node:assert/strict';
import http from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {chromium} from 'playwright-core';
import games from '../.github/source-release/games.mjs';

const shell=process.env.GEOMETRY_SHELL_FIXTURE, payload=process.env.GEOMETRY_PAYLOAD_FIXTURE;
const live=process.env.COSMIC_GEOMETRY_OFFLINE_LIVE==='1';
assert.ok(live||(shell&&payload),'Set GEOMETRY_SHELL_FIXTURE and GEOMETRY_PAYLOAD_FIXTURE to the pinned source checkouts');
const revision=(await readFile('.github/source-release/geometry-dash-commit','utf8')).trim();
const env={SOURCE:'geometry-dash',SOURCE_COMMIT:revision,SOURCE_PATHS:'["index.html","sw.js"]'};
if(!live)globalThis.fetch=async url=>{
 const source=new URL(url);
 assert.equal(source.origin,'https://raw.githubusercontent.com');
 assert.ok(source.pathname.startsWith('/Ultimate-Guy/Geometry-Dash-Webport/'+revision+'/'));
 return new Response(await readFile(resolve(shell,source.pathname.split('/').pop())));
};
const server=live?null:http.createServer(async(req,res)=>{
 try{
  const response=await games.fetch(new Request(new URL(req.url,'http://127.0.0.1:'+server.address().port)),env);
  res.writeHead(response.status,Object.fromEntries(response.headers)).end(await response.text());
 }catch(error){res.writeHead(500).end(error.message);}
});
if(server)await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin=live?'https://cosmic-source-geometry-dash.v75ultimate.workers.dev':'http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(tmpdir()+'/cosmic-geometry-');
let context;
try{
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-gl=angle']});
 const downloads=new Set(),fallback=new Set();let online=true;
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(!online)return route.abort();
  if(url.origin===origin)return route.continue();
  const match=url.pathname.match(/\/(gd_assets\.json|payload\/(?:data|loader|wasm)-[0-9a-f]{24}\.gz)$/);
  if(!match)return route.abort();
  // Force a CDN failure to prove the pinned mirror is used instead.
  if(url.hostname==='cdn.jsdelivr.net' && (match[1]==='gd_assets.json'||match[1].includes('wasm-'))){fallback.add(match[1]);return route.fulfill({status:503,headers:{'Access-Control-Allow-Origin':'*'}});}
  assert.match(url.pathname,/4fd7c3c3176cf4063174cc467135772231c847c6/);
  downloads.add(match[1]);
  return live?route.continue():route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/octet-stream'},path:resolve(payload,match[1])});
 });
 const page=context.pages()[0];
 page.on('pageerror',error=>console.error('Installer JavaScript error:',error.message));
 await page.exposeFunction('packStatus',text=>{if(!/^Saving/.test(text)||/^Saving (?:1|20|40|60|79) of /.test(text))console.log(text);});
 const start=await page.goto(origin+'/offline-install');assert.equal(start.status(),200);
 await page.evaluate(()=>{const status=document.querySelector('#status');new MutationObserver(()=>packStatus(status.textContent)).observe(status,{childList:true});});
 await page.getByRole('button',{name:'Install offline pack'}).click();
 try{await page.waitForFunction(()=>!document.querySelector('#play').hidden||document.querySelector('#status').textContent.startsWith('Installation incomplete.'),null,{timeout:180000});await page.getByRole('link',{name:'Play offline'}).waitFor({timeout:1000});}
 catch(error){console.error(await page.locator('#status').innerText());throw error;}
 assert.equal(downloads.size,80,'manifest plus all 79 verified-size payloads');
 assert.equal(fallback.size,2);
 assert.equal(page.url(),origin+'/offline-install','installer never visited the game to seed its assets');
 const play=await page.getByRole('link',{name:'Play offline'}).getAttribute('href');
 const total=[...downloads].filter(x=>x!== 'gd_assets.json').length;
 online=false;await context.setOffline(true);
 const game=await context.newPage();
 const errors=[];game.on('pageerror',error=>errors.push(error.message));
 const response=await game.goto(origin+play,{waitUntil:'domcontentloaded'});
 assert.ok(response.fromServiceWorker(),'disconnected first navigation used the offline shell');
 await game.waitForFunction(()=>window.__gdGotFrame===true&&document.body.classList.contains('playing'),null,{timeout:125000}).catch(async error=>{
  console.error({errors,body:(await game.locator('body').innerText()).slice(0,1500)});throw error;
 });
 console.log(`Real Geometry Dash installed ${total} payloads without opening the game and rendered its first frame on a disconnected cold boot.`);
}finally{await context?.close();if(server)await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
