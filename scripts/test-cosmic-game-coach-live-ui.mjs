#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';

const username=String(process.env.COSMIC_FEATURES_TEST_USERNAME||'').trim();
const accountToken=String(process.env.COSMIC_FEATURES_TEST_TOKEN||'');
const origin=String(process.env.COSMIC_API_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
if(!username||!accountToken){
 console.log('GAME_COACH_LIVE_UI=skipped: configure COSMIC_FEATURES_TEST_USERNAME and COSMIC_FEATURES_TEST_TOKEN with a dedicated pre-approved CI account');
 process.exit(0);
}
const games=JSON.parse(fs.readFileSync('pages/lessons/games.json','utf8'));
const game=games.find(item=>String(item.name||'').toLowerCase()==='2048')||games[0];
assert.ok(game?.path,'a real catalog game must be available for the Game Coach browser test');
const rawPath=String(game.path||'');
const entry=String(game.entry||'');
const target=/^https?:\/\//i.test(rawPath)?rawPath+entry:new URL(rawPath.replace(/^\/+/, '')+entry,origin+'/').href;
const shell=new URL('/pages/lessons/game-shell.html',origin);
shell.searchParams.set('game',target);
shell.searchParams.set('shell','cosmic-loader-v10-game-coach-hardened');
shell.searchParams.set('name',game.name||'Cosmic Game');

const chromePath=process.env.CHROME_PATH||undefined;
const browser=await chromium.launch({headless:true,executablePath:chromePath,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const context=await browser.newContext();
 await context.addInitScript(({username,accountToken})=>{
  localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username,account_token:accountToken}));
  sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
 },{username,accountToken});
 const page=await context.newPage();
 const pageErrors=[];
 page.on('pageerror',error=>pageErrors.push(String(error?.name||'PageError')));
 await page.goto(shell.href,{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForSelector('#cosmic-game-coach-button',{state:'visible',timeout:15000});
 assert.equal(await page.locator('#game').getAttribute('src'),target,'the launched shell must load the selected catalog game');
 await page.locator('#cosmic-game-coach-button').click();
 await page.locator('#cosmic-game-coach-question').fill('In this game, what should I focus on first?');
 await page.locator('#cosmic-game-coach-ask').click();
 await page.waitForFunction(()=>{
  const answer=document.querySelector('#cosmic-game-coach-answer')?.textContent?.trim()||'';
  return answer.length>0&&answer!=='Asking Cosmic AI…';
 },null,{timeout:30000});
 const answer=(await page.locator('#cosmic-game-coach-answer').textContent()||'').trim();
 assert.ok(answer.length>=35,'Game Coach should render a substantive answer rather than a blank placeholder');
 assert.ok(!/sign in to a cosmic cloud account|timed out|hourly limit|unavailable|request failed|could not complete/i.test(answer),'Game Coach rendered an error instead of a real answer: '+answer);
 assert.deepEqual(pageErrors,[],'the launched game shell must not emit JavaScript page errors');
 console.log('GAME_COACH_LIVE_UI=passed: launched '+String(game.name||'catalog game')+' and received a real signed-in Game Coach answer');
}finally{
 await browser.close();
}
