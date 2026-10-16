#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [html, css, js] = await Promise.all([
  read('../chat.html'),
  read('../css/cosmic-chat.css'),
  read('./cosmic-chat.js')
]);

assert.ok(html.includes('css/cosmic-chat.css?v=cosmic-orbit-v5'), 'chat must load the refreshed Discord-inspired theme');
assert.ok(html.includes('scripts/cosmic-chat.js?build=cosmic-orbit-v5'), 'chat must load the matching chat script cache version');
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

console.log('Cosmic Chat visual structure, navigation, responsive theme, account controls and existing behavior checks passed.');
