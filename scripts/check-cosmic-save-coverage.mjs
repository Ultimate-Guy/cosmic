// A PR adding a first-party document entry point must state how it persists.
// Upstream catalog refreshes that only change launcher data are not evidence
// that Cosmic owns the provider's save store.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';

const manifest=JSON.parse(fs.readFileSync('docs/cosmic-save-coverage.json','utf8'));
const modes=new Set(['slot','legacy-local-storage','server-owned','provider-owned','no-persistent-state','local-only']);
const firstPartyEntry=/^(?:pages\/lessons\/(?:[^/]+\/index|[^/]+)\.html|apps\/[^/]+\/index\.html|[^/]+\.html)$/i;
for(const [entry,record] of Object.entries(manifest)){
  assert.ok(firstPartyEntry.test(entry)&&fs.existsSync(entry),`${entry}: missing save coverage entry point`);
  assert.ok(modes.has(record.mode)&&record.reason?.trim(),`${entry}: invalid save coverage mode or missing reason`);
  if(record.mode==='slot'){
    assert.match(record.surface,/^[a-z][a-z0-9-]{0,47}$/);
    assert.ok(fs.existsSync(record.adapter)&&fs.readFileSync(record.adapter,'utf8').includes('openSaveSlot'),`${entry}: slot adapter not found`);
    assert.ok(fs.existsSync(record.test),`${entry}: missing regression test`);
  }
}
const base=process.argv[2];
if(base){
  const added=execFileSync('git',['diff','--no-renames','--diff-filter=A','--name-only','-z',base,'HEAD'],{encoding:'utf8',maxBuffer:16*1024*1024}).split('\0');
  for(const entry of added.filter(name=>firstPartyEntry.test(name))){
    assert.ok(Object.hasOwn(manifest,entry),`${entry}: declare its save coverage in docs/cosmic-save-coverage.json (see docs/cosmic-cloud-saves.md)`);
    assert.notEqual(manifest[entry].mode,'legacy-local-storage',`${entry}: new first-party progress should use an account-scoped slot`);
  }
}
console.log('Cosmic Cloud save coverage declarations verified.');
