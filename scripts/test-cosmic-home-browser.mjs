// Local browser regression: real Home navigation and account gate, mocked APIs.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import './cosmic-poki-catalog.js';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const requestUrl=new URL(req.url,'http://localhost');
  if(requestUrl.pathname.endsWith('/games-search-index.json')&&requestUrl.searchParams.get('build')==='badbadbadbad'){
    return res.writeHead(200,{'Content-Type':'application/json'}).end('{"course":"Calculus"}');
  }
  const file=path.resolve(root,'.'+decodeURIComponent(requestUrl.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
  const base=`http://127.0.0.1:${server.address().port}`;
  let releasePoki;let profileRequests=0;
  await page.route('**/poki-games.json**',async route=>{await new Promise(resolve=>{releasePoki=resolve;});await route.continue();});
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===base)return route.fallback();
    if(u.pathname==='/api/cosmic-profile')profileRequests++;
    if(u.pathname.startsWith('/api/'))return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,profile:{username:'TheDevilAngel'},notifications:[],global:{}})});
    return route.abort();
  });
  await page.goto(base+'/pages/lessons/poki-shell.html');
  await page.evaluate(()=>{
    sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
    localStorage.setItem('cosmicAutoCloakPromptV3','true');localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
    localStorage.setItem('savedCloak','classroom');
    localStorage.setItem('cosmicProfile:TheDevilAngel',JSON.stringify({favorites:['game:krillion'],stats:{'game:krillion':{opens:3}},recent:['game:krillion']}));
  });
  await page.goto(base+'/pages/lessons/poki-shell.html?slug=drive-mad',{waitUntil:'domcontentloaded'});
  assert.equal(await page.title(),'Home');
  await page.locator('#home').click();
  await page.waitForURL('**/pages/lessons/lessons.html');
  await page.locator('#site-content').waitFor({state:'visible',timeout:12000});
  await page.locator('.game-card').first().waitFor({state:'visible',timeout:12000});
  assert.ok(profileRequests>0,'returning Home still verifies the saved account');
  assert.ok(releasePoki,'Poki list request is intentionally held');
  assert.equal(await page.title(),'Home','selected title stays consistent after Home');
  const index=JSON.parse(await fs.readFile(path.join(root,'pages/lessons/games-search-index.json'),'utf8'));
  assert.equal(await page.evaluate(()=>window.__COSMIC_GAME_CATALOG__.length),index.games.length,'original catalog appears before the delayed Poki response');
  await page.locator('#gamesearchinput').fill('cosmic krillion');
  const krillion=page.locator('.game-card').filter({has:page.locator('.game-title',{hasText:/^Cosmic Krillion$/i})});
  await krillion.waitFor();
  assert.equal(await krillion.locator('.cosmic-star').getAttribute('aria-pressed'),'true','renamed game retains old favorite identity');
  await page.locator('#gamesearchinput').fill('drive mad');
  await page.waitForTimeout(180);
  releasePoki();
  const poki=JSON.parse(await fs.readFile(path.join(root,'pages/lessons/poki-games.json'),'utf8'));
  const expected=globalThis.CosmicPokiCatalog.merge(index.games,poki).length;
  await page.waitForFunction(count=>window.__COSMIC_GAME_CATALOG__?.length===count,expected);
  assert.equal(await page.locator('#gamesearchinput').inputValue(),'drive mad');
  assert.match(await page.locator('#game-count').textContent(),/results/,'current search survives the catalog update');
  const drive=page.locator('.game-card').filter({has:page.locator('.game-title', {hasText:/^Drive Mad$/i})}).first();
  await drive.locator('.play-btn').evaluate(button=>button.click()); // Isolate launcher routing from the unrelated private-identity prompt.
  await page.waitForURL('**/game-shell.html?**');
  const target=new URL(page.url());
  assert.match(target.searchParams.get('game'),/drive(?:%20|\s|-)?mad/i,'matching Drive Mad still opens its original game');
  assert.doesNotMatch(target.searchParams.get('game'),/poki\.com/i);
  // Search and launch an online-only Appel entry through the real Games UI.
  await page.goto(base+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
  await page.locator('#site-content').waitFor({state:'visible',timeout:12000});
  await page.locator('#gamesearchinput').fill('Appel Original');
  const appel=page.locator('.game-card').filter({has:page.locator('.game-title',{hasText:/^Appel Original$/i})});
  await appel.locator('.play-btn').evaluate(button=>button.click());
  await page.waitForURL('**/game-shell.html?**');
  assert.match(new URL(page.url()).searchParams.get('game'),/Appel(?:%20|\s)Original\/index\.html/i);
  const scratch=page.frameLocator('#game').locator('iframe');
  await scratch.waitFor();
  assert.equal(await scratch.getAttribute('src'),'https://scratch.mit.edu/projects/60917032/embed');
  await page.unroute('**/poki-games.json**');
  // A stale 200 with course data, then a malformed response on retry, must
  // still leave a signed-in user able to search the original registries.
  let indexRequests=0;
  let catalogMode='bad';
  let rawRequests=0;
  await page.route('**/games-search-index.json**',route=>{
    indexRequests++;
    if(catalogMode==='good')return route.continue();
    if(catalogMode==='denied')return route.fulfill({status:403,body:'Forbidden'});
    return route.fulfill({contentType:'application/json',body:JSON.stringify({schemaVersion:1,course:'Calculus'})});
  });
  await page.route(/\/ugs-games\.json(?:\?|$)/,route=>{rawRequests++;return route.continue();});
  await page.goto(base+'/pages/lessons/lessons.html');
  await page.locator('#gamesearchinput').fill('cosmic krillion');
  await krillion.waitFor();
  assert.equal(indexRequests,2);
  assert.ok(rawRequests>=1);
  assert.match(await page.locator('#game-count').textContent(),/results/);
  catalogMode='denied';
  const beforeDenial=rawRequests;
  await page.reload();
  const retry=page.getByRole('button',{name:'Retry catalog'});
  await retry.waitFor();
  assert.equal(await page.locator('#game-count').textContent(),'Catalog unavailable');
  assert.equal(rawRequests,beforeDenial,'an explicit denial must not fall back to the registries');
  catalogMode='good';
  await retry.evaluate(button=>button.click());
  await page.locator('#gamesearchinput').fill('cosmic krillion');
  await krillion.waitFor();

  // Reproduce the upgrade on an existing browser with a stale service-worker
  // catalog entry. Neither the old decoy nor a new malformed 200 may stick.
  const cachedPage=await browser.newPage();
  await cachedPage.goto(base+'/offline.html');
  const swCatalog=await cachedPage.evaluate(async()=>{
    const url=location.origin+'/pages/lessons/games-search-index.json?build=abcdef123456';
    const cache=await caches.open('cosmic-game-catalog-v1');
    await cache.put(url,new Response('{"course":"Calculus"}',{headers:{'Content-Type':'application/json'}}));
    await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    const live=await fetch(url);
    const index=await live.json();
    const cached=await cache.match(url);
    const broken=url.replace('abcdef123456','badbadbadbad');
    const bad=await fetch(broken);
    await bad.json();
    return {count:index.games.length,marker:cached?.headers.get('X-Cosmic-Verified-Catalog'),storedBad:!!(await cache.match(broken))};
  });
  assert.deepEqual(swCatalog,{count:index.games.length,marker:'1',storedBad:false});
  await cachedPage.close();
  await page.close();

  const failed=await browser.newPage({serviceWorkers:'block'});
  await failed.addInitScript(()=>{sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');localStorage.setItem('cosmicAutoCloakPromptV3','true');});
  // Simulate a broken account script that hid the session status without mounting a form.
  await failed.route('**/scripts/cosmic-required-account.js**',r=>r.fulfill({contentType:'text/javascript',body:"document.getElementById('cosmic-gate-status').style.display='none';"}));
  await failed.route('https://**',r=>r.abort());
  await failed.goto(base+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
  await failed.locator('#cosmic-gate-retry').waitFor({state:'visible',timeout:14000});
  assert.equal(await failed.locator('#site-content').isVisible(),false,'recovery must not bypass account verification');
  assert.match(await failed.locator('#cosmic-gate-status-text').textContent(),/checking your session/i);
  console.log('Home navigation, progressive and recovered catalog, saved cloak title and stalled session recovery passed with mocked services.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
