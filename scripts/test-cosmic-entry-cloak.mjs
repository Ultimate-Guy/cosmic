import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [entryCloak,lessons,commandCenter,gameShell]=await Promise.all([
  read('./cosmic-entry-cloak.js'),
  read('../pages/lessons/lessons.html'),
  read('./cosmic-command-center.js'),
  read('../pages/lessons/game-shell.html')
]);

assert.ok(lessons.includes('scripts/cosmic-entry-cloak.js?v=cosmic-entry-cloak-v3'),
  'Games Entry must load the pre-Entry cloak launcher');
assert.ok(lessons.indexOf('scripts/cosmic-entry-cloak.js')<lessons.indexOf('scripts/cosmic-required-account.js'),
  'Auto Cloak launcher must run before the Cosmic account/Entry gate');

assert.ok(entryCloak.includes("const PREF_KEY = 'cosmicAutoCloakV3'")&&
  entryCloak.includes("const PROMPT_KEY = 'cosmicAutoCloakPromptV3'"),
  'the pre-Entry launcher must use the same saved Auto Cloak preference as Settings');
assert.ok(entryCloak.includes("if (enabled) {")&&
  entryCloak.includes("if (openCloaked(preference.type)) return;")&&
  entryCloak.includes("document.addEventListener('click', launchFromEntry, true)")&&
  entryCloak.includes("document.addEventListener('keydown', launchFromEntry, true)")&&
  entryCloak.includes("if (openCloaked(preference.type))"),
  'Auto Cloak attempts to launch immediately and retries on Entry interaction if blocked');
assert.ok(entryCloak.includes("event.target?.closest?.('#password-gate')")&&
  entryCloak.includes("event.target?.id === 'pass-field'")&&
  !entryCloak.includes("button[onclick*=\"checkPass\"]"),
  'the first Entry interaction launches the saved cloak before password submission');
assert.ok(entryCloak.includes("document.getElementById('pass-field')?.focus()"),
  'the cloaked Entry screen focuses the password field for typing');
assert.ok(entryCloak.includes('if (panel)')&&entryCloak.includes('cosmic-auto-cloak-status'),
  'popup blocking leaves normal Cosmic Entry usable and displays an inline status');
assert.ok(entryCloak.includes("entryUrl.searchParams.set('cosmicCloakShell', '1')")&&
  entryCloak.includes("src=' + target"),
  'the cloaked window must load the Cosmic Entry page before the user enters credentials');
assert.ok(entryCloak.includes("sessionStorage.setItem(CLOAK_SESSION_KEY, '1')")&&
  entryCloak.includes("params.get('cosmicCloakShell') === '1'"),
  'the cloaked Entry tab must be marked so a later Command Center cannot launch a second cloak');
assert.ok(entryCloak.includes("panel.querySelectorAll('[data-cloak]')")&&
  entryCloak.includes("button.addEventListener('click', () => openCloaked"),
  'the new-window launch must happen directly from a real user click, avoiding a popup-test window that consumes activation');
assert.ok(entryCloak.includes("window.open('about:blank', '_blank')")&&
  entryCloak.includes("window.open(blobUrl, '_blank')"),
  'both About:Blank and Blob cloak launch modes remain available');
assert.ok(entryCloak.includes("data-continue")&&
  entryCloak.includes("Continue without cloaking")&&
  entryCloak.includes("sessionStorage.setItem(SKIP_SESSION_KEY, '1')"),
  'users can continue normally when a browser blocks popups or they do not want to cloak');
assert.ok(entryCloak.includes("if (error) {")&&
  entryCloak.includes('Your browser blocked the new window'),
  'popup blocking must show a recoverable message instead of trapping the user');

assert.ok(commandCenter.includes("sessionStorage.getItem('cosmicCloakSessionV1')==='1'"),
  'Command Center recognizes the cloak session created before Entry');
const boot=commandCenter.slice(commandCenter.lastIndexOf('async function boot()'));
assert.ok(boot.includes("const savedAutoCloak=autoCloakPreference()")&&
  boot.includes("!isCloakShell()&&savedAutoCloak?.enabled")&&
  boot.includes("autoCloak(savedAutoCloak.type)"),
  'Command Center attempts the saved cloak immediately on startup, but never inside a cloak shell');
assert.ok(commandCenter.includes("launchCloakShell(type,true,true)"),
  'a manually selected cloak from an explicit user click must preserve popup activation');

assert.ok(gameShell.includes("entryAccessGranted=sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&
  !gameShell.includes("cloudAccount=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null')"),
  'game iframe startup must use the existing Entry access grant without an extra Cloud-token gate');

console.log('Cosmic pre-Entry Auto Cloak order, popup fallback, shell session, and game access regression tests passed.');
