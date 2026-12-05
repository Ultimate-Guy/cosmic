import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':{'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'}[path.extname(file)]||'application/octet-stream'});res.end(data)}catch{res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  for(const [label,account,authorized] of [['owner',{username:'TheDevilAngel',account_token:'valid'},true],['other',{username:'AnotherUser',account_token:'valid'},false],['spoof',{username:'TheDevilAngel',account_token:'wrong'},false],['signed-out',null,false]]){
    const page=await browser.newPage();
    await page.addInitScript(account=>{
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');sessionStorage.setItem('cosmicGamesUnlocked','1');
      if(account)localStorage.setItem('cosmicCloudAccountV1',JSON.stringify(account));
    },account);
    await page.route('**/scripts/cosmic-required-account.js**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
    await page.route('**/api/cosmic-features',r=>{
      const body=r.request().postDataJSON();
      const ok=body.username?.toLowerCase()==='thedevilangel'&&body.account_token==='valid';
      return r.fulfill({status:ok?200:401,contentType:'application/json',body:JSON.stringify(ok?{ok:true,app:{name:'Cosmic Cloud Gaming',path:'cosmic-cloud-gaming/index.html',category:'Games',featured:true}}:{ok:false})});
    });
    await page.goto(origin+'/apps/apps.html');
    await page.locator('.app-card').first().waitFor();
    if(authorized)await page.getByText('Cosmic Cloud Gaming',{exact:true}).waitFor();
    assert.equal(await page.getByText('Cosmic Cloud Gaming',{exact:true}).count(),authorized?1:0,label+' app list');
    await page.goto(origin+'/apps/cosmic-cloud-gaming/index.html');
    if(authorized)await page.locator('#player').waitFor({state:'visible'});
    else await page.waitForTimeout(300);
    assert.equal(await page.locator('#player').isVisible(),authorized,label+' direct app');
    assert.equal(await page.title(),authorized?'Cosmic Cloud Gaming':'Cosmic App',label+' direct app title');
    if(authorized){
      await page.evaluate(()=>{localStorage.removeItem('cosmicCloudAccountV1');window.dispatchEvent(new Event('cosmic-account-logged-out'))});
      assert.equal(await page.locator('#player').isVisible(),false,'logout immediately hides the app');
    }
    await page.close();
  }
  // Reproduce overlapping account refreshes: all responses may complete in any order.
  const race=await browser.newPage();
  await race.addInitScript(()=>{sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'valid'}));});
  await race.route('**/scripts/cosmic-required-account.js**',r=>r.fulfill({status:200,contentType:'text/javascript',body:''}));
  await race.route('**/apps/apps.json',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify([{name:'Cached old cloud entry',path:'cosmic-cloud-gaming/index.html'},{name:'Other app',path:'other/index.html'}])}));
  let calls=0;
  await race.route('**/api/cosmic-features',async r=>{calls++;await new Promise(resolve=>setTimeout(resolve,500));await r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,app:{name:'Cosmic Cloud Gaming',path:'cosmic-cloud-gaming/index.html'}})}).catch(()=>{});});
  await race.goto(origin+'/apps/apps.html',{waitUntil:'domcontentloaded'});
  await race.waitForFunction(()=>typeof loadApps==='function');
  await race.evaluate(()=>{window.dispatchEvent(new Event('cosmic-account-authenticated'));window.dispatchEvent(new Event('cosmic-account-changed'));});
  await race.getByText('Cosmic Cloud Gaming',{exact:true}).waitFor();
  await race.waitForTimeout(700);
  assert.ok(calls>=2,'overlapping owner verification requests were issued');
  assert.equal(await race.getByText('Cosmic Cloud Gaming',{exact:true}).count(),1,'overlapping refreshes produce one card');
  assert.equal(await race.getByText('Cached old cloud entry',{exact:true}).count(),0,'stale public registry cannot expose a private app');
  await race.evaluate(()=>{window.dispatchEvent(new Event('cosmic-account-changed'));localStorage.removeItem('cosmicCloudAccountV1');window.dispatchEvent(new Event('cosmic-account-logged-out'));});
  await race.waitForTimeout(700);
  assert.equal(await race.getByText('Cosmic Cloud Gaming',{exact:true}).count(),0,'logout invalidates in-flight refresh');
  await race.close();
  console.log('Owner-only Apps and direct launcher visibility browser checks passed with mocked verification.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
