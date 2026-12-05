// Exercise real Mail methods with isolated in-memory SQLite; no production
// account, external provider, or network is contacted.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-mail-local-'));
const db=new DatabaseSync(':memory:');
try {
  const source=fs.readFileSync('worker.js','utf8');
  fs.writeFileSync(path.join(dir,'worker.mjs'),source);
  const {UsernameRegistry}=await import(pathToFileURL(path.join(dir,'worker.mjs')).href);
  for(const table of ['cosmic_mail_accounts','cosmic_mail_messages']) {
    const sql=source.match(new RegExp('CREATE TABLE IF NOT EXISTS '+table+' \\([^"\\n]+'))?.[0];
    assert.ok(sql,'production Mail schema exists');db.exec(sql);
  }
  const storage={sql:{exec(query,...args){const s=db.prepare(query);const rows=s.columns().length?s.all(...args):(s.run(...args),[]);return {toArray:()=>rows};}},transactionSync(fn){db.exec('BEGIN');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}},getAlarm:async()=>null,setAlarm:async()=>{}};
  const mail=Object.create(UsernameRegistry.prototype);mail.state={storage};
  mail.env={COSMIC_MAIL_AUTO_BACKUP:'enabled',COSMIC_SUPABASE_URL:'https://example.invalid',COSMIC_SUPABASE_SECRET_KEY:'test'};
  await mail.initializeMailAutoBackup();
  const req=(route,method='GET',body,secret)=>new Request('https://local.test/mail/'+route,{method,headers:{'Content-Type':'application/json',...(secret?{'X-Cosmic-Mail-Secret':secret}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const a='alice@example.test',b='bob@example.test',c='carol@example.test',sa='alice-test-secret-123',sb='bob-test-secret-123',sc='carol-test-secret-123';
  for(const [address,secret] of [[a,sa],[b,sb],[c,sc]])assert.equal((await mail.cosmicMailRegister(req('register','POST',{address,secret}))).status,200);
  assert.equal((await mail.cosmicMailMessages(req('messages?address='+b,'GET',null,sa))).status,401,'other mailbox secret cannot read inbox');
  const send=await mail.cosmicMailSend(req('send','POST',{from:a,to:[b],bcc:[c],subject:'Hello',text:'Test message',attachments:[{filename:'note.txt',contentType:'text/plain',dataBase64:'aGVsbG8='}]},sa));
  assert.equal(send.status,200);const sent=await send.json();assert.deepEqual(sent.deliveredInternal.sort(),[b,c]);
  const messages=async(address,secret)=>(await (await mail.cosmicMailMessages(req('messages?address='+address,'GET',null,secret))).json()).messages;
  const inbox=(await messages(b,sb))[0], blind=(await messages(c,sc))[0], own=(await messages(a,sa))[0];
  assert.equal(inbox.text,'Test message');assert.deepEqual(inbox.bccList,[]);assert.deepEqual(blind.bccList,[c]);assert.deepEqual(own.bccList,[c]);assert.equal(inbox.attachments[0].dataBase64,'aGVsbG8=');
  assert.equal((await mail.cosmicMailMessages(req('messages','PATCH',{address:b,ids:[inbox.id],read:true,folder:'trash'},sb))).status,200);
  const updated=(await messages(b,sb))[0];assert.equal(updated.read,true);assert.equal(updated.folder,'trash');
  await mail.cosmicMailMessages(req('messages','DELETE',{address:b,folder:'trash'},sb));assert.equal((await messages(b,sb)).length,0);assert.equal((await messages(a,sa)).length,1);
  const external=await (await mail.cosmicMailSend(req('send','POST',{from:a,to:['outside@example.test'],subject:'external',text:'Not delivered'},sa))).json();
  assert.equal(external.externalDelivery.delivered,false,'unconfigured external relay must not claim delivery');
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cosmic_mail_backup_outbox').get().n>0,'Mail writes queued for backup');
  console.log('Local Mail integration passed: registration, internal send, attachments, BCC, authorization, read/trash/delete and backup queue; external relay unconfigured.');
} finally {db.close();fs.rmSync(dir,{recursive:true,force:true});}
