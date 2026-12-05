// Local-only browser test: the external proxy is mocked, so no real game,
// account credentials, or production Durable Object requests are involved.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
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
  await page.route('https://futurniture.site/**',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Mock stream</title><body tabindex="0"><output id="keys">ready</output><script>document.addEventListener("keydown",e=>{document.querySelector("#keys").textContent=e.key+":"+e.isTrusted});</script></body>'}));
  await page.goto(origin+'/apps/cosmic-cloud-gaming/index.html');
  assert.equal(await page.locator('#self-host-play').isDisabled(),true,'no self-hosted service is claimed by default');
  assert.equal(await page.locator('.game-card').count(),10);
  await page.locator('#search').fill('Minecraft');
  assert.equal(await page.locator('.game-card').count(),1);
  await page.locator('.game-card').click();
  assert.equal(await page.locator('#player-name').textContent(),'Minecraft Trial');
  await page.locator('#game-frame').waitFor({state:'visible'});
  const stream=page.frameLocator('#game-frame');
  await stream.locator('#keys').waitFor();
  await page.locator('#focus').click();
  await page.keyboard.press('w');
  assert.equal(await stream.locator('#keys').textContent(),'w:true','focused iframe receives a real keyboard event');
  await page.locator('#close').click();
  assert.equal(await page.locator('#player').isHidden(),true);
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'mobile layout must not overflow horizontally');
  // This is a mocked, explicitly configured host, not a real streaming session.
  await page.route('**/apps/cosmic-cloud-gaming/self-host.mjs',route=>route.fulfill({contentType:'text/javascript',body:`export const SELF_HOSTED_STREAM_URL='https://stream.example.test/'; export function selfHostedTarget(v){return v;}`}));
  await page.route('https://stream.example.test/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body tabindex="0"><output id="keys">ready</output><script>document.addEventListener("keydown",e=>{document.querySelector("#keys").textContent=e.key})</script></body>'}));
  await page.reload();
  assert.equal(await page.locator('#self-host-play').isEnabled(),true);
  await page.locator('#self-host-play').click();
  assert.match(await page.locator('#player-notice').textContent(),/Direct connection/);
  assert.equal(await page.locator('#game-frame').getAttribute('src'),'https://stream.example.test/');
  await page.frameLocator('#game-frame').locator('#keys').waitFor();
  await page.locator('#focus').click();await page.keyboard.press('w');
  assert.equal(await page.frameLocator('#game-frame').locator('#keys').textContent(),'w');
  await page.locator('#close').click();
  console.log('Local cloud gaming browser smoke passed with mocked proxy and self-host and real keyboard focus.');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
