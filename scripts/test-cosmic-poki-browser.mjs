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
  let allFail=false, failFirst=false, holdProbes=false, releaseProbes, attempted=[], warnings=[];
  page.on('dialog',async dialog=>{warnings.push(dialog.message());await dialog.accept();});
  await page.route(/^https:\/\//,async route=>{
    const url=route.request().url(), type=route.request().resourceType();
    if(holdProbes && type!=='document')await new Promise(resolve=>{releaseProbes=resolve;});
    attempted.push(new URL(url).hostname);
    if(allFail || url.includes('cosmicpr0xy.v75ultimate.workers.dev') && failFirst)return route.fulfill({status:502,headers:{'access-control-allow-origin':'*'},body:'Bad gateway'});
    if(type==='document')return route.fulfill({contentType:'text/html',body:`<!doctype html><style>body{margin:0}#game{position:absolute;left:174.5px;top:${url.includes('cosmicpr0xy.v75ultimate.workers.dev')?16:117}px;width:1031px;height:580px;background:green}</style><button id="game" onclick="this.textContent='clicked'">game</button>`});
    return route.fulfill({headers:{'access-control-allow-origin':'*'},contentType:'text/html',body:'proxy shell'});
  });
  await page.goto(base+'/pages/lessons/poki-shell.html');
  await page.evaluate(()=>{sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');localStorage.setItem('cosmicPrxyProxyOptionV3','xylora3')});
  // Legacy game-shell links must never iframe poki.com directly.
  attempted=[];
  await page.goto(base+'/pages/lessons/game-shell.html?game='+encodeURIComponent('https://poki.com/en/g/subway-surfers')+'&name=Subway').catch(()=>{});
  await page.waitForURL('**/poki-shell.html?slug=subway-surfers');
  await page.frameLocator('#frame').locator('#game').waitFor();
  assert.equal(warnings[0],"Wondering what an unreliable game is? It means you might lose your progress anytime if it gets blocked. So don't come crying to me if you lose your progress. I'll say I warned you.");
  assert.ok(!attempted.includes('poki.com'),'Poki should only be reached via a proxy');
  const index=JSON.parse(await fs.readFile('pages/lessons/games-search-index.json','utf8'));
  const original=index.games.find(g=>g.name==='Drive Mad');
  await page.goto(`${base}/pages/lessons/poki-shell.html?slug=drive-mad&fallback=${original.id}`);
  const game=page.frameLocator('#frame').locator('#game');await game.waitFor();
  assert.equal(await page.locator('#fallback').isVisible(),true);
  async function checkCrop(width,offsetY=16){
    const clip=await page.locator('#crop').boundingBox(), frame=await page.locator('#frame').boundingBox();
    const scale=frame.width/1600;
    assert.ok(Math.abs(clip.width-width)<1);
    assert.ok(Math.abs(frame.x+174.5*scale-clip.x)<1 && Math.abs(frame.y+offsetY*scale-clip.y)<1, 'proxy game must align to clipping viewport');
    assert.ok(Math.abs(clip.width-1031*scale)<1 && Math.abs(clip.height-580*scale)<1, 'crop must hide the page outside the game');
    return clip;
  }
  const clip=await checkCrop(1280);
  await page.mouse.click(clip.x+clip.width/2,clip.y+clip.height/2);assert.equal(await game.textContent(),'clicked');
  await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>Math.abs(document.querySelector('#crop').getBoundingClientRect().width-390)<1);await checkCrop(390);
  assert.equal(await page.locator('#view').count(),0,'there is no uncropped proxy page button');
  assert.equal(await page.locator('#proxy').count(),0);
  assert.equal(await page.locator('#home').innerText(),'← Home');
  assert.equal(await page.locator('#cosmic-wrapper-controls').count(),1,'reuse the normal game toolbar');
  assert.ok(attempted.includes('cosmicpr0xy.v75ultimate.workers.dev'),'Cosmic is always attempted first');
  await page.evaluate(()=>{document.querySelector('#stage').requestFullscreen=async()=>{window.__fullscreenTarget='stage';};document.querySelector('#frame').requestFullscreen=async()=>{window.__fullscreenTarget='proxy-page';};});
  await page.getByRole('button',{name:'Fullscreen',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.__fullscreenTarget),'stage','fullscreen targets the cropped surface, not the raw proxy page');
  // The first explicit error is skipped automatically; the next route opens.
  await page.evaluate(()=>localStorage.setItem('cosmicPrxyProxyOptionV3','mnm'));
  failFirst=true;attempted=[];await page.goto(`${base}/pages/lessons/poki-shell.html?slug=drive-mad&fallback=${original.id}`);
  await page.frameLocator('#frame').locator('#game').waitFor();
  assert.ok(!attempted.some(host=>host==='mnm.business'),'removed option must never be contacted');
  assert.equal(attempted[0],'cosmicpr0xy.v75ultimate.workers.dev');
  assert.ok(attempted.some(host=>host==='wusntjnkmd.customiseta.com.br'));
  await checkCrop(390,117);
  // A blocked/blank frame should not remain visible while the next route is checked.
  holdProbes=true;await page.locator('#retry').click();
  await page.waitForFunction(()=>document.querySelector('#frame').style.visibility==='hidden');
  await page.waitForTimeout(100);assert.ok(releaseProbes);holdProbes=false;releaseProbes();
  // Manual recovery advances when a loaded shell cannot expose its inner failure.
  await page.waitForFunction(()=>document.querySelector('#frame').src.includes('gxpsmhd9ff.nutra-it.co.kr'));
  await page.locator('#fallback').click();
  await page.waitForURL('**/game-shell.html?**');
  assert.match(new URL(page.url()).searchParams.get('game'),/Drive%20Mad\/index\.html/,'Original game opens the matched Cosmic version');
  allFail=true;attempted=[];
  await page.goto(`${base}/pages/lessons/poki-shell.html?slug=drive-mad&fallback=${original.id}`);
  await page.waitForSelector('#message.visible');
  assert.match(await page.locator('#detail').innerText(),/choose Original game/);
  assert.match(page.url(),/poki-shell\.html/,'connection exhaustion must not automatically switch versions');
  assert.equal(await page.locator('#fallback').isVisible(),true);
  assert.ok(new Set(attempted).size>2,'try compatible routes before showing an error');
  await page.goto(base+'/pages/lessons/poki-shell.html?slug=subway-surfers');
  await page.waitForSelector('#message.visible');assert.match(await page.locator('#detail').innerText(),/no matching Cosmic version/);
  await page.goto(`${base}/pages/lessons/poki-shell.html?slug=subway-surfers&fallback=${original.id}`);
  await page.waitForSelector('#message.visible');assert.equal(await page.locator('#fallback').isVisible(),false);
  allFail=false;failFirst=false;await page.locator('#retry').click();
  await page.frameLocator('#frame').locator('#game').waitFor();
  assert.equal(await page.locator('#message').isVisible(),false,'exhausted attempts can be restarted');
  await page.goto(base+'/pages/lessons/poki-shell.html?slug=not-real');await page.waitForSelector('#message.visible');
  console.log('Poki launcher crop, controls and explicit error fallback passed with mocked proxy.');
}catch(error){console.error('::error::'+String(error.stack||error).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
