#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [workflow, assetsIgnore, readme, wrangler, hub, launchFix, gameShell] = await Promise.all([
  read('../.github/workflows/static.yml'),
  read('../.assetsignore'),
  read('../README.md'),
  read('../wrangler.jsonc'),
  read('./cosmic-hub.js'),
  read('./cosmic-launch-fix.js'),
  read('../pages/lessons/game-shell.html')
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
assert.ok(build.includes('github.event.repository.private == false')&&build.includes('upload-pages-artifact@v3'),
  'Pages artifact upload must only be attempted for public repositories');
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

for (const protectedPath of ['/worker.js','/wrangler.jsonc','/README.md','/scripts/*.py','/scripts/test-*.mjs','/scripts/validate-*.mjs']) {
  assert.ok(assetsIgnore.split(/\r?\n/).includes(protectedPath),protectedPath+' must not be published as a static asset');
}
assert.ok(assetsIgnore.split(/\r?\n/).includes('.github/'),'private deployment must not publish GitHub workflow files');
assert.ok(readme.includes('https://cosmicv2.v75ultimate.workers.dev/'),
  'README must clearly identify the public Cloudflare site when GitHub Pages is unavailable');
assert.ok(readme.toLowerCase().includes('repository can stay private'),
  'repository docs must explain private-source hosting');
assert.ok(hub.includes("location.hostname.endsWith('.github.io') ? '/cosmic/' : '/'"),
  'Hub paths must work from both project Pages and Cloudflare root hosting');
assert.ok(launchFix.includes("location.hostname.endsWith('.github.io') ? '/cosmic/' : '/'"),
  'game quick-launch URLs must work from both project Pages and Cloudflare root hosting');
assert.ok(gameShell.includes("const workerHost='cosmicv2.v75ultimate.workers.dev';")&&gameShell.includes("const prefix=index>=0?path.slice(0,index):(location.hostname.endsWith('.github.io')?'/cosmic':'');"),
  'game shell must derive an empty base prefix at the Worker root while keeping the GitHub Pages project prefix');

console.log('Private repository deployment checks passed: Cloudflare is primary, GitHub Pages is optional, and server/build files are excluded from public assets.');
