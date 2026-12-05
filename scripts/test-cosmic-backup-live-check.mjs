import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-backup-check-'));
const file=path.join(dir,'check.mjs');fs.copyFileSync('scripts/check-cosmic-backup-live.mjs',file);
const oldFetch=globalThis.fetch, oldLog=console.log, oldExit=process.exitCode;
const oldPassword=process.env.COSMIC_BACKUP_OWNER_PASSWORD, oldProbe=process.env.COSMIC_BACKUP_PROBE;
let serial=0;
try {
  async function check(kind,status,expectedExit){
    const messages=[],calls=[];
    process.exitCode=0;process.env.COSMIC_BACKUP_OWNER_PASSWORD='private-password';process.env.COSMIC_BACKUP_PROBE=kind;
    console.log=(...args)=>messages.push(args.join(' '));
    globalThis.fetch=async (url,options)=>{
      calls.push([String(url),options]);assert.equal(options.redirect,'error');
      if(String(url).endsWith('/api/admin/session'))return Response.json({token:'private-session-token'});
      return Response.json(status);
    };
    await import(pathToFileURL(file).href+'?run='+(serial++));
    assert.equal(Number(process.exitCode||0),expectedExit);
    assert.ok(calls.every(([url])=>url.startsWith('https://cosmicv2.v75ultimate.workers.dev/')));
    assert.ok(messages.every(line=>!line.includes('private-password')&&!line.includes('private-session-token')));
    return messages.join('\n');
  }
  const active={ok:true,enabled:true,pending:0,lastSuccess:100,lastFailure:0,tablesBackfilled:85,tableCount:85};
  assert.match(await check('cloud-uploaded',active,0),/cloud enabled=true/);
  assert.match(await check('cloud-uploaded',{...active,lastFailure:101},1),/status unavailable or no successful upload/);
  assert.match(await check('mail-status',{ok:true,enabled:true,phase:'done',pending:0,lastSuccess:null,lastFailure:null},0),/last-success=0/);
  await check('mail-status',{ok:true,enabled:true,phase:'done',pending:1,lastSuccess:10,lastFailure:20},1);
  await check('cloud-uploaded',{...active,enabled:false},1);
  await check('registry',{ok:true,enabled:false},0);
  assert.match(await check('cloud-verify',{ok:true,hasCurrentRecords:true,scanAndQueueDrained:false},0),/current-namespace-has-records=true/);
  oldLog('Backup live-check tests passed: fixed origin, no credential logging, empty Mail, successful upload and newer failure detection.');
} finally {
  globalThis.fetch=oldFetch;console.log=oldLog;process.exitCode=oldExit;
  if(oldPassword===undefined)delete process.env.COSMIC_BACKUP_OWNER_PASSWORD;else process.env.COSMIC_BACKUP_OWNER_PASSWORD=oldPassword;
  if(oldProbe===undefined)delete process.env.COSMIC_BACKUP_PROBE;else process.env.COSMIC_BACKUP_PROBE=oldProbe;
  fs.rmSync(dir,{recursive:true,force:true});
}
