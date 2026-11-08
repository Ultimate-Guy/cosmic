import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const studio = await readFile(new URL('../cosmic-studio.html', import.meta.url), 'utf8');
const worker = await readFile(new URL('../worker.js', import.meta.url), 'utf8');
const shell = await readFile(new URL('../pages/lessons/game-shell.html', import.meta.url), 'utf8');
const platform = await readFile(new URL('../scripts/cosmic-platform.js', import.meta.url), 'utf8');
const tour = await readFile(new URL('../scripts/cosmic-site-tour.js', import.meta.url), 'utf8');
const wrapper = await readFile(new URL('../scripts/cosmic-wrapper-controls.js', import.meta.url), 'utf8');
const feedback = await readFile(new URL('../scripts/cosmic-feedback.js', import.meta.url), 'utf8');
const hub = await readFile(new URL('../scripts/cosmic-hub.js', import.meta.url), 'utf8');
const commandCenter = await readFile(new URL('../scripts/cosmic-command-center.js', import.meta.url), 'utf8');
const iframeValidator = await readFile(new URL('../scripts/validate-game-iframes.mjs', import.meta.url), 'utf8');
const lessonsRepair = await readFile(new URL('../scripts/cosmic-hub-repair.js', import.meta.url), 'utf8');

const pinStart = worker.indexOf('function validatePinnedExtensionEntry(');
const pinEnd = worker.indexOf('\nclass UsernameRegistry', pinStart);
if (pinStart < 0 || pinEnd < 0) throw new Error('Could not locate pinned extension entry validator.');
const pinnedValidator = worker.slice(pinStart, pinEnd);
const pinContext = { URL, decodeURIComponent, String, Error };
pinContext.globalThis = pinContext;
vm.runInNewContext(pinnedValidator + '\nglobalThis.validatePinnedExtensionEntry = validatePinnedExtensionEntry;', pinContext, {filename:'cosmic-pinned-entry-validator.js'});
const pinValidate = pinContext.validatePinnedExtensionEntry;
const fixedSha = 'a'.repeat(40);
const validPinned = pinValidate('https://cdn.jsdelivr.net/gh/octocat/hello-world@'+fixedSha+'/extension/index.html','octocat','hello-world',fixedSha);
if (!validPinned.ok || validPinned.entryPath !== 'extension/index.html') throw new Error('Valid pinned jsDelivr entry was rejected.');
function mustRejectPinned(label, url, owner='octocat', repository='hello-world', sha=fixedSha) {
  const result = pinValidate(url, owner, repository, sha);
  if (result.ok) throw new Error('Unsafe pinned extension entry accepted: ' + label);
}
mustRejectPinned('wrong commit', 'https://cdn.jsdelivr.net/gh/octocat/hello-world@'+'b'.repeat(40)+'/extension/index.html');
mustRejectPinned('wrong repository', 'https://cdn.jsdelivr.net/gh/attacker/hello-world@'+fixedSha+'/extension/index.html');
mustRejectPinned('non-jsDelivr host', 'https://example.com/extension.html');
mustRejectPinned('mutable non-pinned path', 'https://cdn.jsdelivr.net/gh/octocat/hello-world@main/extension/index.html');
mustRejectPinned('query override', 'https://cdn.jsdelivr.net/gh/octocat/hello-world@'+fixedSha+'/extension/index.html?x=1');
mustRejectPinned('path traversal', 'https://cdn.jsdelivr.net/gh/octocat/hello-world@'+fixedSha+'/../extension.html');

const start = studio.indexOf('function validateExtensionManifest(input){');
const end = studio.indexOf('\nfunction buildExtensionManifest', start);
if (start < 0 || end < 0) throw new Error('Could not locate the Studio manifest validator.');

const validator = studio.slice(start, end);
const invariants = [
  [studio, "sandbox:'allow-scripts'", 'strict manifest sandbox'],
  [studio, "frame.setAttribute('sandbox','allow-scripts')", 'strict iframe sandbox'],
  [studio, "event.origin!=='null'", 'opaque-origin check'],
  [studio, "event.data.nonce!==activeExtensionNonce", 'nonce-bound message validation'],
  [studio, 'activeExtensionNonce=crypto.randomUUID()', 'per-load random channel nonce'],
  [studio, 'id="extension-catalog-list"', 'catalog UI'],
  [studio, "apiRequest('/api/community/submissions?catalog=extensions'", 'public catalog client'],
  [studio, "apiRequest('/api/extensions/source-audit'+query", 'source-audit client'],
  [worker, 'async auditGithubExtensionSource(repositoryUrl, commitSha, entryUrl)', 'pinned source scanner'],
  [worker, 'function validatePinnedExtensionEntry(', 'pinned entry URL validator'],
  [worker, "url.searchParams.get('catalog') === 'extensions'", 'moderated public catalog route'],
  [worker, "url.pathname === '/api/extensions/source-audit'", 'source-audit Worker route'],
  [worker, 'source-commit-not-found', 'immutable commit verification'],
  [worker, 'pinned-jsdelivr-entry-required', 'extension entry pinned to jsDelivr commit'],
  [worker, 'extension-entry-not-pinned-to-audited-source', 'entry/source commit identity check'],
  [worker, 'entryPath', 'static scan includes exact entry path'],
  [worker, 'body.source_reviewed!==true', 'manual source review acknowledgement'],
  [worker, 'source_commit_confirmation', 'pinned commit confirmation on approval'],
  [worker, 'Heuristic static analysis only', 'source scan limitations disclosure'],
  [shell, 'id="touch-controls"', 'on-screen touch interface'],
  [shell, "frame.contentWindow.location.origin===location.origin", 'same-origin-only touch injection'],
  [shell, "pressed.set(action,{button,info})", 'stable key mapping while touch is held'],
  [shell, "window.addEventListener('blur',releaseAll)", 'stuck-key cleanup on blur'],
  [tour, "const WEEKLY_VERSION='2026-11-08-cosmic-feature-center-handoff-v2'", 'Feature Center pointer-only weekly tour version'],
  [tour, "const previousCurrentWeeklyHighlights=", 'preserve previous weekly tour'],
  [tour, 'if(isGameReportEntry){state.active=false;state.awaitingEntry=false;state.mode=null;saveState(state);}', 'game-report deep links suppress unrelated tours'],
  [tour, "entry.version==='2026-10-09-cosmic-platform-tour-v1'", 'archive the previous tour version'],
  [tour, "launcher.click();", 'open actual Cosmic Platform launcher'],
  [tour, "getComputedStyle(el)", 'detect visibility of fixed-position tour targets'],
  [platform, "b.id='cosmic-platform-launch'", 'real Cosmic Platform launcher exists'],
  [platform, 'data-space="studio"', 'Cosmic Studio is a real Platform button'],
  [platform, "studio:[new URL(siteRoot+'cosmic-studio.html',location.origin).href,'Cosmic Studio']", 'Studio opens at the correct deployment base'],
  [tour, "studioButton.click();return", 'open Studio via real platform button'],
  [tour, "String(nextStep.selector||'').includes('#cosmic-platform-panel')", 'open panel before individual control highlights'],
  [tour, "const previousExpandedWeeklyHighlights=", 'archive prior ten-update tour'],
  [tour, "box.querySelector('#cst-exit').onclick", 'exit control for the deep-dive tour'],
  [tour, "box.querySelector('#cst-counter').textContent='Step '+(i+1)+' of '+tourSteps.length", 'tour progress counter'],
  [tour, "backButton.disabled=!!previousStepIsInPlatform", 'avoid broken Back navigation between Platform and Studio windows'],
  [tour, "title:'Feature 16 of 25 · AI Game Coach'", 'AI Game Coach tour coverage'],
  [studio, 'Cosmic Platform window · close with ×', 'windowed Studio close guidance'],
  [studio, 'scripts/cosmic-site-tour.js?v=19-feature-center-button-pointer', 'versioned deep-dive tour in Studio'],
  [studio, 'href="index.html">← Cosmic home', 'STUDIO_HOME_LINK_REMOVED'],
  [tour, "selector:'#cosmic-portals'", 'COSMIC_PORTAL_ONBOARDING_STEP_REMOVED'],
  [tour, "target.scrollIntoView({behavior:window.matchMedia", 'auto-scroll to each Studio control'],
  [tour, "return findStepForPage(tourSteps[i])?i:-1;", 'keep page-specific tour steps in correct frame'],
  [studio, "source==='game-report'", 'game-report deep-link prefill'],
  [studio, "scripts/cosmic-site-tour.js?v=19-feature-center-button-pointer", 'resume the current guided tour inside Studio'],
  [wrapper, "window.cosmicOpenStudioGameReport = async function ()", 'shared game report route helper'],
  [wrapper, "window.cosmicOpenStudioGameReport?.();", 'warning icon opens Studio report'],
  [shell, "window.cosmicOpenStudioGameReport==='function'", 'recovery report routes to Studio'],
  [lessonsRepair, "wrap.append(daily)", 'keep independent Daily Special action'],
  [lessonsRepair, 'Suggest a Game', 'LESSON_SUGGEST_BUTTON_REMOVED'],
  [lessonsRepair, 'Report a Game', 'LESSON_REPORT_BUTTON_REMOVED'],
  [hub, '💡 Suggest a Game', 'HUB_SUGGEST_BUTTON_REMOVED'],
  [hub, '⚠️ Report broken', 'HUB_REPORT_BUTTON_REMOVED'],
  [feedback, 'docs.google.com/forms', 'GOOGLE_FORMS_REMOVED'],
  [feedback, "openStudio('game-report', itemNameFromDetail())", 'picker reports open Studio'],
  [feedback, "button.textContent = 'Report broken'", 'FEEDBACK_REPORT_BUTTON_REMOVED'],
  [feedback, "openStudio('game-suggestion')", 'picker suggestions open Studio'],
  [wrapper, "params.get('name')", 'use exact launched game name for reports'],
  [studio, 'id="moderator-console" hidden', 'moderator console hidden before authorization'],
  [studio, 'id="moderator-status-filter"', 'moderator status filter UI'],
  [studio, "status='+encodeURIComponent(filter)", 'moderator filter passed to the server'],
  [studio, 'review_note:x.review_note', 'moderator history includes review notes'],
  [worker, "searchParams.get('status')", 'server-side moderation history filter'],
  [worker, 'status_filter:statusFilter', 'server returns selected moderation filter'],
  [commandCenter, 'function renderCosmicPortals()', 'COMMAND_CENTER_PORTALS_REMOVED'],
  [commandCenter, 'renderCosmicPortals();', 'COMMAND_CENTER_PORTAL_RENDER_REMOVED'],
  [commandCenter, 'news.map(n=>', 'render full update history instead of a fixed number of updates'],
  [commandCenter, 'const visibleCount=Math.min(4,cards.length)', 'initial viewport fits the four newest update cards'],
  [commandCenter, 'Math.min(Math.max(1,window.innerHeight*.7),640,targetHeight)', 'bound dynamic updates viewport to the screen'],
  [commandCenter, 'window.addEventListener(\'resize\',()=>fitNewsViewport', 'refit update viewport after resizing'],
  [commandCenter, 'max-height:min(70vh,640px)', 'responsive scrollable update viewport'],
  [commandCenter, '.cc-news p{display:block;height:auto;max-height:none', 'update descriptions grow to full content height'],
  [commandCenter, 'newsFeed.scrollTop=newsScrollTop', 'preserve update history scroll position during dashboard refresh'],
  [commandCenter, 'scroll down for past updates', 'visible update history scroll guidance'],
  [iframeValidator, "normalizedName === 'thiefpuzzle'", 'known iframe false positive is scoped to Thief Puzzle'],
  [iframeValidator, String.raw`^https:\/\/cosmicv2\.v75ultimate\.workers\.dev\/ugs\/thiefpuzzle\.html(?:[?#]|$)/i`, 'known iframe exception is scoped to the production Thief Puzzle route'],
  [iframeValidator, String.raw`errors.some(error => /pageerror:\s*X\b/.test(error))`, 'known iframe exception requires the documented runtime symptom'],
  [iframeValidator, "result.inconclusive = true;", 'known iframe false positive is transparently marked inconclusive'],
  [iframeValidator, 'const browserFailures = browserResults.filter(r => !r.ok && !r.inconclusive)', 'inconclusive cases do not hide real browser failures'],
  [iframeValidator, 'BROWSER CHECKS MARKED INCONCLUSIVE', 'validation output reports inconclusive samples']
];
for (const [source, invariant, label] of invariants) {
  if (label.endsWith('_REMOVED')) {
    if (source.includes(invariant)) throw new Error('Unexpected removed UI/step still present: ' + invariant);
  } else if (!source.includes(invariant)) {
    throw new Error('Missing security/feature invariant: ' + label);
  }
}
const weeklySource=tour.slice(tour.indexOf('const weeklySteps'),tour.indexOf('const steps=['));
const featureCount=(weeklySource.match(/title:'Feature \d+ of 25 · /g)||[]).length;
if(featureCount!==25)throw new Error('Weekly tour must include all 25 current Feature Center stops; found '+featureCount);
if(!weeklySource.includes("title:'Feature 16 of 25 · AI Game Coach'"))throw new Error('Weekly tour must include the current AI Game Coach feature stop.');
if(!weeklySource.includes('title:"Cosmic Platform · Find the launcher"')||
   !weeklySource.includes('title:"Cosmic Studio · This is the Studio button"')) {
  throw new Error('Weekly tour must begin at the Platform launcher and reach the actual Studio button.');
}
if(!weeklySource.includes("selector:'#cosmic-platform-panel [data-space=\"studio\"]'"))throw new Error('Weekly tour must point to the current Cosmic Studio launcher.');
if(weeklySource.includes("selector:'#cosmic-portals'"))throw new Error('Obsolete Cosmic Portals end-step remains in the tour.');
if(!weeklySource.includes("selector:'#cosmic-platform-panel #cp-user'")||
   !weeklySource.includes("selector:'#cosmic-platform-panel [data-events]'")||
   !weeklySource.includes("selector:'#cosmic-platform-panel #cp-room'")) {
  throw new Error('Weekly tour must cover the current Platform profile, events, and Rooms controls.');
}
if(!studio.includes('id="delete-account"'))throw new Error('Studio must retain its separate Account Security & Data delete control.');

console.log('Cosmic tests passed: manifest/source validation, sandbox security, touch controls, Platform-to-Feature-Center tour handoff, feedback routing to Studio (no Google Forms), removed picker feedback buttons, exact game-name prefills, moderator-only inbox UI, status-filtered moderation history, removed Command Center Portals, fully expanding and scrollable update history, 25 Feature Center summaries, Platform panel controls, and Studio account-data controls, panel-open navigation, step counter/exit control, Studio popup layout, report prefills, and obsolete portal-step removal.');
