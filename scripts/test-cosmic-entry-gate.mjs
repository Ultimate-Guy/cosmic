#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [lessons, gate, chatPage, chatClient, hub, commandCenter, appShell, appsPage, rootPage, gameShell, deployWorkflow, worker, wranglerConfig] = await Promise.all([
  read('../pages/lessons/lessons.html'),
  read('./cosmic-required-account.js'),
  read('../chat.html'),
  read('./cosmic-chat.js'),
  read('./cosmic-hub.js'),
  read('./cosmic-command-center.js'),
  read('../apps/app.html'),
  read('../apps/apps.html'),
  read('../index.html'),
  read('../pages/lessons/game-shell.html'),
  read('../.github/workflows/static.yml'),
  read('../worker.js'),
  read('../wrangler.jsonc')
]);

const beginAt=lessons.indexOf('function beginAccountGate()');
const loginRevealAt=lessons.indexOf('function revealGamesAfterLogin()');
const finishAt=lessons.indexOf('async function finishEntry()');
assert.ok(beginAt>=0&&loginRevealAt>beginAt&&finishAt>loginRevealAt,
  'Entry and verified-login handlers must be defined in order');

const begin=lessons.slice(beginAt,loginRevealAt);
const loginReveal=lessons.slice(loginRevealAt,finishAt);
assert.ok(begin.includes("document.getElementById('site-content').style.display='none'"),
  'the catalog stays hidden until Entry and a verified account are complete');
assert.ok(begin.includes('gamesRevealed=false')&&begin.includes("dispatchCosmicEntryReady()")&&
  begin.includes("sessionStorage.removeItem(WARP_ADMIN_KEY)")&&!begin.includes("openAdminGate('warp')"),
  'Warp reaches account authentication first so new-device approval can replace the pre-login Admin Password prompt');
assert.ok(loginReveal.includes('!isUnlocked()')&&loginReveal.includes('gamesRevealed')&&loginReveal.includes("sessionStorage.setItem(ACCESS_KEY,'1')")&&loginReveal.includes('showGames();'),
  'verified account login grants session access and reveals the catalog');
assert.ok(gate.includes("device_login_request_status")&&gate.includes("if(data.pending===true)"),
  'new Warp devices wait for owner approval during account login rather than receiving a session immediately');
assert.ok(loginReveal.includes('continueToPendingDestination()'),
  'successful account verification resumes the protected route or pending Warp target');
assert.ok(!lessons.includes('function revealGamesAsGuest')&&!lessons.includes('cosmic-account-guest-continued')&&
  !gate.includes('data-guest')&&!gate.includes('Continue as guest'),
  'guest continuation is removed so a new visitor must submit a Cloud account request');
assert.ok(gate.includes('account-request-timeout')&&gate.includes('clearTimeout(timer)'),
  'Cloud account requests time out and display a recoverable error instead of waiting indefinitely');
assert.ok(gate.includes('const PENDING_DESTINATION_KEY')&&gate.includes('sendToEntry(location.href)')&&
  gate.includes('if (!isEntryPage && !hasEntry())'),
  'all protected non-Entry routes return through Entry and preserve their intended destination');

const finish=lessons.slice(finishAt,lessons.indexOf('function restoreAccountAfterAdminGate(',finishAt));
assert.ok(finish.includes('beginAccountGate()')&&!finish.includes('showGames()')&&!finish.includes('loadRegistry()'),
  'passing Entry opens Cosmic Accounts instead of bypassing account authentication');
const checkPassStart=lessons.indexOf('function checkPass()');
const checkPassEnd=lessons.indexOf("document.getElementById('pass-field').addEventListener",checkPassStart);
const checkPass=lessons.slice(checkPassStart,checkPassEnd);
assert.ok(checkPass.includes("__COSMIC_FIRST_ACCOUNT_SETUP__=!hasKnownCosmicAccount()")&&checkPass.includes('finishEntry()')&&!checkPass.includes("openAdminGate('entry')"),
  'an already approved browser proceeds to the account form without an in-hub owner popup');
assert.ok(checkPass.includes('location.origin!==WORKER_ORIGIN') && checkPass.includes("location.assign(WORKER_ORIGIN+'/')") && checkPass.includes("result.error==='invalid-owner-password'") && checkPass.includes("credentials:'include'"),
  'entry fallback sends new or cross-origin browsers to the first-party math sign-in instead of silently failing the owner check');
assert.ok(lessons.includes("window.__COSMIC_REQUIRE_ADMIN_PASSWORD__=(context)=>openAdminGate(context||'signup')")&&
  lessons.includes("if(context==='entry'){window.__COSMIC_FIRST_ACCOUNT_SETUP__=!hasKnownCosmicAccount();await finishEntry();return;}"),
  'successful entry-admin verification opens Cosmic Accounts and flags the initial account setup form');
assert.ok(lessons.includes('z-index:2147483647')&&lessons.includes('function cancelAdminPass()'),
  'admin password appears above the accounts dialog and can be cancelled back to account login');
assert.ok(lessons.includes("if(adminGateContext==='entry'||adminGateContext==='warp')")&&
  lessons.includes("if(entry)entry.style.display='grid'")&&lessons.includes("sessionStorage.removeItem(WARP_ADMIN_KEY)"),
  'cancelling Entry or Warp admin verification returns to the Entry form without granting access');
assert.ok(gate.includes('const firstAccountSetup = !loginOnly && window.__COSMIC_FIRST_ACCOUNT_SETUP__ === true')&&
  gate.includes("let mode = firstAccountSetup ? 'create' : 'login';"),
  'new first-time users see Create Account immediately after Entry; returning users see login first');
assert.ok(gate.includes("document.querySelector('#appframe[data-cosmic-prxy]')") &&
  gate.includes("overlay.querySelector('.cra-switch').remove()") &&
  gate.includes('Login with your Cosmic account'), 'only the pinned Pr-xy wrapper renders a login-only gate');
assert.ok(gate.includes('name="private_name"')&&gate.includes('Only the Cosmic owner can view this in private developer Accounts'),'signup form offers optional private nickname');
assert.ok(gate.includes('async function maybePromptPrivateIdentity(account)')&&gate.includes("action:'dismiss'")&&gate.includes("action:'save'"),'existing users receive a skippable prompt after Entry');
assert.ok(gate.includes("if(isEntryPage&&hasEntry())void maybePromptPrivateIdentity(activeAccount)"),'signed-in users with a normalized saved token are prompted on the Games page after Entry');
assert.ok(gate.includes("if(mode==='login'&&isEntryPage&&hasEntry())void maybePromptPrivateIdentity(account)"),'manual existing-account login also triggers prompt');
assert.ok(gate.includes('private_name:privateName'),'signup transmits optional private name');
assert.ok(gate.includes('please do not enter your full legal name'),'privacy copy recommends a nickname or first name');
const createBranchStart=gate.indexOf("if (!loginOnly && mode === 'create') {");
const createBranchEnd=gate.indexOf("} else {",createBranchStart);
const createBranch=gate.slice(createBranchStart,createBranchEnd);
assert.ok(createBranch.includes("request('/api/usernames/reserve'")&&createBranch.includes('savePendingRequest('),
  'the signup request must be persisted into the owner queue before the admin-password step');
assert.ok(!createBranch.includes("window.__COSMIC_REQUIRE_ADMIN_PASSWORD__") && createBranch.includes('waiting for the Cosmic owner to approve it'),
  'owner verification is on the study page, not a second popup after a request is submitted');
assert.ok(worker.includes("if (!(await hasValidEntrySession(request, env)))") && worker.includes("adminPassword !== adminExpected") &&
  worker.includes("hmacKey('cosmic-entry-session-v2:' + expected)") && worker.includes('payload.v !== 2'),
  'new browsers require owner approval and returning cookies cannot be forged with the shared entry code');
assert.ok(gate.includes("credentials:'include'")&&gate.includes("headers: cosmicDeviceHeaders("),
  'account requests send the persistent first-party device identifier and credentials');
assert.ok(lessons.includes('z-index:2147483647')&&lessons.includes('function cancelAdminPass()'),
  'admin password appears above the accounts dialog and can be cancelled back to account login');
assert.ok(gate.includes("let mode = firstAccountSetup ? 'create' : 'login';")&&
  gate.includes("modeButtons.find(button => button.dataset.mode === mode)?.click()"),
  'Cosmic Accounts defaults to account creation after first-time admin verification and login for returning users');

assert.ok(lessons.includes("if(isUnlocked()){beginAccountGate();}else{try{sessionStorage.removeItem(ACCESS_KEY);sessionStorage.removeItem('cosmicGuestModeV1');}catch(e){}document.getElementById('password-gate').style.display='grid';document.getElementById('site-content').style.display='none';}")&&!lessons.includes('returningFromGame'),
  'returning to Games cannot manufacture the Entry-unlocked flag or reuse legacy guest access');
assert.ok(lessons.includes("if(!gamesRevealed||!isAccessGranted()||!isUnlocked())return;")&&lessons.includes("function renderNextBatch(){\n            if(!gamesRevealed||!isAccessGranted()||!isUnlocked()){loadMoreButton.hidden=true;return;}"),
  'Search, catalog loading and More remain locked until verified account authentication');
assert.ok(gate.includes("window.dispatchEvent(new Event('cosmic-account-authenticated'))"),
  'verified account login remains the only path that dispatches authentication');
assert.ok(gate.includes('dismissOverlay(overlay);')&&gate.includes("new Event('cosmic-account-authenticated')"),
  'account creation and login dismiss the gate only after server verification succeeds');
assert.ok(gate.includes("window.addEventListener('cosmic-entry-ready', handleEntryReady);")&&gate.includes("start({forceEntry:true})"),
  'the account gate mounts immediately after successful Entry and checks saved accounts');
assert.ok(lessons.includes("document.documentElement.style.overflowY='auto'")&&lessons.includes("document.body.style.overflowY='auto'"),
  'Entry restores page scrolling');
assert.ok(deployWorkflow.includes("'cosmic-required-account.js':build_tag")&&
  deployWorkflow.includes("'scripts/cosmic-required-account.js?build='"),
  'the deploy workflow cache-busts the shared account gate and verifies the built login popup asset');
assert.ok(lessons.includes("scripts/cosmic-required-account.js?v=cosmic-entry-account-gate-v6-home")&&
  /scripts\/cosmic-hub\.js\?build=[^"']+/.test(lessons),
  'Games page requests the current account gate and a versioned Hub script (the deploy workflow may rewrite its build tag)');
assert.ok(hub.includes("#cosmic-account{position:fixed;left:12px;top:82px;right:auto;") &&
  hub.includes("function addAccountButton()"),
  'the account button must be restored at the upper-left of the game page');
assert.ok(chatPage.includes('scripts/cosmic-required-account.js?v=cosmic-entry-required-account-v3-20261111'),
  'chat must request the current account gate script');
assert.ok(chatPage.includes('scripts/cosmic-chat.js?build=voice-relay-trickle-v3'),
  'chat should use the current authenticated-friend-action client build');
assert.ok(chatClient.includes("const ACCOUNT_KEY = 'cosmicCloudAccountV1'"),
  'chat should continue using the verified Cosmic account key');
const requiredAccount=await read('../scripts/cosmic-required-account.js');
assert.ok(requiredAccount.includes("request('/site-ban-appeals'")&&requiredAccount.includes("action:'submit'")&&requiredAccount.includes("action:'status'"),
  'the permanent-ban screen must offer authenticated appeal submission and status checks');

assert.ok(appShell.includes("sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&appShell.includes("location.replace('../pages/lessons/lessons.html')"), 'direct app-wrapper URLs must return to Entry before setting iframe src');
assert.ok(appsPage.includes("sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&appsPage.includes("location.replace('../pages/lessons/lessons.html')"), 'direct Apps catalog access must return to Entry');
assert.ok(commandCenter.includes('function resolveLaunchTarget(x)')&&commandCenter.includes("u.searchParams.set('shell','cosmic-loader-v11-recovery-rearm')"), 'Command Center recent/pinned launches must use the guarded shell and handle absolute imported-game URLs');
assert.ok(rootPage.includes('cosmic-required-account.js?v=cosmic-entry-account-gate-v6-home')&&
  rootPage.includes("sessionStorage.getItem('cosmicGamesUnlocked') === '1'")&&
  rootPage.includes("location.replace(entryUrl.href)"),
  'direct Cosmic Dashboard navigation must return to Entry and load the verified account gate before rendering');
assert.ok(commandCenter.includes("sessionStorage.setItem('cosmicWarpRequireAdminV1','1')")&&
  commandCenter.includes("sessionStorage.removeItem('cosmicGamesUnlocked')")&&
  commandCenter.includes("location.href=new URL(BASE+'pages/lessons/lessons.html',location.href).href")&&commandCenter.includes("params.get('cosmicWarp')==='resume'"),
  'Warp must clear old Entry access, require fresh admin verification, and resume only after account authentication');
assert.ok(commandCenter.includes('function hasVerifiedEntryAccess()')&&commandCenter.includes("sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'"),
  'game launches must require both the current Entry session and a verified Cloud account session');
assert.ok(gameShell.includes("entryAccessGranted=sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&
  gameShell.includes("if(!entryAccessGranted){location.replace(home);return;}")&&
  !gameShell.includes("cloudAccount=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null')"),
  'game shell requires the Entry access grant without adding a second Cloud-token gate that breaks direct shell launches and iframe validation');
assert.ok(lessons.includes("function hasCompletedAdminGate(){return adminGateCompleteInMemory;}")&&
  !lessons.includes("localStorage.getItem(ADMIN_SEEN_KEY)"),
  'admin-password verification must not be bypassed by a stale browser-wide remembered flag');

// Server-side Entry gate: the access code is verified by the Worker and only a
// signed session cookie releases the real HTML/scripts/assets.
assert.ok(worker.includes('function handleEntryAuth(request, env)') &&
  worker.includes('function hasValidEntrySession(request, env)') &&
  worker.includes('const entryAttemptTracker = new Map();') &&
  worker.includes("const ENTRY_SESSION_COOKIE = 'study_session'"),
  'Entry verification must live in the Worker with per-client attempt limiting and a signed cookie');
assert.ok(worker.includes("if (url.pathname === '/api/entry-auth') return handleEntryAuth(request, env)"),
  'the Worker router must expose /api/entry-auth');
assert.ok(worker.includes('function serveBotOrDirectScriptDecoy(request, url, forced = false)') &&
  worker.includes('const facade = serveBotOrDirectScriptDecoy(request, url, true);'),
  'requests without a valid Entry session must hit the forced AP Calculus facade');
assert.ok(worker.includes('window.__COSMIC_ENTRY_SESSION__=true'),
  'verified sessions must be flagged into lessons.html so the gate auto-advances');
{
  const decoyStart = worker.indexOf('function studyDecoyHtmlResponse()');
  const decoyEnd = worker.indexOf('function studyDecoySwResponse()', decoyStart);
  const decoy = worker.slice(decoyStart, decoyEnd);
  assert.ok(decoy.includes('aria-selected="true" data-unit="1"') && decoy.includes('Unit 1: Limits &amp; Continuity'),
    'the facade must open on the active Unit 1 panel, not a mismatched default view');
  assert.ok(decoy.includes('action="/api/entry-auth"') && decoy.includes('method="post"') && decoy.includes('name="admin_password"'),
    'the facade sign-in posts both fields via a plain HTML form (works with JavaScript disabled)');
  assert.ok(worker.includes('Too many attempts. Please wait a few minutes and try again.'),
    'rate-limit feedback must be surfaced to the sign-in form');
  assert.ok(!/cosmic-hub\.js|game-shell|WORKSPACE ACCESS|Cosmic Platform/i.test(decoy),
    'the public facade must not mention any authenticated Cosmic surface');
}
assert.ok(worker.includes('function studyDecoyFaviconResponse()') &&
  worker.includes('function studyDecoyNotFoundResponse()'),
  'the facade must answer favicon and unknown-path probes without exposing app assets');
assert.ok(JSON.parse(wranglerConfig).assets?.run_worker_first?.includes('/*'),
  'documents, APIs and dynamic proxy routes must be Worker-first');
console.log('Cosmic Entry account gate, More-button, app-wrapper, and Command Center bypass tests passed.');
