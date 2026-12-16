import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
const read=p=>fs.readFileSync(p,'utf8');
const deploy=read('.github/workflows/static.yml');
const sync=read('.github/workflows/sync-games.yml');
const pr=read('.github/workflows/validate-cosmic-pr.yml');
assert.deepEqual(fs.readdirSync('.github/workflows').filter(f=>/\.ya?ml$/.test(f)).sort(),['static.yml','sync-games.yml','validate-cosmic-pr.yml']);
for(const cron of ['13 4 * * *','31 4 * * *','51 4 * * *','7 5,13,21 * * *','17 7 * * 0']){
 assert.ok(sync.includes(`cron: "${cron}"`)&&!deploy.includes(cron),`${cron} is owned by game sync`);
}
assert.ok(deploy.includes("cron: '43 7 * * *'")&&!sync.includes('43 7 * * *'));
assert.ok(!deploy.includes('workflow_run:'),'post-deploy checks run in the deployment workflow, not a detached workflow');
assert.ok(deploy.includes('node scripts/check-cosmic-deployment.mjs'));
assert.ok(pr.includes('ready_for_review')&&pr.includes('!github.event.pull_request.draft'));
for(const [file,source] of [['static.yml',deploy],['sync-games.yml',sync],['validate-cosmic-pr.yml',pr]]){
 const jobs=source.split(/^jobs:\s*$/m)[1];assert.ok(jobs);
 const blocks=[...jobs.matchAll(/^  ([\w-]+):\s*\n([\s\S]*?)(?=^  [\w-]+:\s*\n|$(?![\s\S]))/gm)];
 assert.ok(blocks.length);
 for(const [,job,body] of blocks){const t=Number(body.match(/^    timeout-minutes:\s*(\d+)/m)?.[1]);assert.ok(t>0&&t<=45,`${file}/${job}: bounded timeout`);}
}
assert.ok(pr.includes('group: ${{ github.workflow }}-${{ github.ref }}')&&pr.includes('cancel-in-progress: true'));
assert.ok(deploy.includes("&& 'pages'")&&deploy.includes('cancel-in-progress: false'));
assert.ok(deploy.includes('retention-days: 3')&&deploy.includes('retention-days: 1')&&!deploy.includes('retention-days: 90'));
assert.ok(deploy.includes("--exclude='neon-staging/'")&&deploy.includes("--exclude='node_modules/'"));
assert.ok(deploy.includes('actions/cache@v4')&&pr.includes('actions/cache@v4'));
assert.ok(!pr.includes('paths-ignore:'));
assert.ok(!deploy.includes("'assets/**'")&&!deploy.includes("'**/*.md'")&&!deploy.includes("'docs/**'"));

// Evaluate the actual job conditions (their syntax is also checked by actionlint).
const block=id=>{const source=['sync-cosmicgames2','sync-petezah','sync-rivals','sync-hosted-games','sync-hosted-music','verify-hosted-sources','audit'].includes(id)?sync:deploy;const b=source.split(`  ${id}:\n`)[1];assert.ok(b,`missing ${id}`);return b.split(/^  [\w-]+:\s*$/m)[0]};
const cond=id=>{const b=block(id),m=b.match(/^    if: \$\{\{ (.*) \}\}$/m);assert.ok(m,`missing condition for ${id}`);return m[1]};
const jobs=['build','geometry-dash-live','neon-staging-check','backup-connection-check','validate-static-and-api','validate-iframe-launches','validate-live-ui','sync-cosmicgames2','sync-petezah','sync-rivals','sync-hosted-games','sync-hosted-music','verify-hosted-sources','audit','dispatch-game-sync','update-list'];
const fixture=(event,task='',schedule='',ref='refs/heads/master',outputs={})=>({
 github:{event_name:event,ref,repository:'Ultimate-Guy/cosmic',event:{schedule,repository:{private:false}}},inputs:{task,cosmicgames2:false,petezah:false,rivals:false},
 needs:{build:{result:ref==='refs/heads/master'&&(event==='push'||(event==='workflow_dispatch'&&task==='deploy'))?'success':'skipped',outputs},'sync-hosted-games':{},'sync-hosted-music':{}},cancelled:()=>false
});
const active=(ctx)=>jobs.filter(j=>vm.runInNewContext(cond(j),ctx));
const uploadPages=block('build').split('      - name: Upload exact build for configured public GitHub Pages\n')[1];
assert.ok(uploadPages,'Pages artifact upload exists');
const uploadCondition=uploadPages.match(/^        if: \$\{\{ (.*) \}\}/m)?.[1];
assert.equal(uploadCondition,cond('github-pages'),'mirror cannot start without its artifact');
for(const [isPrivate,hasPages,expected] of [[false,false,false],[true,true,false],[false,true,true],[false,undefined,false]]) {
 const ctx=fixture('push');ctx.github.event.repository={private:isPrivate,has_pages:hasPages};
 assert.equal(vm.runInNewContext(cond('github-pages'),ctx),expected);
}

const releaseJobs=['build','validate-static-and-api','validate-iframe-launches','validate-live-ui'];
for(const id of releaseJobs.slice(1))assert.match(block(id),/needs: build/);
assert.deepEqual(active(fixture('push')),releaseJobs);
const cancelled=fixture('schedule','','13 4 * * *');cancelled.cancelled=()=>true;assert.deepEqual(active(cancelled),[], 'canceled run cannot revive writers');
assert.deepEqual(active(fixture('push','','','refs/heads/master',{cosmicgames2:'true',moderator:'true'})),[...releaseJobs,'dispatch-game-sync','update-list']);
const failed=fixture('push','','','refs/heads/master',{rivals:'true'});failed.needs.build.result='failure';
assert.deepEqual(active(failed),['build'],'failed push build cannot start writers');
assert.deepEqual(active(fixture('schedule','','13 4 * * *')),['sync-cosmicgames2']);
assert.deepEqual(active(fixture('schedule','','31 4 * * *')),['sync-petezah']);
assert.deepEqual(active(fixture('schedule','','51 4 * * *')),['sync-rivals']);
assert.deepEqual(active(fixture('schedule','','7 5,13,21 * * *')),['sync-hosted-games','sync-hosted-music']);
const hostedPrivate=fixture('schedule','','7 5,13,21 * * *');
hostedPrivate.github.event.repository.private=true;
assert.deepEqual(active(hostedPrivate),['sync-hosted-games','sync-hosted-music']);
const hostedFork=fixture('schedule','','7 5,13,21 * * *');
hostedFork.github.repository='fork/cosmic';
assert.deepEqual(active(hostedFork),[]);
assert.deepEqual(active(fixture('schedule','','17 7 * * 0')),['audit']);
assert.deepEqual(active(fixture('schedule','','43 7 * * *')),['backup-connection-check','validate-static-and-api','validate-iframe-launches','validate-live-ui']);
// Private schedules consume the shared budget: skip scheduled jobs by default;
// manual maintenance and deploy still work.
for(const schedule of ['13 4 * * *','31 4 * * *','51 4 * * *','17 7 * * 0','43 7 * * *']){
 const privateRun=fixture('schedule','',schedule);privateRun.github.event.repository.private=true;
 assert.deepEqual(active(privateRun),[],`private scheduled ${schedule} stays disabled by default`);
}
const privatePush=fixture('push');privatePush.github.event.repository.private=true;assert.deepEqual(active(privatePush),releaseJobs);
const privateManual=fixture('workflow_dispatch','validation');privateManual.github.event.repository.private=true;
assert.deepEqual(active(privateManual),active(fixture('workflow_dispatch','validation')));
let fork=fixture('schedule','','13 4 * * *');fork.github.repository='fork/cosmic';assert.deepEqual(active(fork),[]);
for(const [task,expected] of Object.entries({deploy:releaseJobs,validation:['backup-connection-check','validate-static-and-api','validate-iframe-launches','validate-live-ui'],'geometry-dash':['geometry-dash-live'],backup:['backup-connection-check'],neon:['neon-staging-check'],'sync-cosmicgames2':['sync-cosmicgames2'],'sync-petezah':['sync-petezah'],'sync-rivals':['sync-rivals'],'sync-geometry-dash':['sync-hosted-games'],'sync-hosted-sources':['sync-hosted-games','sync-hosted-music'],'sync-all':['sync-cosmicgames2','sync-petezah','sync-rivals','sync-hosted-games','sync-hosted-music'],'catalog-audit':['audit'],moderator:['update-list']}))
 assert.deepEqual(active(fixture('workflow_dispatch',task)),expected,`manual ${task} runs only its intended jobs`);
for(const task of ['deploy','sync-all','sync-cosmicgames2','sync-petezah','sync-rivals','sync-hosted-sources','moderator'])
 assert.deepEqual(active(fixture('workflow_dispatch',task,'','refs/heads/feature')),[],`no production writes from feature ref: ${task}`);
for(const j of ['sync-cosmicgames2','sync-petezah','sync-rivals','update-list']){
 assert.match(block(j),/concurrency:/);assert.match(block(j),/contents: write/);
}
assert.match(block('dispatch-game-sync'),/needs: build/);
assert.match(block('dispatch-game-sync'),/actions: write/);
assert.doesNotMatch(block('dispatch-game-sync'),/contents: write/);
assert.match(block('dispatch-game-sync'),/gh workflow run sync-games\.yml[^\n]+--ref master/);
const handoff=fixture('workflow_dispatch','changed');handoff.inputs.petezah=true;handoff.inputs.rivals=true;
assert.deepEqual(active(handoff),['sync-petezah','sync-rivals']);
assert.deepEqual(active(fixture('workflow_dispatch','changed')),[]);
handoff.github.ref='refs/heads/feature';assert.deepEqual(active(handoff),[]);
assert.doesNotMatch(sync,/^  (push|workflow_run|pull_request):/m);
for(const j of ['sync-cosmicgames2','sync-rivals'])assert.match(block(j),/gh workflow run static\.yml --ref master -f task=deploy/);
assert.ok(!block('sync-petezah').includes('gh workflow run'),'existing PeteZah deploy behavior is unchanged');
assert.ok(!block('update-list').includes('gh workflow run'),'existing moderation deploy behavior is unchanged');
const route=paths=>{
 const p=spawnSync('python3',['scripts/cosmic-workflow-changes.py'],{input:paths.map(x=>x+'\0').join(''),encoding:'utf8'});
 assert.equal(p.status,0,p.stderr);return Object.fromEntries(p.stdout.trim().split('\n').map(x=>x.split('=')));
};
assert.deepEqual(route(['a file with spaces','scripts/import-rivals.py']),{cosmicgames2:'false',petezah:'false',rivals:'true',moderator:'false'});
assert.deepEqual(route(['scripts/test-import-cosmicgames2.py','scripts/moderator-blocklist.json']),{cosmicgames2:'true',petezah:'false',rivals:'false',moderator:'true'});
assert.deepEqual(route(['.github/workflows/static.yml']),{cosmicgames2:'false',petezah:'false',rivals:'false',moderator:'false'});
console.log('Three-workflow routing matrix, permissions, bounded schedules, changed paths and Actions budget guardrails passed.');
