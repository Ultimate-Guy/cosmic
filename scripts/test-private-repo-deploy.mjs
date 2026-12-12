#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [workflow, assetsIgnore, deployDocs, wrangler, hub, launchFix, gameShell, lessons, fontAwesome, otherPages, deployUtils, enhancements, worker] = await Promise.all([
  read('../.github/workflows/static.yml'),
  read('../.assetsignore'),
  read('../.github/DEPLOYMENT.md'),
  read('../wrangler.jsonc'),
  read('./cosmic-hub.js'),
  read('./cosmic-launch-fix.js'),
  read('../pages/lessons/game-shell.html'),
  read('../pages/lessons/lessons.html'),
  read('../css/fontawesome.css'),
  read('../css/otherpages.css'),
  read('./cosmic_deploy_utils.py'),
  read('./cosmic-platform-enhancements.js'),
  read('../worker.js')
]);

const buildStart=workflow.indexOf('\n  build:');
const pagesStart=workflow.indexOf('\n  github-pages:');
assert.ok(buildStart>=0&&pagesStart>buildStart,'Cloudflare build and optional Pages jobs must both exist');
const build=workflow.slice(buildStart,pagesStart);
const pages=workflow.slice(pagesStart);
assert.ok(!/^\s+environment:\s*$/m.test(build.slice(0,build.indexOf('    steps:'))),
  'required Cloudflare build must not depend on the GitHub Pages environment');
assert.ok(build.includes('Deploy exact same build to Cloudflare Worker'),
  'the Cloudflare deploy step must be part of the required build job');
assert.ok(build.includes('cloudflare/wrangler-action@v4')&&build.includes('command: deploy --config wrangler.jsonc'),
  'Cloudflare must publish the staged static assets and Worker');
const cloudflareStep=build.slice(build.indexOf('      - name: Deploy exact same build to Cloudflare Worker'));
assert.ok(!cloudflareStep.includes('github.event.repository.private == false'),
  'Cloudflare deployment must run regardless of repository visibility');
assert.ok(build.includes('github.event.repository.private == false')&&build.includes('upload-pages-artifact@v4'),
  'Pages artifact upload must only be attempted for public repositories');
assert.ok(build.includes('--exclude-from=_site/.assetsignore') && build.includes("path: '${{ runner.temp }}/cosmic-pages'"),
  'The optional mirror must publish filtered browser assets, not the Worker staging directory');
assert.ok(pages.includes('github.event.repository.private == false')&&pages.includes('needs: build'),
  'GitHub Pages must be optional and must wait for the Cloudflare build to finish');
assert.ok(pages.includes('continue-on-error: true')&&pages.includes('actions/deploy-pages@v4'),
  'a broken Pages mirror must not block Cloudflare hosting');
assert.ok(!workflow.includes('enablement: true'),
  'deployment must not use the restricted action token to create repository Pages settings');

const config=JSON.parse(wrangler);
assert.equal(config.name,'cosmicv2','existing Cloudflare Worker service name must be preserved');
assert.equal(config.main,'worker.js','the account/API Worker must remain the server entry point');
assert.equal(config.assets?.directory,'.','static files must be served by Cloudflare Worker Static Assets');
assert.equal(config.observability?.enabled,true,'Cloudflare Workers Logs must be enabled');
assert.equal(config.observability?.head_sampling_rate,1,'all Worker requests should be logged while debugging');
assert.equal(config.observability?.traces?.enabled,true,'Cloudflare Workers Tracing must be enabled');
assert.equal(config.observability?.traces?.head_sampling_rate,0.05,'trace spans should be sampled to limit observability volume');

for (const protectedPath of ['/worker.js','/wrangler.jsonc','/README.md','/deploy-worker.sh','/supabase/','/docs/','/memory-bank/','/scripts/check-*.mjs','/scripts/*.py','/scripts/test-*.mjs','/scripts/validate-*.mjs']) {
  assert.ok(assetsIgnore.split(/\r?\n/).includes(protectedPath),protectedPath+' must not be published as a static asset');
}
assert.ok(assetsIgnore.split(/\r?\n/).includes('.github/'),'private deployment must not publish GitHub workflow files');
assert.ok(deployDocs.includes('https://cosmicv2.v75ultimate.workers.dev/'),
  'Deployment notes must clearly identify the public Cloudflare site when GitHub Pages is unavailable');
assert.ok(deployDocs.toLowerCase().includes('repository can stay private'),
  'repository docs must explain private-source hosting');
assert.ok(hub.includes("location.hostname.endsWith('.github.io') ? '/cosmic/' : '/'"),
  'Hub paths must work from both project Pages and Cloudflare root hosting');
assert.ok(launchFix.includes("location.hostname.endsWith('.github.io') ? '/cosmic/' : '/'"),
  'game quick-launch URLs must work from both project Pages and Cloudflare root hosting');
assert.ok(gameShell.includes("const workerHost='cosmicv2.v75ultimate.workers.dev';")&&gameShell.includes("const prefix=index>=0?path.slice(0,index):(location.hostname.endsWith('.github.io')?'/cosmic':'');"),
  'game shell must derive an empty base prefix at the Worker root while keeping the GitHub Pages project prefix');


assert.ok(!lessons.includes('PASSWORD_PLACEHOLDER'),
  'the Entry access code must never be embedded in the deployed lessons HTML');
assert.ok(lessons.includes("fetch(WORKER_ORIGIN+'/api/entry-auth'") && lessons.includes('body:JSON.stringify({code:value})'),
  'Entry access must be verified server-side by the Worker, not compared against an HTML-embedded literal');
assert.ok(!workflow.includes('inject_entry_password(lessons_text,password)'),
  'deployment must no longer inject the Entry password into served HTML');
assert.ok(workflow.includes('secret put ENTRY_ACCESS_CODE') && workflow.includes('CF_ENTRY_CODE: ${{ secrets.PASSWORD_FOR_GAMES_UNLOCK }}'),
  'deployment must sync the Entry access code to the Worker as a Cloudflare secret via wrangler');
assert.ok(workflow.includes('python3 scripts/test-cosmic-deploy-utils.py'),
  'deployment must run password escaping regression tests');
assert.ok(worker.includes('function handleEntryAuth(request, env)') &&
  worker.includes('function hasValidEntrySession(request, env)') &&
  worker.includes("const ENTRY_SESSION_COOKIE = 'study_session'") &&
  worker.includes("if (url.pathname === '/api/entry-auth') return handleEntryAuth(request, env)"),
  'the Worker must verify the Entry code and issue a signed session cookie');
assert.ok(worker.includes('const facade = serveBotOrDirectScriptDecoy(request, url, true);'),
  'raw GETs without a valid Entry session must be answered by the AP Calculus facade');
assert.ok(worker.includes('window.__COSMIC_ENTRY_SESSION__=true') &&
  lessons.includes('if(!isUnlocked()&&window.__COSMIC_ENTRY_SESSION__===true){window.__COSMIC_ENTRY_SESSION__=false;finishEntry();}'),
  'verified Entry sessions must auto-advance the Entry gate without re-asking for the code');
const assetRoutes=JSON.parse(wrangler).assets?.run_worker_first;
assert.ok(assetRoutes.includes('/*'),'documents, APIs, and dynamic game routes remain Worker-first');
assert.ok(assetRoutes.includes('!/scripts/*.js')&&assetRoutes.includes('!/css/*.css'),'public UI assets bypass Worker');
for(const p of assetRoutes.filter(x=>x.startsWith('!')))assert.ok(!p.startsWith('!/api/')&&!p.startsWith('!/ugs-cdn/'),'API and game-proxy paths are never excluded');
assert.ok(enhancements.includes("What\\'s New") && !enhancements.includes("What\\\\'s New"),
  'Cosmic platform enhancements must not contain the over-escaped apostrophe that breaks JavaScript parsing');
assert.ok(deployUtils.includes('json.dumps(value, ensure_ascii=True, separators=(",", ":"))') &&
  deployUtils.includes('.replace("<", r"\\u003c")') &&
  deployUtils.includes('.replace(">", r"\\u003e")') &&
  deployUtils.includes('.replace("&", r"\\u0026")'),
  'password helper must produce compact escaped JavaScript string literals and neutralize HTML-significant characters');
assert.ok(fontAwesome.includes('url(webfonts/fa-solid-900.woff2)') &&
  !fontAwesome.includes('url(../webfonts/fa-solid-900.woff2)'),
  'Font Awesome URLs must resolve into css/webfonts');
for (const missingCursor of ["/img/cursor.png", "/img/cursortyping.png", "/img/cursorhover.png"]) {
  assert.ok(!otherPages.includes(missingCursor), missingCursor + ' must not be referenced from a missing directory');
}
assert.ok(workflow.includes("'favicon.ico'") && workflow.includes("'css/webfonts/fa-solid-900.woff2'"),
  'the staged deployment must explicitly require its favicon and font assets');

console.log('Private deployment, Workers observability, safe Entry password injection, and required asset path checks passed.');
