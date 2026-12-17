import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const dogehub='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const apps=JSON.parse(await readFile('apps/apps.json','utf8'));
assert.equal(apps.find(app=>app.name==='Cosmic Pr-xy')?.path,dogehub);
assert.ok(apps.every(app=>!app.path.includes('cosmicpr0xy.p-5778.workers.dev')));
const login=cosmic+'/apps/cosmic-pr-xy/login.html?return='+encodeURIComponent(dogehub);
const worker=(await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'))).default;
// The versioned test uses the public card's SVG/foreignObject structure and
// exact link. Optionally replay a downloaded snapshot instead, without network.
const svg=process.env.COSMIC_DOGEHUB_SVG_FIXTURE
  ? await readFile(process.env.COSMIC_DOGEHUB_SVG_FIXTURE,'utf8')
  : `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="260">
       <foreignObject width="700" height="260"><div xmlns="http://www.w3.org/1999/xhtml">
         <a href="${login}" target="_top">Continue with Cosmic</a>
       </div></foreignObject></svg>`;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
try {
  const context=await browser.newContext();
  let apiRequestsFromCdn=0, ticketRequests=0;
  await context.addInitScript(({cosmic,dogehub})=>{
    if (location.href===dogehub) {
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
    if(url.pathname==='/pages/lessons/lessons.html')return route.fulfill({contentType:'text/html',body:'<title>Cosmic Games</title>'});
    if(url.href===login) return route.fulfill({contentType:'text/html',body:'<title>Log in to Cosmic Pr-xy</title><form><input type="password"></form>'});
    const response=await worker.fetch(new Request(url),{});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  const page=await context.newPage();
  const wrapper=new URL('/apps/app.html',cosmic);
  wrapper.searchParams.set('url',dogehub);
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  const iframe=page.locator('#appframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-top-navigation-by-user-activation');
  assert.equal(await iframe.getAttribute('allow'),null);
  const frame=await (await iframe.elementHandle()).contentFrame();
  const button=frame.getByRole('link',{name:'Continue with Cosmic',exact:true});
  await button.waitFor();
  assert.equal(await button.getAttribute('target'),'_top');
  assert.equal(await button.getAttribute('href'),login);
  await frame.waitForFunction(()=>window.triedUnactivatedNavigation);
  assert.equal(page.url(),wrapper.href,'navigation without a user click must be denied');
  assert.equal(await frame.locator('input[type="password"]').count(),0);
  assert.equal(await frame.evaluate(()=>self.origin),'https://cdn.jsdelivr.net');
  assert.equal(await frame.evaluate(()=>{localStorage.setItem('cosmic-fixture','works');const saved=localStorage.getItem('cosmic-fixture');localStorage.removeItem('cosmic-fixture');return saved;}),'works');
  assert.ok(await frame.evaluate(()=>typeof navigator.serviceWorker?.register==='function'));
  const games=page.getByRole('link',{name:'← Games',exact:true});
  assert.equal(await games.getAttribute('href'),'/pages/lessons/lessons.html');
  assert.equal(await games.isVisible(),true);
  for (const viewport of [{width:1366,height:768},{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(({width,height})=>{
      const frame=document.querySelector('#appframe').getBoundingClientRect();
      return frame.x===0 && frame.y===0 && frame.width===width && frame.height===height;
    },viewport,{timeout:5000});
    const box=await games.boundingBox();
    assert.ok(box.x>=0 && box.y>=0 && box.x+box.width<=viewport.width && box.y+box.height<=viewport.height);
    await games.click({trial:true}); // The floating link must still receive clicks above the iframe.
  }
  await page.setViewportSize({width:1366,height:768});
  assert.equal(await page.locator('script:not([data-dogehub-return]),meta[http-equiv],#cosmic-required-account').count(),0);
  assert.equal(await frame.evaluate(()=>window.receivedFromCosmic),0);
  await Promise.all([page.waitForURL(login),button.click()]);
  await page.locator('input[type="password"]').waitFor();
  assert.ok(page.frames().every(child=>child.url()!==dogehub));
  assert.equal(ticketRequests,0);
  assert.equal(apiRequestsFromCdn,0);
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  await Promise.all([page.waitForURL(cosmic+'/pages/lessons/lessons.html'),games.click()]);
  assert.equal(await page.title(),'Cosmic Games');
  console.log('DogeHub sandbox: automatic top navigation denied; Continue with Cosmic opens top-level Cosmic sign-in, no password field or account messages inside the SVG.');
} finally { await browser.close(); }
