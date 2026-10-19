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

assert.ok(cc.includes("history.scrollRestoration='manual'"),'Command Center must disable automatic scroll restoration');
assert.ok(cc.includes('resetInitialCommandCenterScroll'),'Command Center must explicitly reset scroll to top');
assert.ok(!cc.includes('scrollY:scrollY'),'new local state must not save scroll offsets');
assert.ok(index.includes('cc-entry-tour-scroll-v4'),'Command Center must load the scroll fix');

assert.ok(tour.includes('beginPlatformTourJourney'),'tour CTA must initiate the Entry handoff');
assert.ok(tour.includes('cosmicPlatformTour'),'handoff must preserve explicit tour intent');
assert.ok(tour.includes('pages/lessons/lessons.html'),'handoff target is the Games/Entry page');
assert.ok(tour.includes('cosmic-weekly-tour-open')&&tour.includes('beginPlatformTourJourney'),'Start platform tour uses the handoff');
assert.ok(tour.includes('platformTourIntentRequested')&&tour.includes('platform-intent'),'pending intent suppresses competing tours during Entry');

assert.equal((games.match(/id="cosmic-platform-launch"/g)||[]).length,1,'Games must have one launcher');
assert.ok(games.includes('platformButton.hidden=false;'),'Entry function explicitly reveals launcher');
assert.ok(!games.includes('cosmic-platform-launch-fallback'),'stale fallback script is removed');
for(const name of ['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js'])assert.ok(games.includes(name),'Games explicitly loads '+name);

assert.ok(entry.includes('__COSMIC_ENTRY_ACCEPTED__ = true;'),'Entry success is recorded');
assert.ok(platform.includes('async function show(){if(!eligible())return;'),'Platform panel opens based on Entry, not catalog visibility');
assert.ok(platform.includes('cosmic-entry-ready'),'Platform reacts to Entry');
assert.ok(platform.includes('cosmic-account-authenticated'),'Platform keeps account-authenticated handlers for cloud features');
assert.ok(!platform.includes('gamesContentVisible()'),'panel open is independent of hidden catalog state');
assert.ok(platform.includes('Cosmic Platform · The floating panel'),'auto-tour targets the actual panel step');
assert.ok(platform.includes('hasRequestedPlatformTour')&&platform.includes('maybeStartRequestedPlatformTour'),'auto-tour handler is present');
assert.ok(tour.includes('cosmic-platform-tour-request'),'tour receives the Platform request');
assert.ok(workflow.includes('node scripts/test-cosmic-platform-tour-flow.mjs'),'CI runs the tour and scroll regression checks');
console.log('Cosmic Platform Entry-to-tour handoff and Command Center scroll tests passed.');
