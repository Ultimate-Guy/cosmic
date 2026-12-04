#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';

const username=String(process.env.COSMIC_FEATURES_TEST_USERNAME||'').trim();
const accountToken=String(process.env.COSMIC_FEATURES_TEST_TOKEN||'');
const hasLiveAccount=!!(username&&accountToken);
const origin=String(process.env.COSMIC_API_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const LIVE_SESSION=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
const games=JSON.parse(fs.readFileSync('pages/lessons/games.json','utf8'));
const game=games.find(item=>String(item.name||'').toLowerCase()==='2048')||games[0];
assert.ok(game?.path,'a real catalog game must be available for the Game Coach browser test');
const rawPath=String(game.path||'');
const entry=String(game.entry||'');
const target=/^https?:\/\//i.test(rawPath)?rawPath+entry:new URL(rawPath.replace(/^\/+/, '')+entry,origin+'/').href;
const shell=new URL('/pages/lessons/game-shell.html',origin);
shell.searchParams.set('game',target);
shell.searchParams.set('shell','cosmic-loader-v11-recovery-rearm');
shell.searchParams.set('name',game.name||'Cosmic Game');

const chromePath=process.env.CHROME_PATH||undefined;
const browser=await chromium.launch({headless:true,executablePath:chromePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']});
try{
 const context=await browser.newContext();
 await context.addCookies([LIVE_SESSION]);
 await context.addInitScript(({username,accountToken,hasLiveAccount})=>{
  try{
   sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
   if(hasLiveAccount)localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username,account_token:accountToken}));
  }catch(_){}
 },{username,accountToken,hasLiveAccount});
 const page=await context.newPage();
 const pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(String(error?.name||'PageError')));
 await page.goto(shell.href,{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForSelector('#cosmic-game-coach-button',{state:'visible',timeout:15000});
 assert.equal(await page.locator('#game').getAttribute('src'),target,'the launched shell must load the selected catalog game');
 // Keep real notifications mounted: the Game Coach must remain independently clickable.
 const placement=await page.evaluate(()=>{
  const button=document.getElementById('cosmic-game-coach-button');
  const rect=button.getBoundingClientRect();
  const overlaps=[...document.querySelectorAll('#cosmic-site-notification-toasts .cosmic-site-toast')].some(toast=>{
   const box=toast.getBoundingClientRect();
   return rect.left<box.right&&rect.right>box.left&&rect.top<box.bottom&&rect.bottom>box.top;
  });
  return {left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,overlaps};
 });
 assert.equal(placement.overlaps,false,'the Game Coach button must not be covered by a live Cosmic notification toast');
 await page.locator('#cosmic-game-coach-button').click();
 await page.waitForFunction(()=>document.querySelector('#cosmic-game-coach-panel')?.hidden===false,null,{timeout:5000});
 await page.locator('#cosmic-game-coach-question').fill('In this game, what should I focus on first?');
 if(!hasLiveAccount){
  const message=(await page.locator('#cosmic-game-coach-answer').textContent()||'').trim();
  assert.match(message,/sign in to your cosmic account/i,'signed-out Game Coach UI must explain that sign-in is required');
  assert.deepEqual(pageErrors,[],'signed-out Game Coach UI must not emit JavaScript errors');
  console.log('GAME_COACH_UI=passed; authenticated answer not tested because no dedicated CI test account is configured.');
 }else{
  await page.locator('#cosmic-game-coach-ask').click();
  await page.waitForFunction(()=>{
   const answer=document.querySelector('#cosmic-game-coach-answer')?.textContent?.trim()||'';
   return answer.length>0&&answer!=='Asking Cosmic AI…';
  },null,{timeout:30000});
  const answer=(await page.locator('#cosmic-game-coach-answer').textContent()||'').trim();
  assert.ok(answer.length>=35,'Game Coach should render a substantive answer');
  assert.ok(!/sign in to your cosmic cloud account|timed out|hourly limit|unavailable|request failed|could not complete/i.test(answer),'Game Coach rendered an error: '+answer);
  assert.deepEqual(pageErrors,[],'the shell must not emit JavaScript page errors');
  console.log('GAME_COACH_UI=passed; authenticated answer returned for '+String(game.name||'catalog game')+'.');
 }
}finally{await browser.close();}
