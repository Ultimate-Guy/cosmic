// Mocked providers: verify routing and the viewport crop without claiming a live proxy works.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import {decodeToken} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  try {
    const body = await fs.readFile(file);
    const type = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, {'Content-Type':type}); res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH, headless:true, args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  await page.route('**/sjv2/browse.html?**', route => route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><style>html,body{margin:0;height:100%}#toolbar{height:100px;background:#a00}#content{height:calc(100% - 100px);background:#0a0}</style><div id="toolbar">provider tabs</div><div id="content" tabindex="0">destination</div>`}));
  let dogeTargets=0;
  await page.route('https://dogeub.customiseta.com.br/**',route=>{const p=new URL(route.request().url()).pathname;if(p.startsWith('/q/r/'))dogeTargets++;return route.fulfill({status:200,contentType:'text/html',body:p.startsWith('/q/r/')?'<title>Mock target</title><div id=doge-target>target</div>':'<title>Mock bootstrap</title><div id=doge-bootstrap>bootstrap</div>'});});
  let workingCosmicRoute=false;
  const cosmicRouteDocuments=[];
  await page.route('https://cosmicpr0xy.v75ultimate.workers.dev/**',route=>{
    const target=new URL(decodeToken(new URL(route.request().url()).pathname.split('/').filter(Boolean).at(-1)));
    const isProbe=target.pathname==='/api/document-check';
    if(route.request().resourceType()==='document')cosmicRouteDocuments.push(target.href);
    const body=isProbe?(workingCosmicRoute?'<p>document-check:'+target.searchParams.get('id')+'</p>'
      :'<p>This domain is for use in documentation examples without needing permission.</p>'):'<p id="cosmic-route-destination">Requested website</p>';
    return route.fulfill({status:200,contentType:'text/html',headers:{'Access-Control-Allow-Origin':'*'},body});
  });
  await page.route('https://proxy.ikunbeautiful.workers.dev/**',route=>route.abort());
  await page.route('https://en.wikipedia.org/w/api.php?**',route=>route.abort());
  await page.route('**/api/prxy/search?**',route=>{
    const q=new URL(route.request().url()).searchParams.get('q');
    return q==='cats & dogs'
      ? route.fulfill({json:{ok:true,scope:'web',results:[{title:'Example <b>result</b>',url:'https://example.com/'}]}})
      : route.fulfill({status:502,json:{ok:false,error:'search-unavailable'}});
  });
  await page.addInitScript(() => localStorage.setItem('cosmicPrxyProxyOptionV3','futurniture'));
  await page.goto(`http://127.0.0.1:${server.address().port}/apps/cosmic-pr-xy/index.html`);
  await page.locator('#cn-start-search').fill('cats & dogs');
  await page.locator('#cn-start-search').press('Enter');
  const searchFrame=page.frameLocator('iframe.cn-frame:visible');
  await searchFrame.getByText('Example <b>result</b>',{exact:true}).waitFor();
  assert.equal(await searchFrame.locator('#results b').count(),0,'result titles are text, not HTML');
  assert.match(await page.locator('iframe.cn-frame:visible').getAttribute('src'),/\/search\.html\?q=cats\+%26\+dogs$/);
  await page.locator('#cn-address').fill('upstream outage');
  await page.locator('#cn-address').press('Enter');
  await searchFrame.getByText('In-app results are unavailable right now.',{exact:false}).waitFor();
  assert.match(await searchFrame.locator('#web-search').getAttribute('href'),/\?q=upstream\+outage$/);
  await page.locator('#cn-back').click();
  await searchFrame.getByText('Example <b>result</b>',{exact:true}).waitFor();
  await page.locator('#cn-proxy-settings-toggle').click();
  assert.equal(await page.locator('[data-proxy-option=futurniture], [data-proxy-option=angelfern]').count(),0);
  await page.locator('[data-proxy-option=cosmic]').click();
  await page.getByText(/Proxy inactive:.*returned a different page/).waitFor();
  assert.equal(await page.evaluate(()=>window.COSMIC_PRXY.state.available),false);
  assert.deepEqual(cosmicRouteDocuments,[],'the documentation response was never loaded in the browser pane');
  workingCosmicRoute=true;
  await page.locator('[data-proxy-option=cosmic]').click();
  await page.waitForFunction(()=>window.COSMIC_PRXY?.state.proxyOption==='cosmic'&&window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.locator('#cn-address').fill('https://www.wikipedia.org/');
  await page.locator('#cn-address').press('Enter');
  await page.frameLocator('iframe.cn-frame:visible').locator('#cosmic-route-destination').waitFor();
  assert.deepEqual(cosmicRouteDocuments,['https://www.wikipedia.org/'],'only the real destination opens in the browser pane');
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('[data-proxy-option=xylora]').click();
  await page.waitForFunction(() => window.COSMIC_PRXY?.state.proxyOption === 'xylora' && window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.locator('#cn-address').fill('https://example.com/');
  await page.locator('#cn-address').press('Enter');
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  async function checkCrop(label) {
    const view = await page.locator('#cn-view').boundingBox();
    const content = await page.frameLocator('iframe.cn-frame:visible').locator('#content').boundingBox();
    const toolbar = await page.frameLocator('iframe.cn-frame:visible').locator('#toolbar').boundingBox();
    assert.ok(Math.abs(content.y - view.y) < 1, `${label}: destination must start at viewport top`);
    assert.ok(Math.abs(toolbar.y + toolbar.height - view.y) < 1, `${label}: provider toolbar must be above viewport`);
    assert.equal(await page.locator('.cn-proxy-fallback').isVisible(), false, `${label}: provider description must be hidden`);
  }
  await checkCrop('desktop');
  const firstSrc = await page.locator('iframe.cn-frame:visible').getAttribute('src');
  await page.locator('#cn-address').fill('https://example.com/');
  await page.locator('#cn-address').press('Enter');
  await page.waitForFunction(old => document.querySelector('iframe.cn-frame[style*="block"]')?.getAttribute('src') !== old, firstSrc);
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  await checkCrop('repeat navigation');
  await page.locator('#cn-devtools-toggle').click();
  await checkCrop('desktop devtools');
  await page.locator('#cn-devtools-close').click();
  await page.setViewportSize({width:390,height:844});
  await checkCrop('mobile');
  await page.locator('#cn-devtools-toggle').click();
  await checkCrop('mobile devtools');
  await page.locator('#cn-devtools-close').click();
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('[data-proxy-option=xylora2]').click();
  await page.waitForFunction(() => window.COSMIC_PRXY?.state.proxyOption === 'xylora2' && window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  await checkCrop('second mirror');
  assert.match(await page.locator('iframe.cn-frame:visible').getAttribute('src'), /^https:\/\/znb5tgl0ns\.nutra-it\.co\.kr\//);
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('[data-proxy-option=doge]').click();
  await page.waitForFunction(()=>window.COSMIC_PRXY?.state.proxyOption==='doge'&&window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.frameLocator('iframe.cn-frame:visible').locator('#doge-bootstrap').waitFor({state:'attached'}); // The cropped bootstrap can be outside the visible viewport.
  await page.frameLocator('iframe.cn-frame:visible').locator('#doge-target').waitFor({timeout:20000});
  assert.equal(dogeTargets,1,'bootstrap must precede the proxied target');
  await page.locator('#cn-address').fill('https://example.org/');await page.locator('#cn-address').press('Enter');
  await page.frameLocator('iframe.cn-frame:visible').locator('#doge-bootstrap').waitFor({state:'attached'}); // The cropped bootstrap can be outside the visible viewport.
  await page.locator('#cn-proxy-settings-toggle').click();await page.locator('[data-proxy-option=xylora]').click();
  await page.waitForFunction(()=>window.COSMIC_PRXY?.state.proxyOption==='xylora'&&window.COSMIC_PRXY?.state.available);
  await page.waitForTimeout(13000);
  assert.equal(dogeTargets,1,'a cancelled bootstrap must never navigate after switching providers');
  // Fresh profile: load a launch URL with no pre-connected route. Never hit
  // the unproxied destination, even while waiting or after a failed check.
  const fresh=await browser.newContext();
  const launched=await fresh.newPage();
  let directRequests=0,proxyDocuments=[];
  let verify=false;
  await fresh.route('https://httpbin.org/**',route=>{directRequests++;return route.abort();});
  await fresh.route('https://cosmicpr0xy.v75ultimate.workers.dev/**',route=>{
    const dest=new URL(decodeToken(new URL(route.request().url()).pathname.split('/').filter(Boolean).at(-1)));
    const probe=dest.pathname==='/api/document-check';
    if(!probe)proxyDocuments.push(dest.href);
    const content=probe ? (verify ? 'document-check:'+dest.searchParams.get('id') : 'wrong page') : '<p id="launched">Launched through selected proxy</p>';
    return route.fulfill({status:200,contentType:'text/html',headers:{'Access-Control-Allow-Origin':'*'},body:content});
  });
  const app=new URL(`http://127.0.0.1:${server.address().port}/apps/cosmic-pr-xy/index.html`);
  const target='https://httpbin.org/日本 語?next=https%3A%2F%2Fneverssl.com%2F%3Fa%3D1%26b%3D2&plus=%2B#跳 ぶ';
  app.searchParams.set('url',target);
  await launched.goto(app.href);
  await launched.getByText('Proxy required for this launch.',{exact:false}).waitFor();
  await launched.waitForFunction(()=>window.COSMIC_PRXY.state.error && !window.COSMIC_PRXY.state.checking);
  assert.equal(await launched.locator('iframe.cn-frame').getAttribute('src'),'about:blank');
  assert.equal(await launched.locator('#cn-start').isVisible(),false);
  assert.equal(await launched.locator('.cn-external-fallback').isVisible(),false);
  assert.deepEqual(proxyDocuments,[]);
  verify=true;
  await launched.locator('#cn-proxy-settings-toggle').click();
  await launched.locator('#notes-proxy-test').click();
  await launched.waitForFunction(()=>window.COSMIC_PRXY.state.available);
  await launched.locator('#cn-settings-back').click();
  await launched.frameLocator('iframe.cn-frame:visible').locator('#launched').waitFor();
  assert.deepEqual(proxyDocuments,[new URL(target).href]);
  assert.equal(await launched.locator('#cn-address').inputValue(),new URL(target).href);
  assert.equal(launched.url(),app.href);
  assert.equal(directRequests,0);
  assert.equal(fresh.pages().length,1);
  app.searchParams.set('url','https://x:secret@httpbin.org/');
  await launched.goto(app.href);
  await launched.getByText('Invalid launch URL.',{exact:false}).waitFor();
  assert.equal(await launched.locator('iframe.cn-frame').count(),0);
  assert.equal(directRequests,0);
  await fresh.close();
  console.log('Cosmic Pr-xy mirror crop and navigation passed with mocked provider.');
} catch(error) {
  console.error('::error::'+String(error.stack||error).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));
  process.exitCode=1;
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
