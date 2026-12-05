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
  const externalResponse=await mail.cosmicMailSend(req('send','POST',{from:a,to:['outside@example.test'],subject:'external',text:'Not delivered'},sa));
  assert.equal(externalResponse.status,503,'external-only send fails without a relay');
  const external=await externalResponse.json();
  assert.equal(external.error,'external-relay-not-configured');
  assert.equal((await messages(a,sa)).length,1,'unconfigured send must not create a misleading Sent record');
  const partial=await (await mail.cosmicMailSend(req('send','POST',{from:a,to:[b,'outside@example.test'],subject:'partial',text:'Mixed recipients'},sa))).json();
  assert.equal(partial.externalDelivery.reason,'external-relay-not-configured');
  assert.deepEqual(partial.deliveredInternal,[b]);
  assert.equal((await messages(a,sa)).find(m=>m.id===partial.id).externalStatus,'external-relay-not-configured');
  // Adapter contract is exercised without contacting the real provider.
  const oldFetch=globalThis.fetch;let agentRequest;
  try {
    mail.env.AGENTMAIL_API_KEY='test-only-key';mail.env.AGENTMAIL_INBOX='sender@agentmail.to';
    globalThis.fetch=async(url,options)=>{agentRequest={url,options,body:JSON.parse(options.body)};return new Response(JSON.stringify({message_id:'msg-1'}),{status:200,headers:{'Content-Type':'application/json'}});};
    const result=await mail.dispatchExternalMail({fromAddress:a,fromName:'Alice',to:['outside@example.test'],cc:[],bcc:['hidden@example.test'],subject:'Hello',textBody:'Test',htmlBody:'<b>Test</b>',attachments:[{filename:'note.txt',contentType:'text/plain',dataBase64:'aGVsbG8='}]});
    assert.equal(result.provider,'agentmail');assert.equal(result.delivered,true);assert.equal(result.id,'msg-1');
    assert.equal(agentRequest.url,'https://api.agentmail.to/v0/inboxes/sender%40agentmail.to/messages/send');
    assert.equal(agentRequest.body.reply_to,a);assert.deepEqual(agentRequest.body.bcc,['hidden@example.test']);assert.deepEqual(agentRequest.body.attachments,[{filename:'note.txt',content_type:'text/plain',content:'aGVsbG8='}]);
    globalThis.fetch=async()=>new Response('{}',{status:200});
    assert.equal((await mail.dispatchExternalMail({fromAddress:a,to:[],cc:[],bcc:[],attachments:[]})).delivered,false,'a malformed success response must not be accepted');
    globalThis.fetch=async()=>new Response('{}',{status:403});
    assert.equal((await mail.dispatchExternalMail({fromAddress:a,to:[],cc:[],bcc:[],attachments:[]})).delivered,false,'provider rejection must not be accepted');
  } finally {globalThis.fetch=oldFetch;delete mail.env.AGENTMAIL_API_KEY;delete mail.env.AGENTMAIL_INBOX;}
  mail.dispatchExternalMail=async()=>({attempted:true,delivered:true,provider:'test'});
  const accepted=await (await mail.cosmicMailSend(req('send','POST',{from:a,to:['outside@example.test'],subject:'accepted',text:'Accepted'},sa))).json();
  assert.equal((await messages(a,sa)).find(m=>m.id===accepted.id).externalStatus,'accepted-external:test','provider acceptance is not final delivery');
  mail.dispatchExternalMail=async()=>({attempted:true,delivered:false,provider:'test',error:'provider failed'});
  const failed=await (await mail.cosmicMailSend(req('send','POST',{from:a,to:['outside@example.test'],subject:'failed',text:'Failed'},sa))).json();
  assert.equal((await messages(a,sa)).find(m=>m.id===failed.id).externalStatus,'external-failed');
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM cosmic_mail_backup_outbox').get().n>0,'Mail writes queued for backup');
  const client=fs.readFileSync('apps/cosmic-mail/app.js','utf8');
  const start=client.indexOf('  function sentDeliveryLabel('),end=client.indexOf('\n  }',start)+4;
  const label=new Function(client.slice(start,end)+'; return sentDeliveryLabel')();
  assert.equal(label('sent-internal'),'Delivered in Cosmic Mail');
  assert.equal(label('external-relay-not-configured'),'External delivery unavailable');
  assert.equal(label('accepted-external:test'),'Accepted by mail provider');
  assert.equal(label('external-failed'),'External delivery not confirmed');
  assert.equal(label(''),'Delivery status unknown');
  console.log('Local Mail integration passed: registration, internal send, attachments, BCC, authorization, read/trash/delete and backup queue; external relay unconfigured.');
} finally {db.close();fs.rmSync(dir,{recursive:true,force:true});}
