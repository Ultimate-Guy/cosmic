#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [worker, accountGate, wrapper, shell, lessons, hub, enhancements, cloudProfile, platform, devTools] = await Promise.all([
  read('../worker.js'),
  read('./cosmic-required-account.js'),
  read('./cosmic-wrapper-controls.js'),
  read('../pages/lessons/game-shell.html'),
  read('../pages/lessons/lessons.html'),
  read('./cosmic-hub.js'),
  read('./cosmic-platform-enhancements.js'),
  read('./cosmic-cloud-profile.js'),
  read('./cosmic-platform.js'),
  read('./cosmic-dev-tools.js')
]);

const liveAccountSmoke=await read('./test-cosmic-cloud-account-live.mjs');
assert.ok(!liveAccountSmoke.includes('/api/usernames/reserve')&&!liveAccountSmoke.includes('account_request_cancel'),
  'live validation must never create or cancel production signup requests or send test signup notifications');
assert.ok(liveAccountSmoke.includes('X-Cosmic-Device')&&liveAccountSmoke.includes("action:'notifications_list'"),
  'read-only live account smoke tests use the normal device header and verify protected account notifications');

// Browser-facing registry responses must go through the Worker's CORS wrapper.
const routeChecks = [
  {needle: "if (url.pathname === '/api/accounts/login'", expected: "return withCosmicPrxyStatusCookie(request,cosmicWithDeviceCookie(response,request),env);"},
  {needle: "if (url.pathname === '/api/accounts/password'", expected: "return forwardRegistryPath(request, env, '/password');"},
  {needle: "if (url.pathname === '/api/cosmic-profile' && request.method === 'POST'", expected: "return forwardRegistryPath(request, env, '/profile');"},
  {needle: "if (url.pathname === '/api/cosmic-events'", expected: "return forwardRegistryPath(request, env, '/events');"},
  {needle: "if (url.pathname === '/api/admin/cosmic-event'", expected: "return forwardRegistryPath(request, env, '/events');"},
  {needle: "if ((url.pathname === '/api/usernames/reserve'", expected: "return forwardRegistryPath(request, env, target);"},
  {needle: "if (url.pathname === '/api/private-identity'", expected: "return forwardRegistryPath(request,env,'/private-identity');"},
  {needle: "if (url.pathname.startsWith('/api/rooms/')", expected: "return forwardRegistryPath(request, env, '/rooms/'+code);"}
];
assert.ok(worker.includes("const response=await forwardRegistryPath(request, env, '/login');")&&worker.includes('return withCosmicPrxyStatusCookie(request,cosmicWithDeviceCookie(response,request),env);'),
  'account login preserves browser-facing CORS forwarding while refreshing the durable device cookie');
for (const {needle, expected} of routeChecks) {
  const index = worker.indexOf(needle);
  assert.ok(index >= 0, 'missing Worker route: ' + needle);
  assert.ok(worker.slice(index, index + 1200).includes(expected), needle + ' must add browser-facing CORS headers');
}
const profileGetStart = worker.indexOf("if (url.pathname === '/api/cosmic-profile' && request.method === 'GET')");
const profileGetEnd = worker.indexOf("if (url.pathname === '/api/cosmic-events'", profileGetStart);
assert.ok(profileGetStart >= 0 && profileGetEnd > profileGetStart, 'profile verification route must exist');
const profileGetRoute=worker.slice(profileGetStart, profileGetEnd);
assert.ok(profileGetRoute.includes('return forwardJsonResponse(request, internal);'),
  'new-account profile verification must add browser-facing CORS headers');
assert.ok(profileGetRoute.includes("internalUrl.searchParams.set('username',username)") &&
  profileGetRoute.includes("internalHeaders.set('Authorization','Bearer '+token)") &&
  !profileGetRoute.includes("internalUrl.searchParams.set('account_token'") &&
  profileGetRoute.includes("new Request(internalUrl,{method:'GET',headers:internalHeaders})") &&
  !profileGetRoute.includes("method:'POST'"),
  'Cloud profile reads must remain GET requests inside the Durable Object and must never trigger profile writes');
assert.ok(!worker.includes("return env.USERNAME_REGISTRY.get(id).fetch(new Request(new URL('/login',request.url),request));"),
  'login must not return a raw Durable Object response without CORS');
assert.ok(!worker.includes("return env.USERNAME_REGISTRY.get(id).fetch(new Request(new URL('/password',request.url),request));"),
  'password changes must not return a raw Durable Object response without CORS');

assert.ok(worker.includes("'INSERT OR IGNORE INTO usernames (username, created_at) VALUES (?, ?)'"),
  'signup must recover from stale username reservation rows instead of failing with an uncaught unique-key error');
assert.ok(worker.includes('Cosmic Durable Object request failed:') &&
  worker.includes("return jsonResponse(request, {ok:false,error:'cosmic-cloud-unavailable'},503);"),
  'Durable Object failures must return a CORS-enabled JSON 503 instead of a browser-hidden fetch failure');
assert.ok(worker.includes("consumeRateLimit('signup-device:'+deviceKey,4,60*60*1000)")&&
  worker.includes("consumeRateLimit('signup-ip:'+signupIpKey,12,60*60*1000)"),
  'signup requests are rate-limited to four per device and twelve per IP address per hour');
assert.ok(worker.includes('CREATE INDEX IF NOT EXISTS cosmic_account_requests_pending_username_lookup ON cosmic_account_requests(username,status,created_at)') &&
  !worker.includes('CREATE UNIQUE INDEX IF NOT EXISTS cosmic_account_requests_pending_username'),
  'Durable Object startup must not fail when legacy duplicate pending signup requests exist');
const pendingSignupStart=worker.indexOf('async reserve(username');
const pendingSignupEnd=worker.indexOf('async accountLogin(request)',pendingSignupStart);
const pendingSignupSource=worker.slice(pendingSignupStart,pendingSignupEnd);
assert.ok((pendingSignupSource.match(/if\(findPending\(\)\)/g)||[]).length>=2,
  'signup keeps duplicate-request checks both before and after password hashing without a startup unique constraint');
assert.ok(worker.includes('errorMessage: String(error?.message || \'\').slice(0,240)'),
  'server logs retain the actual Durable Object exception message for diagnosis without returning it to visitors');
const reserveStart=worker.indexOf('async reserve(username');
const hashBeforeWrites=worker.indexOf('passwordHash=await this.passwordHash(password,salt);',reserveStart);
const firstReservationWrite=worker.indexOf('INSERT INTO cosmic_account_requests',reserveStart);
assert.ok(worker.includes("iterations:100000,hash:'SHA-256'") &&
  !worker.includes("iterations:120000,hash:'SHA-256'") &&
  accountGate.includes("iterations:100000,hash:'SHA-256'") &&
  hub.includes("iterations:100000,hash:'SHA-256'"),
  'Worker, account gate, and Hub must use Cloudflare-supported matching PBKDF2 iterations');

assert.ok(worker.includes("new Request(internalUrl,{method:'GET',headers:internalHeaders})") &&
  worker.includes("for(const name of ['Cookie','CF-Connecting-IP','X-Cosmic-Device'])"),
  'profile verification carries the original device and network identity to accountForToken');
assert.ok(worker.includes("const usernameBan=await this.cosmicSiteBanForUsername(username,request);"),
  'signup checks permanent and migrated bans within its existing Durable Object request');

assert.ok(worker.includes('account-storage-read-unavailable') &&
  worker.includes('account-storage-write-unavailable') &&
  worker.includes('account-crypto-unavailable'),
  'signup must distinguish storage-read, storage-write, and secure password-processing failures');
assert.ok(worker.includes('account-storage-read-unavailable') &&
  worker.includes('account-storage-write-unavailable') &&
  worker.includes('account-crypto-unavailable') && reserveStart>=0 &&
  hashBeforeWrites>reserveStart && firstReservationWrite>hashBeforeWrites,
  'signup must distinguish retryable failure stages and hash before creating database rows');



// Exercise the actual response wrapper against an internal response with no CORS headers.
const helperStart = worker.indexOf('const ALLOWED_ORIGINS = new Set([');
const helperEnd = worker.indexOf('\nasync function hmacKey', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'CORS response helpers must exist');
const context = {Set, Headers, Response, Request, URL};
vm.runInNewContext(worker.slice(helperStart, helperEnd), context, {filename:'worker-cors-helpers.js'});
const origin = 'https://ultimate-guy.github.io';
const incoming = new Request('https://cosmicv2.v75ultimate.workers.dev/api/usernames/reserve', {
  method:'POST', headers:{Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({username:'ExampleUser',password:'test-only-password'})
});
const internal = new Response(JSON.stringify({ok:true,username:'exampleuser',account_token:'test-token'}), {
  status:201, headers:{'Content-Type':'application/json'}
});
const outgoing = await context.forwardJsonResponse(incoming, internal);
assert.equal(outgoing.headers.get('Access-Control-Allow-Origin'), origin, 'forwarding must attach the Pages origin');
assert.equal(outgoing.headers.get('Content-Type').split(';')[0], 'application/json', 'forwarding must retain JSON');
assert.equal((await outgoing.json()).ok, true, 'forwarding must preserve successful account data');

assert.ok(accountGate.includes("new Error(timedOut ? 'account-request-timeout' : 'account-service-unavailable')") &&
  accountGate.includes("'account-request-timeout':'Cosmic Cloud took too long to respond.") &&
  accountGate.includes('clearTimeout(timer)'), 'network failures and timed-out requests should become stable, recoverable API errors');
assert.ok(accountGate.includes("'invalid-api-response':'Cosmic Cloud returned an unexpected response. Please try again.'"), 'invalid API responses should show a useful error');

// Account names accept spaces, punctuation, symbols and Unicode; only empty,
// control-character, and very long inputs are rejected consistently.
assert.ok(worker.includes('function normalizeCosmicUsername(value)')&&worker.includes('function isValidCosmicUsername(value)'),
  'Worker must expose one shared flexible username validator');
assert.ok(worker.includes('length >= 1 && length <= 128')&&!worker.includes("/^[A-Za-z0-9_]{3,24}$/"),
  'Worker must remove the old 3–24 alphanumeric username rule');
assert.ok(accountGate.includes('Choose any username')&&accountGate.includes('Spaces, symbols, and non-English characters are allowed.'),
  'account gate should describe flexible usernames instead of a letters/numbers-only rule');
assert.ok(!accountGate.includes('minlength="3"')&&!accountGate.includes('maxlength="24"')&&!accountGate.includes('Username must be 3–24'),
  'account gate must not enforce or display the old username restriction');
assert.ok(!accountGate.includes('minlength="6"')&&!accountGate.includes('At least 6 characters'),
  'account gate must accept any non-empty password without HTML minimum-length restrictions');
assert.ok(hub.includes("const apiBase = location.hostname.endsWith('.github.io') ? GAME_ORIGIN : location.origin;"),
  'Hub account operations must call the Cloud Worker from GitHub Pages');
assert.ok(accountGate.includes('name="private_name"')&&accountGate.includes('Only the Cosmic owner can view this in private developer Accounts'),'signup form offers optional owner-only nickname');
assert.ok(devTools.includes("account.preferred_name||'Not provided'")&&devTools.includes('Private name: '),'developer Accounts list and details display the private name');
assert.ok(hub.includes("accountApi('/api/usernames/reserve',{username:u,password:p,request_message:requestMessage})")&&
  hub.includes("if(!data.pending||!data.request_id||!data.request_token)")&&
  hub.includes("sessionStorage.setItem('cosmicAccountSignupPendingV1'"),
  'Hub signup must send the password and optional message as a pending request, without creating a local session before owner approval');
assert.ok(hub.includes("accountApi('/api/accounts/login',{username,password})"),
  'Hub login must use the same Cloud account-login endpoint as the main account gate');
assert.ok(hub.includes("data.account_token")&&hub.includes("localStorage.setItem('cosmicCloudAccountV1'"),
  'Hub signup/login must preserve the issued Cloud token');
assert.ok(hub.includes('finally{go.disabled=false;}'),
  'account form buttons must re-enable after either success or failure');
assert.ok(!hub.includes("/^[A-Za-z0-9_]{3,24}$/")&&!hub.includes('maxlength="24"')&&!hub.includes('Use 3–24 letters'),
  'Hub account forms must not enforce the obsolete username rule');
assert.ok(cloudProfile.includes('Spaces, symbols, and non-English characters are allowed.')&&!cloudProfile.includes("/^[A-Za-z0-9_]{3,24}$/"),
  'Cloud profile helper must apply the same flexible username rule');


assert.ok(wrapper.includes("document.querySelector('iframe')"), 'frame selection must prefer an iframe over canvases');
assert.ok(!wrapper.includes('else if (document.documentElement.requestFullscreen)'), 'fullscreen must never fall back to the full document');
assert.ok(wrapper.includes("const source = frame.tagName === 'IFRAME' && frame.src && frame.src !== 'about:blank' ? frame.src : '';"), 'pop-out must only open a dedicated game iframe');
assert.ok(!wrapper.includes(': location.href;'), 'pop-out must never fall back to the whole host page');
assert.ok(shell.includes('cosmic-wrapper-controls.js?build=wrapper-v13-rivals-position'), 'game shell must fetch the stable-size draggable toolbar controls');
assert.ok(wrapper.includes("wrap.style.width = Math.round(r.width) + 'px'")&&wrapper.includes("wrap.style.height = Math.round(r.height) + 'px'"),
  'toolbar drag must lock the measured outer dimensions before it changes fixed-position anchors');
assert.ok(worker.includes("async reserve(username")&&worker.includes("pending:true,request_id:requestId")&&!worker.slice(worker.indexOf("async reserve(username"),worker.indexOf("async accountLogin(request)")).includes('INSERT INTO accounts'),
  'signup request must not create an account before owner approval');
assert.ok(worker.includes("if(action==='account_request_decide')")&&worker.includes("user!=='thedevilangel'")&&worker.includes("INSERT INTO accounts"),
  'only the owner may approve a request and create the account');
const decisionBranch=worker.slice(worker.indexOf("if(action==='account_request_decide')"),worker.indexOf("const actionFlag",worker.indexOf("if(action==='account_request_decide')")));
assert.ok(decisionBranch.includes('transactionSync')&&decisionBranch.includes("requestRow.status==='cancelled'")&&decisionBranch.includes('account_verified:true')&&!decisionBranch.includes('request-in-progress')&&!decisionBranch.includes('120000')&&!decisionBranch.includes('UPDATE cosmic_notifications SET read_at'), 'approval is atomic, has no wait lock, verifies the saved account, and never marks notifications read implicitly');
const insertAt=decisionBranch.indexOf("'INSERT INTO accounts (username,created_at,account_token,password_salt,password_hash) VALUES (?,?,?,?,?)'");
const verifyAt=decisionBranch.indexOf('const savedAccount=',insertAt);
assert.ok(insertAt>=0&&verifyAt>insertAt&&!decisionBranch.includes('created?.rowsWritten')&&!decisionBranch.includes('account-write-failed'),
  'approval verifies the persisted account row instead of assuming an INSERT writes exactly one SQLite row');
assert.ok(worker.includes("ALTER TABLE accounts ADD COLUMN password_salt TEXT")&&worker.includes("ALTER TABLE accounts ADD COLUMN password_hash TEXT"),
  'existing Cloud account databases migrate the signup credential columns before approval/login use');
assert.ok(worker.includes("details.request_status=String(status||'missing')")&&worker.includes("SELECT status,created_at,review_started_at,username,password_salt,password_hash FROM cosmic_account_requests WHERE id=?")&&worker.includes("SET status='pending',review_started_at=0 WHERE id=? AND status=?"),'notification refresh checks stored credentials and persists recovery of an interrupted approval');
assert.ok(worker.includes('account_request_status')&&worker.includes('request_token_hash'),
  'pending signup uses a private request token to check approval status');
assert.ok(worker.includes('cosmic_chat_nicknames')&&worker.includes('nickname-save')&&accountGate.includes('request_message'),
  'Worker and account form support private chat nicknames and a signup request note');
assert.ok(worker.includes('NOT EXISTS (SELECT 1 FROM cosmic_chat_site_bans')&&worker.includes('resolveTargetArgs'),
  'chat directory excludes banned accounts and moderation resolves full usernames');
assert.ok(wrapper.includes('function makeControlIndividuallyDraggable(control, key)') &&
  !wrapper.includes("makeControlIndividuallyDraggable(b, 'toolbar-' + controlKey)") &&
  wrapper.includes("makeControlIndividuallyDraggable(touchToggle, 'touch-controls-toggle')"),
  'only standalone controls remain individually draggable; the five top-right buttons move as one toolbar');
assert.ok(!wrapper.includes("CONTROL_POSITION_PREFIX = 'cosmicGameControlPositionV1:'") &&
  !wrapper.includes('localStorage.setItem(storageKey') && !wrapper.includes('localStorage.getItem(storageKey') &&
  wrapper.includes('event.stopImmediatePropagation()'),
  'draggable controls must reset positions between game sessions and suppress accidental clicks after dragging');
assert.ok(wrapper.includes("if (!document.getElementById('home') && !document.getElementById('cosmic-home-button'))"),
  'game wrapper must not place a duplicate Home button over an existing shell or game-guard button');
assert.ok(shell.includes('right:12px;z-index:2147483646') && shell.includes('top:58px') &&
  shell.includes("toggle.disabled=false;toggle.setAttribute('aria-disabled',String(!compatible))"),
  'touch controls toggle should be movable below the top-right toolbar even when input injection is unavailable');
assert.ok(lessons.includes('window.__COSMIC_GAME_CATALOG__=allGames') &&
  lessons.includes("new Event('cosmic-game-catalog-ready')"),
  'the full validated compact game index is shared with Cosmic Hub without a duplicate registry download');
assert.ok(hub.includes('function refreshFromPageCatalog()') &&
  hub.includes("window.addEventListener('cosmic-game-catalog-ready',refreshFromPageCatalog)") &&
  hub.includes('gameItemsByName=new Map()') && hub.includes('const item=index.get(name)'),
  'Hub must match imported games against a prebuilt index so all rendered game cards can be starred efficiently');
assert.ok(hub.includes("star.className='cosmic-star'") && hub.includes('q.favorites.unshift(id)') &&
  hub.includes('Remove from favorites') && hub.includes('aria-pressed'),
  'star buttons must restore saved favorites, toggle them on click, and expose their accessible pressed state');

assert.ok(lessons.includes('.card-actions { display:grid; grid-template-columns:1fr; gap:8px; }'), 'game cards should have a single action column');
assert.ok(lessons.includes('function createGameCard(game)') && lessons.includes("play.textContent='Play'") && lessons.includes("play.addEventListener('click',()=>{window.location.href=shellUrl(game);})"), 'game cards must create a Play button with the existing game-shell launch action');
assert.ok(!lessons.includes('onclick="openBlank('), 'game cards must not expose a Blank button');
assert.ok(!lessons.includes('>Blank</button>'), 'game cards must not render a Blank button');


// Recently-played and starred launch targets must resolve valid file URLs without
// blindly concatenating a second index.html, and must preserve external game URLs.
const launchFix = await read('./cosmic-launch-fix.js');
const launchWindow = {};
const launchDocument = {addEventListener(){}};
const launchContext = {
  window: launchWindow,
  document: launchDocument,
  location: {
    hostname:'ultimate-guy.github.io',
    origin:'https://ultimate-guy.github.io',
    href:'https://ultimate-guy.github.io/cosmic/pages/lessons/lessons.html'
  },
  URL
};
vm.runInNewContext(launchFix, launchContext, {filename:'cosmic-launch-fix.js'});
assert.ok(launchWindow.CosmicGameLauncher, 'quick-launch helper must be available for shared launch handling');
const localLaunch = new URL(launchWindow.CosmicGameLauncher.target({
  kind:'game',name:'2048',path:'pages/lessons/2048/index.html'
}));
const localGameUrl = localLaunch.searchParams.get('game');
assert.equal(localGameUrl,'https://ultimate-guy.github.io/cosmic/pages/lessons/2048/index.html',
  'local game URL must not append a duplicate index.html');
assert.equal(localLaunch.searchParams.get('name'),'2048','quick-launch shell should retain the game name');
assert.ok(!localGameUrl.includes('index.htmlindex.html'),'local quick-launch URL must not contain a duplicated entry filename');
const externalSource='https://cosmicv2.v75ultimate.workers.dev/ugs/cl1.html?ref=active';
const externalLaunch = new URL(launchWindow.CosmicGameLauncher.target({
  kind:'game',name:'UGS test',path:externalSource
}));
assert.equal(externalLaunch.searchParams.get('game'),externalSource,
  'external UGS URL and query string must survive quick launch unchanged');
assert.ok(hub.includes('function gameSourceUrl(item)')&&hub.includes("shell.searchParams.set('game',target.href)"),
  'Cosmic Hub shortcuts must use a URL resolver that understands external and local games');
assert.ok(enhancements.includes('function itemSource(x)')&&enhancements.includes("shell.searchParams.set('game',itemSource(x).href)"),
  'Continue/recent shortcuts must use the same path-safe pattern');


const usernameHelperStart = worker.indexOf('function normalizeCosmicUsername(value)');
const usernameHelperEnd = worker.indexOf('\nclass UsernameRegistry', usernameHelperStart);
assert.ok(usernameHelperStart >= 0 && usernameHelperEnd > usernameHelperStart,
  'shared Worker username helper must exist');
const usernameContext = {};
vm.runInNewContext(worker.slice(usernameHelperStart, usernameHelperEnd) +
  '\nglobalThis.__cosmicNormalizeUsername = normalizeCosmicUsername; globalThis.__cosmicValidUsername = isValidCosmicUsername;',
  usernameContext, {filename:'cosmic-username-validator.js'});
for (const username of ['x', 'a b', 'User.Name', 'name@symbol!', "O'Connor", '雪☄', '👋cosmic', '__proto__']) {
  assert.equal(usernameContext.__cosmicValidUsername(username), true,
    'reasonable username should be accepted without a required length/pattern: '+username);
}
for (const username of ['', '   ', 'line\nbreak', 'control\u0000character', 'x'.repeat(129)]) {
  assert.equal(usernameContext.__cosmicValidUsername(username), false,
    'empty/control/overlong username should be rejected: '+JSON.stringify(username));
}
assert.ok(worker.includes("if (!password) return this.json({ ok: false, error: 'missing-fields' }, 400);"),
  'signup must require a non-empty password but allow user-chosen lengths');
assert.ok(worker.includes('CREATE TABLE IF NOT EXISTS cosmic_private_identity'),'private nicknames are stored separately');
assert.ok(worker.includes('async privateIdentity(request)')&&worker.includes('this.accountForToken(username,token,request)'),'private identity endpoint authenticates account ownership');
assert.ok(worker.includes("COALESCE(p.preferred_name,'') AS preferred_name FROM accounts a LEFT JOIN cosmic_private_identity p"),'only admin Accounts queries join private identity');
const adminStart=worker.indexOf('async function handleAdminAccounts(request, env)'),adminEnd=worker.indexOf('async function handleAdminGlobal(',adminStart);
assert.ok(adminStart>=0&&adminEnd>adminStart&&worker.slice(adminStart,adminEnd).includes('verifyAdminSession(request, env)'),'Accounts API remains owner-authenticated');
const exportStart=worker.indexOf('async accountDataExport(request)'),exportEnd=worker.indexOf('async deleteAccount(request)',exportStart);
assert.ok(exportStart>=0&&exportEnd>exportStart&&!worker.slice(exportStart,exportEnd).includes('cosmic_private_identity'),'private names are excluded from ordinary exports');
assert.ok(worker.includes("'cosmic_private_identity'"),'account deletion removes private identity data');
assert.ok(!worker.includes("password.length < 6")&&!worker.includes("password.length<6"),
  'Worker must not enforce a minimum password length on account creation or updates');
assert.ok(accountGate.includes('Object.defineProperty(accounts,key'),
  'account gate must persist arbitrary usernames such as __proto__ without object-prototype collisions');
assert.ok(hub.includes('Object.defineProperty(accounts,key'),
  'Hub must persist arbitrary usernames without object-prototype collisions');
assert.ok(hub.includes('function hasCloudAccount()')&&hub.includes('const logged=hasCloudAccount()'),
  'Hub account buttons must detect authentication from the Cloud token, not a username string like Guest');
assert.ok(hub.includes("document.getElementById('cosmic-login').onclick=loginForm;")&&
  hub.includes("document.getElementById('cosmic-create').onclick=createForm;")&&
  hub.includes("addEventListener('click',logoutAccount)"),
  'Hub Log in, Create account, and Log out buttons must all be wired');
assert.ok(accountGate.includes("button.addEventListener('click', () => {")&&
  accountGate.includes("submit.disabled=(mode==='create'&&!!pendingRequest)||!!pendingDeviceLogin")&&
  accountGate.includes("finally {submit.disabled=(loginOnly&&!!pendingDeviceLogin)||(mode==='create'&&!!pendingRequest)"),
  'account form mode buttons must switch modes, keep pending requests disabled, and re-enable after recoverable errors');
assert.ok((accountGate.includes("if (!pass) { message.textContent = 'Choose a password.'; return; }") ||
  accountGate.includes("if (!useBackupCode && !pass) { message.textContent = 'Enter your password.'; return; }")) &&
  !accountGate.includes("pass.length < 6") && !accountGate.includes("Password must be at least 6 characters.") &&
  accountGate.includes("backup_code:backupCodeInput.value.trim()"),
  'account gate must allow any non-empty password and also support single-use backup-code login');
assert.ok(!hub.includes("if(p.length<6)") && hub.includes("if(!p){msg.textContent='Choose a password.';return;}"),
  'Hub signup must not reject short user-chosen passwords');


assert.ok(hub.includes("const COSMIC_HUB_RELEASE = 'cosmic-hub-v15-aran-profile-compaction'"),
  'hub release must be bumped for the startup hardening');
assert.ok(worker.includes('this.state.storage.transactionSync(()=>')&&worker.includes('account_verified:true')&&worker.includes('account-verification-failed'),'Allow creates and verifies the account and terminal approval state inside one rollback-safe SQLite transaction');
assert.ok(worker.includes('PRAGMA table_info(accounts)')&&worker.includes('password_salt')&&worker.includes('password_hash'),'Worker startup verifies account credential columns instead of silently ignoring a failed migration');
const reviewStart=worker.indexOf("if(action==='account_request_decide')");
const reviewEnd=worker.indexOf("const actionFlag",reviewStart);
const reviewBranch=worker.slice(reviewStart,reviewEnd);
const syncStart=worker.indexOf('async updateAccountRequestNotifications(');
const syncEnd=worker.indexOf('async cosmicFeatures(request)',syncStart);
const notificationSync=worker.slice(syncStart,syncEnd);
assert.ok(reviewStart>=0&&reviewEnd>reviewStart&&reviewBranch.includes('syncNotifications')&&
  notificationSync.includes("details.request_status=String(status||'missing')")&&
  notificationSync.includes("details.request_decision=details.request_status")&&
  notificationSync.includes('UPDATE cosmic_notifications SET details=')&&
  !reviewBranch.includes('UPDATE cosmic_notifications SET read_at'),
  'Allow/Block synchronizes every duplicate request notification without marking it read until the owner dismisses it');
const bootAt=hub.indexOf('async function boot()');
const boot=hub.slice(bootAt);
assert.ok(boot.indexOf('try{addAccountButton();}')>=0 &&
  boot.indexOf('try{addAccountButton();}') < boot.indexOf('try{registerPwa();}'),
  'the account button must render before optional service-worker setup');
assert.ok(boot.includes("try{registerPwa();}catch(_){try{updateOffline();}catch(__){}}"),
  'service-worker registration errors must not stop account controls or filters from rendering');
assert.ok(hub.includes("setProperty('left','12px','important')") &&
  hub.includes("setProperty('top','12px','important')"),
  'account button should remain pinned to the top-left even if older styling exists');
assert.ok(hub.includes('favorites:Array.isArray(p.favorites)?p.favorites:[]') &&
  hub.includes('recent:Array.isArray(p.recent)?p.recent:[]'),
  'old or malformed local profiles must be normalized before building top cards');
assert.ok(hub.includes("renderers.forEach(([name,render])=>{try{render();}catch(error)"),
  'one broken Hub widget must not suppress the other top cards');

assert.ok(platform.includes('id="cp-pass"') && platform.includes('reserve(name,password,requestMessage)') &&
  cloudProfile.includes('request_message:requestMessage')&&cloudProfile.includes('return {pending:true,...pending}'),
  'Cloud Profile Connect must send the password and optional owner note as an approval request, not create a session immediately');
assert.ok(platform.includes("account=await window.CosmicCloudProfile.login(name,password)"),
  'Connect must allow logging in to a username that is already registered');
assert.ok(platform.includes("await window.CosmicCloudProfile.sync()") &&
  platform.includes("window.CosmicCloudProfile.sync();"),
  'Connect and Sync Profile buttons must call the real snapshot sync routine');
assert.ok(!platform.includes("profile:x})"),
  'Sync Profile must not bypass snapshotLocal/applySnapshot by posting only the account profile');
assert.ok(cloudProfile.includes('AbortController') && cloudProfile.includes('account-request-timeout') && cloudProfile.includes('clearTimeout(timeout)'),
  'Cloud account and sync calls must have bounded timeouts rather than hang indefinitely');
assert.ok(hub.includes('AbortController') && hub.includes('account-request-timeout') && hub.includes('clearTimeout(timer)'),
  'Hub account create/login calls must have bounded timeouts and recoverable errors');
assert.ok(platform.includes("'cosmic-cloud-unavailable':'Cosmic Cloud hit a temporary server/storage error."),
  'Platform account connect must explain backend errors rather than label every error as network unavailable');
assert.ok(cloudProfile.includes('function syncMetaKey(username)') && cloudProfile.includes("if(!localHasData)return {direction:'noop',updatedAt:remoteAt}"),
  'Cloud sync must use account-scoped metadata and must not overwrite Cloud with an empty local snapshot');
assert.ok(cloudProfile.includes("if(saved.syncConflict){") && cloudProfile.includes("return {direction:'conflict'") &&
  cloudProfile.includes('syncBaseUpdatedAt:remoteAt') && cloudProfile.includes('snapshotHash') &&
  worker.includes('if(existingBundle&&Number.isFinite(expectedAt)&&existingAt>expectedAt)') &&
  worker.includes('profile:filterCosmicProfileSnapshot(existing,key),syncConflict:true'),
  'Cloud sync must detect concurrent writes and preserve both local and server snapshots instead of overwriting either copy');
const cloudReserveStart=cloudProfile.indexOf('async function reserve('),cloudLoginStart=cloudProfile.indexOf('async function login(');
assert.ok(cloudProfile.includes("window.addEventListener('cosmic-account-authenticated',()=>{void syncAfterAuthentication()})") &&
  cloudProfile.includes('async function syncAfterAuthentication()'),
  'successful sign-in automatically synchronizes Cloud saves with conflict protection');
assert.ok(cloudProfile.includes('function saveAuthenticated(account)')&&cloudReserveStart>=0&&cloudLoginStart>cloudReserveStart&&
  cloudProfile.slice(cloudLoginStart).includes('return saveAuthenticated(p)')&&
  !cloudProfile.slice(cloudReserveStart,cloudLoginStart).includes('return saveAuthenticated(p)')&&
  cloudProfile.includes('return {pending:true,...pending}'),
  'Cloud login persists an authenticated session, while signup only stores a pending approval request');


assert.ok(devTools.includes('.cosmic-dev-adblock [data-ad]') &&
  devTools.includes('.cosmic-dev-adblock iframe[src*="doubleclick.net"]'),
  'the adblock preview must target recognizable ad attributes and ad-network iframes');
assert.ok(!devTools.includes('.cosmic-dev-adblock [class*="ad"]') &&
  !devTools.includes('.cosmic-dev-adblock [id*="ad"]'),
  'adblock must not hide ordinary cards, headers, badges, or controls whose names merely contain "ad"');

assert.ok(accountGate.includes('data-recovery-toggle')&&accountGate.includes('Forgot password? Recover with admin password')&&
  accountGate.includes('data-recovery-panel')&&accountGate.includes('name="recovery_admin_password"')&&
  accountGate.includes('name="recovery_new_password"')&&accountGate.includes('name="recovery_confirm_password"'),
  'the shared login popup exposes a separate admin-password-protected password recovery panel');
assert.ok(accountGate.includes("request('/api/accounts/password-recovery'")&&
  accountGate.includes('admin_password:adminPassword')&&accountGate.includes("'invalid-admin-password':"),
  'login-popup recovery sends the owner password to the protected recovery API and shows a specific invalid-admin error');
assert.ok(accountGate.includes("if(result.sessions_revoked!==true)")&&
  accountGate.includes('All existing sessions and backup codes were invalidated.'),
  'login-popup recovery confirms that sessions and backup codes were invalidated by the server');
const recoveryRouteStart=worker.indexOf("if (url.pathname === '/api/accounts/password-recovery' && request.method === 'POST')");
const recoveryRouteEnd=worker.indexOf("if (url.pathname === '/api/cosmic-profile'",recoveryRouteStart);
const recoveryRoute=worker.slice(recoveryRouteStart,recoveryRouteEnd);
assert.ok(recoveryRouteStart>=0&&recoveryRouteEnd>recoveryRouteStart&&
  recoveryRoute.includes("adminPassword!==env.COSMIC_ADMIN_PASSWORD")&&
  recoveryRoute.includes("X-Cosmic-Admin-Authorized':'1'"),
  'the Worker validates the configured admin password before allowing password recovery');
const recoveryHandlerStart=worker.indexOf('async accountPasswordRecovery(request)');
const recoveryHandlerEnd=worker.indexOf('async privateIdentity(request)',recoveryHandlerStart);
const recoveryHandler=worker.slice(recoveryHandlerStart,recoveryHandlerEnd);
assert.ok(recoveryHandler.includes("request.headers.get('X-Cosmic-Admin-Authorized')!=='1'")&&
  recoveryHandler.includes("UPDATE accounts SET password_salt=?,password_hash=?")&&
  recoveryHandler.includes("UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL")&&
  recoveryHandler.includes("DELETE FROM cosmic_chat_backup_codes WHERE username=?")&&
  !recoveryHandler.includes('DELETE FROM cosmic_chat_device_sessions')&&
  !recoveryHandler.includes('DELETE FROM profiles'),
  'the registry rejects unauthorised resets, rehashes the new password, revokes sessions, invalidates backup codes, and preserves trusted devices and Cloud progress');
console.log('Cosmic account API/CORS, game iframe-only fullscreen/pop-out, single-button game cards, and recent/starred launch, flexible username, and account button, resilient Hub UI, and real Cloud snapshot sync tests passed.');
