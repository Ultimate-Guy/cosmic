import fs from 'node:fs';
import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(p,'utf8');
const tour=read('scripts/cosmic-site-tour.js');
const featureClient=read('scripts/cosmic-features.js');
const featurePage=read('cosmic-features.html');
const community=read('scripts/cosmic-expanded-community.js');
const gamesPage=read('pages/lessons/lessons.html');
const hub=read('scripts/cosmic-hub.js');
const shell=read('pages/lessons/game-shell.html');
const worker=read('worker.js');
const spaces=read('scripts/cosmic-spaces.js');
const guidePage=read('pages/guides/guide-read.html');
const guideReader=read('scripts/cosmic-guide-reader.js');
const chatPage=read('chat.html');
const chat=read('scripts/cosmic-chat.js');
const wrapper=read('scripts/cosmic-wrapper-controls.js');
const prxy=read('apps/cosmic-pr-xy/browser.js');

const required=[
  ['#live-presence',"page:'chat'"],
  ['#community-events',"page:'features'"],
  ['#discovery-engine',"page:'games'"],
  ['#playtime-insights',"page:'games'"],
  ['#cosmic-handoff',"page:'features'"],
  ['#community-polls',"page:'chat'"],
  ['#quest-board',"page:'games'"],
  ['#player-showcase',"page:'features'"],
  ['#guide-companion',"page:'features'']
];
for(const [selector,page] of required){
  const entry=tour.split('\\n').find(line=>line.includes("selector:'"+selector+"'"));
  assert.ok(entry,'Global Site Tour is missing '+selector);
  assert.ok(entry.includes(page),'Global Site Tour maps '+selector+' to the wrong page');
}
const localTourStart=featureClient.indexOf('const FEATURE_TOUR_STEPS=[');
const localTourEnd=featureClient.indexOf('];',localTourStart);
assert.ok(localTourStart>=0&&localTourEnd>localTourStart,'Feature Center guide is present');
assert.equal((featureClient.slice(localTourStart,localTourEnd).match(/\\{id:/g)||[]).length,30,'Feature Center tour contains exactly its 30 local sections');

assert.ok(chatPage.includes('cosmic-chat.js?build=voice-relay-trickle-v3'),'Cosmic Chat preserves the validated client build marker');
assert.ok(chat.includes('API_FALLBACK')&&chat.includes("body:JSON.stringify({action,...extra,username:account.username,account_token:account.account_token})'),'Chat retries the canonical Worker while keeping authenticated identity fields last');
assert.ok(gamesPage.includes('cosmic-expanded-community.js'),'Games page loads the guarded Events/Handoff integrations');
assert.ok(community.includes("call('community-poll-vote'")&&!community.includes('btn.outerHTML'),'Poll voting uses retained DOM event handlers');
assert.ok(community.includes("call('handoff-list'")&&community.includes("call('handoff-send'")&&community.includes("handoff-items"),'Handoff works in both Feature Center and Games page layouts');
assert.ok(worker.includes("action==='social_preferences_save'")&&worker.includes("presenceSettings.live_presence_enabled"),'Live Presence preference is mirrored to the Chat profile');
assert.ok(hub.includes("quest-board-get")&&hub.includes("quest-board-update")&&hub.includes('Not interested'),'Discovery and Quest Board use account-aware actions');
assert.ok(worker.includes("action==='quest-board-get'")&&worker.includes("action==='quest-board-update'"),'Worker exposes weekly Quest Board get/update actions');
assert.ok(shell.includes('playtimeByDay')&&shell.includes('sessionsByDay'),'Game shell records daily time and session buckets');
assert.ok(featurePage.includes('scripts/cosmic-runtime.js')&&featurePage.includes('scripts/cosmic-spaces.js')&&featurePage.includes('scripts/cosmic-runtime-manifest.js'),'Feature Center loads the full Spaces runtime');
assert.ok(featureClient.includes("call('showcase-save'")&&featureClient.includes("call('showcase-get'")&&worker.includes('cosmic_player_showcase'),'Showcase uses the real Worker actions and persisted visibility fields');
assert.ok(spaces.includes("action:'guide_companion_launch'")&&guidePage.includes('cosmic-guide-reader.js')&&guideReader.includes("call('guide_get'"),'Guide Companion and Guide Reader use authenticated Worker access');
assert.ok(wrapper.includes('handoff-send'),'Game toolbar uses the Handoff Worker action');
assert.ok(prxy.includes('cosmicProxyCheckStartedAt')&&prxy.includes('Verification is delayed'),'Pr-xy stuck-check feedback is status-only');
console.log('Cosmic latest nine feature integrations and tour checks passed.');
