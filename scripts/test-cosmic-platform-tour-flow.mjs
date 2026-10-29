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
const featurePage=read('cosmic-features.html');
const featureClient=read('scripts/cosmic-features.js');

assert.ok(cc.includes("history.scrollRestoration='manual'"),'Command Center must disable automatic scroll restoration');
assert.ok(cc.includes('resetInitialCommandCenterScroll'),'Command Center must explicitly reset scroll to top');
assert.ok(!cc.includes('scrollY:scrollY'),'new local state must not save scroll offsets');
assert.ok(index.includes('cc-entry-locked-launch-v5'),'Command Center must load the current scroll fix and guarded-launch build');

assert.ok(tour.includes("const VERSION='cosmicSiteTourV6'"),'opt-in Platform tour has a fresh state namespace');
assert.ok(tour.includes("if(!state.active&&!state.awaitingEntry){state.mode=null;saveState(state);removeTour();return;}"),'inactive persisted weekly-tour state must not reopen the general tour');
assert.ok(tour.includes("if(!state.active&&!state.awaitingEntry){removeTour();return;}"),'Entry/auth events cannot display a tooltip unless the tour is active or awaiting Entry');
assert.ok(tour.includes("if(isNewSession()&&!platformTourIntentRequested&&!platformTourResumeRequested){"),'an active tour from a previous browser session must not unexpectedly resume unless this is the explicit Studio return');
assert.ok(!tour.includes('if(isNewSession() && !isGameReportEntry && !platformTourIntentRequested && !isFeatures && state.opens<MAX_OPENS)'), 'general Platform tour never auto-starts for a new session');
assert.ok(!tour.includes('if(isCommandCenter && !isCloakShell && !isGameReportEntry && !weeklyAlreadyShown && !state.active && state.opens>=MAX_OPENS)'), 'weekly Platform tour never auto-starts when opening Command Center');
assert.ok(tour.includes('addWeeklyLauncher();\\n  start();')||tour.includes('addWeeklyLauncher();\n  start();'), 'tour script starts without opening the tour automatically');
const platformShow=platform.slice(platform.indexOf('async function show()'),platform.indexOf('function accountReady()'));
assert.ok(!platformShow.includes('cosmic-platform-tour-request'), 'opening Cosmic Platform itself does not launch the tour');
assert.ok(tour.includes('beginPlatformTourJourney'),'tour CTA must initiate the Entry handoff');
assert.ok(tour.includes('cosmicPlatformTour'),'handoff must preserve explicit tour intent');
assert.ok(tour.includes('pages/lessons/lessons.html'),'handoff target is the Games/Entry page');
assert.ok(tour.includes('cosmic-weekly-tour-open')&&tour.includes('beginPlatformTourJourney'),'Start platform tour uses the handoff');
assert.ok(tour.includes('platformTourIntentRequested')&&tour.includes('platform-intent'),'pending intent suppresses competing tours during Entry');
assert.ok(tour.includes('if(isEmbeddedStudio){removeTour();return;}'),'Studio iframe must not deactivate the main tab tour');
assert.ok(tour.includes("if(platformTourResumeRequested){\n    // The URL handoff is authoritative:"),'Studio return restores the weekly tour from the URL flag');
assert.ok(tour.includes("title:'Cosmic Feature Center · Find all ten features',text:'You are back on the Games page after Cosmic Studio. Click Next to open the Cosmic Feature Center and continue through all ten feature steps.',autoScroll:false"),'return bridge positions without trying to scroll a hidden target');
assert.ok(tour.includes("const platformTourResumeRequested=isGames&&tourParams.get('cosmicResumePlatformTour')==='1" ),'Studio-to-Games return explicitly resumes the current tour');
assert.ok(tour.includes("if(isNewSession()&&!platformTourIntentRequested&&!platformTourResumeRequested)"),'resume navigation bypasses the stale-session guard without restarting');
assert.ok(tour.includes("selector:'#cosmic-platform-launch',title:'Cosmic Feature Center · Find all ten features'"),'post-Studio bridge uses the visible Games launcher');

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
assert.ok(tour.includes("const isFeatures=/\\/cosmic-features\\.html$/i.test(path);"),'tour recognizes the Feature Center route');
assert.ok(tour.includes("if(step.page==='features' && isFeatures)return true;"),'tour resolves Feature Center stops on that route');
assert.ok(tour.includes("targetPage==='features'?base+'cosmic-features.html'"),'tour navigates to the Feature Center automatically');
assert.ok(featurePage.includes('id="start-feature-tour"')&&featurePage.includes('scripts/cosmic-site-tour.js?v=18-cross-surface-tour-restore'),'Feature Center exposes and loads the current tour');
assert.ok(featureClient.includes("bind('start-feature-tour',startFeatureGuide);"),'the Feature Center tour button starts the dedicated guide');
assert.ok(tour.includes("const WEEKLY_VERSION='2026-10-24-cosmic-feature-center-tour-v7'"),'Feature Center automatic-tour release has a fresh version');
assert.ok(tour.includes('window.CosmicStartFeatureCenterTour=startFeatureCenterTour;'),'manual tour exposes a direct start function');
assert.ok(featureClient.includes('cosmicFeatureCenterAutoTourCountV1::')&&featureClient.includes("if(opens<2&&!platformTourOwnsFeatureStep)"),'Feature Center auto-starts only during the first two opens');
assert.ok(tour.includes("new CustomEvent('cosmic-feature-center-tour-start')"),'the general tour routes Feature Center requests to its dedicated guide');
assert.ok(featureClient.includes('function startFeatureGuide()')&&featureClient.includes("window.addEventListener('cosmic-feature-center-tour-start',startFeatureGuide)"),'manual tour and Platform handoff use the dedicated guide');

const featureSteps=[
 ['Feature 1 of 10 · Achievements & XP','#achievements'],
 ['Feature 2 of 10 · Accessibility Profiles','#accessibility'],
 ['Feature 3 of 10 · Community Quiz Packs','#quizzes'],
 ['Feature 4 of 10 · Support Tickets & Reports','#support'],
 ['Feature 5 of 10 · YouTube Library','#youtube-library'],
 ['Feature 6 of 10 · Sync Preferences','#sync-controls'],
 ['Feature 7 of 10 · Cosmic Spaces Workspaces','#spaces-workspaces'],
 ['Feature 8 of 10 · Public Profile','#public-profile'],
 ['Feature 9 of 10 · Notifications','#notifications'],
 ['Feature 10 of 10 · Developer Dashboard','#developer']
];
for(const [title,selector] of featureSteps){
 assert.ok(tour.includes("title:'"+title+"'"),'tour contains '+title);
 assert.ok(tour.includes("selector:'"+selector+"'"),'tour targets '+selector);
 assert.ok(featurePage.includes('id="'+selector.slice(1)+'"'),'Feature Center renders '+selector);
}
assert.ok(workflow.includes('node scripts/test-cosmic-platform-tour-flow.mjs'),'CI runs the tour and scroll regression checks');
assert.ok(tour.includes("if(s?.mode==='weekly')"),'weekly tour saves synchronize the Feature Center state');
assert.ok(tour.includes("stored.step=Math.max(0,Number(s.step)||0);"),'the latest weekly step is persisted for Feature Center');
assert.ok(tour.includes('function bindFeatureCenterTourReturn()'),'Feature Center has a dedicated Games-return handler');
assert.ok(tour.includes("const link=document.getElementById('back-games')"),'the Feature Center Games link is intercepted during a resumable tour');
assert.ok(tour.includes('function isPlatformTourResumeable()'),'Studio and Feature Center share one resumable-tour guard');
assert.ok(tour.includes('stored.resumePending=true;')&&tour.includes("stored.resumeOrigin='features';"),'replacing a platform step with Feature Center guide preserves a return intent');
assert.ok(tour.includes("function resumePlatformTourFromSurface(source)"),'Studio and Feature Center return through one shared resume routine');
assert.ok(tour.includes("resumePlatformTourFromSurface('studio')"),'Studio Games action resumes through the shared handoff');
assert.ok(tour.includes("resumePlatformTourFromSurface('features')"),'Feature Center Games action resumes through the shared handoff');
console.log('Cosmic Platform Entry-to-tour handoff and Command Center scroll tests passed.');
