// Local browser regression for a dashboard rerender while the tour CTA is mounted.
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
  try{
    const data=await fs.readFile(file);
    const type={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json'}[path.extname(file)]||'application/octet-stream';
    res.writeHead(200,{'Content-Type':type});res.end(data);
  }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
  const origin='http://127.0.0.1:'+server.address().port;
  const page=await browser.newPage({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await page.addInitScript(()=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'local-test'}));
    sessionStorage.setItem('cosmicGamesUnlocked','1');
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
  });
  await page.route('https://**',r=>r.abort());
  await page.route('**/api/**',r=>r.fulfill({
    json:{ok:true,profile:{username:'TheDevilAngel'},notifications:[],global:{}},
    headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}
  }));
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#cosmic-weekly-tour-open').waitFor({state:'visible'});
  await page.waitForFunction(()=>!!document.querySelector('#cc-root .cc-feature'));
  await page.evaluate(()=>{window.__testPanel=document.querySelector('#cosmic-weekly-highlights');window.__testButton=document.querySelector('#cosmic-weekly-tour-open');});
  for(const event of ['cosmic-account-authenticated','cosmic-cloud-sync-complete','offline','online']){
    await page.evaluate(name=>window.dispatchEvent(new Event(name)),event);
    assert.equal(await page.evaluate(()=>document.querySelector('#cosmic-weekly-highlights')===window.__testPanel && document.querySelector('#cosmic-weekly-tour-open')===window.__testButton),true,event+' must preserve the mounted tour panel and its handler');
    assert.equal(await page.locator('#cosmic-weekly-tour-open').isVisible(),true);
  }
  await page.locator('#cosmic-weekly-tour-open').click();
  await page.waitForURL(url=>url.pathname.endsWith('/pages/lessons/lessons.html')&&url.searchParams.get('cosmicPlatformTour')==='1');
  console.log('Command Center tour CTA survives dashboard rerenders and initiates the Entry handoff.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
