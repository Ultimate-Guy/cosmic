import assert from 'node:assert/strict';
import fs from 'node:fs';
const worker=fs.readFileSync('worker.js','utf8');
const page=fs.readFileSync('cosmic-features.html','utf8');
const client=fs.readFileSync('scripts/cosmic-features.js','utf8');
const tour=fs.readFileSync('scripts/cosmic-site-tour.js','utf8');
const chat=fs.readFileSync('scripts/cosmic-chat.js','utf8');
const hub=fs.readFileSync('scripts/cosmic-hub.js','utf8');
const cc=fs.readFileSync('scripts/cosmic-command-center.js','utf8');
const studio=fs.readFileSync('cosmic-studio.html','utf8');
const gameShell=fs.readFileSync('pages/lessons/game-shell.html','utf8');
const serviceWorker=fs.readFileSync('sw.js','utf8');
const updates=fs.readFileSync('pages/lessons/updates.html','utf8');
const home=fs.readFileSync('index.html','utf8');
const settings=fs.readFileSync('settings/settings.html','utf8');
const deployWorkflow=fs.readFileSync('.github/workflows/static.yml','utf8');
const notificationToasts=fs.readFileSync('scripts/cosmic-notification-toasts.js','utf8');
const spaces=fs.readFileSync('scripts/cosmic-spaces.js','utf8');
const actions=['achievement_list','accessibility_save','quiz_pack_create','support_ticket_create','youtube_save','sync_preferences_save','workspace_save','public_profile_save','notifications_list','admin_diagnostics'];
for(const action of actions){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker action must exist: '+action);
 assert.ok(client.includes("'"+action+"'"),'Feature Center must call '+action);
}
assert.ok(worker.includes('authenticatedAccount(request,body)'),'Account features must use existing authentication');
assert.ok(!worker.includes("if(action==='extension_release_publish')")&&!worker.includes("if(action==='submission_preflight_save')"),'retired extension release and submission preflight APIs are removed');
assert.ok(!studio.includes('preflight-status')&&!studio.includes('Run non-executing preflight')&&!studio.includes('publish-extension-release')&&!studio.includes('release-extension-id'),'Studio no longer exposes retired preflight or extension release publishing controls');
assert.ok(!page.includes('id="feature-extension-releases"')&&!page.includes('id="feature-submission-preflight"'),'Feature Center no longer lists retired extension releases or preflight');
assert.ok(!page.includes('Extension release moderation')&&!page.includes('load-release-queue')&&!page.includes('release-moderation-queue'),'Feature Center no longer exposes the retired extension-release moderation UI');
assert.ok(home.includes('cosmic-site-tour.js?v=21-safe-upgrades-tour')&&settings.includes('cosmic-site-tour.js?v=21-safe-upgrades-tour'),'Command Center and Settings load the current tour script instead of a cached pre-handoff copy');
assert.ok(deployWorkflow.includes('scripts/cosmic-site-tour.js?v=21-safe-upgrades-tour'),'the deployment safety check accepts the current Feature Center handoff script');

assert.ok(page.includes('id="cosmic-hub-feed"'),'Feature Center surfaces the Cosmic Hub + Apps activity feed');
assert.ok(worker.includes("const unlocked=body.record_visit===false?[]:await this.featureCounter(user,'visit',1,false)")&&client.includes("achievementPageVisitRecorded=false")&&client.includes("record_visit:!achievementPageVisitRecorded"),'Achievement Center visits count once per page load while manual refreshes do not add visits');
assert.ok(worker.includes("action.startsWith('achievement_')&&action!=='achievement_create'"),'owner achievement creation is not blocked by the ordinary achievement-use feature flag');
assert.ok(client.includes("account=readAccount();")&&client.includes("'account_requests_list','account_request_decide','device_login_requests_list','device_login_request_decide','achievement_create'"),'owner actions refresh the persisted account token before calling Cloud');

assert.ok(client.includes("function loadDeviceLoginRequests")&&client.includes("call('device_login_request_decide'")&&client.includes("data-device-login-decision"),'new-device requests have an owner-only list and explicit allow/block actions');
assert.ok(page.includes('id="device-login-queue"')&&page.includes('IP address')&&page.includes('id="device-login-requests-refresh"'),'Feature Center includes device login approval controls and review metadata');
const deviceNotificationStart=page.indexOf('<section class="card" id="notifications"');
const deviceNotificationEnd=page.indexOf('<section class="card" id="self-repair"',deviceNotificationStart);
const deviceQueuePosition=page.indexOf('<section id="device-login-queue"',deviceNotificationStart);
assert.ok(deviceNotificationStart>=0&&deviceNotificationEnd>deviceNotificationStart&&deviceQueuePosition>deviceNotificationStart&&deviceQueuePosition<deviceNotificationEnd,
  'device login approvals have their own separate subsection inside Notifications');assert.ok(client.includes("if(!isOwner())throw new Error('Only the Cosmic owner can create achievement definitions.')")&&client.includes("if(!result.achievement?.id)"),'custom achievement creation verifies owner identity and server confirmation');
assert.ok(worker.includes("CREATE TABLE IF NOT EXISTS cosmic_custom_achievement_progress")&&worker.includes("cosmic_custom_achievement_progress (username,achievement_id,count,source_count,updated_at)"),
  'custom achievements must store per-user progress and absolute-counter baselines independently from lifetime counters');
assert.ok(worker.includes("const current=achievement.custom?(customProgress.get(achievement.id)||0)")&&
  !worker.includes("if(achievement.custom&&counter.updated_at<Number(achievement.created_at||0))"),
  'custom achievements must never unlock from pre-existing lifetime counters');
assert.ok(worker.includes("function cosmicUniqueCustomAchievements(rows)")&&
  worker.includes("achievement-title-exists")&&worker.includes("DELETE FROM cosmic_custom_achievements WHERE id=?"),
  'duplicate custom definitions are rejected and existing duplicate titles are migrated away');
assert.ok(worker.includes("trigger_type='moderator_role'")&&worker.includes("featureCounter(target.key,'moderator_role',1,false)")&&
  worker.includes("SELECT username,?,1,? FROM cosmic_chat_roles WHERE role='mod'")&&
  !worker.includes("featureCounter(user,'moderator_role',1,false)"),
  'Becoming a Mod is awarded only on a real promotion, with a one-time migration for existing Mods');
assert.ok(worker.includes("source_count INTEGER NOT NULL DEFAULT 0")&&worker.includes("source_count=MAX(cosmic_custom_achievement_progress.source_count,excluded.source_count)"),
  'absolute custom-achievement counters keep a high-water mark so toggling favorites cannot farm progress');
assert.ok(worker.includes("Number(saved.xp)")&&worker.includes("WHERE id=?")&&worker.includes("achievement-write-not-confirmed"),
  'owner creation reads the inserted achievement back before reporting success');
assert.ok(page.includes('<option>moderator_role</option>'),'the owner achievement editor exposes the moderator-role trigger');
assert.ok(client.includes('An achievement with that title already exists')&&client.includes('Cosmic Cloud could not confirm the achievement was saved'),
  'the owner sees actionable achievement creation errors instead of a misleading success');
assert.ok(client.includes("call('account_request_decide',{request_id:requestId,decision})")&&client.includes("result.account_verified!==true")&&client.includes("result.status!=='blocked'"),'Allow and Block wait for verified Worker confirmation before reporting success');
assert.ok(worker.includes('xp_breakdown:{')&&worker.includes('chat_messages:messageXp')&&worker.includes('achievements:achievementXp')&&worker.includes('owner_adjustments:ownerAdjustments'),'Chat XP totals include a traceable breakdown');
assert.ok(chat.includes('profile-xp-breakdown')&&chat.includes('XP sources · Chat:'),'Chat profiles display the XP source breakdown');
assert.ok(worker.includes('cosmic_feature_flags'),'Feature flags must be persisted');
for(const action of ['quiz_attempt_start','quiz_attempt_submit','quiz_attempt_history','guide_list','guide_get','guide_save','guide_submit','guide_report','guide_queue_list','guide_review','site_ban_appeals_list','site_ban_appeal_review','push_config','push_subscription_save','push_preferences_get','push_preferences_save']){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker must expose '+action);
}
assert.ok(chat.includes("request('group-create'")&&chat.includes("request('group-invites'")&&chat.includes("async function openGroup(group)"),'Cosmic Chat exposes group creation, invite acceptance flow, and group threads');
assert.ok(worker.includes("if(action==='group-invites'){")&&worker.indexOf("if(action==='group-invites'){")<worker.indexOf("if(!id)return this.json({ok:false,error:'missing-group-id'}"),'group invitations are listed without requiring an existing group id');
assert.ok(gameShell.includes('cosmic-game-coach-button')&&gameShell.includes("mode:'game_coach'")&&gameShell.includes('cannot see or control the game screen'),'game shell exposes the account-gated AI Game Coach without claiming screen access');
assert.ok(serviceWorker.includes("addEventListener('push'")&&serviceWorker.includes("addEventListener('notificationclick'"),'service worker renders push notifications and opens same-origin destinations');
assert.ok(worker.includes('COSMIC_VAPID_PUBLIC_KEY')&&worker.includes('COSMIC_VAPID_PRIVATE_JWK'),'push UI reports readiness only when both VAPID keys are configured');
assert.ok(page.includes('id="game-guides"')&&page.includes('id="feature-group-dms"')&&page.includes('id="feature-ban-appeals"'),'Feature Center provides discoverable guides, chat groups, and appeal entry points');
assert.ok(worker.includes('INSERT OR IGNORE INTO cosmic_chat_bans')===false || worker.includes("DELETE FROM cosmic_chat_bans WHERE username=?"),'appeal overturn removes the legacy chat ban record too');
assert.ok(worker.includes('cosmic_quiz_packs')&&worker.includes("status='pending'"),'Quiz review queue needs pending approval state');
assert.ok(worker.includes('cosmic_support_tickets')&&worker.includes('ticket-thread-limit'),'Support replies must be bounded');
assert.ok(worker.includes('cosmic_youtube_playlists')&&worker.includes('youtube-nocookie.com'),'YouTube library must validate video URL hosts');
assert.ok(worker.includes('pageSize=500,offset=page*pageSize,limit=pageSize')&&worker.includes('archive.pagination={page,page_size:pageSize,has_more:pagedArrays.some(rows=>rows.length===pageSize),next_page:page+1}'),'Cloud account archive uses bounded pagination with next-page metadata');
assert.ok(studio.includes('function mergeAccountArchivePage')&&studio.includes("while(hasMore&&page<200)")&&studio.includes("'/api/accounts/data?page='+page"),'Studio fetches and merges every account archive page before exporting');
assert.ok(worker.includes('cosmic_support_tickets')&&worker.includes('cosmic_site_ban_appeals'),'Account archive includes support tickets and account ban appeals');

assert.ok(worker.includes("action==='public_profile_get'")&&worker.includes("if(!auth&&action!=='public_profile_get')"),'Public profile reads may be anonymous while writes still need authentication');
assert.ok(page.includes('id="achievements"')&&page.includes('id="developer"'),'Feature Center must expose progress and owner tools');
assert.ok(page.includes('Enable public profile'),'Profile sharing must be opt-in');
const notificationStart=client.indexOf('async function loadNotifications');
assert.ok(notificationStart>=0,'Notifications renderer exists');
const notificationSource=client.slice(notificationStart);
assert.ok(notificationSource.includes("SITE_API+'?global='+Date.now()"),'Notifications reads active global notices from the shared site-state API');
assert.ok(notificationSource.includes("SITE_ROOT+'pages/lessons/updates.html?notifications='+Date.now()")&&notificationSource.includes("querySelectorAll('.update')"),'Notifications imports every current Update News card directly from the editable Updates page');
for(const label of ["addNotice('Global Notice'","addNotice('Site Banner'","addNotice('Global Message'","addNotice('Broadcast'"]) assert.ok(notificationSource.includes(label),'Notifications includes '+label);
assert.ok(!notificationSource.includes("addNotice('Live Announcement'"),'generic announcements are not account notifications');
const refreshAllStart=client.indexOf('async function refreshAll(){');
const guestRefreshStart=client.indexOf("if(!account){",refreshAllStart);
const guestRefreshEnd=client.indexOf("\n }",guestRefreshStart);
const guestRefresh=client.slice(guestRefreshStart,guestRefreshEnd);
assert.ok(guestRefresh.includes('loadNotifications()')&&guestRefresh.includes('loadAccountRequests()')&&guestRefresh.includes('Global notices and Update News remain available without signing in'),'Guests still see global notices and Update News, while the owner request queue reports its separate connection state');
assert.ok(client.includes('__COSMIC_FEATURE_NOTIFICATIONS_POLL__')&&client.includes('},120000)')&&client.includes("if(document.visibilityState!=='visible')return;loadNotifications()"), 'global notices and Update News refresh while the Feature Center stays open');
assert.ok(tour.includes("const WEEKLY_VERSION='2026-11-15-cosmic-safe-upgrades-tour-v1'"),'the Platform tour version records the Feature Center pointer-only flow');
assert.ok(worker.includes('request_created_at:now')&&worker.includes("'cosmic-features.html#notifications'")&&worker.includes('appeal_created_at:now'),'signup and ban appeals create owner notifications with timestamps and useful notification destinations');
assert.ok(client.includes('Username: @')&&client.includes('data-open-ban-appeals')&&client.includes('Block account creation'),'owner notifications show signup request details and open the ban appeal queue');
assert.ok(client.includes("result.account_verified!==true")&&client.includes('account-not-verified'),'the owner queue does not remove an Allow request until the Worker verifies the saved account');
assert.ok(worker.includes('transactionSync(()=>')&&worker.includes('account_verified:true'),'the account is created, checked against the submitted password hash, and approved atomically');
assert.ok(page.includes('Take the 30-feature tour'),'Feature Center button accurately labels its 26-step guide');
assert.ok(tour.includes('window.CosmicStartFeatureCenterTour=startFeatureCenterTour;'),'the feature tour exposes a direct start entry point');
assert.ok(client.includes('cosmicFeatureCenterAutoTourCountV1::')&&client.includes("if(opens<2&&!platformTourOwnsFeatureStep)"),'Feature Center automatically launches the dedicated guide during the first two opens');
assert.ok(client.includes("id='cosmic-feature-tour-overlay'")&&client.includes("id:'notifications'"),'the dedicated guide renders real Feature Center sections');
assert.equal((client.match(/title:'Feature [0-9]+ of 30/g)||[]).length,30,'the guided tour covers the current thirty Feature Center stops');
assert.ok(client.includes("id:'quiz-attempts'")&&client.includes("id:'push-controls'"),'quiz attempts and push preferences have separate tour stops');
for(const action of ['realtime-ticket','youtube_comments_list','youtube_comment_create','youtube_comment_edit','youtube_comment_delete','youtube_comment_report','youtube_comment_react','youtube_comment_reports','youtube_progress','social_preferences_get','social_preferences_save','social_activity_feed','social_activity_hide','quiz_challenge_create','quiz_challenge_accept','quiz_challenge_submit','quiz_challenge_get','creator_analytics_get']){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker API includes '+action);
}
assert.ok(worker.includes('cosmic_chat_ws_tickets')&&worker.includes('chatRealtimeConnect')&&worker.includes('webSocketMessage'),'Chat exposes authenticated WebSocket tickets, channel subscriptions and typing events');
assert.ok(worker.includes('cosmic_youtube_comments')&&worker.includes('youtube_comment_report_review'),'Cosmic YouTube discussions support reporting and moderator review');
assert.ok(worker.includes('playback_seconds')&&worker.includes('completed_at'),'Continue Watching stores cloud progress and completed state');
assert.ok(worker.includes('cosmic_social_hidden_items')&&worker.includes('share_recent_games:false'),'Friends Activity is private by default and supports item-level hiding');
assert.ok(worker.includes('cosmic_quiz_challenges')&&worker.includes('quiz-challenge-already-submitted'),'Quiz Duels share one question order and reject repeat submissions');
assert.ok(worker.includes('cosmic-account-archive')&&worker.includes('group_messages')&&worker.includes('quiz_duels')&&worker.includes('public_profile'),'Account export v2 includes chat, quiz-duel and public-profile records');
assert.ok(worker.includes('cosmic_extension_install_metrics')&&worker.includes('installer_id')&&worker.includes('active_30_days'),'Creator analytics reports aggregate installs and active devices without exposing installer IDs');
assert.ok(hub.includes('ACTIVITY_JOURNAL_THRESHOLD=80')&&hub.includes('migrateAranActivity')&&cc.includes('ACTIVITY_JOURNAL_THRESHOLD=80'),'Lazy activity journal is generalized beyond one username');
assert.ok(tour.includes("new CustomEvent('cosmic-feature-center-tour-start')"),'Platform tour requests hand off to the dedicated Feature Center guide');
const earlierFeatureStart=updates.indexOf('<h2>6 Cosmic features</h2>');
const earlierFeatureEnd=updates.indexOf('</article>',earlierFeatureStart);
const earlierFeatureCard=updates.slice(earlierFeatureStart,earlierFeatureEnd);
assert.equal((earlierFeatureCard.match(/<li>/gi)||[]).length,6,'Update News contains all six earlier features');
for(const featureName of ['Private group chats','Quiz attempts','Community Game Guides','Ban appeals','Browser notifications','AI Game Coach'])assert.ok(earlierFeatureCard.includes('<strong>'+featureName+':</strong>'),'Earlier Update News includes '+featureName);
const nineFeatureStart=updates.indexOf('<h2>Nine new Cosmic features</h2>');
const nineFeatureEnd=updates.indexOf('</article>',nineFeatureStart);
const nineFeatureCard=updates.slice(nineFeatureStart,nineFeatureEnd);
assert.equal((nineFeatureCard.match(/<li>/gi)||[]).length,9,'Update News contains all nine PR #52 features');
for(const featureName of ['Live Chat','Cosmic YouTube Discussions','Continue Watching','Friends Activity','Cosmic Hub + Apps Activity Feed','Quiz Duels','Account Archive','Creator Analytics','Scalable Activity Journal'])assert.ok(nineFeatureCard.includes('<strong>'+featureName+':</strong>'),'Update News includes '+featureName);
assert.ok(updates.includes('.update ul{')&&updates.includes('.update li{'),'Update News styles the feature descriptions for readable spacing and contrast');
assert.ok(client.includes("querySelectorAll('p, li')")&&notificationToasts.includes("querySelectorAll('p, li')"),'Feature Center and site-wide Update News summaries include list-item descriptions');

assert.ok(client.includes("localStorage.setItem('cosmicSpacesWorkspacePendingV1'")&&spaces.includes("function applyPendingWorkspace()")&&spaces.includes("if(applied)root.classList.add('show')"),'Saved workspaces must be consumable by Cosmic Spaces instead of stopping at a staged local record');

assert.ok(!worker.includes("query.replace(/[\\\\%_]/g,'\\\\  async fetch(request)"),'Chat SQL must not be interrupted by Worker source');
assert.ok((worker.match(/async fetch\(request\)/g)||[]).length===1,'Registry Worker class should have one fetch method');
console.log('Cosmic feature suite contract tests passed.');
