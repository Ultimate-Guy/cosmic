import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../'+path, import.meta.url), 'utf8');
const [hub, enhancements, devTools, profileWidget, adminGuard] = await Promise.all([
  read('scripts/cosmic-hub.js'),
  read('scripts/cosmic-platform-enhancements.js'),
  read('scripts/cosmic-dev-tools.js'),
  read('scripts/cosmic-profile-widget.js'),
  read('scripts/cosmic-admin-guard.js')
]);

assert.ok(hub.includes("observer.observe(cardRoot,{childList:true,subtree:true})"),
  'Hub card observation is scoped to the game/app grid');
assert.ok(hub.includes('for(const node of record.addedNodes||[])') && hub.includes('wireExistingCards(node)'),
  'Hub decorates only newly inserted card subtrees');
assert.ok(!hub.includes('observer.observe(document.body,{childList:true,subtree:true})'),
  'Hub does not rescan the full page for unrelated DOM changes');

assert.ok(enhancements.includes('itemsByName=new Map()') && enhancements.includes('itemsByName.get(name)'),
  'Platform details use a constant-time name index rather than searching the item list for every card');
assert.ok(enhancements.includes("observer.observe(cardRoot,{childList:true,subtree:true})") &&
  enhancements.includes('for(const node of record.addedNodes||[])'),
  'Platform details process only newly added game/app cards');
assert.ok(enhancements.includes("if(isGamesSurface)window.addEventListener('cosmic-game-catalog-ready',refreshPageCatalog)") &&
  enhancements.includes("appItems=(await json(BASE+'apps/apps.json',[]))"),
  'Games page reuses its already-loaded full catalog instead of downloading games.json a second time');

assert.ok(!devTools.includes("attributeFilter:['style','class']") &&
  devTools.includes("window.addEventListener('cosmic-account-authenticated',syncDeveloperMenu)") &&
  devTools.includes("window.addEventListener('cosmic-games-page-ready',syncDeveloperMenu)"),
  'Developer menu follows lifecycle events without a global style/class observer');

assert.ok(profileWidget.includes('if (setup()) observer.disconnect()'),
  'Profile widget disconnects its temporary observer as soon as the account button exists');

assert.ok(adminGuard.includes('for (const node of record.addedNodes || []) cleanNode(node)') &&
  !adminGuard.includes('new MutationObserver(clean)'),
  'Admin guard cleans only inserted subtrees, not the entire document after every mutation');

console.log('Cosmic DOM performance guard tests passed.');
