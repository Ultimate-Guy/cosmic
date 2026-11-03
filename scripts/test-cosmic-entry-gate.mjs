#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [lessons, gate, chatPage, chatClient, hub, commandCenter, appShell, appsPage] = await Promise.all([
  read('../pages/lessons/lessons.html'),
  read('./cosmic-required-account.js'),
  read('../chat.html'),
  read('./cosmic-chat.js'),
  read('./cosmic-hub.js'),
  read('./cosmic-command-center.js'),
  read('../apps/app.html'),
  read('../apps/apps.html')
]);

const beginAt=lessons.indexOf('function beginAccountGate()');
const loginRevealAt=lessons.indexOf('function revealGamesAfterLogin()');
const guestRevealAt=lessons.indexOf('function revealGamesAsGuest()');
const finishAt=lessons.indexOf('async function finishEntry()');
assert.ok(beginAt>=0&&loginRevealAt>beginAt&&guestRevealAt>loginRevealAt&&finishAt>guestRevealAt,
  'Entry, verified-login and guest reveal handlers must be defined in order');

const begin=lessons.slice(beginAt,loginRevealAt);
const loginReveal=lessons.slice(loginRevealAt,guestRevealAt);
const guestReveal=lessons.slice(guestRevealAt,finishAt);
assert.ok(begin.includes("document.getElementById('site-content').style.display='none'"),
  'the catalog stays hidden until Entry has succeeded and the user chooses account or guest access');
assert.ok(begin.includes('gamesRevealed=false')&&begin.includes("new Event('cosmic-entry-ready')"),
  'Entry resets catalog state and announces the accepted Entry event');
assert.ok(loginReveal.includes('!isUnlocked()')&&loginReveal.includes('gamesRevealed')&&loginReveal.includes("sessionStorage.setItem(ACCESS_KEY,'1')")&&loginReveal.includes('showGames();loadRegistry();'),
  'verified account login grants session access and reveals the catalog');
assert.ok(guestReveal.includes('!accountGatePending')&&guestReveal.includes('!isUnlocked()')&&guestReveal.includes('gamesRevealed'),
  'guest reveal is also session-gated and idempotent');
assert.ok(guestReveal.includes("sessionStorage.setItem(ACCESS_KEY,'1')")&&guestReveal.includes('showGames();loadRegistry();')&&guestReveal.includes('__COSMIC_ACCOUNT_GUEST__=true'),
  'explicit guest continuation grants session access without authenticating an account');
assert.ok(lessons.includes("window.addEventListener('cosmic-account-guest-continued',revealGamesAsGuest)"),
  'the account form guest action releases the catalog gate');
assert.ok(gate.includes("const GUEST_KEY = 'cosmicGuestModeV1'")&&gate.includes("new Event('cosmic-account-guest-continued')"),
  'account gate stores a tab-scoped guest choice and passes it to the Games page');
assert.ok(gate.includes('guestButton.hidden = !isEntryPage'),
  'guest bypass is only offered on the Games Entry page, not on Chat or other account-protected pages');
assert.ok(gate.includes('account-request-timeout')&&gate.includes('clearTimeout(timer)'),
  'Cloud account requests time out and display a recoverable error instead of waiting indefinitely');

const finish=lessons.slice(finishAt,lessons.indexOf('function restoreAccountAfterAdminGate(',finishAt));
assert.ok(finish.includes('beginAccountGate()')&&!finish.includes('showGames()')&&!finish.includes('loadRegistry()'),
  'passing Entry opens Cosmic Accounts instead of bypassing account authentication');
const checkPassStart=lessons.indexOf('function checkPass()');
const checkPassEnd=lessons.indexOf("document.getElementById('pass-field').addEventListener",checkPassStart);
const checkPass=lessons.slice(checkPassStart,checkPassEnd);
assert.ok(checkPass.includes("__COSMIC_FIRST_ACCOUNT_SETUP__=!hasKnownCosmicAccount()")&&checkPass.includes('finishEntry()')&&!checkPass.includes("openAdminGate('entry')"),
  'the account form appears immediately after Entry; first-time users default to Create Account before admin verification');
assert.ok(lessons.includes("window.__COSMIC_REQUIRE_ADMIN_PASSWORD__=(context)=>openAdminGate(context||'signup')")&&
  lessons.includes("if(context==='entry'){window.__COSMIC_FIRST_ACCOUNT_SETUP__=!hasKnownCosmicAccount();await finishEntry();return;}"),
  'successful entry-admin verification opens Cosmic Accounts and flags the initial account setup form');
assert.ok(lessons.includes('z-index:2147483647')&&lessons.includes('function cancelAdminPass()'),
  'admin password appears above the accounts dialog and can be cancelled back to account login');
assert.ok(lessons.includes("if(adminGateContext==='entry')")&&
  lessons.includes("if(entry)entry.style.display='grid'"),
  'cancelling the first-time Entry admin gate returns to the Entry form instead of leaving a blank screen');
assert.ok(gate.includes('const firstAccountSetup = window.__COSMIC_FIRST_ACCOUNT_SETUP__ === true')&&
  gate.includes("let mode = firstAccountSetup ? 'create' : 'login';"),
  'new first-time users see Create Account immediately after Entry; returning users see login first');
assert.ok(gate.includes('name="private_name"')&&gate.includes('Only the Cosmic owner can view this in private developer Accounts'),'signup form offers optional private nickname');
assert.ok(gate.includes('async function maybePromptPrivateIdentity(account)')&&gate.includes("action:'dismiss'")&&gate.includes("action:'save'"),'existing users receive a skippable prompt after Entry');
assert.ok(gate.includes("if(isEntryPage&&hasEntry())void maybePromptPrivateIdentity(existing)"),'signed-in users are prompted on the Games page after Entry');
assert.ok(gate.includes("if(mode==='login'&&isEntryPage&&hasEntry())void maybePromptPrivateIdentity(account)"),'manual existing-account login also triggers prompt');
assert.ok(gate.includes('private_name:privateName'),'signup transmits optional private name');
assert.ok(gate.includes('please do not enter your full legal name'),'privacy copy recommends a nickname or first name');
assert.ok(gate.includes("await window.__COSMIC_REQUIRE_ADMIN_PASSWORD__()"),
  'new users must pass admin password after the Create Account form is shown and before the Cloud signup request can run');
assert.ok(gate.includes("credentials:'include'")&&gate.includes("headers: cosmicDeviceHeaders("),
  'account requests send the persistent first-party device identifier and credentials');
assert.ok(lessons.includes('z-index:2147483647')&&lessons.includes('function cancelAdminPass()'),
  'admin password appears above the accounts dialog and can be cancelled back to account login');
assert.ok(gate.includes("let mode = firstAccountSetup ? 'create' : 'login';")&&
  gate.includes("modeButtons.find(button => button.dataset.mode === mode)?.click()"),
  'Cosmic Accounts defaults to account creation after first-time admin verification and login for returning users');
const createBranch=gate.slice(gate.indexOf("if (mode === 'create') {"),gate.indexOf("const data = await request('/api/usernames/reserve'"));
assert.ok(createBranch.includes('window.__COSMIC_REQUIRE_ADMIN_PASSWORD__')&&createBranch.includes('await window.__COSMIC_REQUIRE_ADMIN_PASSWORD__()'),
  'new users must pass admin password before the Cloud signup request can run');
assert.ok(lessons.includes("if(isUnlocked())beginAccountGate();else{document.getElementById('password-gate').style.display='grid';document.getElementById('site-content').style.display='none';}")&&!lessons.includes('returningFromGame'),
  'returning to Games cannot manufacture the Entry-unlocked flag');
assert.ok(lessons.includes("if(!gamesRevealed||!isAccessGranted()||!isUnlocked())return;")&&lessons.includes("function renderNextBatch(){\n            if(!gamesRevealed||!isAccessGranted()||!isUnlocked()){loadMoreButton.hidden=true;return;}"),
  'Search, catalog loading and More remain locked until account/guest continuation');
assert.ok(gate.includes("window.dispatchEvent(new Event('cosmic-account-authenticated'))"),
  'verified account login remains the only path that dispatches authentication');
assert.ok(gate.includes('dismissOverlay(overlay);')&&gate.includes("new Event('cosmic-account-authenticated')"),
  'account creation and login dismiss the gate only after server verification succeeds');
assert.ok(gate.includes("window.addEventListener('cosmic-entry-ready', handleEntryReady);")&&gate.includes("start({forceEntry:true})"),
  'the account gate mounts immediately after successful Entry and checks saved accounts');
assert.ok(lessons.includes("document.documentElement.style.overflowY='auto'")&&lessons.includes("document.body.style.overflowY='auto'"),
  'Entry restores page scrolling');
assert.ok(lessons.includes("scripts/cosmic-required-account.js?v=cosmic-site-ban-screen-v1-20261102")&&
  /scripts\/cosmic-hub\.js\?build=[^"']+/.test(lessons),
  'Games page requests the current account gate and a versioned Hub script (the deploy workflow may rewrite its build tag)');
assert.ok(hub.includes("#cosmic-account{position:fixed;left:12px;top:82px;right:auto;") &&
  hub.includes("function addAccountButton()"),
  'the account button must be restored at the upper-left of the game page');
assert.ok(chatPage.includes('scripts/cosmic-required-account.js?v=cosmic-site-ban-screen-v1-20261102'),
  'chat must request the current account gate script');
assert.ok(chatPage.includes('scripts/cosmic-chat.js?build=cosmic-chat-stability-v14-group-conversations'),
  'chat should use the current authenticated-friend-action client build');
assert.ok(chatClient.includes("const ACCOUNT_KEY = 'cosmicCloudAccountV1'"),
  'chat should continue using the verified Cosmic account key');
const requiredAccount=await read('../scripts/cosmic-required-account.js');
assert.ok(requiredAccount.includes("request('/site-ban-appeals'")&&requiredAccount.includes("action:'submit'")&&requiredAccount.includes("action:'status'"),
  'the permanent-ban screen must offer authenticated appeal submission and status checks');

assert.ok(appShell.includes("sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&appShell.includes("location.replace('../pages/lessons/lessons.html')"), 'direct app-wrapper URLs must return to Entry before setting iframe src');
assert.ok(appsPage.includes("sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&appsPage.includes("location.replace('../pages/lessons/lessons.html')"), 'direct Apps catalog access must return to Entry');
assert.ok(commandCenter.includes('function resolveLaunchTarget(x)')&&commandCenter.includes("u.searchParams.set('shell','cosmic-loader-v5-document-startup-watchdog')"), 'Command Center recent/pinned launches must use the guarded shell and handle absolute imported-game URLs');
console.log('Cosmic Entry account gate, More-button, app-wrapper, and Command Center bypass tests passed.');
