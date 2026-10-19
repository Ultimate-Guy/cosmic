import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=path=>fs.readFileSync(path,'utf8');
const cc=read('scripts/cosmic-command-center.js');
const index=read('index.html');
const tour=read('scripts/cosmic-site-tour.js');
const platform=read('scripts/cosmic-platform.js');
const entry=read('scripts/cosmic-required-account.js');
const games=read('pages/lessons/lessons.html');
const workflow=read('.github/workflows/static.yml');

assert.ok(cc.includes("history.scrollRestoration='manual'"),'Command Center must disable browser scroll restoration');
assert.ok(cc.includes('function resetInitialCommandCenterScroll(force=false)'),'Command Center must have an explicit initial scroll reset');
assert.ok(!cc.includes("if(p.session?.scrollY)setTimeout(()=>scrollTo(0,Number(p.session.scrollY)||0),250)"),'Command Center must not restore stale scrollY');
assert.ok(!cc.includes('scrollY:scrollY'),'new state must not persist page scroll');
assert.ok(index.includes('cosmic-command-center.js?build=cc-entry-tour-scroll-v4'),'Command Center must use the scroll-fix asset version');

assert.ok(tour.includes('function beginPlatformTourJourney()'),'tour CTA must initiate the Entry handoff');
assert.ok(tour.includes("target.searchParams.set('cosmicPlatformTour','1')")&&tour.includes("base+'pages/lessons/lessons.html'"),'handoff must go to Games and preserve explicit tour intent');
assert.ok(tour.includes("panel.querySelector('#cosmic-weekly-tour-open').addEventListener('click',beginPlatformTourJourney)"),'Start platform tour must use the handoff');
assert.ok(tour.includes('platformTourIntentRequested')&&tour.includes("state.mode='platform-intent'"),'pending intent must suppress competing tours during Entry');

assert.ok(games.includes('<button id="cosmic-platform-launch" type="button" hidden class="platform-nav-trigger"'),'Games contains a persistent, initially hidden launcher in its navigation');
assert.ok(games.includes("const platformButton=document.getElementById('cosmic-platform-launch');if(platformButton)platformButton.hidden=false;'),'showGames() directly reveals the launcher');
assert.ok(games.includes("window.dispatchEvent(new Event('cosmic-games-page-ready'))"),'showGames() signals actual catalog readiness');
for(const name of ['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js'])assert.ok(games.includes('../../scripts/'+name+'?build='),'Games explicitly loads '+name);
assert.ok(!games.includes('cosmic-platform-launch-fallback'),'no competing detached reveal fallback');
assert.ok(entry.includes('window.__COSMIC_ENTRY_ACCEPTED__ = true;'),'Entry gate records Entry');
assert.ok((entry.match(/window.__COSMIC_ACCOUNT_AUTHENTICATED__ = true;/g)||[]).length>=1,'verified login sets the authentication marker');
assert.ok(entry.includes('window.__COSMIC_ACCOUNT_AUTHENTICATED__ = false;'),'logout clears the authentication marker');

assert.ok(platform.includes('async function show(){if(!eligible())return;if(window.__COSMIC_ACCOUNT_AUTHENTICATED__!==true||!gamesContentVisible())return;'),'Platform panel requires Entry, account auth and visible game content');
assert.ok(platform.includes('function gamesContentVisible()'),'Platform can test the real content visibility');
assert.ok(platform.includes("window.addEventListener('cosmic-games-page-ready',()=>{boot();maybeStartRequestedPlatformTour()})'),'page-ready event retries the pending handoff');
assert.ok(platform.includes("stepTitle:'Cosmic Platform · The floating panel'"),'auto-tour targets the existing panel step');
assert.ok(platform.includes('function hasRequestedPlatformTour()')&&platform.includes('function maybeStartRequestedPlatformTour()'),'auto-tour intent consumer exists');
assert.ok(platform.includes("window.addEventListener('cosmic-account-authenticated'"),'successful login resumes automatic tour');

assert.ok(workflow.includes('node scripts/test-cosmic-platform-tour-flow.mjs'),'CI runs Entry handoff/scroll test');
console.log('Cosmic Platform Entry-to-tour handoff and Command Center scroll tests passed.');
