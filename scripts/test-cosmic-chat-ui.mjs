#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [html, css, js] = await Promise.all([
  read('../chat.html'),
  read('../css/cosmic-chat.css'),
  read('./cosmic-chat.js')
]);

assert.ok(html.includes('css/cosmic-chat.css?v=cosmic-orbit-v7'), 'chat must load the refreshed Discord-inspired theme');
assert.ok(html.includes('scripts/cosmic-chat.js?build=cosmic-orbit-v7'), 'chat must load the matching chat script cache version');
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
  'chat-open-staff','chat-sign-out','chat-tour-start'
]) assert.ok(html.includes('id="'+id+'"'), 'existing chat control must remain present: '+id);

for (const selector of [
  '.server-rail', '.server-rail-item:hover', '.chat-sidebar', '.chat-main',
  '.chat-members', '.channel-button.active', '.message-actions',
  '.chat-compose:focus-within', '.member-row:hover', '.chat-modal-wrap',
  '@media (max-width: 1180px)', '@media (max-width: 760px)',
  '@media (prefers-reduced-motion: reduce)'
]) assert.ok(css.includes(selector), 'Discord-inspired theme must include '+selector);

for (const hook of [
  "function renderSidebar()", "function renderMessages(forceScroll=false)",
  "function sendMessage(event)", "function openDM(peer)", "function showStaffConsole",
  "function startChatTour()", "window.addEventListener('cosmic-account-logged-out',activateAccount)"
]) assert.ok(js.includes(hook), 'existing chat behavior must remain: '+hook);

assert.ok(js.includes("const TOUR_AUTO_OPEN_LIMIT = 2"), 'guided tour must auto-launch for exactly the first two authenticated visits');
assert.ok(js.includes("TOUR_AUTO_OPEN_KEY+encodeURIComponent(username)"), 'tour auto-open counts must be scoped to the normalized account');
assert.ok(js.includes("if(opened>=TOUR_AUTO_OPEN_LIMIT)return"), 'tour must stop auto-launching once two visits have been counted');
assert.ok(js.includes("Cosmic automatically starts this tour during your first two visits to Chat. After that, it stays out of your way. Click Tour in the top bar any time you want a refresher."), 'the tour must explain the first-two-visits behavior and manual replay');
assert.ok(js.includes("localStorage.setItem(key,String(opened+1))"), 'authenticated chat visits must be counted before auto-launch');
assert.ok(html.includes('title="Replay the guided tour any time"'), 'Tour button should tell users it can be replayed');
assert.ok(js.includes("{target:'.server-rail',title:'Find Games, YouTube, and Apps'"), 'tour must directly spotlight the space switcher');
for (const name of ['Click 🎮 for Games','▶ for Cosmic YouTube','▦ for Apps','✧ for Cosmic Studio','☄ to return to Chat','this same icon rail sits just above the channel list']) {
  assert.ok(js.includes(name), 'tour must explain navigation option: '+name);
}
assert.ok(js.includes('The Home button beside the Cosmic logo takes you back to the main Cosmic Games page.'), 'tour must explicitly explain the separate Home button');
assert.ok(css.includes('Keep the space-switcher discoverable on touch screens, not hidden away.'), 'space switcher must remain visible on mobile');
assert.ok(css.includes('grid-template-rows: 42px 100px minmax(0, 1fr)') && css.includes('grid-template-rows: 40px 98px minmax(0, 1fr)'), 'mobile layout must reserve space for the navigation rail');
console.log('Cosmic Chat visual structure, responsive theme, account controls, tour launch limits and existing behavior checks passed.');
