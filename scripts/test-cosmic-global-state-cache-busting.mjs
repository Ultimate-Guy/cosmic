import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../'+path, import.meta.url), 'utf8');
const [workflow,globalState,index,lessons,gameShell,gameGuard,wrapper] = await Promise.all([
  read('.github/workflows/static.yml'),
  read('scripts/cosmic-global-state.js'),
  read('index.html'),
  read('pages/lessons/lessons.html'),
  read('pages/lessons/game-shell.html'),
  read('scripts/game-guard.js'),
  read('scripts/cosmic-wrapper-controls.js')
]);

assert.ok(workflow.includes("global_state_pat=re.compile(") &&
  workflow.includes("global_state_pat.sub(lambda m:f\"{m.group('prefix')}?build={build_tag}\",value)"),
  'every deployment rewrites the shared global-state script URL');

assert.ok(workflow.includes("p.suffix.lower() not in {'.html','.htm','.js','.mjs'}"),
  'the deploy rewrite scans HTML pages and JavaScript files, including dynamic game loaders');

assert.ok(index.includes('scripts/cosmic-global-state.js?v=global-state') &&
  lessons.includes('cosmic-global-state.js') &&
  gameShell.includes('cosmic-global-state.js') &&
  gameGuard.includes('cosmic-global-state.js') &&
  wrapper.includes('cosmic-global-state.js'),
  'the root page, lessons, game shell, game guard, and wrapper all declare their shared runtime references');

assert.ok(globalState.includes("localStorage.removeItem('cosmic-auto-privacy-cover-v1')"),
  'the refreshed shared runtime clears the retired Auto Privacy Cover preference');

assert.ok(!globalState.includes('installPrivacyCover') &&
  !globalState.includes('COSMIC_PRIVACY_COVER') &&
  !globalState.includes('cosmic-privacy-cover'),
  'the active shared global-state runtime contains no Auto Privacy Cover implementation');
assert.ok(!globalState.includes("kind:'announcement'")&&!globalState.includes('SITE_SESSION_STARTED_AT'),
  'generic announcements no longer create session popups; site-wide Global Notice remains separate');

console.log('Cosmic global-state cache-busting and retired privacy preference tests passed.');
