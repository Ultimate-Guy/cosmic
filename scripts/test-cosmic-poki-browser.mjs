// Exercise layout and failure handling with mocked proxy responses, not live gameplay.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const base=`http://127.0.0.1:${server.address().port}`;
  await page.route('**/sjv2/browse.html?**',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><style>body{margin:0}#game{position:absolute;left:167px;top:117px;width:836px;height:470px;background:green}</style><button id="game" onclick="this.textContent='clicked'">game</button>`}));
  await page.route('https://mnm.business/**',route=>route.fulfill({status:502,headers:{'access-control-allow-origin':'*'},contentType:'text/html',body:'Bad gateway'}));
  await page.goto(base+'/pages/lessons/poki-shell.html');
  await page.evaluate(()=>{sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');localStorage.setItem('cosmicPrxyProxyOptionV3','xylora3')});
  const index=JSON.parse(await fs.readFile('pages/lessons/games-search-index.json','utf8'));
  const original=index.games.find(g=>g.name==='Drive Mad');
  await page.goto(`${base}/pages/lessons/poki-shell.html?slug=drive-mad&fallback=${original.id}`);
  const game=page.frameLocator('#frame').locator('#game');await game.waitFor();
  assert.equal(await page.locator('#fallback').isVisible(),true);
  const rect=await game.boundingBox();assert.ok(Math.abs(rect.x)<1, 'unexpected rect: '+JSON.stringify(rect));assert.ok(Math.abs(rect.width-1280)<1,'unexpected rect: '+JSON.stringify(rect));assert.ok(rect.y>=0&&rect.y<100,'unexpected rect: '+JSON.stringify(rect));
  const clip=await page.locator('#crop').boundingBox();assert.ok(Math.abs(clip.x-rect.x)<1&&Math.abs(clip.y-rect.y)<1&&Math.abs(clip.height-rect.height)<1, 'crop must hide the page outside the game');
  await game.click({position:{x:400,y:200}});assert.equal(await game.textContent(),'clicked');
  await page.setViewportSize({width:390,height:844});const mobile=await game.boundingBox();assert.ok(Math.abs(mobile.width-390)<1);
  await page.locator('#view').click();let frame=await page.locator('#frame').boundingBox();assert.equal(frame.x,0);assert.equal(frame.y,0);assert.equal(frame.width,390);assert.equal(frame.height,844);
  await page.locator('#view').click();
  await page.locator('#proxy').selectOption('mnm');await page.waitForURL('**/game-shell.html?**');
  const target=new URL(page.url());assert.match(target.searchParams.get('game'),/Drive%20Mad\/index\.html/);
  await page.goto(base+'/pages/lessons/poki-shell.html?slug=subway-surfers');
  await page.waitForSelector('#message.visible');assert.match(await page.locator('#detail').innerText(),/no matching Cosmic version/);
  await page.goto(`${base}/pages/lessons/poki-shell.html?slug=subway-surfers&fallback=${original.id}`);
  await page.waitForSelector('#message.visible');assert.equal(await page.locator('#fallback').isVisible(),false);
  await page.goto(base+'/pages/lessons/poki-shell.html?slug=not-real');await page.waitForSelector('#message.visible');
  console.log('Poki launcher crop, controls and explicit error fallback passed with mocked proxy.');
}catch(error){console.error('::error::'+String(error.stack||error).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
