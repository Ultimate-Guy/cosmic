// Local-only browser test: the proxy and provider are mocked. This verifies the
// Cosmic shell, not a real stream, provider branding, or connection lifetime.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {toProxyOptionUrl} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
import {CLOUD_GAMES, ROBLOX_URL} from '../apps/cosmic-cloud-gaming/catalog.mjs';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+decodeURIComponent(pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try {
    const body=await fs.readFile(file);
    const type={'.html':'text/html','.css':'text/css','.mjs':'text/javascript','.js':'text/javascript','.json':'application/json'}[path.extname(file)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(body);
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  await page.addInitScript(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock-owner'})));
  await page.route('**/api/cosmic-features',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,app:{name:'Cosmic Cloud Gaming',path:'cosmic-cloud-gaming/index.html'}})}));
  let proxyRequests=0;
  await page.route('https://cosmicpr0xy.v75ultimate.workers.dev/**',r=>{proxyRequests++;return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Mock provider</title><body tabindex="0"><output id="keys">ready</output><script>document.addEventListener("keydown",e=>{document.querySelector("#keys").textContent=e.key+":"+e.isTrusted});</script></body>'});});
  await page.goto(origin+'/apps/cosmic-cloud-gaming/index.html');
  await page.locator('#player').waitFor({state:'visible'});
  assert.equal(await page.locator('#game-frame').getAttribute('src'),null);
  assert.equal(proxyRequests,0,'launcher must not make a proxy request until the user starts a session');
  assert.equal(await page.locator('[data-cloud-game]').count(),CLOUD_GAMES.length);
  await page.locator('#home').click();
  assert.equal(proxyRequests,0,'the Cosmic library must not open the provider homepage');
  await page.locator('[data-cloud-game="stumble"]').click();
  assert.equal(await page.locator('#game-frame').getAttribute('src'),toProxyOptionUrl('cosmic',CLOUD_GAMES[1].url));
  assert.equal(await page.locator('#cover').isVisible(),true);
  await page.locator('#show-game').click();
  await page.frameLocator('#game-frame').locator('#keys').waitFor();
  await page.locator('#roblox').click();
  assert.equal(await page.locator('#game-frame').getAttribute('src'),toProxyOptionUrl('cosmic',ROBLOX_URL));
  assert.equal(await page.locator('#cover').isVisible(),true);
  await page.locator('#show-game').click();
  const stream=page.frameLocator('#game-frame');
  await stream.locator('#keys').waitFor();
  await page.locator('#focus').click();
  await page.keyboard.press('w');
  assert.equal(await stream.locator('#keys').textContent(),'w:true');
  const count=proxyRequests;
  await page.locator('#route').selectOption('query');
  assert.equal(proxyRequests,count,'changing a route must not reload the current session');
  assert.match(await page.locator('#status').textContent(),/Choose a game or restart/);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile layout must not overflow horizontally');
  // Exercise the same nested app wrapper used by the Cosmic app list.
  await page.setViewportSize({width:1280,height:900});
  // Account UI is independently covered; isolate the nested iframe behavior.
  await page.route('**/scripts/cosmic-required-account.js**', r => r.fulfill({status:200,contentType:'text/javascript',body:''}));
  await page.addInitScript(() => sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await page.goto(origin+'/apps/app.html?url=cosmic-cloud-gaming%2Findex.html&name=Cloud');
  assert.equal(await page.locator('#cosmic-wrapper-controls').count(),0,'app uses its own controls without an overlapping wrapper toolbar');
  const app=page.frameLocator('#appframe');
  await app.locator('#game-frame').waitFor();
  // Use the previously selected option only after a new navigation; switch back
  // and explicitly open the site to avoid interrupting an existing session.
  await app.locator('#route').selectOption('cosmic');
  await app.locator('[data-cloud-game="roblox"]').click();
  await app.locator('#show-game').click();
  const nested=app.frameLocator('#game-frame');
  await nested.locator('#keys').waitFor();
  await app.locator('#focus').click();
  await page.keyboard.press('w');
  assert.equal(await nested.locator('#keys').textContent(),'w:true','focus reaches the nested provider frame');
  console.log('Cloud Gaming browser smoke passed with mock proxy and nested keyboard focus.');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
