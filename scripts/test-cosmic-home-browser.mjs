// Local browser regression: real Home navigation and account gate, mocked APIs.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import './cosmic-poki-catalog.js';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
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
    if(u.pathname.startsWith('/api/'))return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,profile:{username:'SmokeTest'},notifications:[],global:{}})});
    return route.abort();
  });
  await page.goto(base+'/pages/lessons/poki-shell.html');
  await page.evaluate(()=>{
    sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'SmokeTest',account_token:'mock'}));
    localStorage.setItem('cosmicAutoCloakPromptV3','true');localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
    localStorage.setItem('savedCloak','classroom');
    localStorage.setItem('cosmicProfile:SmokeTest',JSON.stringify({favorites:['game:krillion'],stats:{'game:krillion':{opens:3}},recent:['game:krillion']}));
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
  console.log('Home navigation, progressive catalog, saved cloak title and stalled session recovery passed with mocked services.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
