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
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  let allowed=false;
  const handoffs=[];
  await context.route('https://pepefelipe.org/**',route=>{
    handoffs.push(route.request());
    return route.fulfill({contentType:'text/html',body:'<h1>Mock Futurniture</h1>'});
  });
  await context.addInitScript(()=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock-owner'}));
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
  });
  await context.route('**/api/cosmic-features',route=>route.fulfill({json:{ok:true,app:allowed?{name:'Cosmic Cloud Gaming',path:'cosmic-cloud-gaming/index.html'}:null}}));
  const path='/apps/cosmic-cloud-gaming/index.html';
  let verified=page.waitForResponse('**/api/cosmic-features');
  await page.goto(origin+path);
  await verified;
  assert.equal(await page.locator('#player').isVisible(),false);
  allowed=true;
  await context.route('**/scripts/cosmic-required-account.js**',r=>r.fulfill({contentType:'text/javascript',body:''}));
  await page.goto(origin+'/apps/app.html?url=cosmic-cloud-gaming%2Findex.html&name=Cloud');
  const app=page.frameLocator('#appframe');
  await app.locator('#player').waitFor();
  assert.equal(await app.locator('select, iframe').count(),0);
  assert.equal(handoffs.length,0,'provider does not load before the click');
  const popupPromise=context.waitForEvent('page');
  await app.getByRole('link',{name:/Open Futurniture/}).click();
  const popup=await popupPromise;
  await popup.getByRole('heading',{name:'Mock Futurniture'}).waitFor();
  assert.equal(popup.url(),'https://pepefelipe.org/');
  assert.equal(await popup.evaluate(()=>window.opener===null),true);
  assert.equal(handoffs.length,1);
  const headers=await handoffs[0].allHeaders();
  assert.equal(headers.referer,undefined);
  assert.equal(headers.authorization,undefined);
  assert.doesNotMatch(JSON.stringify(headers),/mock-owner/);
  await page.frames().find(frame=>frame.url().includes('/cosmic-cloud-gaming/index')).evaluate(()=>window.dispatchEvent(new Event('cosmic-account-logged-out')));
  await app.locator('#player').waitFor({state:'hidden'});
  console.log('Cloud Gaming browser passed: owner gating, nested handoff, no account or referrer, and logout.');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
