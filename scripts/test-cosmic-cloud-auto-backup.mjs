import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const source=fs.readFileSync('worker.js','utf8');
const begin=source.indexOf('const COSMIC_CLOUD_BACKUP_TABLES = Object.freeze(');
const end=source.indexOf('\n});',begin);
assert.ok(begin>=0 && end>begin);
const expression=source.slice(begin+'const COSMIC_CLOUD_BACKUP_TABLES = Object.freeze('.length,end+2);
const tables=vm.runInNewContext('('+expression+')');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-cloud-backup-'));
const originalFetch=globalThis.fetch;
try {
  fs.copyFileSync('worker.js',path.join(dir,'worker.mjs'));
  const {UsernameRegistry,default:worker}=await import(pathToFileURL(path.join(dir,'worker.mjs')).href);
  const instance=Object.create(UsernameRegistry.prototype);
  instance.env={COSMIC_CLOUD_AUTO_BACKUP:'enabled',COSMIC_SUPABASE_URL:'https://project.supabase.co',COSMIC_SUPABASE_SECRET_KEY:'sb_secret_test'};
  const statements=[];let alarm=null;
  instance.state={storage:{sql:{exec:(query,...args)=>{statements.push([query,args]);return {toArray:()=>query.startsWith('SELECT table_index FROM cosmic_cloud_backup_meta')?[{table_index:0}]:[]};}},transactionSync:fn=>fn(),getAlarm:async()=>alarm,setAlarm:async value=>{alarm=value;}}};
  await instance.initializeCloudAutoBackup();
  assert.ok(alarm>Date.now());
  const py=spawnSync('python3',['scripts/test-cosmic-cloud-backup-sqlite.py'],{input:JSON.stringify({tables,statements}),encoding:'utf8'});
  assert.equal(py.status,0,py.stdout+py.stderr);
  const migration=fs.readFileSync('supabase/cosmic-cloud-auto-backup.sql','utf8');
  for(const [name,keys] of Object.entries(tables)) {
    assert.ok(migration.includes("'"+name+"'"),'migration allowlist must contain '+name);
    const declaration=source.match(new RegExp('CREATE TABLE IF NOT EXISTS\\s+'+name+'\\s*\\(([^\\n]+)'));
    assert.ok(declaration,'real registry schema must contain '+name);
    for (const key of keys) assert.match(declaration[1],new RegExp('\\b'+key+'\\s+(?:TEXT|INTEGER|REAL|BLOB|NUMERIC)','i'),'registry key must exist: '+name+'.'+key);
  }
  assert.ok(migration.includes('enable row level security')&&migration.includes('from public, anon, authenticated')&&migration.includes('cosmic_cloud_backup_current.sequence < excluded.sequence'));
  const unauth=await worker.fetch(new Request('https://cosmic.test/api/developer/cloud-backup-status'),{COSMIC_ADMIN_PASSWORD:'owner'});
  assert.equal(unauth.status,401);
  const unauthReseed=await worker.fetch(new Request('https://cosmic.test/api/developer/cloud-backup-reseed',{method:'POST'}),{COSMIC_ADMIN_PASSWORD:'owner'});
  assert.equal(unauthReseed.status,401);
  const scheduler=Object.create(UsernameRegistry.prototype);let cloudCalled=0,nextAlarm=0;
  scheduler.env={COSMIC_CLOUD_AUTO_BACKUP:'enabled',COSMIC_MAIL_AUTO_BACKUP:'enabled'};
  scheduler.state={storage:{sql:{exec:()=>({toArray:()=>[]})},setAlarm:async t=>{nextAlarm=t;}}};
  scheduler.mailAutoBackupPump=async()=>{throw Error('mail failure');};
  scheduler.cloudAutoBackupPump=async()=>{cloudCalled++;return {more:true};};
  const oldError=console.error;console.error=()=>{};
  try {await scheduler.alarm();}finally{console.error=oldError;}
  assert.equal(cloudCalled,1,'one failing backup must not prevent the other from progressing');
  assert.ok(nextAlarm>=Date.now()+4*60*1000,'errors are retried with backoff');
  scheduler.mailAutoBackupPump=async()=>({more:true});nextAlarm=0;await scheduler.alarm();
  assert.ok(nextAlarm>=Date.now()+59000 && nextAlarm<=Date.now()+61000,'normal backfills are paced to about one invocation per minute');

  let sqlite;try {sqlite=await import('node:sqlite');}catch{}
  if(sqlite){
    const db=new sqlite.DatabaseSync(':memory:');
    for(const [table,keys] of Object.entries(tables)){
      const fields=keys.map(k=>'"'+k+'" TEXT NOT NULL');
      if(table==='accounts')fields.push('created_at INTEGER','password_salt TEXT','password_hash TEXT','account_token TEXT');
      else fields.push('sample TEXT');
      db.exec('CREATE TABLE "'+table+'" ('+fields.join(',')+', PRIMARY KEY('+keys.map(k=>'"'+k+'"').join(',')+'))');
    }
    db.exec("INSERT INTO accounts(username,created_at,password_salt,password_hash,account_token) VALUES('alice',1,'salt','hash','raw-bearer-secret'); INSERT INTO profiles(username,sample) VALUES('alice','old'); INSERT INTO activity(username,game_key,sample) VALUES('alice','game-one','3');");
    const storage={sql:{exec(query,...args){const statement=db.prepare(query);const columns=statement.columns();const data=columns.length?statement.all(...args):[];if(!columns.length)statement.run(...args);return {toArray:()=>data};}},transactionSync(fn){db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}},getAlarm:async()=>null,setAlarm:async()=>{}};
    instance.state={storage};await instance.initializeCloudAutoBackup();
    const mirror=new Map();let shouldFail=true;
    globalThis.fetch=async (url,options)=>{
      assert.equal(url,'https://project.supabase.co/rest/v1/rpc/cosmic_cloud_backup_apply');
      assert.equal(options.headers.apikey,'sb_secret_test');assert.equal(options.headers.Authorization,undefined);
      if(shouldFail){shouldFail=false;return new Response(null,{status:503});}
      for(const event of JSON.parse(options.body).p_events){const k=event.table_name+'/'+event.record_key,old=mirror.get(k);if(!old||old.seq<event.seq)mirror.set(k,event);}
      return new Response(null,{status:204});
    };
    await assert.rejects(()=>instance.cloudAutoBackupPump()); // skips empty usernames and reaches accounts
    assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cosmic_cloud_backup_outbox').get().n>0,'failed upload retains work');
    db.exec("UPDATE profiles SET sample='new' WHERE username='alice'; DELETE FROM activity WHERE username='alice' AND game_key='game-one'; INSERT INTO cosmic_sync_preferences(username,sample) VALUES('alice','enabled');");
    let done=false;for(let i=0;i<100;i++){if(!(await instance.cloudAutoBackupPump()).more){done=true;break;}}
    assert.ok(done,'backfill and concurrent writes drain');
    const account=mirror.get('accounts/["alice"]');assert.ok(account);assert.equal(account.payload.password_hash,'hash');assert.ok(!('account_token' in account.payload),'raw bearer tokens never leave Cloudflare');
    assert.equal(mirror.get('profiles/["alice"]').payload.sample,'new');
    assert.equal(mirror.get('activity/["alice","game-one"]').deleted,true);
    assert.equal(mirror.get('cosmic_sync_preferences/["alice"]').payload.sample,'enabled');
    const status=await (await instance.cloudAutoBackupStatus()).json();assert.equal(status.pending,0);assert.equal(status.tablesBackfilled,Object.keys(tables).length);
    const oldSource=status.sourceId;
    db.exec("UPDATE profiles SET sample='after-reseed' WHERE username='alice'");
    const successfulFetch=globalThis.fetch;
    globalThis.fetch=async (...args)=>{const result=await successfulFetch(...args);const restart=await (await instance.cloudAutoBackupReseed()).json();assert.equal(restart.ok,true);return result;};
    assert.equal((await instance.cloudAutoBackupPump()).more,true);
    globalThis.fetch=successfulFetch;
    assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cosmic_cloud_backup_outbox').get().n>0,'an old-epoch upload cannot acknowledge the new epoch');
    let reseedDone=false;for(let i=0;i<200;i++){if(!(await instance.cloudAutoBackupPump()).more){reseedDone=true;break;}}
    assert.ok(reseedDone);
    const newStatus=await (await instance.cloudAutoBackupStatus()).json();assert.notEqual(newStatus.sourceId,oldSource);assert.equal(newStatus.pending,0);
    for (const table of Object.keys(tables)) db.exec('DELETE FROM "'+table+'"');
    db.exec('DELETE FROM cosmic_cloud_backup_outbox; UPDATE cosmic_cloud_backup_meta SET table_index=0,cursor=0');
    instance.cloudAutoBackupSeedPage();
    let seed=db.prepare('SELECT table_index,cursor FROM cosmic_cloud_backup_meta').get();
    assert.equal(seed.table_index,12,'one page skips up to twelve empty tables');
    assert.equal(seed.cursor,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cosmic_cloud_backup_outbox').get().n,0);
    for(let i=0;i<31;i++)db.prepare('INSERT INTO profiles(username,sample) VALUES(?,?)').run('sample-'+i,'x');
    db.exec('DELETE FROM cosmic_cloud_backup_outbox; UPDATE cosmic_cloud_backup_meta SET table_index=0,cursor=0');
    instance.cloudAutoBackupSeedPage();seed=db.prepare('SELECT table_index,cursor FROM cosmic_cloud_backup_meta').get();
    assert.equal(seed.table_index,2);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cosmic_cloud_backup_outbox').get().n,25);
    const firstCursor=seed.cursor;instance.cloudAutoBackupSeedPage();seed=db.prepare('SELECT table_index,cursor FROM cosmic_cloud_backup_meta').get();
    assert.equal(seed.table_index,2);assert.ok(seed.cursor>firstCursor);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cosmic_cloud_backup_outbox').get().n,31);
    instance.cloudAutoBackupSeedPage();seed=db.prepare('SELECT table_index,cursor FROM cosmic_cloud_backup_meta').get();
    assert.equal(seed.table_index,14);assert.equal(seed.cursor,0);
    db.close();
  }
  console.log('Cosmic Cloud replica tests passed: scoped transactional triggers, backfill, retry, deletes, privacy and authorization.');
} finally {globalThis.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true});}
