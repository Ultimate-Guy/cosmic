import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const worker = read('worker.js');
const chat = read('scripts/cosmic-chat.js');
const chatHtml = read('chat.html');
const features = read('scripts/cosmic-features.js');
const featuresHtml = read('cosmic-features.html');
const cloud = read('scripts/cosmic-cloud-profile.js');
const repair = read('scripts/cosmic-repair.js');
const repairHtml = read('cosmic-repair.html');
const updatesHtml = read('pages/lessons/updates.html');
const chatPage = read('chat.html');

function contains(source, value, message) {
  assert.ok(source.includes(value), message || `Expected source to include: ${value}`);
}

// Communities: persistent schema, private-by-default, membership-gated channels and friend-only invites.
for (const table of [
  'cosmic_chat_communities',
  'cosmic_chat_community_members',
  'cosmic_chat_community_channels',
  'cosmic_chat_community_invites'
]) contains(worker, table, `Missing community persistence table: ${table}`);
contains(worker, "VALUES (?,?,?,'private',?,?,?)", 'Communities must be private by default.');
contains(worker, 'community-membership-required', 'Community channel reads must require membership.');
contains(worker, 'community-friends-only-invites', 'Community invites must be friend-only and respect DM privacy.');
contains(worker, 'community-announcements-moderator-required', 'Community announcement permissions must be enforced server-side.');
contains(chatHtml, 'id="chat-community-list"', 'Chat must expose the community list.');
contains(chatHtml, 'id="chat-new-community"', 'Chat must expose community creation controls.');
contains(chat, 'community-accept', 'Chat must let users accept community invites.');
contains(chat, 'community-member-remove', 'Community moderation must include member removal.');

// Audio calls: explicit friend relationship, explicit acceptance and audio-only microphone capture.
for (const table of ['cosmic_voice_calls', 'cosmic_voice_signals']) {
  contains(worker, table, `Missing voice-call persistence table: ${table}`);
}
contains(worker, 'voice-call-invite', 'Voice-call invitations must exist.');
contains(worker, 'voice-call-respond', 'Voice calls must have explicit accept/decline.');
contains(worker, 'voice-call-signal', 'Voice-call signaling must exist.');
contains(worker, 'voice-call-poll', 'Voice-call status polling must exist.');
contains(worker, "if(action==='voice-call-ice-servers')", 'Audio calls must provide call-scoped ICE configuration.');
contains(worker, 'CLOUDFLARE_TURN_KEY_API_TOKEN', 'TURN API secrets must stay server-side.');
contains(chat, "request('voice-call-ice-servers'", 'Call participants must fetch TURN configuration.');
contains(chat, 'pc.onicecandidate=', 'Audio calls must exchange trickled ICE candidates.');
contains(chat, 'pendingIceCandidates', 'Early remote candidates must be queued.');
contains(worker, 'voice-call-friends-only', 'Voice calls must require accepted friends.');
contains(worker, 'voice-signal-too-large', 'Voice signaling payloads must be size limited.');
contains(chat, 'getUserMedia({audio:true,video:false})', 'Calls must request audio only.');
contains(chat, 'function toggleVoiceMute()', 'Calls must expose a microphone mute control.');
contains(chat, 'track.enabled=!voice.muted', 'Mute must disable the local microphone track.');
contains(chatHtml, 'id="chat-voice-mute"', 'Chat must expose the microphone mute button.');
assert.ok(!chat.includes('getUserMedia({audio:true,video:true})'), 'Audio-first rollout must not request camera access.');
assert.ok(!chat.includes('new MediaRecorder('), 'Calls must not record media automatically.');

// Learning paths: curated steps, verified quiz attempt, acknowledged unverified activities.
for (const table of [
  'cosmic_learning_paths',
  'cosmic_learning_path_steps',
  'cosmic_learning_enrollments',
  'cosmic_learning_progress'
]) contains(worker, table, `Missing learning-path persistence table: ${table}`);
contains(worker, 'learning_path_create', 'Learning-path authoring action missing.');
contains(worker, 'learning_path_publish', 'Learning-path publish action missing.');
contains(worker, 'verified_quiz_attempt:', 'Quiz steps must require server-verified quiz attempts.');
contains(worker, 'user_acknowledged', 'Game and guide steps must be identified as user acknowledgements.');
contains(featuresHtml, 'id="learning-paths"', 'Feature Center must expose Learning Paths.');
contains(features, 'learning_path_complete_step', 'Feature Center must support path progress.');

// Cloud conflicts: explicit choices, compare-and-swap, and no deletion of local-only keys.
contains(worker, "url.pathname === '/api/cosmic-profile/resolve'", 'Cloud conflict resolver API route missing.');
contains(worker, 'currentAt!==expectedAt', 'Cloud conflict resolution must compare the exact Cloud version.');
contains(worker, 'sync-conflict-changed', 'Stale conflict choices must be rejected.');
contains(cloud, 'async function inspectConflict()', 'Cloud conflict inspection must be available.');
contains(cloud, 'async function resolveConflict(choice,details)', 'Cloud conflict resolution client API missing.');
contains(cloud, 'if(applyResult.failed.length)', 'Partial browser storage restores must not be treated as success.');
contains(cloud, 'localStorage.removeItem(key)', 'Partial Cloud merge must remove only newly-created Cloud keys when rolling back.');
contains(cloud, 'const originalKeys=new Set(Object.keys(original))', 'Cloud rollback must preserve the original local-only snapshot.');
contains(cloud, 'rollbackFailures||restoreResult.failed.length', 'Cloud resolution must report an incomplete rollback instead of acknowledging it.');
contains(featuresHtml, 'id="cloud-conflict-center"', 'Feature Center must expose conflict review.');

// Workspace sharing: only safe internal Cosmic routes, friend checks, expiry, and read-only copy.
contains(worker, 'cosmic_spaces_workspace_shares', 'Workspace-sharing table missing.');
contains(worker, 'const isSafeWorkspacePath=value=>', 'Workspace-share route allowlist missing.');
contains(worker, 'workspace-share-friends-only', 'Workspace shares must be friend-only.');
contains(worker, 'workspace-share-access-revoked', 'Workspace copies must re-check friendship and blocks.');
contains(worker, 'workspace-share-copy:', 'Workspace copy rate limit missing.');
contains(worker, 'workspace-share-not-found', 'Share revocation must check ownership.');
contains(features, 'workspace_shared_copy', 'Feature Center must support Open as Copy.');
contains(featuresHtml, 'id="workspace-share-list"', 'Feature Center must show incoming and outgoing shares.');

// Guide collaboration: unpublished drafts, accepted collaborators, and revision-conflict checks.
contains(worker, 'cosmic_game_guide_collaborators', 'Guide collaboration table missing.');
contains(worker, 'guide_collaborator_invite', 'Guide collaborator invitations missing.');
contains(worker, 'guide_collaborator_accept', 'Guide collaborator acceptance missing.');
contains(worker, 'guide-edit-forbidden', 'Guide edits must enforce collaborator membership.');
contains(worker, 'guide-revision-conflict', 'Guide concurrent edits must surface a revision conflict.');
contains(worker, 'transactionSync(()=>{', 'Guide revision writes must be atomic.');
contains(features, 'expected_revision:lastGuideDraftId?lastGuideRevision:undefined', 'Guide editor must send its expected revision.');
contains(features, 'lastGuideOwner', 'Guide editor must track the current draft owner.');
contains(features, "$('submit-guide').disabled=!lastGuideOwner", 'Collaborators must not be offered owner-only submission.');
contains(featuresHtml, 'id="guide-collaboration-list"', 'Guide collaboration UI missing.');

// Self-repair: diagnostics only plus two non-destructive actions.
contains(repairHtml, 'id="run-diagnostics"', 'Self-Repair diagnostics button missing.');
contains(repairHtml, 'id="refresh-shell"', 'Self-Repair shell refresh button missing.');
contains(repairHtml, 'id="revalidate-account"', 'Self-Repair account revalidation button missing.');
contains(repair, 'registration.update()', 'Shell refresh must request a service-worker update.');
contains(repair, 'window.location.reload()', 'Shell refresh must reload the current page.');
contains(repair, 'api/cosmic-profile?username=', 'Session revalidation must check the Cloud profile.');
contains(repair, 'const API_ORIGIN=', 'Self-Repair must resolve the Worker API origin on GitHub Pages.');
contains(repair, "new URL('/api/deployment-status',API_ORIGIN).href", 'Self-Repair must query the Cloudflare Worker health endpoint.');
for (const destructive of [
  'localStorage.clear(',
  'sessionStorage.clear(',
  'caches.delete(',
  'registration.unregister(',
  'indexedDB.deleteDatabase('
]) {
  assert.ok(!repair.includes(destructive), `Self-Repair must not perform destructive operation: ${destructive}`);
}
const reportSection = repair.split('const report=')[1]?.split('reportText=')[0] || '';
assert.ok(!reportSection.includes('account_token'), 'Diagnostic report must not include account tokens.');
assert.ok(!reportSection.includes('password'), 'Diagnostic report must not include passwords.');

contains(featuresHtml, 'id="feature-communities"', 'Feature Center must include the Communities tour destination.');
contains(featuresHtml, 'id="feature-audio-calls"', 'Feature Center must include the Audio Calls tour destination.');
contains(features, "Feature 26 of 30 · Cosmic Communities", 'Feature guide must include Cosmic Communities.');
contains(features, "Feature 27 of 30 · Friend Audio Calls", 'Feature guide must include audio calls.');
contains(features, "Feature 28 of 30 · Cosmic Learning Paths", 'Feature guide must include Learning Paths.');
contains(features, "Feature 29 of 30 · Cloud Conflict Resolution", 'Feature guide must include Cloud conflict resolution.');
contains(features, "Feature 30 of 30 · Self-Repair Center", 'Feature guide must include Self-Repair.');
contains(features, "await Promise.all(uniqueIds.map(id=>resolveLearningGame(id)))", 'Learning Path authoring and publishing must validate referenced game IDs against the live catalog.');
contains(features, "step.type==='game'||step.step_type==='game'", 'Learning Path publish must also validate the Worker response shape for saved steps.');
contains(chat, "title:'Audio calls with accepted friends'", 'Chat tutorial must explain audio calls.');

// Check the seven most recent update claims against actual controls and handlers.
for (const title of ['Cosmic Communities','Audio Calls','Learning Paths','Cloud Conflict Resolution','Shareable Spaces','Game Guide Co-Authoring','Self-Repair Center']) {
  contains(updatesHtml, '<strong>'+title+':</strong>', 'Latest update must describe '+title+'.');
}
contains(chatPage, 'id="chat-new-community"', 'Communities must be reachable from Cosmic Chat.');
contains(chat, "request('community-create'", 'Communities UI must create a private community through the Worker.');
contains(chat, "request('voice-call-invite'", 'Audio Calls UI must create an invitation through the Worker.');
contains(chat, 'getUserMedia({audio:true,video:false})', 'Audio Calls must request microphone-only access.');
contains(features, "bind('load-learning-paths',loadLearningPaths)", 'Learning Paths refresh button must be wired.');
contains(features, "bind('review-cloud-conflict',reviewCloudConflict)", 'Cloud Conflict Center review button must be wired.');
contains(features, "call('workspace_shared_list')", 'Shareable Spaces must load actual share records.');
contains(features, "call('workspace_shared_copy'", 'Shareable Spaces must create a recipient-owned copy.');
contains(features, "accept?'guide_collaborator_accept':'guide_collaborator_decline'", 'Guide Co-Authoring must support invite acceptance.');
contains(features, "call('guide_collaborator_invite'", 'Guide Co-Authoring must invite accepted friends.');
contains(repair, "new URL('/api/deployment-status',API_ORIGIN).href", 'Self-Repair must query the Worker health endpoint.');
console.log('Cosmic safe-upgrades regression checks passed.');
