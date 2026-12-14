import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkDeployment, verifyDeployment} from './check-cosmic-deployment.mjs';
const sha='a'.repeat(40), calls=[];
const fake=async(url,opts)=>{
  calls.push({url,opts});
  if(url.endsWith('/api/deployment-status'))return Response.json({ok:true,service:'cosmicv2',source_commit:sha});
  return new Response('AP Calculus AB — Interactive Study Studio Mixed Quiz');
};
assert.equal((await checkDeployment(sha,fake)).sourceCommit,sha);
assert.equal(calls.length,2);assert.ok(calls.every(c=>c.opts.method==='GET'&&c.opts.redirect==='error'));
await assert.rejects(()=>checkDeployment('bad',fake),/invalid/);
await assert.rejects(()=>checkDeployment('b'.repeat(40),fake),/version does not match/);
await assert.rejects(()=>checkDeployment(sha,async url=>url.endsWith('/api/deployment-status')?Response.json({ok:true,service:'cosmicv2',source_commit:sha}):new Response('error')),/facade/);
const delays=[];
let stale=3;
assert.equal((await verifyDeployment(sha,{
  attempts:4,sleep:async ms=>delays.push(ms),
  fetchFn:async (url,options)=>url.endsWith('/api/deployment-status') && stale-- > 0
    ? Response.json({ok:true,service:'cosmicv2',source_commit:'b'.repeat(40)})
    : fake(url,options)
})).sourceCommit,sha);
assert.deepEqual(delays,[3000,6000,12000]);
let probes=0;
await assert.rejects(()=>verifyDeployment(sha,{attempts:99,sleep:async()=>{},fetchFn:async()=>{
  probes++;return new Response('',{status:503});
}}),/HTTP 503/);
assert.equal(probes,4,'persistent failure still fails after bounded retries');
const workflow=fs.readFileSync('.github/workflows/static.yml','utf8');
const deployment=fs.readFileSync('.github/workflows/static.yml','utf8');
assert.doesNotMatch(workflow,/workflow_run:/,'no separate per-deploy runner');
assert.match(deployment,/name: Verify deployed version and public entry[\s\S]*?COSMIC_EXPECTED_COMMIT: \${{ github.sha }}[\s\S]*?node scripts\/check-cosmic-deployment.mjs/,'deployment checks its own version and facade');
const backupSection=workflow.split('  backup-connection-check:')[1].split('  validate-static-and-api:')[0];
assert.match(backupSection,/if:.*workflow_dispatch.*schedule/,'daily and manual backup checks stay enabled');
assert.doesNotMatch(backupSection,/needs: build/,'regular deploys must not run database backup probes');
for(const job of ['validate-static-and-api','validate-iframe-launches','validate-live-ui']){
  const section=workflow.split('  '+job+':')[1];assert.ok(section);
  assert.match(section,/^\s+needs: build$/m,`${job} waits for the deployment decision`);
  assert.match(section,/if:.*!cancelled\(\).*needs\.build\.result == 'success'.*schedule.*workflow_dispatch.*'validation'/,`${job} runs for a successful deploy or independent diagnostics`);
}
assert.ok(workflow.includes('for kind in mail cloud registry mail-status cloud-status cloud-verify; do') && workflow.includes('|| failed=1') && workflow.includes('exit "$failed"'),'all backup checks run even after a failure in one combined job');
assert.ok(workflow.includes("cron: '43 7 * * *'"),'daily backup, API and sampled browsers remain scheduled');
const apiSection=workflow.split('  validate-static-and-api:')[1].split('  validate-iframe-launches:')[0];
for(const title of ['Validate original local game files','Verify public surface exposes only the study facade','Verify Cosmic Cloud API','Verify live Cosmic Cloud account creation, login, password, and sync']) {
  assert.match(apiSection.split('      - name: '+title)[1]?.split('\n')[1]||'',/success\(\) \|\| failure\(\)/,'earlier failure must not skip '+title);
}
console.log('Post-deploy checks passed: trigger wiring, commit matching, facade and bounded GETs; release/facade runs after deployment; API and browser suites verify production deploys, with independent daily/manual diagnostics.');
