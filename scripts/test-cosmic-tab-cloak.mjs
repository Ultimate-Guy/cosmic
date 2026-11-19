import assert from 'node:assert/strict';
import fs from 'node:fs';

const shell = fs.readFileSync('scripts/cosmic-command-center.js', 'utf8');
const engine = fs.readFileSync('settings/settings-engine.js', 'utf8');
const settingsUi = fs.readFileSync('settings/settings.js', 'utf8');
const settingsPage = fs.readFileSync('settings/settings.html', 'utf8');

const shellStart = shell.indexOf('function cloakShellHtml(');
const shellEnd = shell.indexOf('function dashboardFromShell(', shellStart);
assert.ok(shellStart >= 0 && shellEnd > shellStart, 'Auto Cloak shell builder remains extractable');
const shellBridge = shell.slice(shellStart, shellEnd);
assert.ok(shellBridge.includes('cosmic-tab-cloak'), 'the outer Auto Cloak tab accepts Tab Cloak updates');
assert.ok(shellBridge.includes('e.source!==frame.contentWindow') && shellBridge.includes('e.origin!==trustedOrigin'),
  'the shell accepts tab updates only from its own Cosmic iframe');
assert.ok(shellBridge.includes('document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic"'),
  'the outer browser tab receives the selected title and restores Cosmic on None');
assert.ok(shellBridge.includes('cosmic-shell-cloak-icon') && shellBridge.includes('icon.href=href'),
  'the outer browser tab receives the selected favicon');
assert.ok(shellBridge.includes('data.fallbackIcon'), 'the outer favicon has a fallback when an external icon cannot load');
assert.ok(shellBridge.includes('cosmic-request-tab-cloak')&&shellBridge.includes('frame.addEventListener("load"')&&shellBridge.includes('frame.src='),
  'a newly opened Command Center shell requests the saved cloak after its iframe has loaded');
const shellBuilder = new Function('URL', shell.slice(shellStart, shellEnd) + '; return cloakShellHtml;')(URL);
const generatedShell = shellBuilder(
  'https://cosmic.example/index.html?cosmicCloakShell=1',
  'https://cosmic.example/pages/lessons/lessons.html'
);
const listenerStart = generatedShell.indexOf('<script>(function(){');
assert.ok(listenerStart >= 0 && generatedShell.indexOf('</script>', listenerStart) > listenerStart,
  'the generated About:Blank document closes and executes its parent tab message-listener script');
assert.ok(!generatedShell.includes('<\\\\/script>'),
  'the generated About:Blank document does not contain a literal escaped script terminator');

assert.ok(engine.includes("type:'cosmic-tab-cloak'") && engine.includes('window.top.postMessage'),
  'the Settings engine sends selected tab changes to the top-level cloak shell');
assert.ok(engine.includes('syncTopLevelTab(false,originalTitle') &&
  engine.includes('syncTopLevelTab(true,preset.title,iconUrl,fallbackIcon)'),
  'both selecting a preset and selecting None update the outer tab');
assert.ok(engine.includes("event.data?.type!=='cosmic-request-tab-cloak'")&&engine.includes('event.source!==window.top')&&engine.includes('applyCloak();'),
  'the Settings engine reapplies the saved title/favicon to a reopened cloak shell');
assert.ok(engine.includes('setDocumentFavicon') && engine.includes('restoreDocumentFavicons'),
  'all favicon link variants are updated and the original page favicon is restored');
assert.ok(engine.includes('originalFaviconLinks=new Map('), 'the original tab icons are retained for the None option');
assert.ok(settingsUi.includes('settings.applyCloak()') && settingsUi.includes('savedCloak'),
  'selecting a Settings card saves and applies the preset');
assert.ok(settingsPage.includes('id="cloakGrid"') && settingsPage.includes('id="cloakStatus"'),
  'the Settings page exposes the Tab Cloak cards and application feedback');

console.log('Cosmic iframe-aware Tab Cloak tests passed.');
