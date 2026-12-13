#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = path => fs.readFileSync(path, 'utf8');
const worker = read('worker.js');
const toast = read('scripts/cosmic-notification-toasts.js');
const accountGate = read('scripts/cosmic-required-account.js');
const chat = read('chat.html');
const studio = read('cosmic-studio.html');
const features = read('cosmic-features.html');
const featuresScript = read('scripts/cosmic-features.js');
const hub = read('cosmic-hub.html');
const home = read('index.html');
const updates = read('pages/lessons/updates.html');
const lessons = read('pages/lessons/lessons.html');
const deployWorkflow = read('.github/workflows/static.yml');

assert.ok(toast.includes("action:'notifications_list'"), 'polls the shared per-account notification store');
assert.ok(toast.includes("action:'notification_read'")&&toast.includes('onDismiss:()=>{handleAccountNotification(id,a);markRead(id,a);}'), 'only explicit × dismissal marks an account notification read');
assert.ok(toast.includes("t.includes('achievement')") && toast.includes("t.includes('direct_message')"), 'achievement and direct-message notifications get suitable popup handling');
assert.ok(toast.includes("const featureApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features' : location.origin + '/api/cosmic-features'"), 'account notifications use an absolute same-origin API path outside GitHub Pages');
assert.ok(toast.includes('const POLL_EVERY_MS = 120000'), 'account and DM notifications refresh every two minutes while visible');
assert.ok(toast.includes('const PUBLIC_POLL_EVERY_MS = 120000'), 'public global notices refresh every two minutes');
assert.ok(toast.includes('Date.now()-cache.updatedAt<115000'),'shared public state cache allows the two-minute global notice refresh');
const globalsStart=toast.indexOf('function globals(site)');
const globalsEnd=toast.indexOf('async function updates()',globalsStart);
assert.ok(globalsStart>=0&&globalsEnd>globalsStart&&!toast.slice(globalsStart,globalsEnd).includes("['announcement','Announcement'"),'live announcements are not routed through the persistent toast queue');
assert.ok(!featuresScript.includes("addNotice('Live Announcement',site?.announcement)"),'generic announcements are not listed as account notifications in Feature Center');
assert.ok(toast.includes('fetchSharedCosmicSiteState(siteApi)'), 'public notifications share the in-page site-state cache');
const publicPollStart=toast.indexOf('async function pollPublic(siteOverride=null)');
const publicPollEnd=toast.indexOf('async function pollAll()',publicPollStart);
assert.ok(publicPollStart>=0&&publicPollEnd>publicPollStart,'public notice poll must remain directly testable');
const publicPoll=toast.slice(publicPollStart,publicPollEnd);
assert.ok(publicPoll.indexOf('const currentGlobals=globals(site)')<publicPoll.indexOf('const news=await updates()'),
  'global notices are processed before Update News is fetched');
assert.ok(publicPoll.includes('try{\n        const news=await updates()')&&publicPoll.includes('Leave the Update News baseline untouched until that feed is available.'),
  'an Update News outage cannot cancel or hide active global notices');
assert.ok(toast.includes('async function pollPublic(siteOverride=null)')&&toast.includes('pollPublic(snapshot).catch(()=>{})'),
  'Dev Commands state updates are delivered directly to public notice polling');
assert.ok(toast.includes("window.addEventListener('message',event=>")&&
  toast.includes("event.origin!==location.origin")&&
  toast.includes("message?.type!=='cosmic-site-state-updated'")&&
  toast.includes('pollPublic(snapshot).catch(()=>{})'),
  'the top-level notification host accepts immediate state snapshots from same-origin Cosmic iframes');
assert.ok(toast.includes('queuedPublicSiteState')&&toast.includes('if(queued?.ok===true&&active())void pollPublic(queued)'),
  'a state update arriving during another poll is queued instead of being lost');
assert.ok(toast.includes("function showRelayedDevToast(message)") &&
  toast.includes("message?.type==='cosmic-dev-toast'"),
  'the top-level notification host displays command feedback relayed from same-origin iframes');

assert.ok(toast.includes("window.addEventListener('cosmic-account-changed'"), 'account changes trigger immediate notification refresh');
assert.ok(toast.includes("const active = () => document.visibilityState === 'visible'"), 'embedded-game focus cannot suppress visible top-level popups');
assert.ok(toast.includes("!Number(n.read_at||0)"), 'only server-unread notifications are eligible for popups');
assert.ok(toast.includes('handledIds')&&toast.includes("const NOTIFICATION_DISPLAY_VERSION='x-dismiss-v2'")&&toast.includes('baselineIds:[]'), 'first-run polling upgrades legacy baselines and surfaces all server-unread notifications');
assert.ok(toast.includes('function clearTransientToasts()')&&toast.includes("window.addEventListener('pagehide',clearTransientToasts)")&&!toast.includes('else clearTransientToasts()')&&!toast.includes('clearTransientToasts();\n    });'), 'tab visibility changes do not clear active popups; page navigation releases display claims without marking items read');
assert.ok(toast.includes('function claimShared('), 'tabs coordinate temporary display claims without marking notifications read');
assert.ok(!toast.includes('setTimeout(()=>card.remove(),9000)'), 'notification popups do not expire silently under a tab cloak');
assert.ok(toast.includes('window.top !== window.self && !cloakChild') && toast.includes('window.__COSMIC_NOTIFICATION_TOASTS_V2__) return;'), 'runtime refuses duplicate top-level initialization');
assert.ok(toast.includes('window.__COSMIC_NOTIFICATION_TOASTS_V2__ = true;'), 'runtime actually sets the V2 singleton guard');
assert.ok(!toast.includes('window.__COSMIC_NOTIFICATION_TOASTS_V1__ = true;'), 'runtime does not set a different version flag from the one it checks');
assert.ok(toast.includes('return card;'), 'popup rendering reports success so failed displays are not marked seen');
assert.ok(toast.includes('options.actions||[]')&&toast.includes('Allow account creation')&&toast.includes('Block')&&toast.includes('Click × to dismiss this notification.')&&toast.includes('Click × to dismiss this summary.'), 'owner review and overflow toasts remain visible until X is clicked');
assert.ok(toast.includes("action:'account_request_decide'")&&toast.includes("item.type==='account_signup_request'")&&!toast.includes("options.onActionComplete?.();finishToast(key,card);"), 'toast review actions no longer auto-dismiss');
assert.ok(toast.includes("requestStatus==='pending'")&&toast.includes("request_status")&&toast.includes('completeAccountRequestToasts'), 'only pending requests expose actions and duplicate active notifications update together');
assert.ok(featuresScript.includes("details.request_status_message?String(details.request_status_message):''"),'Feature Center explains when an interrupted request is retryable');
const queueStart=features.indexOf('<section id="account-request-queue"');
const devToolsStart=features.indexOf('<div id="dev-tools" class="hide">');
assert.ok(queueStart>=0&&devToolsStart>queueStart,'the account request queue must remain outside the hidden Developer Tools container');
assert.ok(features.includes('account-requests-refresh')&&features.includes('Account creation requests'),'the Feature Center has a dedicated, manually refreshable account request queue');
assert.ok(featuresScript.includes("call('account_requests_list')")&&featuresScript.includes('await Promise.allSettled([loadNotifications(),loadAccountRequests(),loadDeviceLoginRequests()])'),'the owner queue loads independently when notifications are unavailable or account credentials are missing');
assert.ok(featuresScript.includes('account=signedIn;'),'queue refresh clears stale in-memory credentials after sign-out');
assert.ok(featuresScript.includes('The decision was saved, but the queue could not refresh.'),'a post-decision queue refresh failure cannot misreport an already successful Allow/Block action');
assert.ok(toast.includes("'request-cancelled'")&&toast.includes("'request-not-found'")&&toast.includes("'request-in-progress'"), 'toast errors distinguish stale, missing, and in-progress requests');
assert.ok(featuresScript.includes('data-account-request-decision')&&featuresScript.includes('Allow account creation')&&featuresScript.includes("if(requestId&&requestStatus==='pending')")&&!featuresScript.includes("if(requestId&&n.read_at"), 'Feature Center keeps pending review actions available regardless of notification read state');
for (const type of ['global_notice','site_banner','global_message','broadcast','update_news']) assert.ok(toast.includes(type), 'handles ' + type);
assert.ok(toast.includes("querySelectorAll('.update')"), 'discovers newly published Update News cards');
assert.ok(toast.includes("querySelectorAll('p, li')"), 'notification update descriptions include all paragraphs and feature list items');
assert.ok(toast.includes("label:'Block account creation'")&&toast.includes('request_created_at')&&toast.includes('request_message'), 'owner signup toasts contain the request timestamp, optional message, and explicit allow/block actions');
assert.ok(toast.includes('setInterval(()=>pollAll()') || toast.includes('setInterval(() => { pollAll()'), 'polls for notifications while Cosmic stays open');
assert.ok(toast.includes('document.visibilityState') && !toast.includes('document.hasFocus'), 'visible top-level Cosmic tab produces popups even while a game iframe has focus');
assert.ok(toast.includes('cosmicSiteNotificationSeenV1:') && toast.includes('cosmicSitePublicNotificationSeenV1'), 'deduplicates account and public notification events');
assert.ok(toast.includes('cosmic-site-toast-host') && toast.includes('cosmic-site-toast'), 'renders a visible, accessible popup');
assert.ok(toast.includes('window.top !== window.self'), 'prevents iframe game pages from duplicating top-level toasts');

assert.ok(worker.includes('function injectCosmicNotificationToasts(html, pageUrl)'), 'Worker has a shared HTML injection helper');
assert.ok(worker.includes("const asset='scripts/cosmic-notification-toasts.js'"), 'Worker identifies existing notification script URLs');
const injectionStart=worker.indexOf('function injectCosmicNotificationToasts(');
const injectionEnd=worker.indexOf('\nconst COSMIC_PROXY_WORD_PAIRS',injectionStart);
const inject=new Function(worker.slice(injectionStart,injectionEnd)+';return injectCosmicNotificationToasts;')();
const origin='https://cosmic.example';
const loader=origin+'/scripts/cosmic-notification-toasts.js?v=cosmic-notification-toasts-v15-public-surfaces';
for(const path of ['/', '/hub', '/settings/settings.html', '/apps/apps.html', '/pages/lessons/Ultrakill/index.html', '/ugs/example/index.html']){
  for(const base of ['', '<base href="https://example.org/assets/">','<base href="../../../ugs-cdn/example/">']){
    const html=`<!doctype html><html><head>${base}<script defer src="../../scripts/cosmic-notification-toasts.js?v=old"></script></head><body></body></html>`;
    const result=inject(html,origin+path);
    assert.equal(result.split(loader).length,2,path+' has one same-origin loader');
    assert.equal(inject(result,origin+path),result,path+' injection is idempotent');
  }
}
const quickExitStart=worker.indexOf('function injectCosmicPageTools(');
const quickExit=new Function(worker.slice(quickExitStart,injectionStart)+';return injectCosmicPageTools;')();
const deadplateStart=worker.indexOf('async function serveDeadplateAsset(');
const deadplateSource=worker.slice(deadplateStart,worker.indexOf('\nasync function serveGfiles(',deadplateStart));
const deadplate=new Function('injectCosmicNotificationToasts','injectCosmicPageTools','decodeSafeUgsPath','encodeUgsPathPart','fetch',deadplateSource+';return serveDeadplateAsset;')(
  inject, quickExit, path=>path.split('/'),encodeURIComponent,async()=>new Response('<!doctype html><html><head></head><body></body></html>',{headers:{ETag:'old'}})
);
const deadplateHtml=await deadplate(new Request(origin+'/deadplate-assets/index.html'));
const deadplateMarkup=await deadplateHtml.text();
assert.ok(deadplateMarkup.includes(loader),'direct Deadplate game documents load the banners');
assert.ok(deadplateMarkup.includes('data-cosmic-quick-exit'),'direct game documents also get the quick-exit shortcut');
assert.ok(deadplateMarkup.includes('data-cosmic-site-music'),'direct game documents also get the mini-player');
assert.equal(quickExit(deadplateMarkup,origin+'/deadplate-assets/index.html'),deadplateMarkup,'page tools are injected only once');
assert.equal(deadplateHtml.headers.has('ETag'),false,'transformed game HTML must not keep upstream validators');
const deadplateAsset=await deadplate(new Request(origin+'/deadplate-assets/game.js'));
assert.ok(!(await deadplateAsset.text()).includes(loader),'non-HTML Deadplate assets remain untouched');
const fragment=inject('<!doctype html><body>Game content</body>',origin+'/ugs/example/');
assert.ok(fragment.startsWith('<!doctype html>')&&fragment.includes(loader),'headless game pages retain standards mode');
const studySource=worker.slice(worker.indexOf('function studyDecoyHtmlResponse()'),worker.indexOf('function studyDecoySwResponse()'));
const study=await new Function(studySource+';return studyDecoyHtmlResponse();')().text();
const banStart=worker.indexOf('function cosmicSiteBanResponse(');
const banSource=worker.slice(banStart,worker.indexOf('\nfunction jsonResponse(',banStart));
const ban=await new Function(banSource+';return cosmicSiteBanResponse(new Request("https://cosmic.example/"),{reason:"Test ban"});')().text();
assert.ok(!/cosmic/i.test(study),'public math façade must not expose the site name');
for(const blocked of [study,ban]){
  assert.ok(!blocked.includes('cosmic-notification-toasts.js'));
  assert.equal(inject(blocked,origin+'/'),blocked,'blocked HTML must not gain a loader even at a regular site URL');
  assert.equal(quickExit(blocked,origin+'/'),blocked,'Math and ban pages must not get the shortcut');
}
assert.ok(worker.includes('injectCosmicNotificationToasts(await source.text(), url.href)'), 'ordinary HTML routes inject popups');
assert.ok(worker.includes('html = injectCosmicNotificationToasts(html, url.href)'), 'Hub HTML routes inject popups');
assert.ok(worker.includes('injectCosmicNotificationToasts(injectCosmicAdSuppressor'), 'game and UGS HTML routes inject popups');
assert.ok(accountGate.includes('scripts/cosmic-notification-toasts.js?v=cosmic-notification-toasts-v15-public-surfaces'), 'shared account gate loads the current request-status notification runtime on static pages');
assert.ok(worker.includes("const version='cosmic-notification-toasts-v15-public-surfaces'"),'Worker injection upgrades existing HTML loaders to the current notification runtime');
assert.ok(deployWorkflow.includes("toast_version='cosmic-notification-toasts-v15-public-surfaces'")&&deployWorkflow.includes('for p in site.rglob(\'*\'):')&&deployWorkflow.includes("p.suffix.lower() not in {'.html','.htm'}"),'deployment installs the shared notification runtime on every HTML document, including app and game pages');
assert.ok(deployWorkflow.includes("'cosmic-chat.js':build_tag")&&deployWorkflow.includes("'cosmic-repair.js':build_tag")&&deployWorkflow.includes("'cosmic-notification-toasts.js':build_tag"),'deployment cache-busts core chat, Repair Center, and toast scripts');
for (const [name,source] of [['Chat',chat],['Studio',studio],['Feature Center',features],['Hub',hub],['Command Center',home],['Updates',updates],['Games',lessons]]) {
  assert.ok(source.includes('cosmic-notification-toasts.js?v=cosmic-notification-toasts-v15-public-surfaces') || (name==='Chat' && source.includes('cosmic-required-account.js')), name+' loads the notification runtime');
}
console.log('Cosmic site-wide notification toast integration checks passed.');
