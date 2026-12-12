import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmic.example',library=origin+'/music/index.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:{width:365,height:820}});
 const page=await context.newPage();
 const external=[];
 const allowed=new Map([
   ['/music/index.html','text/html'],['/music/listening-room.css','text/css'],['/music/library.js','text/javascript'],
   ['/scripts/cosmic-offline-music.js','text/javascript']
 ]);
 await context.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==origin){external.push(url.origin);return route.abort();}
   const type=allowed.get(url.pathname);
   if(type)return route.fulfill({contentType:type,body:await fs.readFile('.'+url.pathname)});
   return route.fulfill({contentType:'text/html',body:''});
 });
 await page.goto(library);
 await page.waitForURL('**/pages/lessons/lessons.html');
 await page.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await page.goto(library);
 await page.getByText('No saved music yet.',{exact:false}).waitFor();
 await page.evaluate(async()=>{
   const audio=new Uint8Array(32044), view=new DataView(audio.buffer);
   audio.set(new TextEncoder().encode('RIFF'));view.setUint32(4,audio.length-8,true);
   audio.set(new TextEncoder().encode('WAVEfmt '),8);view.setUint32(16,16,true);view.setUint16(20,1,true);
   view.setUint16(22,1,true);view.setUint32(24,8000,true);view.setUint32(28,16000,true);view.setUint16(32,2,true);
   view.setUint16(34,16,true);audio.set(new TextEncoder().encode('data'),36);view.setUint32(40,audio.length-44,true);
   for(let i=0;i<16000;i++) view.setInt16(44+2*i,Math.sin(2*Math.PI*440*i/8000)*4000,true);
   const blob=new Blob([audio],{type:'audio/wav'});
   const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('cosmic-offline-music-v1',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
   await new Promise((resolve,reject)=>{
     const transaction=db.transaction('packs','readwrite');
     transaction.objectStore('packs').put({id:'existing',name:'Home recordings',tracks:[{name:'Café.wav',blob},{name:'Second <Track>.wav',blob}],bytes:audio.length*2,savedAt:1});
     transaction.oncomplete=resolve;transaction.onerror=reject;
   });
   db.close();
 });
 await page.reload();
 const first=page.getByRole('button',{name:'Café.wav',exact:true});
 const second=page.getByRole('button',{name:'Second <Track>.wav',exact:true});
 await second.waitFor();
 assert.equal(await page.locator('iframe').count(),0);
 assert.equal(await page.getByRole('link',{name:/online streaming/i}).getAttribute('href'),'online.html');
 assert.equal(await page.getByRole('link',{name:'Add music in Studio'}).getAttribute('href'),'../cosmic-studio.html#offline-music');
 const search=page.getByRole('searchbox',{name:'Search your library'});
 await search.fill('cafe');
 assert.equal(await second.count(),0);
 await first.click();
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 assert.equal(await first.getAttribute('aria-current'),'true');
 await page.getByRole('button',{name:'Next',exact:true}).click();
 assert.equal(await page.locator('#current-track').textContent(),'Second <Track>.wav');
 await page.waitForFunction(()=>document.querySelector('audio').currentTime>.1);
 await page.getByRole('button',{name:'Previous',exact:true}).click();
 assert.equal(await page.locator('#current-track').textContent(),'Café.wav');
 await search.press('Escape');
 assert.equal(await second.count(),1);
 await page.waitForFunction(()=>document.querySelector('#current-track').textContent==='Second <Track>.wav');
 assert.equal(await second.getAttribute('aria-current'),'true');
 await page.getByRole('button',{name:'Favorite current track'}).click();
 await page.getByRole('button',{name:/Favorites/}).click();
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await search.fill('home CAFÉ');
 await search.press('Enter');
 await page.getByRole('heading',{name:'Search results'}).waitFor();
 assert.equal(await first.count(),1);
 assert.equal(await second.count(),0);
 await search.press('Escape');
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await page.getByRole('button',{name:/Recent/}).click();
 assert.equal(await first.count(),1);
 assert.equal(await second.count(),1);
 await page.getByRole('button',{name:/Queue/}).click();
 assert.equal(await first.count(),0);
 assert.equal(await second.count(),1);
 await page.getByRole('button',{name:/Music$/}).click();
 await search.fill('no such song');
 await page.getByText('No matching tracks or packs.',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(external,[],'native player does not contact a streaming provider');
 assert.equal(context.pages().length,1);
 console.log('Cosmic Music Library: existing packs, native WAV playback, search, queue controls, mobile layout and no provider requests passed.');
}finally{await browser.close();}
