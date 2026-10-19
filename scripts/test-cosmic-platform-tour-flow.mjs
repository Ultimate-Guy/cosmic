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
assert.ok(index.includes('cosmic-command-center.js?build=cc-entry-tour-scroll-v4'),'Command Center must load the scroll fix');

assert.ok(tour.includes('function beginPlatformTourJourney()'),'tour CTA must initiate Entry handoff');
assert.ok(tour.includes("target.searchParams.set('cosmicPlatformTour','1')") && tour.includes("base+'pages/lessons/lessons.html'"),'handoff must go to Games while preserving tour intent');
assert.ok(tour.includes("panel.querySelector('#cosmic-weekly-tour-open').addEventListener('click',beginPlatformTourJourney)'),'Start platform tour button must use the handoff');
assert.ok(tour.includes('platformTourIntentRequested') && tour.includes("state.mode='platform-intent'"),'pending intent must suppress competing intro tours during Entry');

assert.ok(games.includes('<button id="cosmic-platform-launch" type="button" hidden aria-label="Open Cosmic Platform after Cosmic Entry"'),'Games has a persistent floating launcher outside the hidden catalog');
assert.ok(games.includes("platformButton.hidden=false;try{window.dispatchEvent(new Event('cosmic-entry-ready'));}catch(e){}"),'successful Entry reveals launcher directly');
assert.ok(!games.includes('cosmic-platform-launch-fallback'),'there is no competing detached fallback');
for(const name of ['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js'])assert.ok(games.includes('../../scripts/'+name+'?build='),'Games explicitly loads '+name);

assert.ok(entry.includes('window.__COSMIC_ENTRY_ACCEPTED__ = true;'),'Entry handler publishes Entry success');
assert.ok(platform.includes('async function show(){if(!eligible())return;'),'Platform panel opens immediately after Entry');
assert.ok(platform.includes("window.addEventListener('cosmic-entry-ready'"),'Platform reacts to successful Entry');
assert.ok(platform.includes("window.addEventListener('cosmic-account-authenticated'"),'Platform still supports authenticated Cloud capabilities');
assert.ok(!platform.includes('gamesContentVisible()'),'Platform opening does not depend on the gated catalog');
assert.ok(platform.includes("stepTitle:'Cosmic Platform · The floating panel'"),'automatic tour targets the existing panel step');
assert.ok(platform.includes('function hasRequestedPlatformTour()') && platform.includes('function maybeStartRequestedPlatformTour()'),'auto-tour intent consumer exists');
assert.ok(tour.includes("window.addEventListener('cosmic-platform-tour-request'"),'tour consumes the Platform request event');
assert.ok(workflow.includes('node scripts/test-cosmic-platform-tour-flow.mjs'),'CI runs the Entry/scroll regression test');
console.log('Cosmic Platform Entry-to-tour handoff and Command Center scroll tests passed.');
