import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const validation=read('.github/workflows/cosmic-validation.yml');
const deploy=read('.github/workflows/static.yml');
const pr=read('.github/workflows/validate-cosmic-pr.yml');
for(const [file,cron] of [
 ['sync-cosmicgames2.yml','13 4 * * *'],
 ['sync-petezah-games.yml','31 4 * * *'],
 ['sync-rivals.yml','51 4 * * *'],
 ['cosmic-full-game-audit.yml','17 7 * * 0']
]) {
 const text=read('.github/workflows/'+file);
 assert.ok(text.includes('cron: "'+cron+'"'),file+' must not resume high-frequency polling unnoticed');
 assert.ok(text.includes('workflow_dispatch:'),file+' retains a manual trigger');
}
assert.ok(!read('.github/workflows/update-moderator.yml').includes('  schedule:'),'unchanged moderation lists should not consume a daily runner');
assert.ok(validation.includes("cron: '43 7 * * *'"));
assert.ok(!validation.includes('workflow_run:'),'no additional validation workflow for every deployment');
assert.ok(deploy.includes('node scripts/check-cosmic-deployment.mjs'),'keep the deployment release and facade check on its existing runner');
assert.ok(pr.includes('ready_for_review')&&pr.includes("!github.event.pull_request.draft"),'non-draft PRs still run browser checks');
assert.ok(pr.includes("github.event_name == 'workflow_dispatch' && inputs.music_live"),'expensive provider diagnostics require explicit opt-in');
console.log('Actions usage guardrails: bounded schedules, deploy check, ready-for-review browser tests and opt-in probes verified.');

// Guard every checked-in workflow job without a YAML dependency. Workflow
// syntax is separately parsed/validated; only two-space job keys follow jobs:.
for(const file of fs.readdirSync('.github/workflows').filter(f=>/\.ya?ml$/.test(f))){
 const source=read('.github/workflows/'+file),jobs=source.split(/^jobs:\s*$/m)[1];
 assert.ok(jobs,`${file} has a jobs section`);
 const blocks=[...jobs.matchAll(/^  ([\w-]+):\s*\n([\s\S]*?)(?=^  [\w-]+:\s*\n|$(?![\s\S]))/gm)];
 assert.ok(blocks.length,`${file} has discoverable jobs`);
 for(const [,job,body] of blocks){
  const timeout=Number(body.match(/^    timeout-minutes:\s*(\d+)/m)?.[1]);
  assert.ok(timeout>0&&timeout<=45,`${file}/${job} has an explicit bounded timeout`);
 }
}
assert.ok(pr.includes('group: ${{ github.workflow }}-${{ github.ref }}')&&pr.includes('cancel-in-progress: true'),'superseded PR checks cancel');
assert.ok(deploy.includes('cancel-in-progress: false'),'production deployment is not interrupted');
assert.ok(deploy.includes("retention-days: 3")&&deploy.includes('retention-days: 1')&&!deploy.includes('retention-days: 90'),'deployment artifacts expire promptly');
assert.ok(validation.includes('retention-days: 3'),'browser report expires promptly');
assert.ok(validation.includes("github.event_name == 'workflow_dispatch' && inputs.neon_probe_only"),'Neon probe must be explicit manual opt-in');
assert.ok(validation.includes("inputs.neon_probe_only && 'neon' || 'manual'"),'Neon-only and ordinary manual checks have separate concurrency groups');
for(const job of ['backup-connection-check','validate-static-and-api','validate-iframe-launches','validate-live-ui']){const section=validation.split('  '+job+':')[1];assert.ok(section && section.split('\n',3)[1].includes('!inputs.neon_probe_only'),job+' must not run on Neon-only dispatch');}
assert.ok(deploy.includes("--exclude='neon-staging/'")&&deploy.includes("--exclude='node_modules/'"),'staging probe and dependencies must not enter deployment bundle');
assert.ok(pr.includes('actions/cache@v4')&&validation.includes('actions/cache@v4'),'pinned browser dependency downloads have an npm cache');
assert.ok(!deploy.includes("'assets/**'")&&!deploy.includes("'**/*.md'")&&!deploy.includes("'docs/**'"),'served assets and documentation must not be ignored');
assert.ok(!pr.includes('paths-ignore:'),'required PR checks must not be skipped before branch protection is confirmed');
console.log('Every job has a bounded timeout; concurrency, artifacts, dependency cache and asset safety verified.');
