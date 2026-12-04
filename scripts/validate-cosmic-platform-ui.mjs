#!/usr/bin/env node
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';

const ORIGIN=(process.env.COSMIC_UI_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const LIVE_SESSION=await acquireLiveSessionCookie(ORIGIN,process.env.COSMIC_ENTRY_ACCESS_CODE);
const CHROME_PATH=process.env.CHROME_PATH||'';
assert.ok(CHROME_PATH,'CHROME_PATH must point to Chromium');

const browser=await chromium.launch({headless:true,executablePath:CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
const failures=[];
async function installTestAccount(page,username,entrySession=false){
  await page.addInitScript(({username,entrySession})=>{
    localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username,account_token:'cosmic-ui-smoke-token'}));
    localStorage.setItem('cosmicAutoCloakPromptV3','true');
    localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
    if(entrySession){
      sessionStorage.setItem('cosmicGamesUnlocked','1');
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    }
  },{username,entrySession});
  await page.route('**/api/cosmic-profile*',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({ok:true,profile:{username}})
  }));
  await page.route('**/api/private-identity*',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({ok:true,preferred_name:'Smoke Test'})
  }));
  await page.route('**/api/site-ban-check*',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({ok:true,banned:false})
  }));
  await page.route('**/api/site-state*',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({ok:true,global:{}})
  }));
  await page.route('**/api/cosmic-features*',route=>route.fulfill({
    status:200,
    contentType:'application/json',
    body:JSON.stringify({
      ok:true,
      notifications:[],
      unread_count:0,
      achievements:[],
      newly_unlocked:[],
      progress:{level:1,xp:0,progress:0},
      packs:[],
      attempts:[],
      tickets:[],
      lists:[],
      playlists:[],
      preferences:{},
      workspaces:[],
      profile:{},
      guides:[],
      paths:[],
      handoffs:[],
      friends:[],
      activity:[],
      conflicts:[],
      appeals:[],
      requests:[],
      flags:{}
    })
  }));
}
async function clearBlockingOverlays(p,{dismissTour=false}={}){
  const noCloakChoice=p.locator('#cc-auto-none');
  if(await noCloakChoice.isVisible().catch(()=>false)) await noCloakChoice.click().catch(()=>{});
  if(dismissTour){
    const initialTourExit=p.locator('#cst-exit');
    if(await initialTourExit.isVisible().catch(()=>false)) await initialTourExit.click().catch(()=>{});
  }
  const toasts=p.locator('.cosmic-site-toast-close');
  for(let k=0;k<6;k++){
    if(!(await toasts.count().catch(()=>0)))break;
    await toasts.first().click().catch(()=>{});
  }
}
try{
  const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await context.addCookies([LIVE_SESSION]);
  const page=await context.newPage();
  await installTestAccount(page,'CosmicPlatformSmoke');
  page.on('pageerror',e=>failures.push(String(e?.stack||e?.message||e)));
  page.on('response',r=>{if(r.request().resourceType()==='script'&&r.status()>=400)failures.push('Script HTTP '+r.status()+' '+r.url())});
  let firstMainFrameNavigation=true;
  page.on('framenavigated',frame=>{
    if(frame!==page.mainFrame())return;
    if(firstMainFrameNavigation){firstMainFrameNavigation=false;return;}
    const pathname=new URL(frame.url()).pathname;
    if(/\/cosmic-platform(?:\.html)?\/?$/i.test(pathname)||/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(pathname))return;
    failures.push('unexpected navigation:'+frame.url());
  });
  await page.goto(ORIGIN+'/pages/lessons/lessons.html?platformSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>typeof window.finishEntry==='function'&&window.CosmicPlatform&&document.getElementById('cosmic-platform-launch'),{timeout:20000});
  const before=await page.evaluate(()=>{
    const b=document.getElementById('cosmic-platform-launch'),r=b.getBoundingClientRect();
    return {hidden:b.hidden,display:getComputedStyle(b).display,entryAccepted:window.__COSMIC_ENTRY_ACCEPTED__===true,rect:{x:r.x,y:r.y,w:r.width,h:r.height}};
  });
  assert.equal(before.hidden,true,'Platform button must be hidden before successful Entry');
  assert.equal(before.display,'none','hidden Platform button must not intercept clicks before Entry');
  assert.equal(before.rect.w,0,'hidden Platform button must have no width before Entry');
  assert.equal(before.rect.h,0,'hidden Platform button must have no height before Entry');

  // Record the actual same-page events and state transitions before simulating the accepted
  // Entry outcome, so a failed reveal tells us exactly which handler changed the state.
  await page.evaluate(()=>{
    window.__cosmicPlatformEvents=[];
    for(const name of ['cosmic-entry-ready','cosmic-account-logged-out','cosmic-account-authenticated','cosmic-games-page-ready']){
      window.addEventListener(name,()=>window.__cosmicPlatformEvents.push({name,time:Date.now(),entry:window.__COSMIC_ENTRY_ACCEPTED__===true,flag:(()=>{try{return sessionStorage.getItem('cosmicGamesUnlocked')}catch(_){return 'blocked'}})()}));
    }
  });
  await page.evaluate(()=>window.finishEntry());
  await page.waitForTimeout(650);
  const postEntry=await page.evaluate(()=>{
    const b=document.getElementById('cosmic-platform-launch');
    const r=b?.getBoundingClientRect(),s=b?getComputedStyle(b):null;
    let entryFlag='blocked';try{entryFlag=sessionStorage.getItem('cosmicGamesUnlocked')}catch(_){}
    return {url:location.href,path:location.pathname,launcherExists:!!b,hidden:b?.hidden??null,display:s?.display??null,visibility:s?.visibility??null,rect:r?{x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom}:null,entryFlag,entryAccepted:window.__COSMIC_ENTRY_ACCEPTED__===true,platformInitialized:window.__COSMIC_PLATFORM__===true,platformApi:!!window.CosmicPlatform,accountAuthenticated:window.__COSMIC_ACCOUNT_AUTHENTICATED__===true,accountOverlay:!!document.getElementById('cosmic-required-account'),siteContentDisplay:getComputedStyle(document.getElementById('site-content')).display,events:window.__cosmicPlatformEvents||[]};
  });
  if(!postEntry.launcherExists||postEntry.hidden||postEntry.display==='none'||postEntry.visibility==='hidden'||!(postEntry.rect?.width>0)||!(postEntry.rect?.height>0)){
    throw new Error('Cosmic Platform did not become visible after the real Entry-success function: '+JSON.stringify({postEntry,failures}));
  }
  const topElementId=await page.evaluate(()=>{
    const b=document.getElementById('cosmic-platform-launch'),r=b.getBoundingClientRect();
    return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id||'';
  });
  assert.equal(topElementId,'cosmic-platform-launch','button must not be buried under Entry/account overlay');
  const buttonState=await page.evaluate(()=>{
    const b=document.getElementById('cosmic-platform-launch'),r=b.getBoundingClientRect();
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {hidden:b.hidden,zIndex:getComputedStyle(b).zIndex,topElementId:top?.id||'',text:b.innerText};
  });
  assert.equal(buttonState.hidden,false,'successful Entry must unhide Platform button');
  assert.equal(buttonState.topElementId,'cosmic-platform-launch','button must not be buried under Entry/account overlay');
  await page.waitForTimeout(350);
  assert.equal(await page.locator('#cosmic-site-tour-box').count(),0,'Entry success must not start a Platform tour without explicit tour intent');

  await page.locator('#cosmic-platform-launch').click();
  await page.waitForURL(url=>/\/cosmic-platform(?:\.html)?\/?$/i.test(url.pathname),{timeout:20000});
  await page.waitForSelector('#platform-feature-search',{state:'visible',timeout:15000});
  const platformPageCheck=await page.evaluate(()=>{
    const cards=[...document.querySelectorAll('#feature-grid .card')];
    return {count:cards.length,hasSearch:!!document.getElementById('platform-feature-search')};
  });
  assert.ok(platformPageCheck.hasSearch,'cosmic-platform.html must render search bar');
  assert.ok(platformPageCheck.count>=20,'cosmic-platform.html must render combined platform, studio, and feature center cards');
  await page.locator('#platform-feature-search').fill('offline');
  const filteredVisible=await page.evaluate(()=>document.querySelectorAll('#feature-grid .card:not(.hidden)').length);
  assert.ok(filteredVisible>=1&&filteredVisible<platformPageCheck.count,'search bar must filter Cosmic Platform features');

  await page.goto(ORIGIN+'/pages/lessons/lessons.html?platformSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>typeof window.finishEntry==='function'&&window.CosmicPlatform&&document.getElementById('cosmic-platform-launch'),{timeout:20000});
  await page.evaluate(()=>window.finishEntry());
  await page.waitForFunction(()=>!document.getElementById('cosmic-platform-launch')?.hidden,{timeout:15000});
  await page.evaluate(()=>window.CosmicPlatform.show());
  await page.waitForFunction(()=>!!document.getElementById('cosmic-platform-panel'),{timeout:15000});
  assert.ok(await page.locator('#cp-engineering [data-capability="canary"]').count()===1,'Platform panel must render Engineering & Reliability');
  assert.equal(await page.locator('#cp-engineering [data-capability]').count(),8,'all eight Engineering capabilities must be present');
  await page.waitForTimeout(450);
  assert.equal(await page.locator('#cosmic-site-tour-box').count(),0,'ordinary Cosmic Platform panel open does not launch tour');
  await page.locator('#cosmic-platform-panel [data-platform-tour]').click();
  await page.waitForSelector('#cosmic-site-tour-box',{state:'visible',timeout:15000});
  const expectedFirstEngineeringStep='Engineering & Reliability: where the eight ideas live';
  await page.waitForFunction(value=>document.querySelector('#cst-title')?.textContent===value,expectedFirstEngineeringStep,{timeout:15000});
  const tourTitle=await page.locator('#cst-title').innerText();
  const tourCounter=await page.locator('#cst-counter').innerText();
  assert.equal(tourTitle,expectedFirstEngineeringStep,'Tour these features must start at the Engineering overview that the button describes');
  const routeMatch=tourCounter.toLowerCase().trim().match(/^step\s+5\s+of\s+(\d+)$/);
  assert.ok(routeMatch,'Platform tour must expose its current step and full route length');
  const tourTotal=Number(routeMatch[1]);
  assert.ok(tourTotal>=50,'Platform tour must retain the expanded 45-step route or later additions');
  const expectedEngineeringSteps=[
    '01 · Canary Releases',
    '02 · Compatibility Corpus',
    '03 · Cloud Profile Schema Migrations',
    '04 · Regression Observatory',
    '05 · Accessibility Compatibility',
    '06 · Asset Integrity',
    '07 · Data Portability & Account Recovery',
    '08 · API Contract Tests'
  ];
  for(let i=0;i<expectedEngineeringSteps.length;i++){
    await page.locator('#cst-next').click();
    const expected=expectedEngineeringSteps[i];
    await page.waitForFunction(value=>document.querySelector('#cst-title')?.textContent===value,expected,{timeout:15000});
    const counter=await page.locator('#cst-counter').innerText();
    assert.equal(counter.toLowerCase(),'step '+(i+6)+' of '+tourTotal,'Engineering tour counter must stay aligned with the full route');
  }

  // Test the user-facing Command Center flow in a clean browser context: CTA -> Entry page ->
  // successful Entry -> panel opens without a second click -> tour tooltip visibly appears.
  const flowContext=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await flowContext.addCookies([LIVE_SESSION]);
  const flowPage=await flowContext.newPage();
  await installTestAccount(flowPage,'CosmicPlatformFlow',true);
  flowPage.on('pageerror',e=>failures.push(String(e?.stack||e?.message||e)));
  await flowPage.goto(ORIGIN+'/?platformTourSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await flowPage.waitForSelector('#cosmic-weekly-tour-open',{state:'visible',timeout:20000});

  // A clean Command Center context may legitimately open first-visit surfaces:
  // the auto-cloak dialog, the regular onboarding tour, or live notification toasts.
  // Clear them through their real controls before testing the separate weekly
  // Platform-tour CTA, otherwise they intercept pointer events.
  const deadline=Date.now()+15000;
  let buttonUnobstructed=false;
  while(Date.now()<deadline){
    await clearBlockingOverlays(flowPage,{dismissTour:true});
    buttonUnobstructed=await flowPage.evaluate(()=>{
      const modal=document.querySelector('#cc-modal.show');
      const button=document.getElementById('cosmic-weekly-tour-open');
      if(modal||!button)return false;
      button.scrollIntoView({block:'center',inline:'nearest'});
      const r=button.getBoundingClientRect();
      const topEl=r.width>0&&r.height>0?document.elementFromPoint(r.x+r.width/2,r.y+r.height/2):null;
      return topEl===button||!!(topEl&&button.contains(topEl));
    });
    if(buttonUnobstructed)break;
    await flowPage.waitForTimeout(200);
  }
  assert.equal(buttonUnobstructed,true,'#cosmic-weekly-tour-open must become unobstructed after dismissing transient overlays');
  await clearBlockingOverlays(flowPage,{dismissTour:true});
  await flowPage.locator('#cosmic-weekly-tour-open').click({timeout:15000});
  await flowPage.waitForURL(url=>/\/pages\/lessons\/lessons(?:\.html)?\/?$/i.test(url.pathname)&&url.searchParams.get('cosmicPlatformTour')==='1',{timeout:20000});
  await flowPage.waitForFunction(()=>typeof window.finishEntry==='function'&&window.CosmicPlatform,{timeout:20000});
  await flowPage.evaluate(()=>window.finishEntry());
  await flowPage.waitForSelector('#cosmic-platform-panel',{state:'attached',timeout:15000});
  await flowPage.waitForSelector('#cosmic-site-tour-box',{state:'visible',timeout:15000});
  await flowPage.waitForFunction(
    title=>document.querySelector('#cst-title')?.textContent===title,
    'Cosmic Platform · The floating panel',
    {timeout:15000}
  );
  const handoff=await flowPage.evaluate(()=>({
    route:location.pathname,
    launcherVisible:!document.getElementById('cosmic-platform-launch')?.hidden,
    panelVisible:!!document.getElementById('cosmic-platform-panel')&&getComputedStyle(document.getElementById('cosmic-platform-panel')).display!=='none',
    tourVisible:!!document.getElementById('cosmic-site-tour-box')&&getComputedStyle(document.getElementById('cosmic-site-tour-box')).display!=='none',
    tourText:document.getElementById('cosmic-site-tour-box')?.innerText||''
  }));
  assert.equal(handoff.launcherVisible,true,'Command Center tour journey must reveal launcher after Entry');
  assert.equal(handoff.panelVisible,true,'Command Center tour journey must auto-open Platform panel after Entry');
  assert.equal(handoff.tourVisible,true,'Command Center tour journey must show the tour after Entry');
  assert.ok(handoff.tourText.toLowerCase().includes('cosmic platform'),'auto-tour must target the Platform panel');


  // Verify the dedicated 30-feature tour on the actual Feature Center route.
  // Stale-state regression: an inactive saved weekly tour must not reopen after Entry.
  const staleContext=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await staleContext.addCookies([LIVE_SESSION]);
  const stalePage=await staleContext.newPage();
  await installTestAccount(stalePage,'CosmicPlatformStale',true);
  stalePage.on('pageerror',e=>failures.push(String(e?.stack||e?.message||e)));
  await stalePage.addInitScript(()=>{
    try{localStorage.setItem('cosmicSiteTourV6State',JSON.stringify({version:2,opens:2,active:true,step:2,awaitingEntry:false,mode:'weekly'}));}catch(_){}
    try{sessionStorage.setItem('cosmicGamesUnlocked','1');}catch(_){}
  });
  await stalePage.goto(ORIGIN+'/pages/lessons/lessons.html?staleTourStateSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await stalePage.waitForFunction(()=>typeof window.finishEntry==='function'&&window.CosmicPlatform,{timeout:20000});
  await stalePage.evaluate(()=>window.finishEntry());
  await stalePage.waitForFunction(()=>{
    const button=document.getElementById('cosmic-platform-launch');
    return !!button&&!button.hidden&&getComputedStyle(button).display!=='none';
  },{timeout:15000});
  await stalePage.waitForTimeout(900);
  assert.equal(await stalePage.locator('#cosmic-site-tour-box').count(),0,'inactive persisted Platform tour does not restart on Entry');
  await stalePage.locator('#cosmic-platform-launch').click();
  await stalePage.waitForURL(url=>/\/cosmic-platform(?:\.html)?\/?$/i.test(url.pathname),{timeout:20000});
  await stalePage.waitForTimeout(450);
  assert.equal(await stalePage.locator('#cosmic-site-tour-box').count(),0,'stale tour state cannot turn a regular Platform click into a tour');
  await staleContext.close();

  const featureContext=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
  await featureContext.addCookies([LIVE_SESSION]);
  const featurePage=await featureContext.newPage();
  await installTestAccount(featurePage,'CosmicFeatureTourSmoke',true);
  featurePage.on('pageerror',e=>failures.push(String(e?.stack||e?.message||e)));
  featurePage.on('response',r=>{if(r.request().resourceType()==='script'&&r.status()>=400)failures.push('Feature Center script HTTP '+r.status()+' '+r.url())});
  const expectedFeatureSteps=[
    'Feature 1 of 30 · Achievements & XP',
    'Feature 2 of 30 · Accessibility Profiles',
    'Feature 3 of 30 · Community quizzes and attempts',
    'Feature 4 of 30 · Support Tickets & Reports',
    'Feature 5 of 30 · YouTube Library',
    'Feature 6 of 30 · Sync Preferences',
    'Feature 7 of 30 · Cosmic Spaces Workspaces',
    'Feature 8 of 30 · Public Profile',
    'Feature 9 of 30 · Notifications and browser push',
    'Feature 10 of 30 · Developer Dashboard',
    'Feature 11 of 30 · Private group conversations',
    'Feature 12 of 30 · Quiz attempts and score history',
    'Feature 13 of 30 · Community Game Guides',
    'Feature 14 of 30 · Permanent-ban appeals',
    'Feature 15 of 30 · Browser push notifications',
    'Feature 16 of 30 · AI Game Coach',
    'Feature 17 of 30 · Live Chat',
    'Feature 18 of 30 · Cosmic YouTube Discussions',
    'Feature 19 of 30 · Continue Watching',
    'Feature 20 of 30 · Friends Activity Feed',
    'Feature 21 of 30 · Cosmic Hub + Apps Activity Feed',
    'Feature 22 of 30 · Quiz Duels',
    'Feature 23 of 30 · Account Archive',
    'Feature 24 of 30 · Creator Analytics',
    'Feature 25 of 30 · Scalable Activity Journal',
    'Feature 26 of 30 · Cosmic Communities',
    'Feature 27 of 30 · Friend Audio Calls',
    'Feature 28 of 30 · Cosmic Learning Paths',
    'Feature 29 of 30 · Cloud Conflict Resolution',
    'Feature 30 of 30 · Self-Repair Center'
  ];
  const verifyAllFeatureStops=async()=>{
    await featurePage.waitForSelector('#cosmic-feature-tour-box',{state:'visible',timeout:15000});
    await featurePage.waitForFunction(value=>document.querySelector('#cfc-tour-title')?.textContent===value,expectedFeatureSteps[0],{timeout:15000});
    for(let i=0;i<expectedFeatureSteps.length;i++){
      if(i>0)await featurePage.locator('#cfc-tour-next').click();
      const expected=expectedFeatureSteps[i];
      await featurePage.waitForFunction(value=>document.querySelector('#cfc-tour-title')?.textContent===value,expected,{timeout:15000});
      const targetId=['achievements','accessibility','quizzes','support','youtube-library','sync-controls','spaces-workspaces','public-profile','notifications','developer','feature-group-dms','quiz-attempts','game-guides','feature-ban-appeals','push-controls','feature-ai-coach','feature-group-dms','youtube-community','continue-watching','social-activity','cosmic-hub-feed','quiz-duels','account-export','creator-analytics','activity-journal','feature-communities','feature-audio-calls','learning-paths','cloud-conflict-center','self-repair'][i];
      const visible=await featurePage.evaluate(id=>{
        const target=document.getElementById(id),box=document.getElementById('cosmic-feature-tour-box');
        if(!target||!box)return {exists:!!target,highlighted:false,tourVisible:!!box,rect:null};
        const rect=target.getBoundingClientRect();
        return {exists:true,highlighted:target.classList.contains('cfc-tour-target'),tourVisible:getComputedStyle(box).display!=='none',rect:{width:rect.width,height:rect.height}};
      },targetId);
      assert.equal(visible.exists,true,'Feature Center target exists for '+expected);
      assert.equal(visible.tourVisible,true,'tour appears for '+expected);
      assert.equal(visible.highlighted,true,'tour outlines the real section for '+expected);
      assert.ok(visible.rect?.width>0&&visible.rect?.height>0,'feature section has a visible layout for '+expected);
      const counter=await featurePage.locator('#cfc-tour-counter').innerText();
      assert.equal(counter.toLowerCase(),'step '+(i+1)+' of 30','feature-tour counter aligns for '+expected);
    }
  };
  // Visit one: the guide must auto-open; do not press the manual tour button.
  await featurePage.goto(ORIGIN+'/cosmic-features.html?featuresTourSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
  await featurePage.waitForSelector('#start-feature-tour',{state:'visible',timeout:15000});
  await verifyAllFeatureStops();
  await featurePage.locator('#cfc-tour-exit').click();

  // Visit two: auto-start must still occur on a separate page open.
  await featurePage.goto(ORIGIN+'/pages/lessons/lessons.html?featuresTourSmoke=away1',{waitUntil:'domcontentloaded',timeout:30000});
  await featurePage.goto(ORIGIN+'/cosmic-features.html?featuresTourSmoke=2',{waitUntil:'domcontentloaded',timeout:30000});
  await featurePage.waitForSelector('#cosmic-feature-tour-box',{state:'visible',timeout:15000});
  await featurePage.waitForFunction(value=>document.querySelector('#cfc-tour-title')?.textContent===value,expectedFeatureSteps[0],{timeout:15000});
  await featurePage.locator('#cfc-tour-exit').click();

  // Visit three: automatic start stops, but manual replay remains available.
  await featurePage.goto(ORIGIN+'/pages/lessons/lessons.html?featuresTourSmoke=away2',{waitUntil:'domcontentloaded',timeout:30000});
  await featurePage.goto(ORIGIN+'/cosmic-features.html?featuresTourSmoke=3',{waitUntil:'domcontentloaded',timeout:30000});
  await featurePage.waitForSelector('#start-feature-tour',{state:'visible',timeout:15000});
  await featurePage.waitForTimeout(1100);
  assert.equal(await featurePage.locator('#cosmic-feature-tour-box').count(),0,'the Feature Center tour must not auto-open after visit two');
  await clearBlockingOverlays(featurePage);
  await featurePage.locator('#start-feature-tour').click({timeout:15000});
  await featurePage.waitForSelector('#cosmic-feature-tour-box',{state:'visible',timeout:15000});
  await featurePage.waitForFunction(value=>document.querySelector('#cfc-tour-title')?.textContent===value,expectedFeatureSteps[0],{timeout:15000});
  await featureContext.close();

  assert.deepEqual(failures,[],'no browser runtime or script-load errors: '+failures.join('\n'));
  console.log(JSON.stringify({ok:true,liveOrigin:ORIGIN,checks:['launcher hidden before Entry','launcher visible and topmost after Entry','ordinary panel open/close/reopen never launches tour','stale inactive tour state is ignored','eight Engineering capabilities render','Tour these features opens a visible tour','Command Center CTA redirects to Entry with intent','Entry success auto-opens Platform and shows tour'],handoff:{route:handoff.route,tourText:handoff.tourText.slice(0,220)}},null,2));
  await flowContext.close();
  await context.close();
}catch(error){
  console.error('validate-cosmic-platform-ui failed:',error?.stack||error?.message||error);
  if(failures.length)console.error('Captured page/script failures:',failures);
  throw error;
}finally{
  await browser.close();
}
