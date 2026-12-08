// Isolated shell/iframe routing test: Scratch responses are mocked, not gameplay.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {projects} from './test-cosmic-scratch-appel.mjs';

const root=process.cwd();
const local=JSON.parse(await fs.readFile('pages/lessons/games.json','utf8'));
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{
    const data=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'})[path.extname(file)]||'application/octet-stream'}).end(data);
  }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1000,height:700},serviceWorkers:'block'});
  const page=await context.newPage();
  const scratchRequests=[];
  const proxyRequests=[];
  await page.addInitScript(origin=>{
    if(location.origin===origin){sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');}
  },origin);
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(/cosmic-pr-xy|\/service\/|\/proxy\//i.test(url.pathname)) proxyRequests.push(url.href);
    if(url.hostname==='scratch.mit.edu' && /^\/projects\/\d+\/embed\/?$/.test(url.pathname)){
      scratchRequests.push(url.href);
      return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Mock Scratch</title><div id="scratch-test">Mock Scratch embed</div>'});
    }
    if(url.origin===origin)return route.continue();
    return route.abort();
  });
  for(const [name,id] of projects){
    const entry=local.find(game=>game.name===name);
    const target=new URL(entry.path,origin+'/');
    const shell=new URL('/pages/lessons/game-shell.html',origin);
    shell.searchParams.set('game',target.href);shell.searchParams.set('name',name);
    await page.goto(shell.href,{waitUntil:'domcontentloaded'});
    const game=page.frameLocator('#game');
    const frame=game.locator('iframe');
    await frame.waitFor({state:'visible'});
    assert.equal(await frame.getAttribute('src'),`https://scratch.mit.edu/projects/${id}/embed`);
    assert.equal(await game.frameLocator('iframe').locator('#scratch-test').textContent(),'Mock Scratch embed');
    assert.equal(scratchRequests.at(-1),`https://scratch.mit.edu/projects/${id}/embed`);
    assert.ok(!page.url().includes('cosmic-pr-xy'));
  }
  assert.equal(scratchRequests.length,projects.length,'each game should make exactly one direct Scratch request');
  assert.deepEqual(proxyRequests,[],'Scratch launches must not request a proxy route');
  await context.close();
  console.log('Nine Game Shell launches reached direct mocked Scratch embeds; real Scratch availability not tested.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
