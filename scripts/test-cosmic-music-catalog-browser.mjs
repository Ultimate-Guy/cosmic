import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmic.example';
const url=origin+'/music/online.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
  const ctx=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
  const p=await ctx.newPage();const upstream=[];const external=[];
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  await ctx.route('**/*',async route=>{
    const target=new URL(route.request().url());
    if(target.origin==='https://apiv2.monochrome.st'){
      const q=target.searchParams.get('q');assert.equal(target.pathname,'/catalog/search/tracks');
      assert.ok(!route.request().headers()['cookie']);
      if(q==='direct works')return route.fulfill({headers:{'Access-Control-Allow-Origin':origin},json:{tracks:[{trackId:'123',title:'Direct result',artistNames:['Artist']}]}});
      return route.fulfill({status:502,headers:{'Access-Control-Allow-Origin':origin}});
    }
    if(target.origin!==origin){external.push(target.href);return route.fulfill({body:'official music site fixture'});}
    if(target.pathname==='/api/music/catalog'){
      const q=target.searchParams.get('q');upstream.push(q);
      if(q==='unavailable'||q==='direct works')return route.fulfill({status:502,json:{ok:false}});
      if(q==='no match')return route.fulfill({json:{ok:true,tracks:[]}});
      return route.fulfill({json:{ok:true,tracks:[{id:'155102871061270528',title:'One <More> Time',artist:'Daft Punk'}]}});
    }
    const files={'/music/online.html':'text/html','/music/catalog.js':'application/javascript','/music/catalog.css':'text/css','/music/listening-room.css':'text/css'};
    const type=files[target.pathname];
    return route.fulfill({contentType:type||'text/html',body:type?await fs.readFile('.'+target.pathname):''});
  });
  await p.goto(url);await p.waitForURL('**/pages/lessons/lessons.html');
  await p.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await p.goto(url);
  const search=p.getByRole('searchbox');
  assert.equal(await p.locator('iframe, audio').count(),0);
  await search.fill('Daft Punk & Friends');
  await search.press('Enter');
  await p.getByText('1 track found.').waitFor();
  const track=p.getByRole('link',{name:'Open One <More> Time on Monochrome'});
  assert.equal(await track.getAttribute('href'),'https://monochrome.st/track/tracks/155102871061270528');
  assert.equal(await track.getAttribute('target'),null);
  assert.equal(await p.getByRole('link',{name:/search directly/i}).getAttribute('href'),'https://monochrome.st/search/Daft%20Punk%20%26%20Friends');
  assert.deepEqual(upstream,['Daft Punk & Friends']);
  assert.deepEqual(external,[],'search must not issue browser requests to Monochrome');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await search.fill('unavailable');await search.press('Enter');
  await p.getByText('The catalog could not be reached.',{exact:false}).waitFor();
  assert.equal(await track.count(),0);
  await search.fill('direct works');await search.press('Enter');
  await p.getByRole('link',{name:'Open Direct result on Monochrome'}).waitFor();
  await search.fill('no match');await search.press('Enter');
  await p.getByText('No matching tracks.',{exact:false}).waitFor();
  await p.goto(url+'?q=Daft+Punk');await track.waitFor();
  await track.click();await p.waitForURL('https://monochrome.st/track/tracks/155102871061270528');
  assert.equal(ctx.pages().length,1);
  assert.deepEqual(errors,[]);
  console.log('Cosmic Music online catalog: Entry gate, keyboard search, empty/error fallback, mobile layout, and official same-tab track handoff passed.');
}finally{await browser.close();}
