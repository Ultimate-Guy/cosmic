#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [repair,repairPage,cloudProfile,worker,workflow]=await Promise.all([
  read('./cosmic-repair.js'),
  read('../cosmic-repair.html'),
  read('./cosmic-cloud-profile.js'),
  read('../worker.js'),
  read('../.github/workflows/static.yml')
]);

assert.ok(repair.includes("new URL('./scripts/',document.baseURI)"),
  'Repair Center resolves core scripts from the current document base so root and subfolder deployments work');
assert.ok(repair.includes("url.searchParams.set('repair',repairCacheKey.slice(7))"),
  'Repair Center adds a per-run cache buster to avoid stale script responses');
assert.ok(repair.includes("cache:'no-store'")&&repair.includes("credentials:'same-origin'"),
  'script checks bypass stale browser HTTP cache without changing account or storage state');
assert.ok(repair.includes("options.expectScript?{'Accept':'application/javascript, text/javascript, */*'}:options.headers"),
  'core script probes request JavaScript assets rather than HTML documents');
assert.ok(repair.includes("server returned HTML instead of a JavaScript asset")&&repair.includes("response.headers.get('content-type')"),
  'Repair Center identifies HTML fallbacks and includes useful status/content-type details for failed assets');
assert.ok(repair.includes('cosmic-chat.js')&&repair.includes('cosmic-cloud-profile.js')&&repair.includes('cosmic-spaces.js'),
  'Repair Center checks the actual core Cosmic application scripts');
assert.ok(repair.includes('const checks=[]')&&repair.includes('cosmic-safe-diagnostic')&&repair.includes('No data was changed'),
  'diagnostics remain read-only and emit the privacy-safe report schema');
assert.ok(repairPage.includes('scripts/cosmic-cloud-profile.js')&&repairPage.includes('scripts/cosmic-repair.js'),
  'Repair Center loads the cloud profile adapter and repair diagnostics');
assert.ok(cloudProfile.includes("const API="),'Cloud profile adapter has a defined Worker API origin');
assert.ok(/async function fetchAsset\(request, env(?:, [^)]*)?\)/.test(worker)&&worker.includes('env.ASSETS.fetch(request)'),
  'Worker exposes ordinary static assets through the configured Assets binding');
assert.ok(workflow.includes("'scripts/cosmic-chat.js'")&&workflow.includes("'scripts/cosmic-cloud-profile.js'")&&workflow.includes("'scripts/cosmic-spaces.js'"),
  'deployment staging requires all three core scripts to exist');
assert.ok(workflow.includes("'cosmic-repair.js':build_tag")&&workflow.includes("'cosmic-notification-toasts.js':build_tag"),
  'deployment cache-busts the Repair Center and shared notification scripts');

console.log('Cosmic Repair Center regression tests passed: path resolution, cache bypass, JavaScript response validation, privacy-safe diagnostics, and deploy asset inclusion.');
