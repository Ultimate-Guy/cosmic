#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [gate, hub, chat, chatPage, lessons, css] = await Promise.all([
  read('./cosmic-required-account.js'),
  read('./cosmic-hub.js'),
  read('./cosmic-chat.js'),
  read('../chat.html'),
  read('../pages/lessons/lessons.html'),
  read('../css/cosmic-chat.css')
]);

assert.ok(gate.includes("const ACCOUNT_KEY = 'cosmicCloudAccountV1'"), 'shared Cloud account token key must be defined');
assert.ok(gate.includes("localStorage.removeItem(ACCOUNT_KEY)")&&gate.includes("localStorage.removeItem(CURRENT_USER_KEY)"),
  'global logout must clear the Cloud token and displayed username');
assert.ok(gate.includes("sessionStorage.removeItem('cosmicGamesUnlocked')")&&gate.includes("sessionStorage.removeItem('cosmicReturnFromGame')"),
  'logout must invalidate current-tab Entry and game-return state');
assert.ok(gate.includes("window.dispatchEvent(new Event('cosmic-account-logged-out'))"),
  'logout must broadcast the same-tab sign-out event');
assert.ok(gate.includes("event.key === ACCOUNT_KEY && !event.newValue"),
  'cross-tab token removal must trigger logout handling');
assert.ok(gate.includes('let authGeneration = 0')&&gate.includes('generation !== authGeneration'),
  'in-flight account verification must not restore a token after logout');
assert.ok(gate.includes("document.getElementById('cosmic-required-account-style')")&&gate.includes("mounted = !!document.getElementById('cosmic-required-account')"),
  'the login overlay must be able to mount again after a successful login/logout cycle');
assert.ok(gate.includes('dismissOverlay(overlay);'), 'successful account auth must reset the overlay-mounted flag');

const logoutStart=gate.indexOf('async function logout()');
const logoutEnd=gate.indexOf('window.CosmicAccount = Object.freeze',logoutStart);
const logoutHandler=gate.slice(logoutStart,logoutEnd);
assert.ok(hub.includes('async function logoutAccount()')&&hub.includes('await window.CosmicAccount.logout()')&&!hub.includes("error?.message==='account-sync-conflict'"),
  'Cosmic Hub does not block logout on an already-preserved sync conflict');
assert.ok(logoutHandler.includes('const result=await cloud.sync()')&&logoutHandler.includes("result?.direction==='conflict'")&&logoutHandler.includes('cosmic-account-logout-sync-conflict')&&!logoutHandler.includes('throw error'),
  'shared logout preserves both snapshots but still clears the account session after a conflict');
assert.ok(chat.includes("$('chat-sign-out').addEventListener('click',async()=>{")&&chat.includes('await window.CosmicAccount.logout()')&&chat.includes('Sign-out paused because Cosmic could not complete its Cloud sync')&&!chat.includes("if(result?.direction==='conflict')throw"),
  'Chat logout permits preserved conflicts but continues to report real Cloud sync failures');
assert.ok(!hub.includes("localStorage.removeItem(SESSION);location.reload();"),
  'username-only logout must be removed');
assert.ok(hub.includes("e.key==='cosmicCloudAccountV1'"), 'the hub identity must react to cross-tab token changes');

assert.ok(chatPage.includes('id="chat-sign-out"'), 'Cosmic Chat must expose a Sign out action');
assert.ok(chatPage.includes('scripts/cosmic-required-account.js?v=cosmic-entry-required-account-v3-20261111'), 'chat must load the current account gate script');
assert.ok(chatPage.includes('css/cosmic-chat.css?v=cosmic-orbit-v10-complete'), 'chat must load the current sign-out styles');
assert.ok(chat.includes("$('chat-sign-out').addEventListener('click'"), 'chat Sign out button must be wired');
assert.ok(chat.includes("function clearSignedOutChat()")&&chat.includes("state.authGeneration+=1"),
  'chat must clear authenticated UI and invalidate in-flight authenticated requests');
assert.ok(chat.includes("window.addEventListener('cosmic-account-logged-out',activateAccount)"),
  'same-tab sign-out must reset chat state');
assert.ok(chat.includes("event.key==='cosmicCurrentUserV1'"), 'chat must react to cross-tab identity changes');
assert.ok(css.includes('.chat-signout-button{'), 'the sign-out control must have explicit styling');

assert.ok(lessons.includes("window.addEventListener('cosmic-account-logged-out',resetAfterAccountLogout)"),
  'logging out on the games page must return to Cosmic Entry');
assert.ok(lessons.includes("e.key==='cosmicCloudAccountV1'&&!e.newValue"),
  'logging out in another tab must return an open games tab to Entry');
const begin=lessons.slice(lessons.indexOf('function beginAccountGate()'),lessons.indexOf('function revealGamesAfterLogin()'));
assert.ok(begin.includes('gamesRevealed=false'), 'the games reveal guard must reset on every new entry attempt');

for (const path of ['apps/apps.html','apps/app.html','cosmic-doctor.html','settings/settings.html','youtube/youtube.html']) {
  const page=await read('../'+path);
  const version=path==='apps/app.html'?'cosmic-entry-required-account-prxy-v3':path==='settings/settings.html'?'cosmic-entry-account-gate-v4-verified-identity':'cosmic-entry-required-account-v3-20261111';
  assert.ok(page.includes('cosmic-required-account.js?v='+version), path+' must load the current global logout gate');
}
console.log('Cosmic cross-tab logout, repeatable account gate, and chat sign-out regression tests passed.');
