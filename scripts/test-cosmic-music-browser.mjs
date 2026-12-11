import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const live=process.env.COSMIC_MONOCHROME_LIVE==='1';
const base=live?'https://cosmicv2.v75ultimate.workers.dev':'https://cosmic.example';
const music=base+'/music/index.html';
const home='https://monochrome.st/';
const files={'/music/index.html':['music/index.html','text/html'],'/music/music.js':['music/music.js','text/javascript'],'/music/music.css':['music/music.css','text/css']};
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
const wav=Buffer.alloc(32044);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
try{
 const context=await browser.newContext({serviceWorkers:'block',viewport:live?{width:1366,height:960}:{width:390,height:840}});
 const page=await context.newPage();
 const offsite=[];
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===base){
   const file=files[url.pathname];
   if(file)return route.fulfill({contentType:file[1],body:await fs.readFile(file[0])});
   return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  }
  offsite.push({url,headers:request.headers()});
  if(live)return route.continue();
  if(url.pathname==='/fixture.wav')return route.fulfill({contentType:'audio/wav',body:wav});
  return route.fulfill({contentType:'text/html',body:`<title>Monochrome fixture</title><h1>Monochrome fixture</h1><audio controls aria-label="Fixture audio" src="/fixture.wav"></audio><button onclick="document.querySelector('audio').play()">Play fixture</button>`});
 });
 await page.goto(music);
 await page.waitForURL('**/pages/lessons/lessons.html');
 assert.equal(offsite.length,0,'no provider requests before Entry');
 await page.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 const policyErrors=[];
 page.on('console',msg=>{if(/frame-ancestors|X-Frame-Options|Refused to frame/i.test(msg.text()))policyErrors.push(msg.text().slice(0,360));});
 await page.goto(music,{waitUntil:'domcontentloaded'});
 const search=page.getByRole('searchbox',{name:'Search Monochrome'});
 const player=page.frameLocator('#music-player');
 assert.equal(await page.getByRole('link',{name:'Open Offline Packs'}).getAttribute('href'),'../offline-packs.html#cc-music-packs');
 if(live){
  assert.equal(await page.locator('#music-player').getAttribute('src'),home);
  const query='Billie Jean Michael Jackson';
  await search.fill(query);await search.press('Enter');
  try{
   const heading=player.locator('#search-results-title').filter({hasText:query});
   await heading.waitFor({timeout:25000});
   const track=player.locator('.track-item').filter({hasText:/Billie Jean/i}).filter({hasText:/Michael Jackson/i}).first();
   await track.locator('.track-item-cover').click({timeout:20000});
   await (await page.locator('#music-player').elementHandle()).contentFrame().then(frame=>frame.waitForFunction(()=>{
     return Array.from(document.querySelectorAll('audio')).some(audio=>!audio.paused&&audio.currentTime>.5);
   },null,{timeout:20000}));
  }catch(error){throw new Error('Live Monochrome embed: '+(policyErrors[0]||error.message.split('\n')[0]),{cause:error});}
  assert.equal(page.url(),music);
  assert.equal(context.pages().length,1);
  console.log('Live Monochrome: guest search and audio time advanced inside Cosmic on the official provider.');
 }else{
  await player.getByRole('heading',{name:'Monochrome fixture'}).waitFor();
  await search.fill('  ');
  await page.getByRole('button',{name:'Search'}).click();
  assert.equal(await search.evaluate(input=>input.validity.customError),true);
  for(const query of ['Beyoncé & Jay-Z / LIVE #2?','https://elsewhere.example/x']){
   await search.fill(query);await search.press('Enter');
   const expected=home+'search/'+encodeURIComponent(query);
   await (await page.locator('#music-player').elementHandle()).contentFrame().then(frame=>frame.waitForURL(expected));
   assert.equal(await page.locator('#music-direct').getAttribute('href'),expected);
  }
  await player.getByRole('button',{name:'Play fixture'}).click();
  await (await page.locator('#music-player').elementHandle()).contentFrame().then(frame=>frame.waitForFunction(()=>document.querySelector('audio').currentTime>.1));
  await page.getByRole('button',{name:'Browse Monochrome'}).click();
  await (await page.locator('#music-player').elementHandle()).contentFrame().then(frame=>frame.waitForURL(home));
  assert.equal(page.url(),music);
  assert.equal(context.pages().length,1);
  assert.ok(offsite.every(({url,headers})=>url.origin==='https://monochrome.st'&&!headers.referer?.startsWith(base)&&!headers.authorization));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.locator('#music-direct').click();
  await page.waitForURL(home);
  assert.equal(context.pages().length,1,'the fallback also stays in the same tab');
  console.log('Cosmic Music: iframe search, real fixture audio, mobile layout, Entry, and same-tab fallback passed.');
 }
}finally{await browser.close();}
