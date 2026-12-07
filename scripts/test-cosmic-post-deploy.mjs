import assert from 'node:assert/strict';
import fs from 'node:fs';
import {checkDeployment} from './check-cosmic-deployment.mjs';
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
const workflow=fs.readFileSync('.github/workflows/cosmic-validation.yml','utf8');
assert.match(workflow,/workflow_run:\s*\n\s*workflows: \["Deploy static content to pages"\]/);
assert.match(workflow,/post-deploy-check:[\s\S]*?github\.event\.workflow_run\.conclusion == 'success'/);
for(const job of ['backup-connection-check','validate-static-and-api']){
  const section=workflow.split('  '+job+':')[1];assert.ok(section);
  assert.match(section.split('\n',3)[1],/workflow_dispatch/);
  assert.match(section.split('\n',3)[1],/workflow_run.*conclusion == 'success'/,'successful deployments must run this job');
}
for(const job of ['validate-iframe-launches','validate-live-ui']){
  const section=workflow.split('  '+job+':')[1];assert.ok(section);
  assert.match(section.split('\n',3)[1],/schedule.*43 7.*workflow_dispatch/,'expensive browsers run daily and manually');
}
assert.ok(workflow.includes('for kind in mail cloud registry mail-status cloud-status cloud-verify; do') && workflow.includes('|| failed=1') && workflow.includes('exit "$failed"'),'all backup checks run even after a failure in one combined job');
assert.ok(workflow.includes("cron: '17 */6 * * *'") && workflow.includes("cron: '43 7 * * *'"),'backup monitoring and daily sampled browsers remain scheduled');
const apiSection=workflow.split('  validate-static-and-api:')[1].split('  validate-iframe-launches:')[0];
for(const title of ['Validate original local game files','Verify public surface exposes only the study facade','Verify Cosmic Cloud API','Verify live Cosmic Cloud account creation, login, password, and sync']) {
  assert.match(apiSection.split('      - name: '+title)[1]?.split('\n')[1]||'',/success\(\) \|\| failure\(\)/,'earlier failure must not skip '+title);
}
console.log('Post-deploy checks passed: trigger wiring, commit matching, facade and bounded GETs; browser suites run daily or manually; release/API and backups run after successful deployments.');
