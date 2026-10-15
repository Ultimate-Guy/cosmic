#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [lessons, gate, chatPage, chatClient, hub] = await Promise.all([
  read('../pages/lessons/lessons.html'),
  read('./cosmic-required-account.js'),
  read('../chat.html'),
  read('./cosmic-chat.js'),
  read('./cosmic-hub.js')
]);

const beginAt=lessons.indexOf('function beginAccountGate()');
const revealAt=lessons.indexOf('function revealGamesAfterLogin()');
const finishAt=lessons.indexOf('async function finishEntry()');
assert.ok(beginAt>=0&&revealAt>beginAt&&finishAt>revealAt,'entry gate and authenticated reveal handlers must be defined in order');
const begin=lessons.slice(beginAt,revealAt);
const reveal=lessons.slice(revealAt,finishAt);
assert.ok(begin.includes("document.getElementById('site-content').style.display='none'"),
  'game catalog must remain hidden while Cosmic account login is pending');
assert.ok(begin.includes('gamesRevealed=false'),
  'a fresh account-gate attempt must reset the games-revealed guard');
assert.ok(begin.includes("new Event('cosmic-entry-ready')"),
  'successful Cosmic Entry should open the account sign-in/sign-up step');
assert.ok(reveal.includes("new Event")===false,'reveal handler should not re-open the account gate');
assert.ok(reveal.includes('!isUnlocked()')&&reveal.includes('gamesRevealed'),
  'catalog reveal must be session-gated and idempotent');
assert.ok(reveal.includes('showGames();loadRegistry();'),
  'game catalog can only be displayed and loaded by the authenticated reveal handler');
const finish=lessons.slice(finishAt,lessons.indexOf('async function openAdminGate()',finishAt));
assert.ok(finish.includes('beginAccountGate()')&&!finish.includes('showGames()')&&!finish.includes('loadRegistry()'),
  'passing Cosmic Entry must not show the games or load the registry before account auth');
const initial=lessons.slice(lessons.indexOf('const returningFromGame='),lessons.indexOf('searchInput.addEventListener',lessons.indexOf('const returningFromGame=')));
assert.ok(initial.includes('beginAccountGate()')&&!initial.includes('showGames();')&&!initial.includes('loadRegistry();'),
  'returning or refreshing must still pass through the account gate before the game catalog');
assert.ok(gate.includes("window.dispatchEvent(new Event('cosmic-account-authenticated'))"),
  'a verified existing account must signal the entry page to reveal games');
assert.ok(gate.includes('dismissOverlay(overlay);')&&gate.includes("new Event('cosmic-account-authenticated')"),
  'new account creation and login must release the gate only after account verification succeeds');
assert.ok(gate.includes("window.addEventListener('cosmic-entry-ready', handleEntryReady);") &&
  gate.includes("function handleEntryReady()") && gate.includes("start({forceEntry:true})"),
  'the account gate must mount the account form immediately after Cosmic Entry and keep accepting future entry events');
assert.ok(lessons.includes("document.documentElement.style.overflowY='auto'") &&
  lessons.includes("document.body.style.overflowY='auto'"),
  'Cosmic Entry must restore document and body scrolling when revealing the game page');
assert.ok(lessons.includes("scripts/cosmic-required-account.js?v=entry-black-screen-v5") &&
  lessons.includes("scripts/cosmic-hub.js?build=account-button-v5"),
  'the live game page must request the fresh account gate and hub scripts');
assert.ok(hub.includes("#cosmic-account{position:fixed;left:12px;top:82px;right:auto;") &&
  hub.includes("function addAccountButton()"),
  'the account button must be restored at the upper-left of the game page');
assert.ok(chatPage.includes('scripts/cosmic-required-account.js?v=flex-usernames-v4'),
  'chat must request the current account gate script');
assert.ok(chatPage.includes('scripts/cosmic-chat.js?build=cosmic-orbit-v4'),
  'chat should use the current sign-out-aware client build');
assert.ok(chatClient.includes("const ACCOUNT_KEY = 'cosmicCloudAccountV1'"),
  'chat should continue using the verified Cosmic account key');

console.log('Cosmic Entry account gate, verified login handoff, and chat account wiring tests passed.');
