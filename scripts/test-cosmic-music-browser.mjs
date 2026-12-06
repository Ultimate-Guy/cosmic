import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream'}).end(data)}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});await context.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await context.route('**/scripts/cosmic-required-account.js*',route=>route.fulfill({body:'',contentType:'text/javascript'}));
 await context.route('**/api/music/search',async route=>{const body=route.request().postDataJSON();await route.fulfill({json:{[body.type]:{items:[{id:123,title:'<img src=x onerror="window.musicXss=1">',artist:{name:'Test artist'}},{id:456,title:'Second',artist:{name:'Someone'}}]}}})});
 const wav=Buffer.alloc(44+44100*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
 await context.route('**/api/music/audio*',route=>route.fulfill({status:200,body:wav,headers:{'content-type':'audio/wav','accept-ranges':'bytes'}}));
 const page=await context.newPage();await page.goto(`http://127.0.0.1:${server.address().port}/music/index.html`);
 await page.locator('#search').fill('test');await page.locator('#search-form button').click();await page.getByText('<img src=x onerror="window.musicXss=1">',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.musicXss),undefined,'metadata is rendered as text, not executed');
 await page.getByRole('button',{name:'Save or remove <img src=x onerror="window.musicXss=1">'}).click();await page.locator('[data-view="library"]').click();assert.equal(await page.locator('.row').count(),1);
 await page.getByRole('button',{name:'Play <img src=x onerror="window.musicXss=1">'}).click();assert.equal(await page.locator('#current-artist').textContent(),'Test artist');await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.05,{},{timeout:5000});await page.locator('#play').click();assert.equal(await page.evaluate(()=>document.querySelector('#audio').paused),true);
 await page.locator('[data-view="playlists"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Create playlist'}).click();await page.getByRole('button',{name:'Open My stars'}).click();
 await page.locator('[data-view="discover"]').click();page.once('dialog',dialog=>dialog.accept('My stars'));await page.getByRole('button',{name:'Add <img src=x onerror="window.musicXss=1"> to playlist'}).click();
 await page.locator('[data-view="playlists"]').click();assert.equal(await page.locator('.row').count(),1);assert.equal(await page.locator('#section-title').textContent(),'My stars');
 await page.locator('[data-view="queue"]').click();assert.equal(await page.locator('.row').count(),1);assert.equal(await page.locator('#tabs').isVisible(),false);
 await fs.mkdir('.cache',{recursive:true});await page.screenshot({path:'.cache/music-browser.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'mobile layout avoids horizontal overflow');
 await context.close();console.log('Music browser UI: search, safe metadata, library, queue, player controls and responsive layout passed with mocked provider and synthetic audio; no real provider tested.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
