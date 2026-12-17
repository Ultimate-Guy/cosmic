import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {buildYouTubePrxyFallback} from './cosmic-youtube-prxy-fallback.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev', id='WXPfcRnz9Z8';
const pageUrl=origin+'/youtube/youtube.html#v=https://www.youtube.com/watch?v='+id;
const {launchUrl}=buildYouTubePrxyFallback(id,pageUrl);
const cdn=new URL(launchUrl).searchParams.get('url');
const worker=(await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'))).default;
const files=new Map([
  ['/youtube/youtube.html','text/html'],['/youtube/youtube.css','text/css'],['/youtube/youtube.js','text/javascript'],
  ['/scripts/cosmic-youtube-community.js','text/javascript'],['/scripts/cosmic-youtube-prxy-fallback.mjs','text/javascript']
]);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
 const context=await browser.newContext({viewport:{width:1366,height:900},permissions:['clipboard-read','clipboard-write']});
 const requests=[],errors=[];
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());requests.push(url.href);
  if(url.href===launchUrl){
   const response=await worker.fetch(new Request(url),{});
   return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  }
  if(url.href===cdn)return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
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
 await page.locator('#watchProxyBtn').click();
 const open=watch.getByRole('link',{name:'Open Cosmic Pr-xy (new tab)'});
 await open.waitFor();assert.equal(await player.getAttribute('src'),direct);
 await watch.getByRole('button',{name:'Copy link'}).click();
 await watch.getByText('Link copied.').waitFor();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://www.youtube.com/watch?v='+id);
 const [app]=await Promise.all([context.waitForEvent('page'),open.click()]);
 await app.waitForURL(launchUrl);assert.equal(await app.locator('#appframe').getAttribute('src'),cdn);
 assert.equal(await app.evaluate(()=>window.opener),null);assert.equal(page.url(),pageUrl);await app.close();
 await watch.getByRole('button',{name:'Dismiss'}).click();
 await page.waitForFunction(()=>typeof document.querySelector('#youtubePlayer').emitError==='function');
 await player.evaluate(el=>el.emitError());await watch.waitFor();assert.equal(context.pages().length,1);
 await page.locator('#watchStandardEmbedBtn').click();await watch.waitFor({state:'hidden'});
 assert.match(await player.getAttribute('src'),/www.youtube.com\/embed/);
 await page.locator('.sidebar-item[data-view="shorts"]').click();
 await page.locator('#shortUrlInput').fill('https://www.youtube.com/shorts/'+id);await page.locator('#startShortBtn').click();
 const shorts=page.locator('#shortPrxyFallback');
 await page.locator(`[data-short-proxy="${id}"]`).click();await shorts.waitFor();
 assert.equal(await shorts.getByLabel('Selected YouTube link').inputValue(),'https://www.youtube.com/shorts/'+id);
 await shorts.getByRole('button',{name:'Dismiss'}).click();
 await page.locator(`iframe[data-short-video="${id}"]`).evaluate(el=>el.emitError());await shorts.waitFor();
 assert.ok(!requests.some(url=>/cosmicpr0xy|proxy\.ikunbeautiful/.test(url)));assert.deepEqual(errors,[]);
 console.log('YouTube browser regression passed: pinned Watch/Shorts handoff, copy, automatic recovery, direct player, Alt Player, no uncaught UI errors.');
}finally{await browser.close();}
