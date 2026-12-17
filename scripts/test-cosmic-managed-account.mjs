import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';

const source=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const {default:worker,UsernameRegistry}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const origin='https://cosmic.test';
const adminPassword='fixture-admin-only';
const db=new DatabaseSync(':memory:');
db.exec(`CREATE TABLE accounts(username TEXT PRIMARY KEY COLLATE NOCASE,created_at INTEGER,account_token TEXT,password_salt TEXT,password_hash TEXT);
CREATE TABLE account_sessions(username TEXT,revoked_at INTEGER,id TEXT);
CREATE TABLE cosmic_chat_device_sessions(username TEXT);
CREATE TABLE cosmic_device_login_requests(username TEXT);
CREATE TABLE cosmic_chat_backup_codes(username TEXT);
CREATE TABLE cosmic_chat_profiles(username TEXT,display_name TEXT);
CREATE TABLE cosmic_chat_nicknames(owner_username TEXT,target_username TEXT,nickname TEXT);
CREATE TABLE cosmic_chat_site_bans(username TEXT);
CREATE TABLE cosmic_chat_bans(username TEXT);
CREATE TABLE cosmic_chat_presence(username TEXT,last_seen_at INTEGER);`);
const fixture=Object.assign(Object.create(UsernameRegistry.prototype),{state:{storage:{sql:{exec(query,...args){
  const statement=db.prepare(query);
  if(query.startsWith('SELECT') || query.includes('RETURNING username'))return {toArray:()=>statement.all(...args)};
  statement.run(...args);return {toArray:()=>[]};
}},transactionSync(action){
  db.exec('BEGIN');try{const value=action();db.exec('COMMIT');return value;}
  catch(error){db.exec('ROLLBACK');throw error;}
}}}});
const env={COSMIC_ADMIN_PASSWORD:adminPassword,USERNAME_REGISTRY:{idFromName:()=>0,get:()=>({fetch:async request=>{
  if(new URL(request.url).pathname==='/admin/test-account')return fixture.provisionTestAccount(request);
  return Response.json({ok:true,banned:false});
}})}};
function post(path,json,headers={}){
  return new Request(origin+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(json)});
}
const password='a'.repeat(64), updated='b'.repeat(64);
const api='/api/admin/test-account';
assert.equal((await worker.fetch(post(api,{password},{'X-Cosmic-Admin-Verified':'1'}),env)).status,401);
assert.equal((await worker.fetch(post('/api/admin/session',{username:'ordinaryuser',password:adminPassword}),env)).status,403);
assert.equal((await worker.fetch(post('/api/admin/session',{username:'thedevilangel',password:'wrong-password'}),env)).status,401);
assert.equal((await worker.fetch(post('/api/admin/session',{username:'  tHeDeViLaNgEl  ',password:adminPassword}),env)).status,200);
const admin=await worker.fetch(post('/api/admin/session',{username:'thedevilangel',password:adminPassword}),env);
assert.equal(admin.status,200);
const token=(await admin.json()).token;
assert.ok(token);
assert.equal((await worker.fetch(post(api,{password},{Cookie:`cosmic_admin_session=${token}`}),env)).status,401);
const provision=async password=>worker.fetch(post(api,{password},{Authorization:`Bearer ${token}`}),env);
assert.equal((await provision('short')).status,400);
db.exec("INSERT INTO accounts VALUES ('testuser',1,'legacy-token','salt','legacy-hash')");
assert.equal((await provision(password)).status,409,'refuse to take over any existing unmarked account');
assert.equal(db.prepare("SELECT password_hash FROM accounts WHERE username='testuser'").get().password_hash,'legacy-hash');
db.exec("DELETE FROM accounts WHERE username='testuser'");
const create=await provision(password);
assert.equal(create.status,201);
assert.deepEqual(await create.json(),{ok:true,username:'testuser',status:'created'});
const before=db.prepare("SELECT * FROM accounts WHERE username='testuser'").get();
assert.notEqual(before.password_hash,password);
db.exec("INSERT INTO account_sessions(username,revoked_at) VALUES ('testuser',NULL),('human',NULL); INSERT INTO cosmic_chat_device_sessions VALUES ('testuser'),('human');");
assert.equal((await provision(updated)).status,200);
const after=db.prepare("SELECT * FROM accounts WHERE username='testuser'").get();
assert.equal(after.created_at,before.created_at,'reuse the same persistent account');
assert.notEqual(after.password_hash,before.password_hash);
assert.notEqual(after.account_token,before.account_token);
assert.ok(db.prepare("SELECT revoked_at FROM account_sessions WHERE username='testuser'").get().revoked_at);
assert.equal(db.prepare("SELECT revoked_at FROM account_sessions WHERE username='human'").get().revoked_at,null);
assert.equal(db.prepare("SELECT COUNT(*) AS count FROM cosmic_chat_device_sessions WHERE username='testuser'").get().count,0);
const legacyA='prxytest496926790541', legacyB='prxytest496966369481';
const signupMessage='Disposable Pr-xy sign-in verification. Please approve this request for the active CI run.';
db.exec('CREATE TABLE cosmic_account_requests(id TEXT PRIMARY KEY,username TEXT,password_salt TEXT,password_hash TEXT,request_message TEXT)');
const insertLegacy=db.prepare("INSERT INTO accounts VALUES (?,1,'token','salt','old-test-hash')");
insertLegacy.run(legacyA);
insertLegacy.run(legacyB);
insertLegacy.run('prxytest-unrelated');
db.prepare("INSERT INTO cosmic_account_requests VALUES ('legacy-a',?,'salt','old-test-hash',?)").run(legacyA,signupMessage);
fixture.deleteAccountRecords=key=>db.prepare('DELETE FROM accounts WHERE username=?').run(key);
const cleanup=await worker.fetch(post(api,{action:'cleanup-legacy-prxy-fixtures',username:'prxytest-unrelated'},{Authorization:`Bearer ${token}`}),env);
assert.equal(cleanup.status,409,'legacy cleanup must refuse an account without a matching signup record');
assert.deepEqual((await cleanup.json()).results,[{username:legacyA,status:'deleted'},{username:legacyB,status:'unverified'}]);
assert.equal(db.prepare('SELECT 1 FROM accounts WHERE username=?').get(legacyA),undefined);
assert.equal(db.prepare("SELECT 1 FROM cosmic_account_requests WHERE id='legacy-a'").get(),undefined,'stale approval cannot recreate a deleted account');
assert.ok(db.prepare('SELECT 1 FROM accounts WHERE username=?').get(legacyB));
assert.ok(db.prepare("SELECT 1 FROM accounts WHERE username='prxytest-unrelated'").get());
db.prepare('DELETE FROM accounts WHERE username IN (?,?)').run(legacyB,'prxytest-unrelated');
const reserved=await fixture.reserve(' TestUser ','unused-password');
assert.equal(reserved.status,409);
assert.equal((await reserved.json()).error,'username-reserved');
assert.equal(await fixture.chatAccountExists('TestUser'),false);
fixture.authenticatedAccount=async()=>({key:'testuser'});
const response=await fixture.chat(post('/chat',{action:'bootstrap'}));
assert.equal(response.status,403);
assert.equal((await response.json()).error,'test-account-chat-disabled');
db.exec("INSERT INTO accounts VALUES ('human',1,'token','salt','hash')");
const queries=fixture.state.storage.sql;
const stop=new Error('roster query observed');
fixture.state.storage.sql={exec(query,...args){
  if(!query.startsWith('SELECT a.username FROM accounts'))throw stop;
  assert.deepEqual(queries.exec(query,...args).toArray().map(row=>row.username),['human']);
  return {toArray:()=>[]};
}};
await assert.rejects(fixture.chatMemberSummaries('human'),error=>error===stop);
console.log('Managed test account: reserved name, admin bearer only, no legacy takeover, safe rotation, and hidden from Chat.');

// Pr-xy legacy repair is an authenticated, one-time setup, not a password reset.
fixture.state.storage.sql=queries;
db.exec("INSERT INTO accounts VALUES ('legacy',1,'legacy-token',NULL,NULL); INSERT INTO account_sessions VALUES ('legacy',NULL,'legacy-session');");
const legacyAccount=()=>db.prepare("SELECT * FROM accounts WHERE username='legacy'").get();
fixture.accountForToken=async (username,token)=>username==='legacy'&&token==='legacy-token'
  ? {key:username,account:legacyAccount(),session:{id:'legacy-session'}} : null;
const setup=(token,password)=>fixture.accountPassword(post('/password',{username:'legacy',account_token:token,password,setup_only:true}));
assert.equal((await setup('wrong-token',password)).status,401);
assert.equal(legacyAccount().password_hash,null);
assert.equal((await setup('legacy-token','short')).status,400);
assert.equal((await setup('legacy-token',password)).status,200);
const saved=legacyAccount();
assert.equal(saved.password_hash,await fixture.passwordHash(password,saved.password_salt));
assert.equal((await setup('legacy-token',updated)).status,409);
assert.deepEqual(legacyAccount(),saved,'a second setup must not overwrite the existing verifier');
db.exec("UPDATE accounts SET password_hash=NULL,password_salt='partial' WHERE username='legacy'");
assert.equal((await setup('legacy-token',updated)).status,409,'a partial credential is not safe to overwrite');
db.exec("UPDATE accounts SET password_salt=NULL WHERE username='legacy'; UPDATE account_sessions SET revoked_at=1 WHERE id='legacy-session';");
assert.equal((await setup('legacy-token',updated)).status,409,'a session revoked before write cannot set credentials');
assert.equal(legacyAccount().password_hash,null);
console.log('Legacy credential setup checks passed.');
