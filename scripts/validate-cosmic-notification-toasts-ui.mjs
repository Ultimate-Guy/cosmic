#!/usr/bin/env node
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';

const ORIGIN=(process.env.COSMIC_UI_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const LIVE_SESSION=await acquireLiveSessionCookie(ORIGIN,process.env.COSMIC_ENTRY_ACCESS_CODE);
const CHROME_PATH=process.env.CHROME_PATH||'';
assert.ok(CHROME_PATH,'CHROME_PATH must point to Chromium');

const browser=await chromium.launch({headless:true,executablePath:CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
const contexts=[];
const waitUntil=async(check,timeout=12000,label='condition')=>{
 const start=Date.now();
 while(Date.now()-start<timeout){
  if(await check())return;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw new Error('Timed out waiting for '+label);
};
const listAction=response=>{
 if(!response.url().includes('/api/cosmic-features')||response.request().method()!=='POST')return false;
 try{return JSON.parse(response.request().postData()||'{}').action==='notifications_list'}catch(_){return false}
};
const publicSitePoll=response=>{
  try{return new URL(response.url()).pathname==='/api/site-state'}catch(_){return false}
};
const publicUpdatesPoll=response=>{
 try{return response.url().includes('/pages/lessons/updates.html')&&new URL(response.url()).searchParams.has('cosmicToast')}catch(_){return false}
};
const responseBody=(route,data,contentType='application/json')=>route.fulfill({status:200,contentType,body:contentType.includes('json')?JSON.stringify(data):data});
const installVerifiedAccount=async(scope,username)=>{
 await scope.addInitScript(name=>{
  localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:name,account_token:'cosmic-notification-smoke-token'}));
  localStorage.setItem('cosmicAutoCloakPromptV3','true');
  localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
  sessionStorage.setItem('cosmicGamesUnlocked','1');
  sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
 },username);
 await scope.route('**/api/cosmic-profile*',route=>responseBody(route,{ok:true,profile:{username}}));
 await scope.route('**/api/private-identity*',route=>responseBody(route,{ok:true,preferred_name:'Notification Smoke'}));
};
const oldNotification=()=>({id:'old-notification',type:'achievement',title:'Old achievement',body:'This predates this page.',href:'cosmic-features.html#notifications',created_at:Date.now()-120000});
const updateCard=(date,title,body)=>'<article class="update"><span class="update-date">'+date+'</span><h2>'+title+'</h2><p>'+body+'</p></article>';

try{
 // Account notifications: old history is baselined, but new achievement/DM events
 // delivered by the controlled API must result in actual rendered toast elements.
 {
  const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await context.addCookies([LIVE_SESSION]);
  contexts.push(context);
  const page=await context.newPage();
  await installVerifiedAccount(page,'__cosmic_notification_ui_test__');
  let listCalls=0,readIds=[];
  let publicCalls=0,updatesCalls=0;
  let siteState={ok:true,global:{}};
  let updatesHtml=updateCard('Oct 20, 2026','Existing update','Already published before this visit.');
  const old=oldNotification();
  const achievement={id:'integration-achievement',type:'achievement',title:'Achievement unlocked: Toast integration',body:'A controlled achievement event.',href:'cosmic-features.html#notifications',created_at:Date.now()};
  const dm={id:'integration-dm',type:'direct_message',title:'New direct message',body:'A controlled direct-message event.',href:'cosmic-features.html#notifications',created_at:Date.now()+1};
  await page.route('**/api/cosmic-features',async route=>{
   let body={};try{body=JSON.parse(route.request().postData()||'{}')}catch(_){}
   if(body.action==='notifications_list'){
    listCalls++;
    await responseBody(route,{ok:true,unread_count:listCalls===1?1:3,notifications:listCalls===1?[old]:[dm,achievement,old]});
    return;
   }
   if(body.action==='notification_read'){readIds.push(String(body.id||''));await responseBody(route,{ok:true});return}
   await responseBody(route,{ok:true,notifications:[]});
  });
  await page.route('**/api/site-state*',async route=>{
    try{if(new URL(route.request().url()).pathname==='/api/site-state')publicCalls++}catch(_){}
   await responseBody(route,siteState);
  });
  await page.route('**/pages/lessons/updates.html*',async route=>{
   try{if(new URL(route.request().url()).searchParams.has('cosmicToast'))updatesCalls++}catch(_){}
   await responseBody(route,updatesHtml,'text/html; charset=utf-8');
  });
  await page.addInitScript(()=>{
   let visibility='visible';
   try{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visibility})}catch(_){}
   window.__setToastVisibility=value=>{visibility=value;document.dispatchEvent(new Event('visibilitychange'))};
  });
  const firstList=page.waitForResponse(r=>listAction(r)&&listCalls===1,{timeout:15000});
  const firstPublic=page.waitForResponse(r=>publicSitePoll(r)&&publicCalls===1,{timeout:15000});
  const firstUpdates=page.waitForResponse(r=>publicUpdatesPoll(r)&&updatesCalls===1,{timeout:15000});
  await page.goto(ORIGIN+'/?notificationToastSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__===true,{timeout:15000});
  await Promise.all([firstList,firstPublic,firstUpdates]);
  await page.waitForFunction(()=>document.querySelectorAll('.cosmic-site-toast').length===1,{timeout:5000});
  assert.ok((await page.locator('.cosmic-site-toast').allTextContents()).some(text=>text.includes('Old achievement')),'older server-unread notifications still popup on first visit');
  const secondList=page.waitForResponse(r=>listAction(r)&&listCalls>=2,{timeout:12000});
  await page.evaluate(()=>{const advanced=Date.now()+300001;Date.now=()=>advanced;window.dispatchEvent(new Event('focus'));});
  await secondList;
  await page.waitForFunction(()=>document.querySelectorAll('.cosmic-site-toast').length===3,{timeout:5000});
  const toastText=await page.locator('.cosmic-site-toast').allTextContents();
  assert.ok(toastText.some(text=>text.includes('Achievement unlocked: Toast integration')),'new achievement produces a visible popup');
  assert.ok(toastText.some(text=>text.includes('New direct message')),'new direct message produces a visible popup');
  const achievementCard=page.locator('.cosmic-site-toast').filter({hasText:'Achievement unlocked: Toast integration'});
  assert.equal(await achievementCard.count(),1,'achievement popup is unique');
  await page.evaluate(()=>window.__setToastVisibility('hidden'));
  assert.equal(await page.locator('.cosmic-site-toast').count(),3,'notifications remain mounted while the tab is hidden');
  assert.equal(readIds.length,0,'hiding/cloaking the tab does not mark the notifications as read');
  await page.evaluate(()=>window.__setToastVisibility('visible'));
  await page.waitForFunction(()=>document.querySelectorAll('.cosmic-site-toast').length===3,{timeout:8000});
  const restoredAchievement=page.locator('.cosmic-site-toast').filter({hasText:'Achievement unlocked: Toast integration'});
  await restoredAchievement.locator('button.cosmic-site-toast-close').click();
  await waitUntil(()=>readIds.includes('integration-achievement'),5000,'× marks a dismissed account notification read');
  assert.ok(readIds.includes('integration-achievement'),'explicit × sends the server-side read action');
  await page.waitForFunction(()=>document.querySelectorAll('.cosmic-site-toast').length===2,{timeout:3000});
  assert.equal(await page.locator('.cosmic-site-toast').filter({hasText:'Achievement unlocked: Toast integration'}).count(),0,'Dismiss removes the visible popup');
  const dmCard=page.locator('.cosmic-site-toast').filter({hasText:'New direct message'});
  assert.equal(await dmCard.locator('a.cosmic-site-toast-open').getAttribute('href').then(href=>new URL(href).pathname),'/cosmic-features.html','Open uses a real in-site destination');
  const navigation=page.waitForURL(url=>/(?:\/cosmic-features(?:\.html)?\/?$)/i.test(url.pathname)&&url.hash==='#notifications',{waitUntil:'domcontentloaded',timeout:15000});
  await Promise.all([dmCard.locator('a.cosmic-site-toast-open').click(),navigation]);
  await page.waitForTimeout(500);
  assert.ok(!readIds.includes('integration-dm'),'Open navigates without marking the notification read; it remains until ×');

  await context.close();
  contexts.pop();
 }

 // Public-notice integration: start from a stable baseline, then change both the
 // global notice and Update News. The active page must render both new popups.
 {
  const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await context.addCookies([LIVE_SESSION]);
  contexts.push(context);
  const page=await context.newPage();
  await installVerifiedAccount(page,'__cosmic_public_notice_test__');
  let publicCalls=0,updatesCalls=0;
  let siteState={ok:true,global:{}};
  let updatesHtml=updateCard('Oct 20, 2026','Existing update','Already published before this visit.');
  await page.route('**/api/cosmic-features',async route=>await responseBody(route,{ok:true,notifications:[]}));
  await page.route('**/api/site-state*',async route=>{
    try{if(new URL(route.request().url()).pathname==='/api/site-state')publicCalls++}catch(_){}
   await responseBody(route,siteState);
  });
  await page.route('**/pages/lessons/updates.html*',async route=>{
   try{if(new URL(route.request().url()).searchParams.has('cosmicToast'))updatesCalls++}catch(_){}
   await responseBody(route,updatesHtml,'text/html; charset=utf-8');
  });
  const firstSite=page.waitForResponse(r=>publicSitePoll(r)&&publicCalls===1,{timeout:15000});
  const firstUpdate=page.waitForResponse(r=>publicUpdatesPoll(r)&&updatesCalls===1,{timeout:15000});
  await page.goto(ORIGIN+'/?notificationPublicSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__===true,{timeout:15000});
  await Promise.all([firstSite,firstUpdate]);
  siteState={ok:true,global:{global_notice:{text:'A new global notice was published.',created_at:Date.now(),updated_at:Date.now()}}};
  updatesHtml+=updateCard('Oct 25, 2026','New Update Posted','A new update card just appeared.');
  await page.evaluate(()=>{const advanced=Date.now()+300001;Date.now=()=>advanced;});
  const nextSite=page.waitForResponse(r=>publicSitePoll(r)&&publicCalls>=2,{timeout:12000});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await nextSite;
  await page.waitForFunction(()=>{
   const texts=Array.from(document.querySelectorAll('.cosmic-site-toast-title')).map(el=>el.textContent);
   return document.querySelector('#cosmic-global-notice-banner .cosmic-global-notice-text')?.textContent==='A new global notice was published.'&&texts.includes('New Update Posted');
  },{timeout:5000});
  const publicToastTitles=await page.locator('.cosmic-site-toast-title').allTextContents();
  assert.equal(await page.locator('#cosmic-global-notice-banner .cosmic-global-notice-text').textContent(),'A new global notice was published.','changed global notice produces a banner');
  assert.ok(publicToastTitles.includes('New Update Posted'),'new Update News card produces a popup');
  await context.close();
  contexts.pop();
 }

 // Hidden-tab recovery: no API poll should consume an event while the tab is
 // hidden. After it becomes visible, the first baseline poll must show the event
 // that arrived during the hidden period.
 {
  const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await context.addCookies([LIVE_SESSION]);
  contexts.push(context);
  const page=await context.newPage();
  await installVerifiedAccount(page,'__cosmic_hidden_test__');
  let listCalls=0;
  let hiddenNotification=null;
  await page.route('**/api/cosmic-features',async route=>{
   let body={};try{body=JSON.parse(route.request().postData()||'{}')}catch(_){}
   if(body.action==='notifications_list'){
    listCalls++;
    await responseBody(route,{ok:true,notifications:hiddenNotification?[hiddenNotification]:[]});
   }else await responseBody(route,{ok:true});
  });
  await page.route('**/api/site-state*',async route=>await responseBody(route,{ok:true,global:{}}));
  await page.route('**/pages/lessons/updates.html*',async route=>await responseBody(route,updateCard('Oct 20, 2026','Existing update','Old.'),'text/html; charset=utf-8'));
  await page.addInitScript(()=>{
   let visibility='hidden';
   try{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>visibility})}catch(_){}
   window.__setCosmicNotificationVisibility=value=>{visibility=value;document.dispatchEvent(new Event('visibilitychange'))};
  });
  await page.goto(ORIGIN+'/?notificationHiddenSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__===true,{timeout:15000});
  await page.waitForTimeout(1200);
  assert.equal(listCalls,0,'hidden tab does not poll or consume account notifications');
  hiddenNotification={id:'arrived-while-hidden',type:'achievement',title:'Achievement arrived while hidden',body:'It should appear on return.',href:'cosmic-features.html#notifications',created_at:Date.now()};
  await page.evaluate(()=>window.__setCosmicNotificationVisibility('visible'));
  await page.waitForFunction(()=>document.querySelector('.cosmic-site-toast-title')?.textContent==='Achievement arrived while hidden',{timeout:8000});
  assert.equal(listCalls,1,'returning to a visible tab fetches pending notifications');
  await context.close();
  contexts.pop();
 }

 // Cross-tab de-duplication: two visible pages share localStorage and receive the
 // same newly returned event, but only one page should display the event.
 {
  const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await context.addCookies([LIVE_SESSION]);
  contexts.push(context);
  const first=await context.newPage(),second=await context.newPage();
  await installVerifiedAccount(context,'__cosmic_multitab_test__');
  let listCalls=0,deliver=false;
  const event={id:'shared-tab-notification',type:'achievement',title:'One notification across tabs',body:'The account should not get duplicate popups.',href:'cosmic-features.html#notifications',created_at:Date.now()};
  await context.addInitScript(()=>{
   try{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=> 'visible'})}catch(_){}
  });
  await context.route('**/api/cosmic-features',async route=>{
   let body={};try{body=JSON.parse(route.request().postData()||'{}')}catch(_){}
   if(body.action==='notifications_list'){
    listCalls++;
    const seq=listCalls;
    if(deliver)await new Promise(resolve=>setTimeout(resolve,seq%2===1?30:250));
    await responseBody(route,{ok:true,notifications:deliver?[event]:[]});
   }else await responseBody(route,{ok:true});
  });
  await context.route('**/api/site-state*',async route=>await responseBody(route,{ok:true,global:{}}));
  await context.route('**/pages/lessons/updates.html*',async route=>await responseBody(route,updateCard('Oct 20, 2026','Existing update','Old.'),'text/html; charset=utf-8'));
  await Promise.all([
   first.goto(ORIGIN+'/?notificationMultiTabSmoke=1',{waitUntil:'domcontentloaded',timeout:30000}),
   second.goto(ORIGIN+'/?notificationMultiTabSmoke=2',{waitUntil:'domcontentloaded',timeout:30000})
  ]);
  await Promise.all([
   first.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__===true,{timeout:15000}),
   second.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__===true,{timeout:15000})
  ]);
  await waitUntil(()=>listCalls>=2,15000,'initial polls in both tabs');
  deliver=true;
  // The focus handler re-polls immediately, but a poll already in flight can
  // swallow a focus-triggered poll. Re-dispatch focus/visibilitychange with a
  // bounded window before failing; genuinely broken polling never reaches 4
  // no matter how often the events are dispatched, so real regressions still
  // fail.
  let nextPollsReady=false;
  for(let attempt=0;attempt<3&&!nextPollsReady;attempt++){
    await Promise.all([first,second].map(page=>page.evaluate((firstAttempt)=>{
     if(firstAttempt){const advanced=Date.now()+300001;Date.now=()=>advanced;}
     window.dispatchEvent(new Event('focus'));
     document.dispatchEvent(new Event('visibilitychange'));
    },attempt===0))).catch(()=>{});
    try{
      await waitUntil(()=>listCalls>=4,6000,'next account poll in both tabs');
      nextPollsReady=true;
    }catch(_){/* retry with fresh focus/visibility events */}
  }
  if(!nextPollsReady)throw new Error('Timed out waiting for next account poll in both tabs after focus retries');
  await waitUntil(async()=>{
   const a=await first.locator('.cosmic-site-toast').count();
   const b=await second.locator('.cosmic-site-toast').count();
   return a+b>=1;
  },3000,'shared notification popup');
  await new Promise(resolve=>setTimeout(resolve,350));
  const total=(await first.locator('.cosmic-site-toast').count())+(await second.locator('.cosmic-site-toast').count());
  assert.equal(total,1,'a notification ID produces only one popup across visible same-account tabs');
  await context.close();
  contexts.pop();
 }

 console.log(JSON.stringify({ok:true,liveOrigin:ORIGIN,checks:[
  'deployed page loads V2 runtime',
  'older server-unread account notifications popup on first visit',
  'new achievement and direct message render visible popups',
  'notifications stay visible through tab visibility changes',
  'only × marks account notifications read and dismisses them',
  'Open navigates without consuming an unread notification',
  'changed global notice and new Update News card render popups',
  'hidden-tab notification is retained until return',
  'same-account visible tabs deduplicate a notification'
 ]},null,2));
}finally{
 for(const context of contexts.reverse()){try{await context.close()}catch(_){}}
 await browser.close();
}
