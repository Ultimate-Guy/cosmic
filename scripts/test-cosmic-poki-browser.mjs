import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const body=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css'})[path.extname(file)]||'application/octet-stream'});res.end(body);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const page=await context.newPage();
  const base=`http://127.0.0.1:${server.address().port}`;
  const launcher=base+'/pages/lessons/poki-shell.html';
  const requests=[];
  await context.route(/^https:\/\//,route=>{
    if(route.request().isNavigationRequest())requests.push(route.request());
    return route.request().url()==='https://pepefelipe.org/'
      ?route.fulfill({contentType:'text/html',body:'<h1>Mock Futurniture</h1>'})
      :route.abort();
  });
  await page.goto(launcher+'?slug=drive-mad');
  await page.waitForURL('**/pages/lessons/lessons.html');
  await page.evaluate(()=>{
    sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    localStorage.setItem('cosmicPrxyProxyOptionV3','xylora3');
  });
  const oldTarget=encodeURIComponent('https://poki.com/en/g/subway-surfers');
  await page.goto(base+'/pages/lessons/game-shell.html?game='+oldTarget+'&name=Subway').catch(()=>{});
  await page.waitForURL(launcher+'?slug=subway-surfers');
  const link=page.locator('#provider');
  await link.waitFor();
  assert.equal(requests.length,0,'no provider or old mirrors before explicit navigation');
  const popupPromise=context.waitForEvent('page');
  await link.click();
  const popup=await popupPromise;
  await popup.getByRole('heading',{name:'Mock Futurniture'}).waitFor();
  assert.deepEqual(requests.map(request=>request.url()),['https://pepefelipe.org/']);
  assert.equal((await requests[0].allHeaders()).referer,undefined);
  assert.equal(await popup.evaluate(()=>window.opener===null),true);
  const index=JSON.parse(await fs.readFile('pages/lessons/games-search-index.json','utf8'));
  const original=index.games.find(g=>g.name==='Drive Mad');
  await page.goto(`${launcher}?slug=drive-mad&fallback=${original.id}`);
  const originalLink=page.locator('#fallback');
  await originalLink.waitFor();
  const shell=new URL(await originalLink.getAttribute('href'));
  assert.equal(shell.pathname,'/pages/lessons/game-shell.html');
  assert.equal(shell.searchParams.get('name'),'Drive Mad');
  await page.goto(`${launcher}?slug=subway-surfers&fallback=${original.id}`);
  await link.waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(await originalLink.isVisible(),false,'mismatched fallback ID does not open another game');
  await page.goto(launcher+'?slug=not-real');
  await page.getByRole('heading',{name:'Game unavailable'}).waitFor();
  assert.equal(await link.isVisible(),false);
  console.log('Unreliable Games browser passed: entry gate, old bookmarks, fixed handoff, and matching original fallback.');
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
