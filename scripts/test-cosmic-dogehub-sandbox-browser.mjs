import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const dogehub='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const apps=JSON.parse(await readFile('apps/apps.json','utf8'));
assert.equal(apps.find(app=>app.name==='DogeHub')?.path,dogehub);
assert.equal(apps.find(app=>app.name==='Cosmic Pr-xy')?.path,'https://cosmicpr0xy.p-5778.workers.dev/');
// The versioned test uses the public card's SVG/foreignObject structure and
// exact link. Optionally replay a downloaded snapshot instead, without network.
const svg=process.env.COSMIC_DOGEHUB_SVG_FIXTURE
  ? await readFile(process.env.COSMIC_DOGEHUB_SVG_FIXTURE,'utf8')
  : `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="260">
       <foreignObject width="700" height="260"><div xmlns="http://www.w3.org/1999/xhtml">
         <a href="${cosmic}/apps/apps.html" target="_top">Continue with Cosmic</a>
       </div></foreignObject></svg>`;
const files=new Set(['/apps/app.html','/apps/apps.html','/apps/apps.json',
  '/scripts/cosmic-prxy-session.js','/scripts/cosmic-required-account.js','/scripts/cosmic-wrapper-controls.js']);
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
try {
  const context=await browser.newContext();
  let apiRequestsFromCdn=0, ticketRequests=0;
  await context.addInitScript(({cosmic,dogehub})=>{
    if (window===window.top && location.origin===cosmic) {
      // The existing site Entry gate remains in force; this is a signed-out
      // account browser with simulated Entry access, not a real session.
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      sessionStorage.setItem('cosmicGamesUnlocked','1');
    } else if (location.href===dogehub) {
      window.receivedFromCosmic=0;
      addEventListener('message',event=>{ if(event.source===parent) window.receivedFromCosmic++; });
      window.triedUnactivatedNavigation=false;
      setTimeout(()=>{
        try { top.location.href=cosmic+'/should-not-navigate'; } catch (_) {}
        window.triedUnactivatedNavigation=true;
      },0);
    }
  },{cosmic,dogehub});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.href===dogehub) return route.fulfill({contentType:'image/svg+xml',body:svg});
    if(url.origin!==cosmic) return route.abort();
    if(url.pathname==='/api/cosmic-pr-xy/session') ticketRequests++;
    if(url.pathname.startsWith('/api/') && route.request().frame().url()===dogehub) apiRequestsFromCdn++;
    if(files.has(url.pathname)) return route.fulfill({path:'.'+url.pathname});
    return route.fulfill({status:404,body:''});
  });
  const page=await context.newPage();
  const wrapper=new URL('/apps/app.html',cosmic);
  wrapper.searchParams.set('url',dogehub);
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  const iframe=page.locator('#appframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts allow-top-navigation-by-user-activation');
  assert.equal(await iframe.getAttribute('allow'),null);
  const frame=await (await iframe.elementHandle()).contentFrame();
  const button=frame.getByRole('link',{name:'Continue with Cosmic',exact:true});
  await button.waitFor();
  assert.equal(await button.getAttribute('target'),'_top');
  assert.equal(await button.getAttribute('href'),cosmic+'/apps/apps.html');
  await frame.waitForFunction(()=>window.triedUnactivatedNavigation);
  assert.equal(page.url(),wrapper.href,'navigation without a user click must be denied');
  assert.equal(await frame.locator('input[type="password"]').count(),0);
  assert.equal(await frame.evaluate(()=>self.origin),'null','sandbox makes the CDN document opaque-origin');
  assert.equal(await frame.evaluate(()=>window.receivedFromCosmic),0);
  await Promise.all([page.waitForURL(cosmic+'/apps/apps.html'),button.click()]);
  await page.locator('#cosmic-required-account input[type="password"]').first().waitFor();
  assert.ok(page.frames().every(child=>child.url()!==dogehub));
  assert.equal(ticketRequests,0);
  assert.equal(apiRequestsFromCdn,0);
  console.log('DogeHub sandbox: automatic top navigation denied; Continue with Cosmic opens top-level Cosmic sign-in, no password field or account messages inside the SVG.');
} finally { await browser.close(); }
