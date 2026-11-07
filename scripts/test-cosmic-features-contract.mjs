import assert from 'node:assert/strict';
import fs from 'node:fs';
const worker=fs.readFileSync('worker.js','utf8');
const page=fs.readFileSync('cosmic-features.html','utf8');
const client=fs.readFileSync('scripts/cosmic-features.js','utf8');
const tour=fs.readFileSync('scripts/cosmic-site-tour.js','utf8');
const chat=fs.readFileSync('scripts/cosmic-chat.js','utf8');
const studio=fs.readFileSync('cosmic-studio.html','utf8');
const gameShell=fs.readFileSync('pages/lessons/game-shell.html','utf8');
const serviceWorker=fs.readFileSync('sw.js','utf8');
const updates=fs.readFileSync('pages/lessons/updates.html','utf8');
const notificationToasts=fs.readFileSync('scripts/cosmic-notification-toasts.js','utf8');
const spaces=fs.readFileSync('scripts/cosmic-spaces.js','utf8');
const actions=['achievement_list','accessibility_save','quiz_pack_create','support_ticket_create','youtube_save','sync_preferences_save','workspace_save','public_profile_save','notifications_list','admin_diagnostics'];
for(const action of actions){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker action must exist: '+action);
 assert.ok(client.includes("'"+action+"'"),'Feature Center must call '+action);
}
assert.ok(worker.includes('authenticatedAccount(request,body)'),'Account features must use existing authentication');
assert.ok(worker.includes('cosmic_feature_flags'),'Feature flags must be persisted');
for(const action of ['quiz_attempt_start','quiz_attempt_submit','quiz_attempt_history','guide_list','guide_get','guide_save','guide_submit','guide_report','guide_queue_list','guide_review','site_ban_appeals_list','site_ban_appeal_review','push_config','push_subscription_save','push_preferences_get','push_preferences_save','extension_release_publish','extension_release_list','extension_release_queue','extension_release_review','submission_preflight_save','submission_preflight_list']){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker must expose '+action);
}
assert.ok(chat.includes("request('group-create'")&&chat.includes("request('group-invites'")&&chat.includes("async function openGroup(group)"),'Cosmic Chat exposes group creation, invite acceptance flow, and group threads');
assert.ok(worker.includes("if(action==='group-invites'){")&&worker.indexOf("if(action==='group-invites'){")<worker.indexOf("if(!id)return this.json({ok:false,error:'missing-group-id'}"),'group invitations are listed without requiring an existing group id');
assert.ok(worker.includes("||!/^[0-9]+\\.[0-9]+\\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)"),'extension releases validate semantic versions with numeric components');
assert.ok(studio.includes('Run non-executing preflight')&&studio.includes('submission_preflight_save'),'Studio stores a non-executing report for pending game/app submissions');
assert.ok(studio.includes('publish-extension-release')&&studio.includes('extension_release_publish')&&studio.includes('extension_release_list'),'Studio supports versioned extension release submission and history');
assert.ok(gameShell.includes('cosmic-game-coach-button')&&gameShell.includes("mode:'game_coach'")&&gameShell.includes('cannot see or control the game screen'),'game shell exposes the account-gated AI Game Coach without claiming screen access');
assert.ok(serviceWorker.includes("addEventListener('push'")&&serviceWorker.includes("addEventListener('notificationclick'"),'service worker renders push notifications and opens same-origin destinations');
assert.ok(worker.includes('COSMIC_VAPID_PUBLIC_KEY')&&worker.includes('COSMIC_VAPID_PRIVATE_JWK'),'push UI reports readiness only when both VAPID keys are configured');
assert.ok(page.includes('id="game-guides"')&&page.includes('id="feature-group-dms"')&&page.includes('id="feature-ban-appeals"'),'Feature Center provides discoverable guides, chat groups, and appeal entry points');
assert.ok(worker.includes('INSERT OR IGNORE INTO cosmic_chat_bans')===false || worker.includes("DELETE FROM cosmic_chat_bans WHERE username=?"),'appeal overturn removes the legacy chat ban record too');
assert.ok(worker.includes('cosmic_quiz_packs')&&worker.includes("status='pending'"),'Quiz review queue needs pending approval state');
assert.ok(worker.includes('cosmic_support_tickets')&&worker.includes('ticket-thread-limit'),'Support replies must be bounded');
assert.ok(worker.includes('cosmic_youtube_playlists')&&worker.includes('youtube-nocookie.com'),'YouTube library must validate video URL hosts');
assert.ok(worker.includes("action==='public_profile_get'")&&worker.includes("if(!auth&&action!=='public_profile_get')"),'Public profile reads may be anonymous while writes still need authentication');
assert.ok(page.includes('id="achievements"')&&page.includes('id="developer"'),'Feature Center must expose progress and owner tools');
assert.ok(page.includes('Enable public profile'),'Profile sharing must be opt-in');
const notificationStart=client.indexOf('async function loadNotifications');
assert.ok(notificationStart>=0,'Notifications renderer exists');
const notificationSource=client.slice(notificationStart);
assert.ok(notificationSource.includes("SITE_API+'?global='+Date.now()"),'Notifications reads active global notices from the shared site-state API');
assert.ok(notificationSource.includes("SITE_ROOT+'pages/lessons/updates.html?notifications='+Date.now()")&&notificationSource.includes("querySelectorAll('.update')"),'Notifications imports every current Update News card directly from the editable Updates page');
for(const label of ["addNotice('Global Notice'","addNotice('Site Banner'","addNotice('Global Message'","addNotice('Broadcast'","addNotice('Live Announcement'"]) assert.ok(notificationSource.includes(label),'Notifications includes '+label);
const refreshAllStart=client.indexOf('async function refreshAll(){');
const guestRefreshStart=client.indexOf("if(!account){",refreshAllStart);
const guestRefreshEnd=client.indexOf("\n }",guestRefreshStart);
const guestRefresh=client.slice(guestRefreshStart,guestRefreshEnd);
assert.ok(guestRefresh.includes('loadNotifications()')&&guestRefresh.includes('loadAccountRequests()')&&guestRefresh.includes('Global notices and Update News remain available without signing in'),'Guests still see global notices and Update News, while the owner request queue reports its separate connection state');
assert.ok(client.includes('__COSMIC_FEATURE_NOTIFICATIONS_POLL__')&&client.includes('},30000)'), 'global notices and Update News refresh while the Feature Center stays open');
assert.ok(tour.includes("const WEEKLY_VERSION='2026-11-03-cosmic-feature-center-pointer-only-v2'"),'the Platform tour version records the Feature Center pointer-only flow');
assert.ok(worker.includes('request_created_at:now')&&worker.includes("'cosmic-features.html#notifications'")&&worker.includes('appeal_created_at:now'),'signup and ban appeals create owner notifications with timestamps and useful notification destinations');
assert.ok(client.includes('Username: @')&&client.includes('data-open-ban-appeals')&&client.includes('Block account creation'),'owner notifications show signup request details and open the ban appeal queue');
assert.ok(client.includes("result.account_verified!==true")&&client.includes('account-not-verified'),'the owner queue does not remove an Allow request until the Worker verifies the saved account');
assert.ok(worker.includes('transactionSync(()=>')&&worker.includes('account_verified:true'),'the account is created, checked against the submitted password hash, and approved atomically');
assert.ok(page.includes('Take the 18-feature tour'),'Feature Center button accurately labels its 18-step guide');
assert.ok(tour.includes('window.CosmicStartFeatureCenterTour=startFeatureCenterTour;'),'the feature tour exposes a direct start entry point');
assert.ok(client.includes('cosmicFeatureCenterAutoTourCountV1::')&&client.includes("if(opens<2&&!platformTourOwnsFeatureStep)"),'Feature Center automatically launches the dedicated guide during the first two opens');
assert.ok(client.includes("id='cosmic-feature-tour-overlay'")&&client.includes("id:'notifications'"),'the dedicated guide renders real Feature Center sections');
assert.equal((client.match(/title:'Feature [0-9]+ of 18/g)||[]).length,18,'the guided tour covers the original ten plus all eight recently added features');
assert.ok(client.includes("id:'quiz-attempts'")&&client.includes("id:'push-controls'"),'quiz attempts and push preferences have separate tour stops');
assert.ok(tour.includes("new CustomEvent('cosmic-feature-center-tour-start')"),'Platform tour requests hand off to the dedicated Feature Center guide');
const eightFeatureStart=updates.indexOf('<h2>Eight new Cosmic features</h2>');
const eightFeatureEnd=updates.indexOf('</article>',eightFeatureStart);
const eightFeatureCard=updates.slice(eightFeatureStart,eightFeatureEnd);
assert.equal((eightFeatureCard.match(/<li>/gi)||[]).length,8,'Update News contains all eight feature descriptions');
for(const featureName of ['Private group conversations','Quiz attempts and score history','Community Game Guides','Permanent-ban appeals','Browser push notifications','Extension release publishing','Submission preflight reports','AI Game Coach']){
  assert.ok(eightFeatureCard.includes('<strong>'+featureName+':</strong>'),'Update News includes '+featureName);
}
assert.ok(updates.includes('.update ul{')&&updates.includes('.update li{'),'Update News styles the eight descriptions for readable spacing and contrast');
assert.ok(client.includes("querySelectorAll('p, li')")&&notificationToasts.includes("querySelectorAll('p, li')"),'Feature Center and site-wide Update News summaries include list-item descriptions');

assert.ok(client.includes("localStorage.setItem('cosmicSpacesWorkspacePendingV1'")&&spaces.includes("function applyPendingWorkspace()")&&spaces.includes("if(applied)root.classList.add('show')"),'Saved workspaces must be consumable by Cosmic Spaces instead of stopping at a staged local record');

assert.ok(!worker.includes("query.replace(/[\\\\%_]/g,'\\\\  async fetch(request)"),'Chat SQL must not be interrupted by Worker source');
assert.ok((worker.match(/async fetch\(request\)/g)||[]).length===1,'Registry Worker class should have one fetch method');
console.log('Cosmic feature suite contract tests passed.');
