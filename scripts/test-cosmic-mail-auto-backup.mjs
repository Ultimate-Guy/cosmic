import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-mail-auto-'));
const originalFetch=globalThis.fetch;
try {
  fs.copyFileSync('worker.js',path.join(dir,'worker.mjs'));
  const {UsernameRegistry,default:worker}=await import(pathToFileURL(path.join(dir,'worker.mjs')).href);
  const instance=Object.create(UsernameRegistry.prototype);
  instance.env={COSMIC_MAIL_AUTO_BACKUP:'enabled',COSMIC_SUPABASE_URL:'https://project.supabase.co',COSMIC_SUPABASE_SECRET_KEY:'sb_secret_test'};
  const initialization=[]; let alarm=null, phase='account', pending=false;
  instance.state={storage:{sql:{exec:(query,...args)=>{initialization.push([query,args]); return {toArray:()=>query.startsWith('SELECT phase FROM')?[{phase}]:query.startsWith('SELECT 1 AS pending')&&pending?[{pending:1}]:[]};}},transactionSync:fn=>fn(),getAlarm:async()=>alarm,setAlarm:async value=>{alarm=value;}}};
  await instance.initializeMailAutoBackup();
  assert.ok(alarm>Date.now(),'initial backfill is scheduled');
  alarm=null;phase='done';
  await instance.initializeMailAutoBackup();
  assert.equal(alarm,null,'a completed empty replica remains idle after object wake');
  pending=true;
  await instance.initializeMailAutoBackup();
  assert.ok(alarm>Date.now(),'queued work is resumed after object wake');
  const py=spawnSync('python3',['scripts/test-cosmic-mail-outbox-sqlite.py'],{input:JSON.stringify(initialization),encoding:'utf8'});
  assert.equal(py.status,0,py.stdout+py.stderr);

  // Exercise backfill, capture and upload together against real SQLite when
  // the runtime supports node:sqlite. The portable trigger test above always runs.
  let sqlite;
  try { sqlite=await import('node:sqlite'); } catch { /* Older Node: skip only this optional integration. */ }
  if (sqlite) {
    const db=new sqlite.DatabaseSync(':memory:');
    db.exec("CREATE TABLE cosmic_mail_accounts (address TEXT PRIMARY KEY, mailbox_secret_hash TEXT, display_name TEXT, owner_username TEXT, created_at INTEGER, last_seen_at INTEGER); CREATE TABLE cosmic_mail_messages (id TEXT PRIMARY KEY, owner_address TEXT, text_body TEXT, is_read INTEGER);");
    const storage={sql:{exec(query,...args){const statement=db.prepare(query);const data=statement.columns().length?statement.all(...args):[];if(!statement.columns().length)statement.run(...args);return {toArray:()=>data};}},transactionSync(fn){db.exec('BEGIN');try {const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');throw e;}},getAlarm:async()=>null,setAlarm:async()=>{}};
    const actual=Object.create(UsernameRegistry.prototype);actual.env=instance.env;actual.state={storage};
    for(let n=0;n<31;n++) db.prepare('INSERT INTO cosmic_mail_messages VALUES (?,?,?,0)').run('m'+n,'a@example.com','old');
    await actual.initializeMailAutoBackup();
    const mirror=new Map();let failSqlUpload=true;
    globalThis.fetch=async (_url,options)=>{
      if(failSqlUpload){failSqlUpload=false;return new Response(null,{status:503});}
      const data=JSON.parse(options.body);
      for(const event of data.p_events){const key=event.kind+'/'+event.record_key,old=mirror.get(key);if(!old||old.seq<event.seq)mirror.set(key,event);}
      return new Response(null,{status:204});
    };
    assert.equal((await actual.mailAutoBackupPump()).more,true); // empty account phase
    await assert.rejects(()=>actual.mailAutoBackupPump());
    assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cosmic_mail_backup_outbox').get().n>0);
    db.prepare("UPDATE cosmic_mail_messages SET text_body='new' WHERE id='m0'").run();
    db.prepare("DELETE FROM cosmic_mail_messages WHERE id='m1'").run();
    db.prepare("INSERT INTO cosmic_mail_messages VALUES ('late','a@example.com','arrived',0)").run();
    let done=false;
    for(let i=0;i<20;i++){const result=await actual.mailAutoBackupPump();if(!result.more){done=true;break;}}
    assert.ok(done,'backfill and queued changes eventually drain');
    assert.equal(mirror.get('message/m0').payload.text_body,'new');
    assert.equal(mirror.get('message/m1').deleted,true);
    assert.equal(mirror.get('message/late').payload.text_body,'arrived');
    assert.equal(mirror.get('message/m30').payload.text_body,'old');
    db.close();
  }

  // Simulate durable SQLite and a version-guarded remote replica. A network
  // failure never removes queued work; a mutation during upload survives ack.
  let meta={source_id:'73d7af44-44d1-45c4-a007-1a273f272681',phase:'done',cursor:0,last_success:0};
  let queue=[{seq:1,kind:'account',record_key:'a@example.com'}], nextSeq=1;
  let account={address:'a@example.com',mailbox_secret_hash:'private-hash',display_name:'First'};
  const sql={exec(query,...args){
    const rows=data=>({toArray:()=>data.map(x=>({...x}))});
    if(query.startsWith('SELECT source_id,phase,cursor')) return rows([meta]);
    if(query.startsWith('SELECT source_id,phase ')) return rows([meta]);
    if(query.startsWith('SELECT source_id FROM cosmic_mail_backup_meta')) return rows([meta]);
    if(query.startsWith('SELECT seq,kind,record_key')) return rows(queue.slice(0,25));
    if(query.startsWith('SELECT * FROM cosmic_mail_accounts')) return rows(account?[account]:[]);
    if(query.startsWith('SELECT * FROM cosmic_mail_messages')) return rows([]);
    if(query.startsWith('DELETE FROM cosmic_mail_backup_outbox')) {queue=queue.filter(x=>x.seq>args[0]);return rows([]);}
    if(query.startsWith('UPDATE cosmic_mail_backup_meta SET last_success')) {meta.last_success=args[0];return rows([]);}
    if(query.startsWith('UPDATE cosmic_mail_backup_meta SET source_id=')) {meta={...meta,source_id:args[0],phase:'account',cursor:0,last_success:0,last_failure:0};return rows([]);}
    if(query.startsWith('SELECT 1 AS pending')) return rows(queue.length?[{pending:1}]:[]);
    if(query.startsWith('SELECT phase FROM')) return rows([meta]);
    if(query.startsWith('SELECT phase,last_success')) return rows([meta]);
    if(query.startsWith('SELECT COUNT(*) AS pending')) return rows([{pending:queue.length}]);
    throw Error('Unexpected SQL: '+query);
  }};
  instance.state.storage.sql=sql;
  let remote=new Map(), fail=true, duringUpload=false, uploads=[];
  globalThis.fetch=async (url,options)=>{
    assert.equal(url,'https://project.supabase.co/rest/v1/rpc/cosmic_mail_backup_apply');
    assert.equal(options.headers.apikey,'sb_secret_test'); assert.equal(options.headers.Authorization,undefined);
    const data=JSON.parse(options.body); uploads.push(data);
    if(fail) return new Response('sensitive failure',{status:503});
    for(const event of data.p_events){const k=event.kind+'/'+event.record_key, previous=remote.get(k);if(!previous||previous.seq<event.seq)remote.set(k,event);}
    if(duringUpload){duringUpload=false; account={...account,display_name:'Second'};queue.push({seq:++nextSeq,kind:'account',record_key:account.address});}
    return new Response(null,{status:204});
  };
  await assert.rejects(()=>instance.mailAutoBackupPump());
  assert.equal(queue.length,1,'failed network keeps durable outbox');
  fail=false; duringUpload=true;
  assert.equal((await instance.mailAutoBackupPump()).more,true);
  assert.equal(queue.length,1,'concurrent mutation survives acknowledgment');
  assert.equal(remote.get('account/a@example.com').payload.display_name,'First');
  assert.equal((await instance.mailAutoBackupPump()).more,false);
  assert.equal(remote.get('account/a@example.com').payload.display_name,'Second');
  account=null; queue.push({seq:++nextSeq,kind:'account',record_key:'a@example.com'});
  await instance.mailAutoBackupPump(); assert.equal(remote.get('account/a@example.com').deleted,true);
  // A delayed/replayed older event must not resurrect a deleted mailbox.
  for(const e of uploads[1].p_events){const k=e.kind+'/'+e.record_key, previous=remote.get(k);if(!previous||previous.seq<e.seq)remote.set(k,e);}
  assert.equal(remote.get('account/a@example.com').deleted,true);
  const oldSource=meta.source_id;
  account={address:'a@example.com',mailbox_secret_hash:'private-hash',display_name:'After restore'};
  queue.push({seq:++nextSeq,kind:'account',record_key:account.address});
  const previousFetch=globalThis.fetch;
  globalThis.fetch=async (...args)=>{const result=await previousFetch(...args); await instance.mailAutoBackupReseed(); return result;};
  await instance.mailAutoBackupPump();
  globalThis.fetch=previousFetch;
  assert.notEqual(meta.source_id,oldSource,'reseed creates a separate namespace');
  assert.equal(queue.length,1,'old-epoch upload cannot acknowledge new-epoch work');
  // The next alarm backfills the new epoch; a simplified model skips its SQL scan.
  meta.phase='done';
  await instance.mailAutoBackupPump();
  assert.equal(queue.length,0);
  assert.equal(uploads.at(-1).p_source,meta.source_id);
  const status=await (await instance.mailAutoBackupStatus()).json();
  assert.equal(status.pending,0); assert.equal(status.phase,'done'); assert.ok(status.lastSuccess);
  assert.ok(!JSON.stringify(status).includes('private-hash'));
  queue.push({seq:++nextSeq,kind:'account',record_key:'a@example.com'});
  let completed=false; instance.scheduleMailBackup=async()=>{throw Error('alarm failed');};
  const savedLog=console.error;console.error=()=>{};
  try { assert.equal(await instance.withMailBackupAlarm(async()=>{completed=true;return 'sent';}),'sent'); }
  finally { console.error=savedLog; }
  assert.ok(completed,'an alarm failure does not make an already completed send look failed');
  const unauth=await worker.fetch(new Request('https://cosmic.test/api/developer/mail-backup-status'),{COSMIC_ADMIN_PASSWORD:'owner'});
  assert.equal(unauth.status,401);
  const migration=fs.readFileSync('supabase/cosmic-mail-auto-backup.sql','utf8');
  assert.ok(migration.includes('enable row level security') && migration.includes('from public, anon, authenticated') && migration.includes('cosmic_mail_backup_current.sequence < excluded.sequence'));
  console.log('Automatic Mail backup tests passed: transactional capture, backfill scheduling, retry, concurrent mutations, deletion and version ordering.');
} finally { globalThis.fetch=originalFetch;fs.rmSync(dir,{recursive:true,force:true}); }
