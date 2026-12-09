// Exercise the real About:Blank handoff and print guard without assuming
// navigator.webdriver; no real credentials or network services are used.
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
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.ico':'image/x-icon'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  for(const mode of ['blank','blob']){
  const context=await browser.newContext({viewport:{width:1000,height:700},serviceWorkers:'block'});
  const base=`http://127.0.0.1:${server.address().port}`;
  await context.addInitScript(mode=>{
    try{Object.defineProperty(Navigator.prototype,'webdriver',{configurable:true,get:()=>false});}catch(_){}
    // Large browser chrome/side panel gaps used to trigger the study overlay.
    try{Object.defineProperty(window,'outerWidth',{configurable:true,get:()=>window.innerWidth+500});}catch(_){}
    try{
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'SmokeTest',account_token:'mock'}));
      localStorage.setItem('cosmicAutoCloakPromptV3','true');
      const autoEntry=new URLSearchParams(location.search).get('autoEntry')===mode;
      localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:autoEntry,type:mode}));
      localStorage.setItem('savedCloak','classroom');
      sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    }catch(_){}
  },mode);
  await context.route('**/api/**',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,profile:{username:'SmokeTest'},notifications:[],global:{}})}));
  await context.route('https://**',r=>r.abort());
  const page=await context.newPage();
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#cc-'+mode).waitFor({state:'visible',timeout:15000});
  const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#cc-'+mode).click()]);
  const inner=popup.frameLocator('#cosmic-frame');
  await inner.locator('#cc-dashboard').waitFor({state:'visible',timeout:15000});
  await popup.waitForFunction(()=>document.title==='Home'&&!!document.querySelector('link[rel~="icon"]'),null,{timeout:10000});
  await popup.waitForTimeout(2200);
  assert.equal(await popup.title(),'Home','large window gap must not replace selected tab title');
  assert.equal(await popup.locator('#calculus-study-sheet').count(),0,'top-level cloak must remain visible');
  await inner.locator('#cc-dashboard').click();
  await inner.locator('#site-content').waitFor({state:'visible',timeout:15000});
  await inner.locator('.game-card').first().waitFor({state:'visible',timeout:15000});
  await popup.waitForTimeout(2500);
  assert.equal(await popup.title(),'Home','selected tab cloak survives Dashboard navigation');
  const chosenClassroom=await popup.locator('link[rel~="icon"]').getAttribute('href');
  assert.match(chosenClassroom,/^data:image\/x-icon;base64,/,'the actual outer-tab link is a self-contained ICO');
  assert.equal(await popup.locator('head link[rel="shortcut icon"]').count(),1);
  assert.equal(await popup.evaluate(async()=>{
    const probe=new Image();probe.src=document.querySelector('link[rel~="icon"]').href;await probe.decode();return probe.naturalWidth;
  }),32,'the bundled tab icon actually decodes while external images are blocked');
  assert.equal(await inner.locator('#calculus-study-sheet').count(),0,'large window gaps must not cover Dashboard');
  // Print protection remains supported on a top-level real browser session,
  // and its style observer must settle rather than starve the event loop.
  await popup.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
  await popup.locator('#calculus-study-sheet').waitFor({state:'visible',timeout:5000});
  await popup.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
  await popup.locator('#calculus-study-sheet').waitFor({state:'detached',timeout:5000});
  assert.equal(await inner.locator('#site-content').isVisible(),true,'page resumes after printing');
  assert.equal(await popup.title(),'Home','printing restores the selected tab title');
  const settings=await context.newPage();
  await settings.goto(base+'/settings/settings.html');
  await settings.locator('[data-cloak="drive"]').click();
  await popup.waitForFunction(()=>document.title==='Home- Google Drive'&&!!document.querySelector('link[rel~="icon"]'));
  assert.notEqual(await popup.locator('link[rel~="icon"]').getAttribute('href'),chosenClassroom);
  await settings.waitForFunction(()=>document.querySelector('link[rel~="icon"]')?.href.endsWith('/imgs/tab-icons/drive.png'));
  await settings.locator('[data-cloak="none"]').click();
  const defaultIcon='data:image/x-icon;base64,'+(await fs.readFile('favicon.ico')).toString('base64');
  await popup.waitForFunction(icon=>document.querySelector('link[rel~="icon"]').href===icon,defaultIcon);
  assert.equal(await settings.locator('link[rel~="icon"]').getAttribute('href'),'../favicon.ico');
  const [entryPopup]=await Promise.all([
    settings.waitForEvent('popup',{timeout:15000}),
    settings.goto(base+'/pages/lessons/lessons.html?autoEntry='+mode,{waitUntil:'commit'}).catch(error=>{
      // The initiating tab is intentionally redirected when the shell appears.
      if(!String(error).includes('ERR_ABORTED'))throw error;
    })
  ]);
  await entryPopup.locator('#cosmic-entry-frame').waitFor({timeout:15000});
  assert.equal(await entryPopup.locator('head link[rel="shortcut icon"]').getAttribute('href'),chosenClassroom,
    'the pre-Entry shell seeds the same ICO before the framed page can reply');
  await context.close();
  }
  console.log('About:Blank and Blob Entry/Dashboard shells, embedded ICO decoding, live preset switching, reset, and print recovery passed.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
