import assert from 'node:assert/strict';
import fs from 'node:fs';
const worker=fs.readFileSync('worker.js','utf8');
const page=fs.readFileSync('cosmic-features.html','utf8');
const client=fs.readFileSync('scripts/cosmic-features.js','utf8');
const tour=fs.readFileSync('scripts/cosmic-site-tour.js','utf8');
const spaces=fs.readFileSync('scripts/cosmic-spaces.js','utf8');
const actions=['achievement_list','accessibility_save','quiz_pack_create','support_ticket_create','youtube_save','sync_preferences_save','workspace_save','public_profile_save','notifications_list','admin_diagnostics'];
for(const action of actions){
 assert.ok(worker.includes("action==='"+action+"'"),'Worker action must exist: '+action);
 assert.ok(client.includes("'"+action+"'"),'Feature Center must call '+action);
}
assert.ok(worker.includes('authenticatedAccount(request,body)'),'Account features must use existing authentication');
assert.ok(worker.includes('cosmic_feature_flags'),'Feature flags must be persisted');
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
assert.ok(client.includes("if(!account){\n  await loadNotifications();"),'Guests still see global notices and Update News without signing in');
assert.ok(client.includes('__COSMIC_FEATURE_NOTIFICATIONS_POLL__')&&client.includes('},30000)'), 'global notices and Update News refresh while the Feature Center stays open');
assert.ok(tour.includes("const WEEKLY_VERSION='2026-10-24-cosmic-feature-center-tour-v7'"),'the new guided tour has a new version');
assert.ok(tour.includes('window.CosmicStartFeatureCenterTour=startFeatureCenterTour;'),'the ten-feature tour exposes a direct start entry point');
assert.ok(client.includes('cosmicFeatureCenterAutoTourCountV1::')&&client.includes("if(opens<2&&!platformTourOwnsFeatureStep)"),'Feature Center automatically launches the dedicated guide during the first two opens');
assert.ok(client.includes("id='cosmic-feature-tour-overlay'")&&client.includes("id:'notifications'"),'the dedicated guide renders the ten real Feature Center sections');
assert.ok(tour.includes("new CustomEvent('cosmic-feature-center-tour-start')"),'Platform tour requests hand off to the dedicated Feature Center guide');

assert.ok(client.includes("localStorage.setItem('cosmicSpacesWorkspacePendingV1'")&&spaces.includes("function applyPendingWorkspace()")&&spaces.includes("if(applied)root.classList.add('show')"),'Saved workspaces must be consumable by Cosmic Spaces instead of stopping at a staged local record');

assert.ok(!worker.includes("query.replace(/[\\\\%_]/g,'\\\\  async fetch(request)"),'Chat SQL must not be interrupted by Worker source');
assert.ok((worker.match(/async fetch\(request\)/g)||[]).length===1,'Registry Worker class should have one fetch method');
console.log('Cosmic feature suite contract tests passed.');
