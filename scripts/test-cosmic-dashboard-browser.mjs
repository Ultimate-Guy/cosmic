// Exercise the real About:Blank handoff and print guard without assuming
// navigator.webdriver; no real credentials or network services are used.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {chromium} from 'playwright-core';
import {openNativeFaviconObserver} from './cosmic-native-favicon-observer.mjs';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/fixture')return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Fixture</title>');
  const file=path.resolve(root,'.'+decodeURIComponent(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.ico':'image/x-icon'})[path.extname(file)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const useNative=process.env.COSMIC_NATIVE_FAVICON==='1';
const tmp=useNative?await fs.mkdtemp(path.join(os.tmpdir(),'cosmic-dashboard-favicon-')):null;
let browser,context;
try{
  const launch={executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']};
  if(!useNative)browser=await chromium.launch(launch);
  for(const mode of ['blank','blob']){
  const options={viewport:{width:1000,height:700},serviceWorkers:'block'};
  const profile=useNative?path.join(tmp,mode):null;
  context=useNative?await chromium.launchPersistentContext(profile,{...launch,...options,ignoreDefaultArgs:['--disable-extensions'],args:[...launch.args,'--enable-unsafe-extension-debugging']}):await browser.newContext(options);
  const observe=useNative?await openNativeFaviconObserver(context,profile):null;
  async function checkNative(stage,popup,expected){
    if(!observe)return;
    const result=await observe(popup,expected);
    console.log(`::notice title=Canvas ${mode} ${stage}::${JSON.stringify(result)}`);
    assert.ok(result.tabFound,'observer found the Canvas tab in Chrome');
    assert.ok(result.matches,`Chrome should show Canvas in the ${stage} ${mode} tab`);
  }
  const base=`http://127.0.0.1:${server.address().port}`;
  await context.addInitScript(()=>{
    try{Object.defineProperty(Navigator.prototype,'webdriver',{configurable:true,get:()=>false});}catch(_){}
    // Large browser chrome/side panel gaps used to trigger the study overlay.
    try{Object.defineProperty(window,'outerWidth',{configurable:true,get:()=>window.innerWidth+500});}catch(_){}
    try{
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
      if(!localStorage.getItem('cosmicOwnerAutoCloakV1'))localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
      sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    }catch(_){}
  });
  await context.route('https://**',r=>r.abort());
  await context.route('**/api/**',r=>r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,profile:{username:'TheDevilAngel'},preferred_name:'Smoke Test',notifications:[],global:{}})}));
  const page=await context.newPage();
  await page.goto(base+'/fixture');
  await page.evaluate(()=>localStorage.setItem('savedCloak','classroom'));
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#cc-'+mode).waitFor({state:'visible',timeout:15000});
  const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('#cc-'+mode).click()]);
  await popup.waitForURL(mode==='blank'?/^about:blank$/:/^blob:/,{timeout:10000});
  const inner=popup.frameLocator('#cosmic-frame');
  await inner.locator('#cc-dashboard').waitFor({state:'visible',timeout:15000});
  await popup.waitForFunction(()=>document.title==='Home'&&!!document.querySelector('link[rel~="icon"]'),null,{timeout:10000});
  await popup.waitForTimeout(2200);
  assert.equal(await popup.title(),'Home','large window gap must not replace selected tab title');
  assert.equal(await popup.locator('#calculus-study-sheet').count(),0,'top-level cloak must remain visible');
  const dashboard=base+'/pages/lessons/lessons.html';
  await inner.getByRole('link',{name:'Cosmic Dashboard',exact:true}).click();
  const dashboardFrame=await (await popup.locator('#cosmic-frame').elementHandle()).contentFrame();
  await dashboardFrame.waitForURL(dashboard,{timeout:15000});
  await inner.locator('#site-content').waitFor({state:'visible',timeout:15000});
  assert.equal(await inner.locator('#cc-root').count(),0,'Dashboard must not reload Command Center');
  assert.equal(await popup.locator('#cosmic-frame').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(2, 7, 11)',
    'the iframe has a dark fallback while the Games dashboard loads');
  await popup.waitForTimeout(2500);
  assert.equal(await popup.title(),'Home','selected tab cloak survives Dashboard navigation');
  const chosenClassroom=await popup.locator('link[rel~="icon"]').getAttribute('href');
  const expectedPng=async id=>'data:image/png;base64,'+(await fs.readFile('imgs/tab-icons/'+id+'.png')).toString('base64');
  assert.equal(chosenClassroom,await expectedPng('classroom'),'the trusted child publishes a distinct self-contained PNG candidate');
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
  assert.equal(await inner.locator('#site-content').isVisible(),true,'Games dashboard resumes after printing');
  const cloakUrl=popup.url();
  await inner.getByRole('link',{name:'Updates',exact:true}).click();
  await inner.getByRole('heading',{name:'Auto Save Cloud Storage'}).waitFor({state:'visible'});
  assert.equal(await inner.locator('.update#limit-lab').count(),0);
  assert.equal(popup.url(),cloakUrl,'Updates open inside the existing cloak');
  await inner.getByRole('link',{name:'Back to Games',exact:true}).click();
  await inner.locator('#site-content').waitFor({state:'visible'});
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
  // Reproduce the reported sequence using the real Settings UI. The next
  // page gets fresh session storage; only saved browser preferences carry over.
  await settings.locator('[data-cloak="canvas"]').click();
  await popup.waitForFunction(()=>document.title==='Canvas LMS');
  const canvas=await popup.locator('head link[rel="shortcut icon"]').getAttribute('href');
  assert.equal(canvas,await expectedPng('canvas'));
  await checkNative('first selection',popup,canvas);
  await settings.locator(`[data-auto-cloak="${mode}"]`).click();
  await popup.close();await settings.close();await page.close();
  const fresh=await context.newPage();
  const [entryPopup]=await Promise.all([
    fresh.waitForEvent('popup',{timeout:15000}),
    fresh.goto(base+'/pages/lessons/lessons.html',{waitUntil:'commit'}).catch(error=>{
      if(!String(error).includes('ERR_ABORTED'))throw error;
    })
  ]);
  await entryPopup.locator('#cosmic-entry-frame').waitFor({timeout:15000});
  assert.match(entryPopup.url(),mode==='blank'?/^about:blank$/:/^blob:/);
  await entryPopup.waitForFunction(icon=>document.title==='Canvas LMS'&&
    document.querySelector('head link[rel="shortcut icon"]')?.href===icon,canvas);
  assert.equal(await entryPopup.locator('head link[rel="shortcut icon"]').getAttribute('href'),canvas);
  assert.equal(await entryPopup.evaluate(async()=>{
    const probe=new Image();probe.src=document.querySelector('head link[rel="shortcut icon"]').href;await probe.decode();return probe.naturalWidth;
  }),32,'the freshly reopened Canvas icon decodes in the outer tab');
  await checkNative('saved reopen',entryPopup,canvas);
  const autoFrame=await (await entryPopup.locator('#cosmic-entry-frame').elementHandle()).contentFrame();
  await autoFrame.locator('#cc-root .cc-feature').waitFor({state:'visible',timeout:15000});
  assert.equal(new URL(autoFrame.url()).pathname,'/','automatic launch lands at Command Center');
  const shellUrl=entryPopup.url();
  await autoFrame.getByRole('link',{name:'Cosmic Dashboard',exact:true}).click();
  await autoFrame.waitForURL(dashboard);
  await autoFrame.locator('#site-content').waitFor({state:'visible'});
  assert.equal(entryPopup.url(),shellUrl,'explicit Dashboard keeps the same Auto Cloak tab');
  await context.close();
  context=null;
  }
  console.log('About:Blank and Blob Entry/Dashboard shells, embedded icon decoding, reopening a saved Canvas preset, live switching, reset, and print recovery passed.');
}finally{await context?.close();await browser?.close();await new Promise(r=>server.close(r));if(tmp)await fs.rm(tmp,{recursive:true,force:true});}
