import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
import worker from '../worker.js';

let state={ok:true,global:{}};
const devActions=[];
const fixtureDeveloperPassword='fixture-only-dev-password';
const devLoginAttempts=[];
const commandSource=await fs.readFile('scripts/cosmic-command-center.js','utf8');
const commandCss=commandSource.match(/css\.textContent=`([\s\S]*?)`;/)?.[1];
assert.ok(commandCss,'Command Center fixture uses the actual runtime styles');
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/admin/session'){
    let body='';for await(const chunk of req)body+=chunk;
    devLoginAttempts.push(JSON.parse(body).username);
    const response=await worker.fetch(new Request('https://cosmicv2.v75ultimate.workers.dev'+url.pathname,{method:'POST',body}),{COSMIC_ADMIN_PASSWORD:fixtureDeveloperPassword});
    res.writeHead(response.status,{'Content-Type':'application/json'}).end(await response.text());return;
  }
  if(url.pathname==='/api/admin/site-state'||url.pathname==='/api/admin/global'){
    let raw='';for await(const chunk of req)raw+=chunk;
    let body={};try{body=JSON.parse(raw)}catch{}
    devActions.push({path:url.pathname,action:body.action,auth:req.headers.authorization});
    if(body.action==='global_notice_set')state.global.global_notice={text:body.text,created_at:333};
    if(body.action==='global_notice_clear')delete state.global.global_notice;
    if(body.action==='announcement_set')state.announcement={text:body.text,created_at:Date.now()};
    if(body.action==='announcement_clear')state.announcement=null;
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify(state));return;
  }
  if(url.pathname==='/api/site-state'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(state));return;}
  if(url.pathname==='/pages/lessons/updates.html'){res.end('<html></html>');return;}
  if(url.pathname==='/dev-fixture') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><script defer src="/scripts/cosmic-notification-toasts.js"></script><script defer src="/scripts/cosmic-dev-tools.js"></script>');return;}
  if(url.pathname==='/mode-fixture') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><script src="/settings/color-mode.js"></script><style>'+commandCss+'</style><div class="cc-shell"><section class="cc-panel"><button class="cc-btn">Example</button></section></div>');return;}
  if(url.pathname==='/fixture') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Fixture</title><script defer src="/scripts/cosmic-notification-toasts.js"></script>');return;}
  if(url.pathname==='/cloak'||url.pathname==='/entry-cloak') {res.end('<iframe id="'+(url.pathname==='/cloak'?'cosmic-frame':'cosmic-entry-frame')+'" src="/fixture" style="width:100%;height:600px"></iframe>');return;}
  if(url.pathname==='/blocked-fixture'||url.pathname==='/gate-fixture') {
    const body=url.pathname==='/blocked-fixture'?'<html data-notification-scope="blocked"><body>Study or ban</body>':'<div id="password-gate">Entry gate</div>';
    res.setHeader('Content-Type','text/html');res.end('<!doctype html>'+body+'<script defer src="/scripts/cosmic-notification-toasts.js"></script>');return;
  }
  const file=path.resolve('.','.'+url.pathname);
  if(!file.startsWith(process.cwd()+path.sep)){res.writeHead(403).end();return;}
  try {const data=await fs.readFile(file);res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
try {
 const ctx=await browser.newContext({viewport:{width:1200,height:800}});
 // Keep account/admin scripts out of this isolated fixture. Real settings engine/UI run.
 const routeFixture=route=>{const u=new URL(route.request().url());if(u.origin!==origin || (u.pathname.startsWith('/scripts/')&&!u.pathname.endsWith('/cosmic-notification-toasts.js')&&!u.pathname.endsWith('/cosmic-chat.js')&&!u.pathname.endsWith('/cosmic-dev-tools.js')))return route.abort();return route.continue();};
 await ctx.route('**/*',routeFixture);
 const settings=await ctx.newPage();await settings.goto(origin+'/settings/settings.html');
 await settings.waitForFunction(()=>!!window.CosmicSettings);
 assert.equal(await settings.locator('#colorModeSelect').inputValue(),'dark');
 assert.equal(await settings.locator('html').getAttribute('data-cosmic-color-mode'),'dark');
 const command=await ctx.newPage();await command.goto(origin+'/mode-fixture');
 const chat=await ctx.newPage();await chat.goto(origin+'/chat.html');
 assert.equal(await command.locator('html').getAttribute('data-cosmic-color-mode'),'dark');
 assert.equal(await chat.locator('body').getAttribute('data-chat-theme'),'light');
 await settings.locator('#colorModeSelect').selectOption('light');
 await command.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
 await chat.waitForFunction(()=>document.body.dataset.chatTheme==='light');
 assert.equal(await command.locator('.cc-panel').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(249, 252, 255)');
 const apps=await ctx.newPage();await apps.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await apps.goto(origin+'/apps/apps.html');await apps.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
 assert.equal(await apps.locator('#search').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(249, 252, 255)');
 const music=await ctx.newPage();await music.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
 await music.goto(origin+'/music/index.html');await music.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
 assert.equal(await music.locator('.hero, #music-import').count(),0,'Music opens directly to search without a banner or import form');
 assert.ok(await music.locator('#search').isVisible());
 assert.equal(await music.locator('#search').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(246, 251, 254)');
 const youtube=await ctx.newPage();await youtube.goto(origin+'/youtube/youtube.html');
 await youtube.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
 assert.equal(await youtube.locator('#youtubeApp').evaluate(e=>getComputedStyle(e).getPropertyValue('--yt-bg').trim()),'#eef4fa');
 const contrast=async locator=>locator.evaluate(el=>{
   const style=getComputedStyle(el),parse=value=>(value.match(/[\d.]+/g)||[]).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
   const lum=v=>.2126*v[0]+.7152*v[1]+.0722*v[2],a=lum(parse(style.color)),b=lum(parse(style.backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
 });
 assert.ok(await contrast(command.locator('.cc-btn'))>=4.5,'Command Center controls have readable contrast');
 assert.ok(await contrast(apps.locator('#search'))>=4.5,'Apps search has readable contrast');
 assert.ok(await contrast(music.locator('#search'))>=4.5,'Music search has readable contrast');
 // Exercise the real protected Entry and Games markup with mock account APIs.
 const catalogCtx=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
 await catalogCtx.route('https://**',route=>route.abort());
 await catalogCtx.route('**/api/**',route=>route.fulfill({json:{ok:true,items:[],preferred_name:'LightTest',profile:{username:'TheDevilAngel'},global:{},notifications:[]},headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true'}}));
 await catalogCtx.addInitScript(()=>{
   localStorage.setItem('cosmic-color-mode','light');
   localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
   localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
 });
 const catalog=await catalogCtx.newPage();
 const catalogUrl=origin+'/pages/lessons/lessons.html';
 await catalog.goto(catalogUrl);
 await catalog.locator('#pass-field').waitFor();
 await catalog.waitForFunction(()=>getComputedStyle(document.querySelector('.password-card')).backgroundColor==='rgb(249, 252, 255)');
 assert.ok(await contrast(catalog.locator('#pass-field'))>=4.5,'light Entry field has readable contrast');
 assert.ok(await contrast(catalog.locator('#password-gate .play-btn'))>=4.5,'light Entry action has readable contrast');
 assert.equal(await catalog.locator('#site-content').isVisible(),false,'light styling does not reveal the protected catalog');
 for(const width of [1366,390,320]){
   await catalog.setViewportSize({width,height:768});
   assert.ok(await catalog.locator('.calculus-overview').evaluate(node=>node.getBoundingClientRect().right<=innerWidth),'Entry overview fits the viewport');
   assert.ok(await catalog.locator('.calculus-unit-grid').evaluate(node=>node.scrollWidth<=node.clientWidth),'Entry tiles stay within their grid');
 }
 if(process.env.COSMIC_APPEARANCE_SCREENSHOTS){await fs.mkdir('.cache',{recursive:true});await catalog.setViewportSize({width:1366,height:768});await catalog.screenshot({path:'.cache/cosmic-light-entry.png'});}
 await catalog.locator('#pass-field').focus();
 assert.equal(await catalog.locator('#pass-field').evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
 await catalog.evaluate(()=>{sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');});
 await catalog.setViewportSize({width:1366,height:768});
 await catalog.reload();
 await catalog.locator('.game-card').first().waitFor({state:'visible',timeout:15000});
 await catalog.locator('#cosmic-profile-slot #cosmic-account').waitFor();
 const heading=catalog.locator('#top-bar .brand'),profile=catalog.locator('#cosmic-account');
 assert.ok((await profile.boundingBox()).x>=(await heading.boundingBox()).x+(await heading.boundingBox()).width,'profile sits beside the brand rather than overlapping it');
 assert.equal(await profile.evaluate(el=>getComputedStyle(el).position),'static');
 assert.equal(await catalog.locator('#top-bar .brand h1').evaluate(el=>getComputedStyle(el).textShadow),'none');
 assert.equal(await catalog.locator('#cosmic-platform-tools button').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(249, 252, 255)');
 assert.ok(await contrast(catalog.locator('#cosmic-friends-activity'))>=4.5,'Friends Activity is readable on a light surface');
 assert.equal(await catalog.locator('#cosmic-friends-activity .cosmic-tool').first().evaluate(el=>getComputedStyle(el).boxShadow),'none');
 if(process.env.COSMIC_APPEARANCE_SCREENSHOTS)await catalog.screenshot({path:'.cache/cosmic-light-games.png'});
 await profile.click();
 await catalog.locator('#cosmic-account-modal').waitFor({state:'visible'});
 await catalog.locator('#cosmic-account-modal [data-close]').click();
 await catalog.setViewportSize({width:320,height:768});
 assert.ok(await catalog.locator('#top-bar').evaluate(el=>el.scrollWidth<=el.clientWidth),'mobile header wraps without overflow');
 await catalog.evaluate(()=>{localStorage.setItem('cosmic-color-mode','dark');window.CosmicColorMode.refresh();});
 await catalog.waitForFunction(()=>getComputedStyle(document.querySelector('#cosmic-account')).position==='fixed');
 assert.notEqual(await catalog.locator('#top-bar .brand h1').evaluate(el=>getComputedStyle(el).textShadow),'none','dark mode retains its existing visual style');
 await catalog.evaluate(()=>{localStorage.setItem('cosmic-color-mode','light');window.CosmicColorMode.refresh();});
 for(const [url,selector] of [
   ['/cosmic-studio.html','#studio-music-install .primary'],['/cosmic-platform.html','.hero'],
   ['/cosmic-features.html','.intro'],['/cosmic-repair.html','.intro'],
   ['/offline.html','.card'],['/apps/cosmic-cloud-gaming/index.html','.player'],
   ['/apps/cosmic-mail/index.html','.auth-card'],['/apps/cosmic-pr-xy/index.html','.cn-header']
 ]){
   await catalog.goto(origin+url);
   await catalog.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light'&&getComputedStyle(document.body).backgroundColor==='rgb(238, 244, 250)');
   assert.ok(await contrast(catalog.locator(selector).first())>=4.5,url+' has readable light surfaces');
 }
 await catalogCtx.close();
 await apps.close();await music.close();await youtube.close();
 assert.equal(await settings.locator('html').getAttribute('data-cosmic-color-mode'),'light');
 assert.equal(await settings.locator('.setting-section').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(249, 252, 255)');
 const other=await ctx.newPage();await other.goto(origin+'/settings/settings.html');await other.waitForFunction(()=>!!window.CosmicSettings);
 assert.equal(await other.locator('#colorModeSelect').inputValue(),'light');
 await settings.locator('#colorModeSelect').selectOption('dark');
 await other.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='dark');
 assert.equal(await other.locator('#colorModeSelect').inputValue(),'dark');
 assert.equal(await chat.locator('body').getAttribute('data-chat-theme'),'light','Chat stays light when Cosmic switches to dark');
 await settings.locator('#colorModeSelect').selectOption('light');
 await settings.locator('#resetCustomizationBtn').click();
 assert.equal(await settings.locator('#colorModeSelect').inputValue(),'dark');
 await command.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='dark');
 await chat.waitForFunction(()=>document.body.dataset.chatTheme==='light');
 await settings.close();await other.close();await command.close();await chat.close();
 {
   const scheduled=await browser.newContext({timezoneId:'America/New_York'});
   await scheduled.route('**/*',routeFixture);
   const settings=await scheduled.newPage();await settings.goto(origin+'/settings/settings.html');
   const other=await scheduled.newPage();await other.goto(origin+'/settings/settings.html');
   const command=await scheduled.newPage();await command.goto(origin+'/mode-fixture');
   const chat=await scheduled.newPage();await chat.goto(origin+'/chat.html');
   // 06:59 local, not UTC: verify both transitions, active cross-tab updates,
   // persistence and a schedule that spans midnight.
   const scheduledPages=[settings,other,command];
   await settings.clock.install({time:new Date('2026-12-01T11:59:00Z')});
   await settings.clock.pauseAt(new Date('2026-12-01T11:59:30Z'));
   await settings.locator('#colorModeSelect').selectOption('scheduled');
   assert.equal(await settings.locator('#lightModeTime').inputValue(),'07:00');
   assert.equal(await settings.locator('#darkModeTime').inputValue(),'19:00');
   await other.waitForFunction(()=>document.querySelector('#colorModeSelect').value==='scheduled');
   await settings.clock.runFor(30000);
   for(const p of scheduledPages)await p.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
   assert.equal(await chat.locator('body').getAttribute('data-chat-theme'),'light');
   await settings.clock.fastForward(12*60*60*1000);
   for(const p of scheduledPages)await p.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='dark');
   assert.equal(await chat.locator('body').getAttribute('data-chat-theme'),'light','Chat stays light after the scheduled dark transition');
   await settings.locator('#lightModeTime').fill('19:00');
   assert.match(await settings.locator('#colorScheduleStatus').textContent(),/two different/);
   await settings.locator('#lightModeTime').fill('18:00');
   await settings.locator('#darkModeTime').fill('06:00');
   await other.waitForFunction(()=>document.querySelector('#darkModeTime').value==='06:00');
   await command.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
   await other.reload();
   assert.equal(await other.locator('#lightModeTime').inputValue(),'18:00');
   await other.clock.fastForward(9*60*60*1000);
   await other.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='light');
   await other.clock.fastForward(2*60*60*1000);
   await other.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='dark');
   await settings.locator('#resetCustomizationBtn').click();
   assert.equal(await settings.locator('#colorModeSelect').inputValue(),'dark');
   assert.equal(await settings.evaluate(()=>localStorage.getItem('cosmic-color-schedule')),null);
   await scheduled.close();
 }

 const page=await ctx.newPage();await page.goto(origin+'/fixture');
 await page.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__);
 const update=async(p,global)=>p.evaluate(global=>window.dispatchEvent(new CustomEvent('cosmic-site-state-updated',{detail:{ok:true,global}})),global);
 const message='<img src=x onerror=alert(1)> Hello';
 const first={global_notice:{text:message,created_at:101},site_banner:{text:'Another notification',created_at:101}};
 await update(page,first);
 const banner=page.locator('#cosmic-global-notice-banner');await banner.waitFor();
 assert.equal(await banner.locator('.cosmic-global-notice-text').textContent(),message);
 assert.equal(await banner.locator('img').count(),0);
 const box=await banner.boundingBox();assert.equal(box.x,14);assert.equal(box.width,1172);
 const small=await page.locator('.cosmic-site-toast').first().boundingBox();assert.ok(small.y>=box.y+box.height,'other toasts remain visible below the banner');
 const tab=await ctx.newPage();state={ok:true,global:first};await tab.goto(origin+'/fixture');await tab.locator('#cosmic-global-notice-banner').waitFor();
 await banner.getByRole('button',{name:'Dismiss global notice'}).click();
 await tab.waitForFunction(()=>!document.querySelector('#cosmic-global-notice-banner'));
 await page.reload();await page.waitForTimeout(1200);assert.equal(await page.locator('#cosmic-global-notice-banner').count(),0);
 const second={global_notice:{text:'New notice',created_at:102}};
 await update(page,second);await page.locator('#cosmic-global-notice-banner').waitFor();
 assert.equal(await page.locator('.cosmic-global-notice-text').textContent(),'New notice');
 await update(page,{});await page.waitForFunction(()=>!document.querySelector('#cosmic-global-notice-banner'));
 // Developer commands execute against a disposable fake server, never production.
 await page.close();await tab.close();state={ok:true,global:{}};
 const dev=await ctx.newPage();await dev.addInitScript(()=>{
   localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'thedevilangel',account_token:'fixture-only'}));
 });
 await dev.goto(origin+'/dev-fixture');await dev.waitForFunction(()=>!!window.CosmicDevTools);
 await dev.setViewportSize({width:375,height:700});
 const devPanel=dev.locator('#cosmic-dev-panel');
 assert.equal(await devPanel.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(5, 12, 18, 0.97)');
 await dev.evaluate(()=>{document.documentElement.dataset.cosmicColorMode='light';});
 await dev.getByRole('button',{name:'Open Cosmic developer commands'}).click();
 // The long announcement description must wrap inside its button, not spill onto the next action.
 const announcement=devPanel.getByRole('button',{name:/^\/announcement/});
 assert.deepEqual(await announcement.evaluate(command=>{
   const panel=command.closest('#cosmic-dev-panel'),description=command.querySelector('small');
   return [getComputedStyle(panel).backgroundColor,getComputedStyle(description).color,
     command.getBoundingClientRect().bottom>=description.getBoundingClientRect().bottom,
     panel.getBoundingClientRect().right<=innerWidth];
 }),['rgb(249, 252, 255)','rgb(65, 93, 115)',true,true]);
 await dev.getByRole('button',{name:'Close developer commands'}).click();
 dev.on('dialog',async dialog=>{if(dialog.type()==='prompt')await dialog.accept(fixtureDeveloperPassword);else await dialog.dismiss();});
 await dev.evaluate(()=>window.CosmicDevTools.runCommand('/globalnotice','actual message'));
 assert.deepEqual(devLoginAttempts,['thedevilangel']);
 await dev.locator('#cosmic-global-notice-banner').waitFor();
 assert.equal(await dev.locator('.cosmic-global-notice-text').textContent(),'actual message');
 await dev.evaluate(()=>window.CosmicDevTools.runCommand('/clearnotice'));
 await dev.waitForFunction(()=>!document.getElementById('cosmic-global-notice-banner'));
 const commands=[
  ['/announcement','Hello','announcement_set'],['/announcement','clear','announcement_clear'],
  ['/sitebanner','Hello','site_banner_set'],['/sitebanner','clear','site_banner_clear'],
  ['/globalmessage','Hello','global_message_set'],['/broadcast','Hello','broadcast_set'],
  ['/globalbadge','Hello','global_badge_set'],['/sitemode','maintenance','sitemode_set'],
  ['/globalrefresh','','global_refresh'],['/sync','','sync_signal'],['/gameannounce','Test game | Hello','gameannounce_set'],
  ['/blacklist','Test','blacklist_toggle'],['/disablegame','Test','disabled_game_toggle'],
  ['/enablegame','Test','disabled_game_enable'],['/unfeature','Test','unfeature'],
  ['/spotlight','Test','spotlight_set'],['/globaltheme','nebula','global_theme_set'],
  ['/countdown','5 Hello','countdown_set'],['/event','Test Hello','event_set'],
  ['/eventmessage','Hello','event_message'],['/eventtimer','5','event_timer'],['/endevent','','event_end'],
  ['/featuredrotate','','featured_rotate'],['/maintenance','Hello','maintenance_toggle'],['/feature','Test','feature_toggle'],['/clearall','','clearall'],
  ['/account','Test','account'],['/online','','online'],['/gamecount','','gamecount'],['/healthcheck','','healthcheck']
 ];
 for(const [command,args,action] of commands){
   const before=devActions.length;
   await dev.evaluate(([c,a])=>window.CosmicDevTools.runCommand(c,a),[command,args]);
   assert.equal(devActions.length,before+1,command+' sends one request');
   assert.equal(devActions.at(-1).action,action,command+' routes to its matching operation');
   assert.ok(devActions.at(-1).auth?.startsWith('Bearer '),command+' sends the developer session');
 }
 await dev.evaluate(async()=>{await window.CosmicDevTools.runCommand('/zoom','120');await window.CosmicDevTools.runCommand('/resetfx');});
 await dev.close();
 state={ok:true,global:second};const cloak=await ctx.newPage();await cloak.goto(origin+'/cloak');
 const frame=cloak.frameLocator('#cosmic-frame');await frame.locator('#cosmic-global-notice-banner').waitFor();
 assert.equal(await frame.locator('.cosmic-global-notice-text').textContent(),'New notice');
 await cloak.evaluate(()=>sessionStorage.setItem('cosmicDeveloperTokenV1',btoa(JSON.stringify({exp:Date.now()+600000}))+'.fixture'));
 await frame.locator('body').evaluate(el=>{const nested=document.createElement('iframe');nested.id='nested-dev';nested.src='/dev-fixture';el.appendChild(nested);});
 const nested=frame.frameLocator('#nested-dev');
 await nested.locator('#cosmic-dev-fab').waitFor();
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/globalnotice','nested command notice'));
 await frame.locator('.cosmic-global-notice-text').waitFor();
 await cloak.waitForFunction(()=>document.querySelector('#cosmic-frame')?.contentDocument?.querySelector('.cosmic-global-notice-text')?.textContent==='nested command notice');
 const ordinaryTab=await ctx.newPage();await ordinaryTab.goto(origin+'/fixture');
 const entryCloak=await ctx.newPage();await entryCloak.goto(origin+'/entry-cloak');
 const blocked=await ctx.newPage();await blocked.goto(origin+'/blocked-fixture');
 const gatePage=await ctx.newPage();await gatePage.goto(origin+'/gate-fixture');
 const entryFrame=entryCloak.frameLocator('#cosmic-entry-frame');
 for(const surface of [ordinaryTab,entryFrame])await surface.locator('[data-notice-kind="global_notice"]').waitFor();
 assert.equal(await nested.locator('#cosmic-global-notice-banner').count(),0,'ordinary nested frame does not duplicate the banner');
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/announcement','Live <strong>not HTML</strong>'));
 for(const surface of [frame,ordinaryTab,entryFrame]){
   const live=surface.locator('[data-notice-kind="announcement"]');await live.waitFor();
   assert.equal(await live.locator('.cosmic-global-notice-text').textContent(),'Live <strong>not HTML</strong>');
   assert.equal(await live.locator('.cosmic-global-notice-heading').textContent(),'Live Announcement');
   assert.equal(await live.locator('.cosmic-global-notice-text strong').count(),0);
   assert.equal(await surface.locator('[data-notice-kind="global_notice"] .cosmic-global-notice-text').textContent(),'nested command notice');
 }
 for(const surface of [blocked,gatePage])assert.equal(await surface.locator('#cosmic-global-notice-banner').count(),0);
 await gatePage.locator('#password-gate').evaluate(el=>el.style.display='none');
 await gatePage.locator('[data-notice-kind="global_notice"]').waitFor();
 await gatePage.locator('#password-gate').evaluate(el=>el.style.display='grid');
 await gatePage.locator('#cosmic-global-notice-banner').waitFor({state:'detached'});
 await ordinaryTab.evaluate(()=>{const worksheet=document.createElement('div');worksheet.id='calculus-study-sheet';document.body.appendChild(worksheet);});
 await ordinaryTab.locator('#cosmic-global-notice-banner').waitFor({state:'detached'});
 await ordinaryTab.evaluate(()=>{document.getElementById('calculus-study-sheet').remove();});
 await ordinaryTab.locator('[data-notice-kind="announcement"]').waitFor();
 const late=await ctx.newPage();await late.goto(origin+'/fixture');
 await late.locator('.cosmic-global-notice-text').waitFor();
 assert.equal(await late.locator('.cosmic-global-notice-text').textContent(),'nested command notice','later visits see persistent notice only');
 await late.close();
 await entryFrame.getByRole('button',{name:'Dismiss live announcement'}).click();
 for(const surface of [frame,ordinaryTab,entryFrame]){
   await surface.locator('[data-notice-kind="announcement"]').waitFor({state:'detached'});
   await surface.locator('[data-notice-kind="global_notice"]').waitFor();
 }
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/announcement','Another live announcement'));
 await entryFrame.locator('[data-notice-kind="announcement"]').waitFor();
 await entryFrame.getByRole('button',{name:'Dismiss global notice'}).click();
 for(const surface of [frame,ordinaryTab,entryFrame]){
   await surface.locator('[data-notice-kind="global_notice"]').waitFor({state:'detached'});
   await surface.locator('[data-notice-kind="announcement"]').waitFor();
 }
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/announcement','clear'));
 await frame.locator('#cosmic-global-notice-banner').waitFor({state:'detached'});
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/globalnotice','Restored notice'));
 await frame.locator('[data-notice-kind="global_notice"]').waitFor();
 await ordinaryTab.locator('[data-notice-kind="global_notice"]').waitFor();
 await ordinaryTab.evaluate(()=>{window.__COSMIC_SITE_BANNED__=true;const panel=document.createElement('section');panel.id='cosmic-permanent-site-ban';document.body.replaceChildren(panel);});
 await ordinaryTab.locator('#cosmic-global-notice-banner').waitFor({state:'detached'});
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/announcement','Not for blocked pages'));
 await frame.locator('[data-notice-kind="announcement"]').waitFor();
 assert.equal(await ordinaryTab.locator('#cosmic-global-notice-banner').count(),0,'client ban cannot mount a new banner');
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/announcement','clear'));
 await nested.locator('body').evaluate(()=>window.CosmicDevTools.runCommand('/clearnotice'));
 await frame.locator('#cosmic-global-notice-banner').waitFor({state:'detached'});
 await ctx.close();console.log('Local Chromium: scheduled and manual settings/Command Center/Chat mode, notice lifecycle, nested cloak relay and mocked developer command routes passed.');
} finally {await browser.close();server.close();}
