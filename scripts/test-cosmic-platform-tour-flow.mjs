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

assert.ok(cc.includes("history.scrollRestoration='manual'"),'Command Center must disable browser restoration of old page scroll');
assert.ok(cc.includes('function resetInitialCommandCenterScroll(force=false)'), 'Command Center needs a dedicated startup scroll reset');
assert.ok(cc.includes('resetInitialCommandCenterScroll(true);'),'Command Center must reset scroll before/after the initial render');
assert.ok(!cc.includes("if(p.session?.scrollY)setTimeout(()=>scrollTo(0,Number(p.session.scrollY)||0),250)"),'Command Center must never restore stale scrollY');
assert.ok(!cc.includes('scrollY:scrollY'),'new local profile records must not save page scroll offsets');
assert.ok(index.includes('cosmic-command-center.js?build=cc-entry-tour-scroll-v4'),'Command Center must load the fresh scroll fix');

assert.ok(tour.includes('function beginPlatformTourJourney()'),'tour CTA must initiate the Entry handoff');
assert.ok(tour.includes("target.searchParams.set('cosmicPlatformTour','1')")&&tour.includes("base+'pages/lessons/lessons.html'"),'handoff must redirect to Games with an explicit pending-tour intent');
assert.ok(tour.includes("panel.querySelector('#cosmic-weekly-tour-open').addEventListener('click',beginPlatformTourJourney)"),'Start platform tour button must route through Entry');
assert.ok(tour.includes('platformTourIntentRequested')&&tour.includes("state.mode='platform-intent'"),'pending intent must suppress competing overlays during Entry');

assert.ok(games.includes('<button id="cosmic-platform-launch" type="button" hidden'),'Games page must include the persistent initially-hidden launcher');
for(const name of ['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js']){
 assert.ok(games.includes('../../scripts/'+name+'?build='),'Games page must explicitly load '+name);
}
assert.ok(games.includes('window.__COSMIC_ENTRY_ACCEPTED__=true;accountGatePending'),'Entry success must be recorded before account authentication starts');
assert.ok(entry.includes('window.__COSMIC_ENTRY_ACCEPTED__ = true;'),'account gate must preserve Entry success if Platform loaded later');
assert.ok((entry.match(/window.__COSMIC_ACCOUNT_AUTHENTICATED__ = true;/g)||[]).length>=2,'new and returning authenticated sessions must publish the auth marker');
assert.ok(entry.includes('window.__COSMIC_ACCOUNT_AUTHENTICATED__ = false;'),'logout must clear the auth marker');
assert.ok(entry.includes('#cosmic-required-account{position:fixed;inset:0;z-index:2147483000;display:grid;'),'account overlay must be below Platform and tour after Entry');
assert.ok(tour.includes("overlay.style.cssText='position:fixed;inset:0;z-index:2147483647;pointer-events:none;'"),'tour overlay must be above Platform panel');

assert.ok(platform.includes('async function show(){if(!eligible())return;'),'Platform panel can open immediately after Cosmic Entry');
assert.ok(!platform.slice(platform.indexOf('function maybeStartRequestedPlatformTour()'),platform.indexOf('function boot()')).includes('accountReady()'),'Entry-to-tour flow must not require separate Cloud sign-in');
assert.ok(platform.includes('function hasRequestedPlatformTour()')&&platform.includes('function maybeStartRequestedPlatformTour()'),'Platform must consume the pending tour intent');
assert.ok(platform.includes("stepTitle:'Cosmic Platform · The floating panel'"),'auto-tour must begin on the Platform panel');
assert.ok(platform.includes('if(!document.getElementById(\'cosmic-platform-panel\')){autoPlatformTourStarted=false;return}'),'auto-tour should only retry if its panel did not open');
assert.ok(platform.includes('if(autoPlatformTourStarted||!gamesPage()||!eligible()||!hasRequestedPlatformTour()||window.__COSMIC_ACCOUNT_AUTHENTICATED__!==true||!gamesContentVisible())return;'),'auto-tour must wait until the actual authenticated Games view is visible');
assert.ok(platform.includes("window.addEventListener('cosmic-entry-ready',()=>{entryAccepted=true;window.__COSMIC_ENTRY_ACCEPTED__=true;boot();maybeStartRequestedPlatformTour()})"),'Entry event must reveal launcher and retry automatic tour');
assert.ok(platform.includes("window.addEventListener('cosmic-account-authenticated',()=>{window.__COSMIC_ACCOUNT_AUTHENTICATED__=true;document.getElementById('cosmic-platform-auth-hint')?.remove();boot();maybeStartRequestedPlatformTour()})"),'verified sign-in must open Platform and continue the tour');
assert.ok(workflow.includes('node scripts/test-cosmic-platform-tour-flow.mjs'),'CI must run the complete handoff/scroll regression test');
console.log('Cosmic Platform Entry-to-tour handoff and Command Center scroll tests passed.');
