import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Check patterns without creating or reading any real credentials.
for (const file of ['.env','.env.local','nested/.env.production','.dev.vars','nested/.dev.vars.local']) {
  const check=spawnSync('git',['check-ignore','--no-index','--quiet','--',file]);
  assert.equal(check.status,0,`${file} must be ignored by Git`);
}
const assets=fs.readFileSync('.assetsignore','utf8');
assert.match(assets,/^\.env\*$/m);
assert.match(assets,/^\.dev\.vars\*$/m);
const workflow=fs.readFileSync('.github/workflows/static.yml','utf8');
assert.ok(workflow.includes("--exclude='.env*'") && workflow.includes("--exclude='.dev.vars*'"));
assert.ok(workflow.includes('node scripts/test-cosmic-secret-hygiene.mjs'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-secret-test-'));
try {
  fs.mkdirSync(path.join(temp,'nested'));
  for (const name of ['.env.local','.dev.vars.production']) {
    const file=path.join(temp,'nested',name);
    fs.writeFileSync(file,'SYNTHETIC_TEST_VALUE');
    const check=spawnSync('python3',['scripts/deployment-shield.py',temp],{encoding:'utf8'});
    assert.notEqual(check.status,0);
    assert.match(check.stderr,/local secret files in deployment bundle/);
    assert.ok(!check.stderr.includes('SYNTHETIC_TEST_VALUE'),'test value must never appear in output');
    fs.unlinkSync(file);
  }
} finally { fs.rmSync(temp,{recursive:true,force:true}); }
console.log('Secret hygiene: Git and deployment bundle guards reject local env and Wrangler secret files.');
