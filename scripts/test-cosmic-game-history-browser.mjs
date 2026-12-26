import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
const origin='https://cosmic.test';
const tools=await fs.readFile(new URL('./cosmic-dev-tools.js',import.meta.url),'utf8');
let historyRequests=0;
try{
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:390,height:840}});
  const owner='TheDevilAngel';
  await page.addInitScript(username=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username,account_token:'test-cloud-account'}));
    sessionStorage.setItem('cosmicDeveloperTokenV1',btoa(JSON.stringify({exp:4102444800000}))+'.fixture');
  },owner);
  const listing=Array.from({length:63},(_,index)=>({
    name:'Game '+String(index).padStart(2,'0'),addedAt:`2026-10-${String(1+(index%28)).padStart(2,'0')}T11:22:33.000Z`,
    commit:'1'.repeat(40),source:{label:'Example source',codeUrl:'https://github.com/example/games'}
  }));
  listing.push({name:'<img onerror="window.historyXss=true">',addedAt:null,source:{label:'Provider supplied',providerUrl:'javascript:alert(1)'}});
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/scripts/cosmic-dev-tools.js')return route.fulfill({contentType:'text/javascript',body:tools});
    if(url.pathname==='/api/admin/game-history'){
      historyRequests++;
      assert.match(request.headers().authorization,/^Bearer /);
      assert.ok(!request.url().includes('fixture'));
      return route.fulfill({json:{ok:true,games:listing}});
    }
    if(url.pathname==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<script defer src="/scripts/cosmic-dev-tools.js"></script><main>Game history test</main>'});
    if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,global:{}}});
    return route.fulfill({body:''});
  });
  await page.goto(origin);
  await page.getByRole('button',{name:'Open Cosmic developer commands'}).click();
  const commandSearch=page.getByRole('searchbox',{name:'Search dev commands'});
  assert.ok(await commandSearch.evaluate(el=>el===document.activeElement));
  await commandSearch.fill('deliberately unmatched command');
  await page.getByText('No matching commands.',{exact:true}).waitFor();
  assert.equal(await page.locator('#cosmic-dev-panel .dev-command:visible').count(),0);
  await commandSearch.fill('notice publishes');
  assert.ok(await page.locator('#cosmic-dev-panel [data-command="/globalnotice"]').isVisible());
  await commandSearch.fill('/GAMEHISTORY');
  assert.equal(await page.locator('#cosmic-dev-panel .dev-command:visible').count(),1);
  await page.getByRole('button',{name:/\/gamehistory/}).click();
  await page.getByRole('button',{name:'Continue',exact:true}).click();
  const modal=page.locator('#cosmic-dev-info-modal');
  await modal.getByRole('heading',{name:'Cosmic • Game history'}).waitFor();
  await modal.getByText('1–50 of 64 matching games').waitFor();
  await modal.getByRole('button',{name:'Next'}).click();
  await modal.getByText('51–64 of 64 matching games').waitFor();
  assert.equal(await modal.locator('tbody img, a[href^="javascript:"]').count(),0);
  assert.equal(await page.evaluate(()=>window.historyXss),undefined);
  await modal.getByRole('searchbox',{name:'Search games or sources'}).fill('Game 00');
  const row=modal.getByRole('row',{name:/Game 00/});
  assert.match(await row.textContent(),/2026-10-01 11:22:33/);
  assert.equal(await row.getByRole('link',{name:'Example source'}).getAttribute('href'),'https://github.com/example/games');
  const exportReady=page.waitForEvent('download');
  await modal.getByRole('button',{name:'Download all (JSON)'}).click();
  const download=await exportReady;
  assert.equal(download.suggestedFilename(),'cosmic-game-history.json');
  assert.equal(JSON.parse(await fs.readFile(await download.path(),'utf8')).games.length,64);
  await page.evaluate(async()=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Not the owner',account_token:'test'}));
    window.dispatchEvent(new Event('cosmic-account-changed'));
    await window.CosmicDevTools.runCommand('/gamehistory');
  });
  assert.equal(historyRequests,1);
  assert.equal(await modal.count(),0);
  console.log('Game history browser: owner command, UTC dates, filtering, paging, safe links, and full export passed.');
}finally{await browser.close();}
