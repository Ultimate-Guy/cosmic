import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:840}});
 const page=await context.newPage();
 const base='https://cosmic.example';
 const music=base+'/music/index.html';
 const files={'/music/index.html':['music/index.html','text/html'],'/music/music.js':['music/music.js','text/javascript'],'/music/music.css':['music/music.css','text/css']};
 const offsite=[];
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===base){
   const file=files[url.pathname];
   if(file)return route.fulfill({contentType:file[1],body:await fs.readFile(file[0])});
   return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  }
  offsite.push({url,headers:request.headers()});
  return route.fulfill({contentType:'text/html',body:'<title>Monochrome fixture</title>'});
 });
 await page.goto(music);
 await page.waitForURL('**/pages/lessons/lessons.html');
 await page.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await page.goto(music);
 await page.getByRole('heading',{name:'Find your next favorite track.'}).waitFor();
 assert.equal(offsite.length,0,'no third-party requests before user action');
 assert.equal(await page.locator('iframe,audio,video').count(),0);
 assert.equal(await page.getByRole('link',{name:'Open Offline Packs'}).getAttribute('href'),'../offline-packs.html#cc-music-packs');
 const search=page.getByRole('searchbox',{name:'Search Monochrome'});
 await search.fill('  ');
 await page.getByRole('button',{name:'Search'}).click();
 assert.equal(await search.evaluate(input=>input.validity.customError),true);
 for(const query of ['Beyoncé & Jay-Z / LIVE #2?','https://elsewhere.example/x']){
  await search.fill(query);
  const opened=context.waitForEvent('page');
  await search.press('Enter');
  const tab=await opened;
  await tab.waitForURL(url=>url.origin==='https://monochrome.st'&&url.pathname==='/search/'+encodeURIComponent(query));
  assert.equal(await tab.evaluate(()=>window.opener),null);
  await tab.close();
 }
 const opened=context.waitForEvent('page');
 await page.getByRole('link',{name:/Browse Monochrome/}).click();
 const browse=await opened;
 await browse.waitForURL('https://monochrome.st/');
 assert.ok(offsite.every(({url,headers})=>url.origin==='https://monochrome.st'&&!headers.referer&&!headers.authorization));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
 console.log('Cosmic Music: Entry, encoded Monochrome search, browse, no-referrer/no-opener, mobile layout, and offline library link passed.');
}finally{await browser.close();}
