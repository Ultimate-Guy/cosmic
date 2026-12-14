#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [html, css, js, worker, renovationCss] = await Promise.all([
  read('../chat.html'),
  read('../css/cosmic-chat.css'),
  read('./cosmic-chat.js'),
  read('../worker.js'),
  read('../css/cosmic-chat-renovation.css')
]);

assert.match(html,/<body data-chat-theme="light">/,'Chat starts light without waiting on scripts');
assert.doesNotMatch(html,/settings\/color-mode\.js/,'Chat cannot follow the global theme');
assert.doesNotMatch(js,/cosmic-color-mode|cosmicChatThemeV1|dataset\.chatTheme/,'Chat must not read or write theme preferences');
assert.ok(html.includes('css/cosmic-chat.css?v=cosmic-orbit-v10-complete'), 'chat must load the image-enabled Discord-inspired theme');
assert.ok(html.includes('scripts/cosmic-chat.js?build=voice-relay-trickle-v3'), 'chat must load the date-and-time message renderer with a fresh cache version');
assert.ok(js.includes("dateStyle:'medium',timeStyle:'short'"), 'every message timestamp must visibly include both its sent date and local time');
assert.ok(js.includes('function chatDisplayName(')&&js.includes("request('nickname-save'")&&js.includes("request('nickname-delete'"),
  'chat must offer viewer-private personal nicknames and allow removing them');
assert.ok(js.includes('personal_nicknames')&&worker.includes('cosmic_chat_nicknames'),
  'private nicknames must be fetched only for their viewer and stored separately from public profiles');
assert.ok(js.includes('chatDisplayName(message.username')&&js.includes('chatDisplayName(member.username'),
  'private nicknames must appear in chat messages and member rows');
assert.ok(html.includes('css/cosmic-chat-renovation.css?v=cosmic-chat-renovation-v5-light'), 'chat must load the touch-friendly message action layout');
assert.ok(html.includes('aria-haspopup="true"')&&html.includes('aria-controls="chat-emoji-picker"'), 'emoji control must expose an accessible picker state');
assert.ok(!html.includes('cosmic-chat-renovation-v2-float-panels'), 'chat must not reference the superseded floating-panel renovation stylesheet; the current v3 stylesheet is checked above');
assert.ok(html.includes('<nav class="server-rail" aria-label="Cosmic spaces">'), 'a keyboard-accessible space rail must exist');
for (const [href, label] of [
  ['href="chat.html"', 'Cosmic Chat'],
  ['href="pages/lessons/lessons.html"', 'Games'],
  ['href="youtube/youtube.html"', 'Cosmic YouTube'],
  ['href="apps/apps.html"', 'Apps'],
  ['href="cosmic-studio.html"', 'Cosmic Studio']
]) {
  assert.ok(html.includes(href) && html.includes('aria-label="'+label+'"'), 'space rail must link to '+label);
}
for (const id of [
  'chat-channel-nav','chat-dm-list','chat-messages','chat-compose','chat-message-input',
  'chat-send','chat-reply-bar','chat-pins','chat-member-list','chat-member-search',
  'chat-image-button','chat-image-input','chat-attachment-preview',
  'chat-open-staff','chat-sign-out','chat-tour-start','chat-open-streak'
]) assert.ok(html.includes('id="'+id+'"'), 'existing chat control must remain present: '+id);

for (const selector of [
  '.server-rail', '.server-rail-item:hover', '.chat-sidebar', '.chat-main',
  '.chat-members', '.channel-button.active', '.message-actions',
  '.chat-compose:focus-within', '.member-row:hover', '.chat-modal-wrap',
  '@media (max-width: 1180px)', '@media (max-width: 760px)',
  '@media (prefers-reduced-motion: reduce)'
]) assert.ok(css.includes(selector), 'Discord-inspired theme must include '+selector);


assert.ok(renovationCss.includes('grid-template-columns: 58px clamp(224px,20vw,292px) minmax(0,1fr) clamp(222px,19vw,286px)'),
  'the refreshed theme must keep a distinct icon rail, channel sidebar, conversation, and member panel');
assert.ok(renovationCss.includes('gap: 10px;\n  padding: 12px;'),
  'desktop panels must be visibly separated instead of a single flat strip');
assert.ok(renovationCss.includes('#cosmic-chat-app::before') && renovationCss.includes('radial-gradient(ellipse at 12% -8%'),
  'Cosmic Chat must use subtle custom starfield and nebula ambient layers');
assert.ok(renovationCss.includes('.chat-topbar') && renovationCss.includes('border-radius: 17px;'),
  'the top bar must be a distinct raised surface');
assert.ok(renovationCss.includes('grid-template-rows: 39px 96px minmax(0,1fr)'),
  'the new mobile navigation and channel strip must remain responsive');
assert.ok(renovationCss.includes('body[data-chat-theme="light"]'),
  'the refreshed visual system must explicitly support light mode');

for (const hook of [
  "function renderSidebar()", "function renderMessages(forceScroll=false)",
  "function sendMessage(event)", "function openDM(peer)", "function showStaffConsole",
  "function startChatTour()", "async function showStreakPanel()", "window.addEventListener('cosmic-account-logged-out',activateAccount)"
]) assert.ok(js.includes(hook), 'existing chat behavior must remain: '+hook);

assert.ok(js.includes("const TOUR_AUTO_OPEN_LIMIT = 2"), 'guided tour must auto-launch for exactly the first two authenticated visits');
assert.ok(js.includes("TOUR_AUTO_OPEN_KEY+encodeURIComponent(username)"), 'tour auto-open counts must be scoped to the normalized account');
assert.ok(js.includes("if(opened>=TOUR_AUTO_OPEN_LIMIT)return"), 'tour must stop auto-launching once two visits have been counted');
assert.ok(js.includes("Cosmic automatically starts this tour until you finish or skip it. After that, it stays out of your way. Click Tour in the top bar any time you want a refresher."), 'the tour must explain completion and manual replay');
assert.ok(js.includes("localStorage.getItem(TOUR_KEY)==='1'"), 'a completed tour must not auto-open again');
assert.ok(js.includes("localStorage.setItem(key,String(opened+1))"), 'authenticated chat visits must be counted before auto-launch');
assert.ok(html.includes('title="Replay the guided tour any time"'), 'Tour button should tell users it can be replayed');
assert.ok(html.includes('id="chat-open-streak"')&&html.includes('>🔥</button>'),'Cosmic Chat includes the fire streak action');
assert.ok(js.includes("request('streak-status')")&&js.includes("request('streak-claim')"),'the fire popup uses authenticated streak endpoints');
assert.ok(renovationCss.includes('.streak-card')&&renovationCss.includes('.streak-claim-button'),'the streak popup has its own styling');
assert.ok(js.includes("{target:'.server-rail',title:'Find Games, YouTube, and Apps'"), 'tour must directly spotlight the space switcher');
for (const name of ['Click 🎮 for Games','▶ for Cosmic YouTube','▦ for Apps','✧ for Cosmic Studio','☄ to return to Chat','this same icon rail sits just above the channel list']) {
  assert.ok(js.includes(name), 'tour must explain navigation option: '+name);
}
assert.ok(js.includes('The Home button beside the Cosmic logo takes you back to the main Cosmic Games page.'), 'tour must explicitly explain the separate Home button');
assert.ok(css.includes('Keep the space-switcher discoverable on touch screens, not hidden away.'), 'space switcher must remain visible on mobile');
assert.ok(css.includes('grid-template-rows: 42px 100px minmax(0, 1fr)') && css.includes('grid-template-rows: 40px 98px minmax(0, 1fr)'), 'mobile layout must reserve space for the navigation rail');
assert.ok(css.includes('.message-attachment')&&css.includes('.chat-attachment-preview')&&css.includes('.compose-tools'), 'image previews and in-chat attachments must be styled responsively');
assert.ok(renovationCss.includes('position: static !important;')&&renovationCss.includes('pointer-events: auto;'), 'message action buttons must be inline and accessible without hover on touch devices');
assert.ok(renovationCss.includes('.chat-emoji-picker')&&renovationCss.includes('.chat-emoji-choice'), 'the emoji picker must be visibly styled and interactive');
assert.ok(js.includes('async function prepareChatImage(file)')&&js.includes('MAX_CHAT_IMAGE_DATA_URL'), 'browser compresses and bounds uploaded images');
assert.ok(js.includes("image.loading='eager';image.decoding='async';image.hidden=false;image.style.visibility='hidden'") &&
  js.includes("image.style.visibility='';wrapper.classList.add('image-loaded')"),
  'the message image is fetchable when its attachment data arrives and becomes visible after it decodes');

assert.ok(js.includes("request('attachment',{message_id:messageId,peer})"), 'images load lazily through the authenticated attachment API');
assert.ok(js.includes("attachment:attachment?.data_url||''"), 'the shared message-send action carries an optional image in any channel');
assert.ok(js.includes("const preview=$('chat-attachment-preview')"), 'selected images have a removable preview before sending');
assert.ok(worker.includes("ALTER TABLE cosmic_chat_messages ADD COLUMN attachment TEXT"), 'existing chat databases migrate to support image attachments');
assert.ok(worker.includes("if(action==='attachment')"), 'chat provides an authenticated image retrieval action');
assert.ok(worker.includes("attachment:row.attachment")&&worker.includes('has_attachment:!!row.has_attachment'), 'message lists expose attachment presence without returning all image bytes');
assert.ok(worker.includes("if(!['send','profile-save'].includes(action)&&parsed.byteLength>16*1024)"), 'large payloads are only accepted for message sends and profile-picture uploads');
assert.ok(worker.includes("CASE WHEN attachment IS NOT NULL THEN 1 ELSE 0 END AS has_attachment"), 'message polling avoids downloading image payloads');
assert.ok(worker.includes("SET deleted_at=?,attachment=NULL"), 'deleting a message also releases its stored image');

assert.ok(js.includes('Promise.resolve(result).catch(showRequestError)'), 'async button actions must surface failures and avoid double submissions');
assert.ok(js.includes("CHAT_ROLE_RANK={member:0,temp_mod:1,mod:2,admin:3,owner:4}")&&js.includes('function canDeleteMessage(message)'), 'delete controls must follow the server staff hierarchy');
assert.ok(js.includes("if(['owner','admin','mod'].includes(state.role))"), 'admins and moderators must see message pin actions they can perform');
assert.ok(js.includes("request('edit',{message_id:message.id,content:updated,peer:state.peer})"), 'DM edits must include peer context');
assert.ok(js.includes('const channelGeneration=state.channelGeneration;')&&js.includes('sequence!==state.messageLoadSequence'), 'stale polling responses must not replace a newly selected channel');
assert.ok(js.includes('const deletedIds=new Set(response.deleted_ids||[])'), 'loaded history must reconcile deleted messages');
assert.ok(js.includes('function insertEmojiAtCursor(emoji)')&&js.includes('function removeEmojiPicker()')&&js.includes('chat-emoji-choice'), 'emoji control opens a selectable emoji picker');
assert.ok(!js.includes('Math.floor(Math.random()*QUICK_REACTIONS.length)'), 'emoji insertion must not choose a random emoji');
assert.ok(js.includes('backupCodesOutput.replaceChildren()'), 'new backup codes replace the old displayed list');
assert.ok(js.includes("request('member-search',{query:q})"), 'Friends finder searches the server-side member directory');
assert.ok(js.includes("request('member-search',{query})"), 'the member sidebar searches the complete server directory');
assert.ok(js.includes("const older=first?retained.filter")&&js.includes(":retained;"), 'empty newest message batches preserve remaining older history');
assert.ok(js.includes("const requestGeneration=++state.channelGeneration;")&&js.includes("if(requestGeneration!==state.channelGeneration)return;"), 'slow DM-opening requests cannot override a newer channel selection');
assert.ok(js.includes("async function openGroup(group)")&&js.includes("request('group-create'")&&js.includes("request('group-invites'"),'Chat exposes real group conversation creation, opening, and invitation lists');
assert.ok(js.includes("request('group-accept'")&&js.includes("request('group-decline'")&&js.includes("request('group-rename'")&&js.includes("request('group-leave'"),'Chat group invitations, rename, and leave actions are wired');
assert.ok(!js.includes('Group DMs are not supported.'),'Chat no longer advertises group DMs as unsupported');
assert.ok(html.includes('PRIVATE CONVERSATIONS')&&html.includes('voice-relay-trickle-v3'),'Chat page exposes and cache-versions the group conversation UI');
console.log('Cosmic Chat visual structure, responsive theme, account controls, tour launch limits, touch actions, emoji picker, and async UI checks passed.');
