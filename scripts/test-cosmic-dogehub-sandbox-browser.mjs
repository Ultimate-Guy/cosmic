import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const companion='https://companion.test/';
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
       <foreignObject x="100" y="80" width="600" height="180"><div xmlns="http://www.w3.org/1999/xhtml">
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
    if(url.href===companion) return route.fulfill({contentType:'text/html',body:`<iframe style="width:100%;height:95vh;border:0" src="${dogehub}"></iframe>`});
    if(url.href===dogehub) return route.fulfill({contentType:'image/svg+xml',body:svg});
    if(url.origin!==cosmic) return route.abort();
    if(url.pathname==='/api/cosmic-pr-xy/session') ticketRequests++;
    if(url.pathname.startsWith('/api/') && route.request().frame().url()===dogehub) apiRequestsFromCdn++;
    if(url.pathname==='/pages/lessons/lessons.html')return route.fulfill({contentType:'text/html',body:'<title>Cosmic Games</title>'});
    if(url.href===login) return route.fulfill({contentType:'text/html',body:'<title>Log in to Cosmic Pr-xy</title><form><input type="password"></form>'});
    const response=await worker.fetch(new Request(url),{COSMIC_PRXY_WORKER_URL:companion});
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  const page=await context.newPage();
  await page.setViewportSize({width:1366,height:768});
  const wrapper=new URL('/apps/app.html',cosmic);
  wrapper.searchParams.set('url',dogehub);
  wrapper.searchParams.set('name','Cosmic Pr-xy');
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  const iframe=page.locator('#appframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts allow-same-origin allow-top-navigation-by-user-activation');
  assert.equal(await iframe.getAttribute('allow'),null);
  const wrapperFrame=await (await iframe.elementHandle()).contentFrame();
  await wrapperFrame.waitForURL(companion);
  const frame=await (await wrapperFrame.locator('iframe').elementHandle()).contentFrame();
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
  const games=page.getByRole('button',{name:'Return to Cosmic Games',exact:true});
  await games.waitFor({state:'visible'});
  assert.equal(await games.innerText(),'← g-mes');
  const start=await games.boundingBox();
  assert.deepEqual([start.x,start.y],[12,12]);
  await page.mouse.move(start.x+10,start.y+10);
  await page.mouse.down();
  await page.mouse.move(start.x+22,start.y+16,{steps:3});
  await page.mouse.move(1250,690,{steps:32});
  await page.mouse.up();
  const moved=await games.boundingBox();
  assert.ok(moved.x>start.x && moved.y>start.y,'drag follows the pointer across the iframe');
  assert.equal(page.url(),wrapper.href,'release after a drag must not activate the button');
  await page.setViewportSize({width:390,height:320});
  await page.waitForFunction(()=>{
    const {left,top,right,bottom}=document.querySelector('#home').getBoundingClientRect();
    return left>=0 && top>=0 && right<=390.1 && bottom<=320.1;
  });
  await Promise.all([page.waitForURL(cosmic+'/pages/lessons/lessons.html'),games.click()]);
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  for (const viewport of [{width:1366,height:768},{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(({width,height})=>{
      const frame=document.querySelector('#appframe').getBoundingClientRect();
      return frame.x===0 && frame.y===0 && frame.width===width && frame.height===height;
    },viewport,{timeout:5000});
  }
  await page.setViewportSize({width:1366,height:768});
  assert.equal(await page.locator('script:not([data-dogehub-return],[data-cosmic-games-button],[data-cosmic-prxy-parent-handoff]),meta[http-equiv],#cosmic-required-account').count(),0);
  const reloaded=await (await page.frameLocator('#appframe').locator('iframe').elementHandle()).contentFrame();
  await reloaded.waitForURL(dogehub,{waitUntil:'domcontentloaded'});
  assert.equal(await reloaded.evaluate(()=>window.receivedFromCosmic),0);
  await Promise.all([page.waitForURL(login),reloaded.getByRole('link',{name:'Continue with Cosmic',exact:true}).click()]);
  await page.locator('input[type="password"]').waitFor();
  assert.ok(page.frames().every(child=>child.url()!==dogehub));
  assert.equal(ticketRequests,0);
  assert.equal(apiRequestsFromCdn,0);
  // Model an older launcher cached under the old address. The real catalog
  // tile must navigate to the dedicated route, not hit that stale document.
  const catalog=await readFile('apps/apps.html','utf8');
  let staleLoads=0;
  await context.route(wrapper.href,route=>{
    staleLoads++;
    return route.fulfill({contentType:'text/html',body:`<iframe id="appframe" sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation" src="${dogehub}"></iframe>`});
  });
  await context.route(url=>url.origin===cosmic&&/^\/apps\/apps(?:\.html)?$/.test(url.pathname),route=>route.fulfill({contentType:'text/html',body:catalog}));
  await context.route(cosmic+'/apps/apps.json',route=>route.fulfill({json:apps}));
  await context.route('**/scripts/cosmic-owner-apps.js?*',route=>route.fulfill({
    contentType:'text/javascript',body:'window.CosmicOwnerApps={getCloudGaming:async()=>null};'
  }));
  await page.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await page.goto(wrapper.href,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#appframe').getAttribute('src'),dogehub);
  await context.route(cosmic+'/cloak-fixture',route=>route.fulfill({contentType:'text/html',body:`<iframe id="catalog" src="${cosmic}/apps/apps" style="width:100%;height:95vh"></iframe>`}));
  await page.goto(cosmic+'/cloak-fixture',{waitUntil:'domcontentloaded'});
  const tile=page.frameLocator('#catalog').locator('.app-card').filter({has:page.getByText('Cosmic Pr-xy',{exact:true})});
  const open=tile.getByRole('link',{name:'Open',exact:true});
  assert.equal(await open.getAttribute('target'),null);
  const tabs=context.pages().length;
  await open.click();
  const viewer=page.frameLocator('#catalog');
  const back=viewer.getByRole('button',{name:'Return to Cosmic Apps'});
  await back.waitFor();
  const appFrame=viewer.locator('#appframe');
  assert.equal(await appFrame.getAttribute('src'),companion);
  for (const viewport of [{width:1366,height:768},{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    assert.equal(await appFrame.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return rect.top===0 && rect.left===0 && rect.width===innerWidth && rect.height===innerHeight;
    }),true,'the Apps viewer uses the whole viewport, with no top strip');
    assert.equal(await back.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return Math.abs(rect.left-12)<1 && Math.abs(rect.top-12)<1 && rect.bottom<innerHeight && rect.right<innerWidth;
    }),true,'the Apps return control starts at the same top-left position as other apps');
  }
  await viewer.frameLocator('#appframe').frameLocator('iframe').getByRole('link',{name:'Continue with Cosmic'}).waitFor();
  assert.equal(page.url(),cosmic+'/cloak-fixture','the Apps shell remains open');
  assert.equal(context.pages().length,tabs,'the Apps tile opens neither a new tab nor a direct Worker navigation');
  await viewer.getByRole('button',{name:'Return to Cosmic Apps'}).click();
  await tile.waitFor();
  assert.equal(staleLoads,1,'opening the current Apps tile bypasses the simulated stale generic launcher');
  console.log('DogeHub sandbox: automatic top navigation denied; Continue with Cosmic opens top-level Cosmic sign-in, no password field or account messages inside the SVG.');
} finally { await browser.close(); }
