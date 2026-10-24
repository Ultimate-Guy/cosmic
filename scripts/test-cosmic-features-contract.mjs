import assert from 'node:assert/strict';
import fs from 'node:fs';
const worker=fs.readFileSync('worker.js','utf8');
const page=fs.readFileSync('cosmic-features.html','utf8');
const client=fs.readFileSync('scripts/cosmic-features.js','utf8');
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
assert.ok(client.includes("localStorage.setItem('cosmicSpacesWorkspacePendingV1'")&&spaces.includes("function applyPendingWorkspace()")&&spaces.includes("if(applied)root.classList.add('show')"),'Saved workspaces must be consumable by Cosmic Spaces instead of stopping at a staged local record');

assert.ok(!worker.includes("query.replace(/[\\\\%_]/g,'\\\\  async fetch(request)"),'Chat SQL must not be interrupted by Worker source');
assert.ok((worker.match(/async fetch\(request\)/g)||[]).length===1,'Registry Worker class should have one fetch method');
console.log('Cosmic feature suite contract tests passed.');
