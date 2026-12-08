// Local, isolated browser test: no Cosmic account or real leaderboard calls.
// This verifies one game's actual save data across online and installed-pack
// launches on the same origin; it does not imply other games use this storage.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/test-host'){res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Test host</title>');return;}
  let file;
  try {file=path.resolve(root,'.'+decodeURIComponent(pathname));}catch {res.writeHead(400).end();return;}
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try {const body=await fs.readFile(file);res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'}[path.extname(file)]||'application/octet-stream')});res.end(body);} catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const game='/pages/lessons/Krillion/index.html';
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const ctx=await browser.newContext();
  // Third-party leaderboards must not receive test data.
  await ctx.route('https://**',route=>route.abort());
  const page=await ctx.newPage();
  await page.goto(origin+'/test-host');
  await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js'});
  const files=await page.evaluate(async(game)=>{
    await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const url=location.origin+game;
    const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Krillion'},{origin:location.origin,apiOrigin:location.origin,basePath:'/',cacheAssets:true});
    const cache=await caches.open('cosmic-offline-packs-v1');
    await cache.put(url,new Response(pack.blob,{headers:{'Content-Type':'text/html; charset=UTF-8','X-Cosmic-Pack-Entry':'1'}}));
    for(const item of pack.cacheEntries)await cache.put(item.url,new Response(item.blob,{headers:{'Content-Type':item.contentType||'application/octet-stream'}}));
    if(!(await pack.blob.text()).includes('cosmic-parks')) throw new Error('expanded bank missing from offline pack');
    return pack.fileCount;
  },game);
  assert.ok(files>5,'real game assets must be packed');
  const answer=async()=>{
    const value=await page.evaluate(()=>window.KApp.getRun().prompt.byTier.p[0].display);
    await page.locator('#guessInput').fill(value);
    await page.locator('#guessInput').press('Enter');
    await page.locator('#nextBtn').waitFor();
  };
  const saved=()=>page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('krillion.v1'));return Object.values(s.daily)[0].results.length;});
  await page.goto(origin+game);
  await page.locator('#modal[open]').waitFor();
  await page.locator('#modal [data-close]').first().click();
  await page.locator('#begin').click();
  await answer();
  assert.equal(await saved(),1,'online gameplay saved one result');
  await ctx.setOffline(true);
  await page.goto(origin+game+'?cosmicOfflinePack=1');
  assert.match(await page.locator('#begin').textContent(),/Resume dive, prompt 2/,'offline pack resumed online progress');
  await page.locator('#begin').click();
  await answer();
  assert.equal(await saved(),2,'offline gameplay saved another result');
  assert.ok(await page.evaluate(()=>window.KBank.byId['cosmic-parks']), 'expansion loaded in offline pack');
  await ctx.setOffline(false);
  await page.goto(origin+game);
  assert.match(await page.locator('#begin').textContent(),/Resume dive, prompt 3/,'online game resumed offline progress');
  assert.equal(await saved(),2);
  console.log('Krillion real gameplay save passed online → offline pack → online on one browser/origin.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
