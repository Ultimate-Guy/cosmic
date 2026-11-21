import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Script } from 'node:vm';
const shell=fs.readFileSync('pages/lessons/game-shell.html','utf8');
const controls=fs.readFileSync('scripts/cosmic-wrapper-controls.js','utf8');
const appShell=fs.readFileSync('apps/app.html','utf8');
const settingsEngine=fs.readFileSync('settings/settings-engine.js','utf8');
const settingsPage=fs.readFileSync('settings/settings.html','utf8');
const settingsUi=fs.readFileSync('settings/settings.js','utf8');
const lessons=fs.readFileSync('pages/lessons/lessons.html','utf8');
const hub=fs.readFileSync('scripts/cosmic-hub.js','utf8');
const commandCenter=fs.readFileSync('scripts/cosmic-command-center.js','utf8');
const quickLaunch=fs.readFileSync('scripts/cosmic-launch-fix.js','utf8');
const repair=fs.readFileSync('scripts/cosmic-hub-repair.js','utf8');
const devTools=fs.readFileSync('scripts/cosmic-dev-tools.js','utf8');
new Script(settingsEngine,{filename:'settings/settings-engine.js'});
new Script(settingsUi,{filename:'settings/settings.js'});
assert.ok(shell.includes("const home=defaultHome;"),'Home must always target the Games page');
assert.ok(shell.includes("entryAccessGranted=sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'"),'direct game-shell URLs require an Entry access grant');
assert.ok(!shell.includes("sessionStorage.setItem('cosmicGamesUnlocked','1')")&&!shell.includes("localStorage.setItem('cosmicGamesUnlocked','1')"),'Home cannot create unlock state');
assert.ok(!shell.includes('cosmicGameHomeButtonPositionV2'),'Home position must not persist between game sessions');
assert.ok(!shell.includes('cosmic-dev-tools.js'),'Developer commands must not be injected over an individual game');
assert.ok(shell.includes('cosmic-game-bridge.js'),'Optional game bridge must be loaded by the game shell');
assert.ok(!controls.includes('localStorage.setItem(storageKey'),'Floating-control positions must not be persisted');
assert.ok(!controls.includes('localStorage.getItem(storageKey'),'Saved floating-control positions must not be restored');
assert.ok(controls.includes('const html =')&&controls.includes('>Fullscreen</button>'),'Pop-out document must have its own fullscreen control');
assert.ok(!controls.includes('cosmicGameControlPositionV1:'),'Legacy per-control position key must no longer be read or written');
assert.ok(!controls.includes("makeControlIndividuallyDraggable(b, 'toolbar-' + controlKey)"),'the four top-right buttons must never detach or move individually');
assert.ok(controls.includes("wrap.setAttribute('role', 'toolbar')"),'the four-button group is exposed as one toolbar');
assert.ok(controls.includes('Drag the black background to move all four buttons together.'),'toolbar explains the single shared drag surface');
assert.ok(controls.includes("if (e.target.closest('button')) return;"),'dragging begins only from the shared background, not from button clicks');
assert.ok(controls.includes("wrap.addEventListener('pointermove'")&&controls.includes('wrap.style.left = Math.max(0, Math.min(window.innerWidth - wrap.offsetWidth, startLeft + dx))'),'moving the toolbar background repositions the full four-button container');
assert.ok(controls.includes("wrap.style.width = Math.round(r.width) + 'px'")&&controls.includes("wrap.style.height = Math.round(r.height) + 'px'"),
  'dragging the bar must freeze its measured width and height');
assert.ok(controls.includes("wrap.style.flexWrap = 'nowrap'")&&controls.includes("wrap.style.boxSizing = 'border-box'"),
  'the four toolbar buttons must remain in one fixed-size row while dragging');
assert.ok(controls.includes("add('⛶', 'Fullscreen'")&&controls.includes("add('↻', 'Reload'")&&controls.includes("add('↗', 'Pop out'")&&controls.includes("add('⚠', 'Report this game'"),'Fullscreen, Reload, Pop out, and Report remain together in the shared toolbar');
assert.ok(shell.includes("loading.id='cosmic-game-loading'"),'the built-in game loading overlay is present');
assert.ok(shell.includes('cgl-grid')&&shell.includes('cgl-emblem')&&shell.includes('cgl-fill'),'the loader includes a cosmic atmosphere, animated emblem, and progress bar');
assert.ok(shell.includes('cgl-fact-copy')&&shell.includes('COSMIC TRANSMISSION'),'the loader rotates useful game-launch facts');
assert.ok(shell.includes('prefers-reduced-motion:reduce'),'the loading animation respects reduced-motion preferences');
assert.ok(shell.includes("progress.setAttribute('aria-valuenow','65')")&&shell.includes("Game document loaded; runtime startup is not verified"),'the shell does not claim the game runtime is ready merely because its HTML iframe loaded');
assert.ok(shell.includes('const MIN_LOADING_VISIBLE_MS=2000;')&&shell.includes('MIN_LOADING_VISIBLE_MS-(performance.now()-startedAt)'),'the cosmic loading splash remains visible for at least 2 seconds even when the game loads instantly');
assert.ok(shell.includes('window.setTimeout(revealGameDocument,remaining);')&&shell.includes('clearRecoveryWatchdog();'),'a successful iframe document load preserves the splash minimum and cancels the pre-load watchdog');
assert.ok(shell.includes('},90000);')&&shell.includes('The game page did not finish loading')&&shell.includes('Keep waiting'),'only a game document that never loads triggers the recovery screen');
const keepWaitingStart=shell.indexOf("box.querySelector('#cgr-wait').onclick=");
const keepWaitingEnd=shell.indexOf('};',keepWaitingStart)+2;
const keepWaitingHandler=shell.slice(keepWaitingStart,keepWaitingEnd);
assert.ok(keepWaitingHandler.includes("box.style.display='none';armRecoveryWatchdog()")&&!keepWaitingHandler.includes('clearRecoveryWatchdog'),
  'Keep waiting hides recovery without disabling the watchdog, so a permanently stalled iframe can offer recovery again');
const gameLoadRouting=shell.indexOf('const gameLoadTracker=window.__COSMIC_GAME_LOAD_TRACKER__');
const gameSourceAssignment=shell.indexOf("document.getElementById('game').src=canonical.href");
const gameLoadHandlerStart=shell.indexOf("frame.addEventListener('load',()=>{",shell.indexOf('const revealGameDocument'));
const gameLoadHandlerEnd=shell.indexOf("\n    });",gameLoadHandlerStart);
assert.ok(gameLoadRouting>=0&&gameSourceAssignment>gameLoadRouting,'the first-load listener is registered before assigning the game iframe URL');
assert.ok(shell.includes("firstGameDocumentLoaded=window.__COSMIC_GAME_LOAD_TRACKER__?.loaded===true")&&shell.includes('if(firstGameDocumentLoaded)return;'),'a fast first load is remembered and later frame errors cannot trigger initial-load recovery');
assert.ok(gameLoadHandlerStart>=0&&gameLoadHandlerEnd>gameLoadHandlerStart&&!shell.slice(gameLoadHandlerStart,gameLoadHandlerEnd).includes('armRecoveryWatchdog();'),'a successful game document load never re-arms the false-failure timer');
assert.ok(shell.includes('function readCoachAccount()')&&shell.includes("window.addEventListener('cosmic-account-authenticated'")&&shell.includes("function coachResponseText(content)"),'Game Coach refreshes account state and normalizes text responses from the AI endpoint');
assert.ok(shell.includes("mode:'game_coach'")&&shell.includes("account_token:account.account_token")&&shell.includes('signal:controller.signal')&&shell.includes('window.setTimeout(()=>controller.abort(),30000)'),'Game Coach posts the signed-in account, bounds request time, and aborts stalled AI calls');
for(const error of ['ai-provider-rate-limit','ai-provider-timeout','ai-empty-response','ai-invalid-provider-response','account-service-unavailable']){
 assert.ok(shell.includes(error),'Game Coach displays a specific recovery message for '+error);
}
assert.ok(lessons.includes('&shell=cosmic-loader-v11-recovery-rearm&name='),'the Games catalog cache-busts the new loading screen');
assert.ok(hub.includes("shell.searchParams.set('shell','cosmic-loader-v11-recovery-rearm')"),'the Hub launcher requests the current loading screen');
assert.ok(quickLaunch.includes("shell.searchParams.set('shell','cosmic-loader-v11-recovery-rearm')"),'the shared quick launcher requests the current loading screen');
assert.ok(repair.includes('&shell=cosmic-loader-v11-recovery-rearm'),'the Hub repair launcher requests the current loading screen');
assert.ok(devTools.includes('&shell=cosmic-loader-v11-recovery-rearm'),'the developer launcher requests the current loading screen');
assert.ok(shell.includes('../../settings/settings-engine.js?build=cosmic-cursor-shell-v1'),'the game shell loads the saved cursor/crosshair settings');
assert.ok(shell.includes("pointerLock:saved.pointerLock!==false")&&shell.includes("allow.push('pointer-lock')"),'the game iframe permits pointer lock for first-person games');
assert.ok(shell.includes('function installShiftLock')&&shell.includes('requestPointerLock')&&shell.includes('MutationObserver')&&shell.includes("cursor === 'none'"),'shift lock observes canvas for cursor:none and requests pointer lock on user gesture');
assert.ok(appShell.includes('../settings/settings-engine.js?build=cosmic-cursor-app-shell-v1'),'the app shell loads the saved cursor/crosshair settings');
assert.ok(settingsEngine.includes("if(selected==='none'||!style){if(el)el.remove();return;}"),'None and unknown crosshair modes remove the center overlay');
assert.ok(settingsEngine.includes("zIndex:'2147482999'"),'the crosshair remains beneath the loading and recovery overlays');
assert.ok(settingsPage.includes('None (System Cursor)')&&settingsPage.includes('remove Cosmic’s overlay'),'Settings explains how to remove the center marker');
assert.ok(settingsUi.includes("localStorage.setItem('cosmic-crosshair',crosshair.value);settings.applyCrosshair();"),'changing the setting saves and applies the selection immediately');
assert.ok(settingsEngine.includes('const TAB_CLOAK_PRESETS = Object.freeze({'),'tab-cloak presets are defined once in the shared settings engine');
for(const [id,title,icon] of [
 ['classroom','Home','https://ssl.gstatic.com/classroom/ic_product_classroom_32.png'],
 ['drive','Home- Google Drive','https://ssl.gstatic.com/images/branding/product/2x/hh_drive_36dp.png'],
 ['mail','Google','https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ-F3_6hB9cUkv5vxi_GjFofm5vzlirScxhq6A6x3R_XdlkCr0lhjO4p04&s=10'],
 ['canvas','Dashboard','https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico']
]){
 assert.ok(settingsEngine.includes(id+': {'),'the shared tab-cloak registry includes '+id);
 assert.ok(settingsEngine.includes("title: '"+title+"'")||settingsEngine.includes("title:'"+title+"'"),'the '+id+' tab title matches the requested preset');
 assert.ok(settingsEngine.includes("icon: '"+icon+"'")||settingsEngine.includes("icon:'"+icon+"'"),'the '+id+' favicon uses the requested icon URL');
}
assert.ok(settingsUi.includes('Object.entries(availableCloakPresets)')&&settingsUi.includes('const availableCloakPresets=settings.TAB_CLOAK_PRESETS||{};'),'Settings cards are generated from the shared preset registry');
assert.ok(settingsUi.includes('image.src=icon;')&&settingsUi.includes("card.setAttribute('role','radio')"),'Tab Cloak displays real favicon previews in accessible selectable cards');
assert.ok(settingsEngine.includes('setDocumentFavicon(iconUrl,fallbackIcon)')&&settingsEngine.includes('syncTopLevelTab(true,preset.title,iconUrl,fallbackIcon)')&&
  settingsEngine.includes("fallbackIcon: 'data:image/png;base64,"),
  'the selected site favicon is applied with a bundled local fallback and synchronized to the actual browser tab');
assert.ok(commandCenter.includes('icon.href=safeFallback')&&commandCenter.includes('_cosmic_favicon=')&&
  commandCenter.includes('probe.onload=function(){if(sequence===iconSequence)icon.href=freshHref;}'),
  'the cloaked browser tab displays the local icon immediately and only upgrades to a cache-busted remote favicon after successful preload');
assert.ok(settingsPage.includes('External site icons load from their configured hosts.'),'Settings describes the external site favicon previews accurately');
const hubBoot=hub.slice(hub.indexOf('async function boot()'));
assert.ok(hubBoot.includes('wireExistingCards(cardRoot||document)')&&!hubBoot.includes('enhanceCards()'),
  'Hub boot decorates existing game cards without calling an undefined helper first');
assert.ok(hub.includes("const star=document.createElement('button')")&&hub.includes("const more=document.createElement('button')")&&
  hub.includes("card.append(star,more)")&&hub.includes("more.textContent='Notes & stats'"),
  'game cards retain favorite stars and Notes & stats actions');

console.log('Cosmic game-shell control regression tests passed.');
