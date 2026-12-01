import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=path=>fs.readFileSync(path,'utf8');
const platform=read('scripts/cosmic-platform.js');
const tour=read('scripts/cosmic-site-tour.js');
const profile=read('scripts/cosmic-cloud-profile.js');
const studio=read('cosmic-studio.html');
const platformHtml=read('cosmic-platform.html');
const games=read('pages/lessons/lessons.html');
const auth=read('scripts/cosmic-required-account.js');
const entryGate=platform.slice(platform.indexOf('function eligible()'),platform.indexOf('function boot()'));

assert.ok(entryGate.includes('lessons(?:\\.html)?\\/?'),'Platform must be restricted to the Games page and accept Cloudflare clean URLs');
assert.ok(entryGate.includes('cosmicGamesUnlocked')||entryGate.includes('__COSMIC_ENTRY_ACCEPTED__'),'Platform must require successful Cosmic Entry');
assert.ok(!entryGate.includes('account_token')&&!entryGate.includes('cosmicCloudAccountV1'),'launcher visibility must not be tied to the Cloud token');
assert.equal((games.match(/id="cosmic-platform-launch"/g)||[]).length,1,'Games must have exactly one launcher element');
assert.ok(games.includes('id="site-content" style="display:none;"'),'catalog remains gated');
assert.ok(games.includes('platform-nav-trigger')===false,'launcher must not remain inside the hidden navigation');
assert.ok(games.includes('platformButton.hidden=false;'),'successful Entry must reveal the launcher directly');
assert.ok(games.includes('cosmic-entry-ready'),'successful Entry must publish its readiness event');
assert.ok(!games.includes('cosmic-platform-launch-fallback'),'no competing detached fallback listener');
assert.ok(!read('index.html').includes('id="cosmic-platform-launch"'),'Command Center must not have the Games-only launcher');
assert.ok(platform.includes('async function show(){if(!eligible())return;'),'Platform panel must open immediately after Entry');
assert.ok(!platform.includes('gamesContentVisible()'),'panel must not depend on the catalog being visible before account login');
assert.ok(!platform.slice(platform.indexOf('function maybeStartRequestedPlatformTour()'),platform.indexOf('function boot()')).includes('accountReady()'),'auto-tour must not wait for a separate Cloud login');
assert.ok(platform.includes('hasRequestedPlatformTour')&&platform.includes('maybeStartRequestedPlatformTour'),'pending Platform tour is consumed');
assert.ok(platform.includes('cosmic-platform-tour-request'),'Platform dispatches its tour request');
assert.ok(platform.includes('data-capability="canary"')&&platform.includes('data-capability="contracts"'),'Engineering & Reliability section includes the first and last capability');
assert.ok(platform.includes('data-export-local')&&profile.includes('exportLocalData'),'local data export is wired');
assert.ok(platform.includes('data-import-local')&&profile.includes('importLocalData'),'local data import is wired in Platform');
assert.ok(studio.includes('id="import-account"')&&studio.includes('id="import-account-file"'),'Cosmic Studio has exported data import controls');
assert.ok(platformHtml.includes('id="platform-import-data"')&&platformHtml.includes('id="platform-import-file"'),'Cosmic Platform page has exported data import controls');

// Runtime verification of CosmicCloudProfile.importLocalData across export formats
const storageMap=new Map([
  ['cosmicCloudAccountV1',JSON.stringify({username:'NewUserAfterReset',account_token:'keep-secret-token'})],
  ['cosmicCurrentUserV1','NewUserAfterReset']
]);
const profileWindow={
  location:{hostname:'cosmicv2.v75ultimate.workers.dev',origin:'https://cosmicv2.v75ultimate.workers.dev'},
  localStorage:{
    get length(){return storageMap.size},
    key:i=>[...storageMap.keys()][i]??null,
    getItem:k=>storageMap.has(k)?storageMap.get(k):null,
    setItem:(k,v)=>storageMap.set(k,String(v)),
    removeItem:k=>storageMap.delete(k)
  },
  crypto:globalThis.crypto,
  TextEncoder,
  Event:class{constructor(t){this.type=t}},
  CustomEvent:class{constructor(t,d){this.type=t;this.detail=d?.detail}},
  addEventListener:()=>{},
  dispatchEvent:()=>{},
  setTimeout,
  clearTimeout
};
profileWindow.window=profileWindow;
vm.runInNewContext(profile,{...profileWindow,localStorage:profileWindow.localStorage,Headers,AbortController,fetch:async()=>({ok:false,status:503,headers:new Headers({'content-type':'application/json'}),text:async()=>'{}'})});
const studioArchiveImport=await profileWindow.CosmicCloudProfile.importLocalData(JSON.stringify({
  exportedAt:'2026-11-01T00:00:00.000Z',
  cloud:{profile:{syncBundle:{cosmicSettingsV1:JSON.stringify({theme:'nebula'})}}},
  local:{items:{
    cosmicCloudAccountV1:{username:'OldUser',hasAccountToken:true},
    'cosmicProfile:OldUser':{xp:420,favorites:['slope']},
    cosmicGamePermissionsV1:{Slope:{fullscreen:true}}
  }}
}),{sync:false});
assert.ok(studioArchiveImport.applied>=3,'Studio export should restore settings, profile, and permissions');
assert.equal(JSON.parse(storageMap.get('cosmicCloudAccountV1')).account_token,'keep-secret-token','import must never overwrite active account token');
assert.equal(JSON.parse(storageMap.get('cosmicProfile:NewUserAfterReset')).xp,420,'pre-reset profile must map to active user');
assert.equal(JSON.parse(storageMap.get('cosmicSettingsV1')).theme,'nebula');
assert.equal(JSON.parse(storageMap.get('cosmicGamePermissionsV1')).Slope.fullscreen,true);

const localFormatImport=await profileWindow.CosmicCloudProfile.importLocalData(JSON.stringify({
  format:'cosmic-account-export',
  version:1,
  data:{cosmicThemeV1:'aurora','cosmicProfile:Guest':JSON.stringify({xp:77})}
}),{sync:false});
assert.ok(localFormatImport.applied>=2,'Platform local export format must import cleanly');
assert.equal(JSON.parse(storageMap.get('cosmicProfile:Guest')).xp,77);
assert.equal(storageMap.get('cosmicThemeV1'),'aurora');
await assert.rejects(()=>profileWindow.CosmicCloudProfile.importLocalData('not valid json',{sync:false}),/valid JSON/i);
await assert.rejects(()=>profileWindow.CosmicCloudProfile.importLocalData(JSON.stringify({hello:'world'}),{sync:false}),/No importable Cosmic/i);
assert.ok(tour.includes('Engineering & Reliability: where the eight ideas live'),'tour explains where the eight ideas live');
for(const title of ['01 · Canary Releases','02 · Compatibility Corpus','03 · Cloud Profile Schema','04 · Regression Observatory','05 · Accessibility Compatibility','06 · Asset Integrity','07 · Data Portability & Account Recovery','08 · API Contract Tests'])assert.ok(tour.includes(title),'Platform tour covers '+title);
const weekly=tour.slice(tour.indexOf('const weeklySteps=['),tour.indexOf('const steps=[',tour.indexOf('const weeklySteps=[')));
assert.equal((weekly.match(/title:/g)||[]).length,59,'the expanded weekly Platform tour must contain 59 cards including all 39 Feature Center stops');
assert.ok(weekly.includes("title:\"Cosmic Platform · The floating panel\""),'automatic Entry handoff must still have a real Platform overview step');
assert.ok(tour.includes('beginPlatformTourJourney')&&tour.includes('cosmicPlatformTour'),'Command Center tour preserves its intent through Entry');
assert.ok(auth.includes('__COSMIC_ENTRY_ACCEPTED__ = true;'),'Entry handler records successful Entry');
for(const title of ['Feature 1 of 30 · Achievements & XP','Feature 2 of 30 · Accessibility Profiles','Feature 3 of 30 · Community Quiz Packs','Feature 4 of 30 · Support Tickets & Reports','Feature 5 of 30 · YouTube Library','Feature 6 of 30 · Sync Preferences','Feature 7 of 30 · Cosmic Spaces Workspaces','Feature 8 of 30 · Public Profile','Feature 9 of 30 · Notifications','Feature 10 of 30 · Developer Dashboard','Feature 11 of 30 · Private Group Conversations','Feature 12 of 30 · Quiz Attempts & Score History','Feature 13 of 30 · Community Game Guides','Feature 14 of 30 · Permanent-Ban Appeals','Feature 15 of 30 · Browser Push Notifications','Feature 16 of 30 · AI Game Coach','Feature 17 of 30 · Live Chat','Feature 18 of 30 · Cosmic YouTube Discussions','Feature 19 of 30 · Continue Watching','Feature 20 of 30 · Friends Activity Feed','Feature 21 of 30 · Cosmic Hub + Apps Activity Feed','Feature 22 of 30 · Quiz Duels','Feature 23 of 30 · Account Archive','Feature 24 of 30 · Creator Analytics','Feature 25 of 30 · Scalable Activity Journal','Feature 26 of 30 · Cosmic Communities','Feature 27 of 30 · Friend Audio Calls','Feature 28 of 30 · Cosmic Learning Paths','Feature 29 of 30 · Cloud Conflict Resolution','Feature 30 of 30 · Self-Repair Center'])assert.ok(tour.includes(title),'tour covers '+title);
assert.ok(tour.includes('const isFeatures=')&&tour.includes("step.page==='features' && isFeatures"),'Feature Center tour stops are connected to their page');

console.log('Cosmic Platform launcher visibility, Engineering Lab, export and tour handoff checks passed.');
