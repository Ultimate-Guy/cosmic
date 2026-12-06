import assert from 'node:assert/strict';
import fs from 'node:fs';

const commandCenter=fs.readFileSync('scripts/cosmic-command-center.js','utf8');
const settingsPage=fs.readFileSync('settings/settings.html','utf8');
assert.ok(commandCenter.includes('function updateFeaturedCard()'),
  'Command Center has a targeted featured-card update function');
assert.ok(commandCenter.includes("document.getElementById('cc-next').onclick=()=>{featured++;updateFeaturedCard()}"),
  'manual Next updates the featured card without rendering the entire page');
assert.ok(commandCenter.includes("setInterval(()=>{if(document.visibilityState==='visible'&&items.length>1){featured++;updateFeaturedCard()}},45000)"),
  'automatic featured rotation is visibility-aware and updates only the featured card');
assert.ok(!commandCenter.includes("setInterval(()=>{if(items.length>1){featured=(featured+1)%items.length;render()}},7000)"),
  'the seven-second full-page DOM rebuild loop is removed');

assert.ok(commandCenter.includes("const COMMAND_CENTER_CATALOG_BUILD='catalog-v1';"),
  'Command Center catalog URL receives a build-specific version token');
assert.ok(commandCenter.includes("json(BASE+'pages/lessons/games-search-index.json?build='+COMMAND_CENTER_CATALOG_BUILD,{games:[]})"),
  'Command Center loads the compact, version-cached catalog instead of the full imported registry');
const bootStart=commandCenter.indexOf('async function boot(){');
const bootEnd=commandCenter.indexOf("\ndocument.addEventListener('keydown'",bootStart);
assert.ok(bootStart>=0&&bootEnd>bootStart,'Command Center boot function remains extractable');
const boot=commandCenter.slice(bootStart,bootEnd);
const initialRequests=boot.slice(0,boot.indexOf('const localGames='));
assert.ok(!initialRequests.includes('ugs-games.json'),
  'normal Command Center startup does not request the 1.1 MB imported registry');
assert.ok(boot.includes("json(BASE+'pages/lessons/ugs-games.json',[])"),
  'large imported registry remains available as a failure-only recovery fallback');
const workflow=fs.readFileSync('.github/workflows/static.yml','utf8');
assert.ok(workflow.includes("'cosmic-command-center.js':build_tag"),
  'deploy build versions the Command Center script so browsers receive catalog loader updates');
assert.ok(workflow.includes("command_center_marker=\"const COMMAND_CENTER_CATALOG_BUILD='catalog-v1';\""),
  'deploy build injects the exact build tag into the Command Center catalog URL');
assert.ok(workflow.includes("index_cc_old='scripts/cosmic-command-center.js?build=cc-preentry-cloak-v11'") &&
  workflow.includes("index_html=index_html.replace(index_cc_old, f'scripts/cosmic-command-center.js?build={build_tag}', 1)"),
  'root index.html receives a build-specific Command Center script URL');
assert.ok(!workflow.includes("if count!=1: raise SystemExit('Root Command Center script tag is missing or duplicated')"),
  'root script versioning does not reference a stale regex match counter');
const engineTag=settingsPage.indexOf('defer src="settings-engine.js?build=tab-cloak-site-icons-v2"');
const settingsUiTag=settingsPage.indexOf('defer src="settings.js?build=tab-cloak-site-icons-v2"');
assert.ok(engineTag>=0&&settingsUiTag>engineTag,
  'Settings loads its matching versioned engine and UI in defer order so the preset registry is available on click');
assert.ok(settingsPage.includes('defer src="../scripts/cosmic-dev-tools.js?build=dev-global"') &&
  settingsPage.includes('defer src="../scripts/cosmic-global-state.js?v=global-state"') &&
  settingsPage.includes('defer src="../scripts/cosmic-site-tour.js?v=21-safe-upgrades-tour"'),
  'noncritical Settings runtimes do not block initial HTML parsing');
assert.ok(workflow.includes("sync_tag=f'<script src=\"{prefix}scripts/{name}?build={build_tag}\"></script>'") &&
  workflow.includes("sync_tag=f'<script src=\"../../scripts/{name}?build={build_tag}\"></script>'") &&
  workflow.includes('value=value.replace(sync_tag,tag)'),
  'the deploy pipeline converts existing platform tags to deferred tags rather than duplicating script execution');
console.log('Cosmic Command Center interaction/performance regression tests passed.');
