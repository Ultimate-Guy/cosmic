import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {buildYouTubePrxyFallback} from './cosmic-youtube-prxy-fallback.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev', id='WXPfcRnz9Z8';
const pageUrl=origin+'/youtube/youtube.html#v=https://www.youtube.com/watch?v='+id;
const {launchUrl}=buildYouTubePrxyFallback(id,pageUrl);
const companion='https://prxy-fixture.example/';
const worker=(await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'))).default;
const files=new Map([
  ['/youtube/youtube.html','text/html'],['/youtube/youtube.css','text/css'],['/youtube/youtube.js','text/javascript'],
  ['/scripts/cosmic-cloud-profile.js','text/javascript'],['/scripts/cosmic-youtube-community.js','text/javascript'],['/scripts/cosmic-youtube-prxy-fallback.mjs','text/javascript']
]);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},permissions:['clipboard-read','clipboard-write']});
 const requests=[],errors=[];
 let cloudProfile={};
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());requests.push(url.href);
  if(url.href===launchUrl){
   const response=await worker.fetch(new Request(url),{COSMIC_PRXY_WORKER_URL:companion});
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  }
  if(url.origin===origin&&url.pathname==='/api/cosmic-profile'){
   if(route.request().method()==='POST')cloudProfile=route.request().postDataJSON().profile;
   return route.fulfill({json:{ok:true,profile:cloudProfile}});
  }
  if(url.href===companion)return route.fulfill({contentType:'text/html',body:'<title>Companion fixture</title><input aria-label="Address bar">'});
  if(url.origin===origin&&files.has(url.pathname))return route.fulfill({contentType:files.get(url.pathname),body:await readFile('.'+url.pathname)});
  if(url.hostname==='www.youtube.com'&&url.pathname==='/iframe_api')return route.fulfill({contentType:'text/javascript',body:'window.YT={Player:class {constructor(frame,{events}){frame.emitError=()=>events.onError({data:150});}}};window.onYouTubeIframeAPIReady();'});
  if(route.request().resourceType()==='fetch')return route.fulfill({json:{items:[]}});
  return route.fulfill({contentType:route.request().resourceType()==='script'?'text/javascript':'text/html',body:''});
 });
 const page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(pageUrl);
 const watch=page.locator('#youtubePrxyFallback'), player=page.locator('#youtubePlayer');
 const direct=await player.getAttribute('src');assert.match(direct,/youtube-nocookie\.com\/embed/);
 await page.evaluate(()=>localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Fixture',account_token:'media-test-device'})));
 const saveSynced=page.waitForResponse(res=>res.url()===origin+'/api/cosmic-profile'&&res.request().method()==='POST');
 await page.locator('#watchSaveBtn').click();
 await saveSynced;
 assert.equal(JSON.parse(cloudProfile.syncBundle.cosmicSavedYouTube)[0].id,id);
 assert.equal(JSON.parse(cloudProfile.syncBundle.cosmicYoutubeHistoryV2)[0].id,id);
 assert.equal(cloudProfile.syncBundle.cosmicYoutubeHomeCacheV3,undefined);
 await page.locator('#watchProxyBtn').click();
 const open=watch.getByRole('button',{name:'Open Cosmic Pr-xy here'});
 await open.waitFor();assert.equal(await player.getAttribute('src'),direct);
 assert.ok(!requests.includes(launchUrl),'launcher opens only after an explicit user click');
 await watch.getByRole('button',{name:'Copy link'}).click();
 await watch.getByText('Link copied.').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://www.youtube.com/watch?v='+id);
 await open.click();
 const app=watch.frameLocator('iframe[title="Cosmic Pr-xy"]');
 assert.equal(await app.locator('#appframe').getAttribute('src'),companion);
 await app.frameLocator('#appframe').getByRole('textbox',{name:'Address bar'}).waitFor();
 assert.equal(await app.locator('#appframe').getAttribute('sandbox'),'allow-scripts allow-same-origin allow-top-navigation-by-user-activation');
 assert.equal(context.pages().length,1);assert.equal(page.url(),pageUrl);
 await watch.getByRole('button',{name:'Dismiss'}).click();
 assert.equal(await watch.locator('iframe').count(),0);
 await page.waitForFunction(()=>typeof document.querySelector('#youtubePlayer').emitError==='function');
 await player.evaluate(el=>el.emitError());await watch.waitFor();assert.equal(context.pages().length,1);
 await page.locator('#watchStandardEmbedBtn').click();await watch.waitFor({state:'hidden'});
 assert.match(await player.getAttribute('src'),/www.youtube.com\/embed/);
 await page.locator('.sidebar-item[data-view="shorts"]').click();
 await page.locator('#shortUrlInput').fill('https://www.youtube.com/shorts/'+id);await page.locator('#startShortBtn').click();
 const shorts=page.locator('#shortPrxyFallback');
 await page.locator(`[data-short-proxy="${id}"]`).click();await shorts.waitFor();
 assert.equal(await shorts.getByLabel('Selected YouTube link').inputValue(),'https://www.youtube.com/shorts/'+id);
 await shorts.getByRole('button',{name:'Open Cosmic Pr-xy here'}).click();
 assert.equal(await shorts.frameLocator('iframe[title="Cosmic Pr-xy"]').locator('#appframe').getAttribute('src'),companion);
 assert.equal(context.pages().length,1);
 await shorts.getByRole('button',{name:'Dismiss'}).click();
 await page.locator(`iframe[data-short-video="${id}"]`).evaluate(el=>el.emitError());await shorts.waitFor();
 assert.ok(!requests.some(url=>/cosmicpr0xy|proxy\.ikunbeautiful/.test(url)));assert.deepEqual(errors,[]);
 console.log('YouTube browser regression passed: same-tab Watch/Shorts handoff, copy, automatic recovery, direct player, Alt Player, no uncaught UI errors.');
}finally{await browser.close();}
