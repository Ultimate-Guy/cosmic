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
  async function checkCrop(width){
    const clip=await page.locator('#crop').boundingBox(), frame=await page.locator('#frame').boundingBox();
    const scale=frame.width/1280;
    assert.ok(Math.abs(clip.width-width)<1);
    assert.ok(Math.abs(frame.x+167*scale-clip.x)<1 && Math.abs(frame.y+117*scale-clip.y)<1, 'proxy game must align to clipping viewport');
    assert.ok(Math.abs(clip.width-836*scale)<1 && Math.abs(clip.height-470*scale)<1, 'crop must hide the page outside the game');
    return clip;
  }
  const clip=await checkCrop(1280);
  await page.mouse.click(clip.x+clip.width/2,clip.y+clip.height/2);assert.equal(await game.textContent(),'clicked');
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Math.abs(document.querySelector('#crop').getBoundingClientRect().width-390)<1);await checkCrop(390);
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
