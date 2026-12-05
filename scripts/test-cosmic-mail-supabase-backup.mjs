import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmic-mail-backup-'));
const originalFetch = globalThis.fetch;
try {
  fs.copyFileSync('worker.js', path.join(dir, 'worker.mjs'));
  const {default: worker, UsernameRegistry} = await import(pathToFileURL(path.join(dir, 'worker.mjs')).href);
  const runs = new Map(), rows = new Map(), calls = [];
  let failNextRows = false;
  globalThis.fetch = async (url, options) => {
    calls.push({url: String(url), ...options});
    assert.ok(String(url).startsWith('https://testproject.supabase.co/rest/v1/'));
    assert.equal(options.headers.apikey, 'sb_secret_fake');
    assert.equal(options.headers.Authorization, undefined, 'new secret is not a bearer JWT');
    if (String(url).includes('rpc/cosmic_mail_backup_apply') || String(url).includes('rpc/cosmic_cloud_backup_apply')) {
      assert.deepEqual(JSON.parse(options.body).p_events, [], 'probe must not write real mail');
      return new Response(null, {status: 204});
    }
    if (String(url).includes('source_id=eq.73d7af44-44d1-45c4-a007-1a273f272681')) return Response.json([{source_id:'73d7af44-44d1-45c4-a007-1a273f272681'}]);
    if (String(url).includes('cosmic_mail_backup_current') || String(url).includes('cosmic_cloud_backup_current')) return new Response('[]', {status: 200});
    if (String(url).includes('cosmic_mail_backup_rows')) {
      if (failNextRows) { failNextRows = false; return new Response('sensitive error', {status: 500}); }
      for (const row of JSON.parse(options.body)) {
        const id = `${row.backup_id}/${row.kind}/${row.source_rowid}`;
        if (!rows.has(id)) rows.set(id, row);
      }
    } else if (options.method === 'POST') {
      const run = JSON.parse(options.body); runs.set(run.id, run);
    } else {
      const id = String(url).split('id=eq.')[1]; Object.assign(runs.get(id), JSON.parse(options.body));
    }
    return new Response(null, {status: 204});
  };
  const dataset = {
    account: [{backup_rowid:1,address:'alice@example.com',mailbox_secret_hash:'hashed-secret'}],
    message: [{backup_rowid:1,id:'m1',text_body:'private-content',owner_address:'alice@example.com'}, {backup_rowid:2,id:'m2',text_body:'other-private-content'}]
  };
  const sql = {exec: (query, after, limit) => ({toArray: () => {
    const kind = query.includes('cosmic_mail_accounts') ? 'account' : 'message';
    return dataset[kind].filter(row => row.backup_rowid > after).slice(0, limit);
  }})};
  // Exercise the actual DO page method rather than duplicating its SQL selection.
  const registry = Object.create(UsernameRegistry.prototype);
  registry.state = {storage:{sql}};
  const env = {COSMIC_ADMIN_PASSWORD:'owner-pass',COSMIC_SUPABASE_URL:'https://testproject.supabase.co',COSMIC_SUPABASE_SECRET_KEY:'sb_secret_fake', USERNAME_REGISTRY:{idFromName:()=>1,get:()=>({fetch:req=>new URL(req.url).pathname === '/cloud-backup/status' ? Response.json({ok:true,enabled:true,sourceId:'73d7af44-44d1-45c4-a007-1a273f272681',tablesBackfilled:1,tableCount:85,pending:0}) : registry.cosmicMailBackupPage(req)})}};
  const request = (body, headers={}) => new Request('https://cosmic.test/api/developer/mail-backup', {method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal((await worker.fetch(request({}),env)).status,401);
  assert.equal((await worker.fetch(request({}, {Cookie:'cosmic_admin_session=bogus'}),env)).status,401);
  const login = await worker.fetch(new Request('https://cosmic.test/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'TheDevilAngel',password:'owner-pass'})}),env);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const {token} = await login.json(); assert.ok(token);
  assert.equal((await worker.fetch(request({}, {Cookie:cookie}),env)).status,401, 'even a valid admin cookie cannot start an export');
  const publicPath = await worker.fetch(new Request('https://cosmic.test/api/mail/backup-page',{method:'POST',body:'{}'}),env);
  assert.equal(publicPath.status,404,'source pages cannot be fetched via the public Mail API');
  const headers = {Authorization:'Bearer '+token};
  const probeRequest = (headers={})=>new Request('https://cosmic.test/api/developer/mail-backup-probe',{method:'POST',headers});
  assert.equal((await worker.fetch(probeRequest(),env)).status,401);
  assert.equal((await worker.fetch(probeRequest({Cookie:cookie}),env)).status,401);
  assert.equal((await worker.fetch(request({cursor:'garbage'},headers),env)).status,400);
  assert.equal((await worker.fetch(request({},headers),{...env,COSMIC_SUPABASE_URL:'https://attacker.test'})).status,503);
  assert.equal(calls.length,0,'invalid configuration and unauthorized calls never contact Supabase');
  const probe = await worker.fetch(probeRequest(headers),env);
  assert.deepEqual(await probe.json(),{ok:true,checked:'credentials-rpc-and-read-only',writeVerified:false});
  assert.equal(calls.length,2); assert.equal(rows.size,0); assert.equal(runs.size,0);
  const cloudProbeRequest=new Request('https://cosmic.test/api/developer/cloud-backup-probe',{method:'POST',headers});
  const cloudProbe=await worker.fetch(cloudProbeRequest,env);
  assert.deepEqual(await cloudProbe.json(),{ok:true,checked:'credentials-rpc-and-read-only',writeVerified:false});
  assert.equal(calls.length,4); assert.equal(rows.size,0); assert.equal(runs.size,0);
  const verifyRequest=(headers={})=>new Request('https://cosmic.test/api/developer/cloud-backup-verify',{method:'POST',headers});
  assert.equal((await worker.fetch(verifyRequest(),env)).status,401);
  assert.equal((await worker.fetch(verifyRequest({Cookie:cookie}),env)).status,401);
  const verify=await worker.fetch(verifyRequest(headers),env);
  assert.deepEqual(await verify.json(),{ok:true,hasCurrentRecords:true,scanAndQueueDrained:false});
  assert.equal(calls.length,5);assert.equal(calls[4].method,'GET');
  assert.ok(!JSON.stringify(calls[4].url).includes('alice'),'only random source UUID, not user identifiers, enters the read URL');
  const workingFetch=globalThis.fetch;
  globalThis.fetch=async()=>new Response('secret-provider-detail',{status:403});
  const failedProbe=await worker.fetch(probeRequest(headers),env);
  assert.equal(failedProbe.status,503); assert.ok(!(await failedProbe.text()).includes('secret-provider-detail'));
  const failedVerify=await worker.fetch(verifyRequest(headers),env);
  assert.equal(failedVerify.status,503);assert.ok(!(await failedVerify.text()).includes('secret-provider-detail'));
  globalThis.fetch=async()=>Response.json([{source_id:'different-source'}]);
  assert.equal((await worker.fetch(verifyRequest(headers),env)).status,503);
  globalThis.fetch=async()=>Response.json([]);
  assert.deepEqual(await (await worker.fetch(verifyRequest(headers),env)).json(),{ok:true,hasCurrentRecords:false,scanAndQueueDrained:false});
  const disabledEnv={...env,USERNAME_REGISTRY:{idFromName:()=>1,get:()=>({fetch:()=>Response.json({ok:true,enabled:false})})}};
  assert.equal((await worker.fetch(verifyRequest(headers),disabledEnv)).status,409);
  const malformedEnv={...env,USERNAME_REGISTRY:{idFromName:()=>1,get:()=>({fetch:()=>Response.json({ok:true,enabled:true,sourceId:'x&select=payload'})})}};
  globalThis.fetch=async()=>{throw new Error('invalid source should not reach provider');};
  assert.equal((await worker.fetch(verifyRequest(headers),malformedEnv)).status,503);
  globalThis.fetch=workingFetch;
  let res = await worker.fetch(request({},headers),env);
  let page = await res.json(); assert.equal(page.complete,false); assert.equal(runs.size,1); assert.equal(rows.size,1);
  assert.ok(!JSON.stringify(page).includes('hashed-secret'));
  const firstCursor = page.cursor;
  res = await worker.fetch(request({cursor:firstCursor},headers),env); page=await res.json(); // switch to messages
  const messageCursor = page.cursor;
  failNextRows=true;
  res = await worker.fetch(request({cursor:messageCursor},headers),env);
  assert.equal(res.status,503); assert.ok(!(await res.text()).includes('sensitive error'));
  assert.equal([...runs.values()][0].state,'scanning','failed writes never mark a scan complete');
  res = await worker.fetch(request({cursor:messageCursor},headers),env); page=await res.json();
  const repeat = await worker.fetch(request({cursor:messageCursor},headers),env); assert.equal(repeat.status,200);
  assert.equal(rows.size,2,'replayed cursor does not duplicate rows');
  res = await worker.fetch(request({cursor:page.cursor},headers),env); page=await res.json();
  res = await worker.fetch(request({cursor:page.cursor},headers),env); page=await res.json();
  assert.equal(page.complete,true); assert.equal(page.consistency,'non-atomic-scan');
  assert.equal(rows.size,3); assert.equal([...runs.values()][0].state,'scan_complete');
  assert.ok(!JSON.stringify(page).includes('private-content'));
  assert.equal((await registry.cosmicMailBackupPage(new Request('https://internal/mail/backup-page',{method:'POST',body:JSON.stringify({kind:'x; DROP TABLE',after:0})}))).status,400);
  const schema=fs.readFileSync('supabase/cosmic-mail-backup.sql','utf8');
  assert.ok(schema.includes('enable row level security') && schema.includes('from public, anon, authenticated'));
  // Run the page script against a minimal DOM and mocked browser fetch.
  const html=fs.readFileSync('pages/guides/mail-backup.html','utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const elements=Object.fromEntries(['backup-form','password','start','check','probe','reseed','cloud-probe','cloud-check','cloud-reseed','stop','status'].map(id=>[id,{value:'',disabled:false,textContent:'',handlers:{},addEventListener(type,fn){this.handlers[type]=fn;}}]));
  elements.password.value='owner-pass';
  const requests=[];
  vm.runInNewContext(script,{document:{getElementById:id=>elements[id]},fetch:async (url,options)=>{
    requests.push({url,options});
    if(url==='/api/admin/session') return {ok:true,json:async()=>({token:'test-token'})};
    return {ok:true,json:async()=>({ok:true,complete:true,backupId:'test-id'})};
  },setTimeout,Promise});
  await elements['backup-form'].handlers.submit({preventDefault(){}});
  assert.equal(elements.password.value,'');
  assert.match(elements.status.textContent,/Scan complete/);
  assert.equal(JSON.parse(requests[1].options.body).cursor,undefined);
  assert.equal(requests[1].options.headers.Authorization,'Bearer test-token');
  assert.ok(!requests.some(r=>JSON.stringify(r).includes('sb_secret_')));
  elements.password.value='owner-pass';
  vm.runInNewContext(script,{document:{getElementById:id=>elements[id]},fetch:async url=>url==='/api/admin/session' ? {ok:true,json:async()=>({token:'t'})} : {ok:true,json:async()=>({ok:true,enabled:true,phase:'done',pending:4,lastSuccess:null,lastFailure:null})},setTimeout,Promise,Date});
  await elements['backup-form'].handlers.submit({preventDefault(){},submitter:{value:'status'}});
  assert.match(elements.status.textContent,/pending changes 4/);
  elements.password.value='owner-pass';
  vm.runInNewContext(script,{document:{getElementById:id=>elements[id]},fetch:async url=>url==='/api/admin/session' ? {ok:true,json:async()=>({token:'t'})} : {ok:true,json:async()=>({ok:true,writeVerified:false})},setTimeout,Promise,Date});
  await elements['backup-form'].handlers.submit({preventDefault(){},submitter:{value:'probe'}});
  assert.match(elements.status.textContent,/Write access and recovery have not been tested/);
  elements.password.value='owner-pass';
  let reseedRequests=0;
  vm.runInNewContext(script,{document:{getElementById:id=>elements[id]},window:{confirm:()=>false},fetch:async()=>{reseedRequests++;},setTimeout,Promise,Date});
  await elements['backup-form'].handlers.submit({preventDefault(){},submitter:{value:'reseed'}});
  assert.equal(reseedRequests,0,'cancelled replica rebuild does not contact the server');
  assert.equal(elements.password.value,'owner-pass');
  vm.runInNewContext(script,{document:{getElementById:id=>elements[id]},window:{confirm:()=>true},fetch:async url=>url==='/api/admin/session' ? {ok:true,json:async()=>({token:'t'})} : {ok:true,json:async()=>({ok:true,sourceId:'new-id',scheduled:true})},setTimeout,Promise,Date});
  await elements['backup-form'].handlers.submit({preventDefault(){},submitter:{value:'reseed'}});
  assert.match(elements.status.textContent,/Replica rebuild started/);
  assert.equal(elements.password.value,'');
  console.log('Supabase Mail export tests passed: admin bearer, private server-side key, configuration validation, idempotent retry, scan completion, and backup page.');
} finally { globalThis.fetch=originalFetch; fs.rmSync(dir,{recursive:true,force:true}); }
