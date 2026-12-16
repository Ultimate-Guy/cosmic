#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const updateStart=worker.indexOf('  async updateAccountRequestNotifications(');
const featureStart=worker.indexOf('  async cosmicFeatures(request)',updateStart);
const chatStart=worker.indexOf('\n  async ',featureStart+12);
assert.ok(updateStart>=0&&featureStart>updateStart&&chatStart>featureStart,'account request methods must be present');
const methodsSource=worker.slice(updateStart,featureStart).trim()+',\n'+worker.slice(featureStart,chatStart).trim();
const methods=new Function('crypto','COSMIC_TEST_ACCOUNT','cosmicUsernameKey','return ({'+methodsSource+'})')(
 webcrypto,'testuser',value=>String(value).normalize('NFC').trim().toLowerCase()
);

function fixture(requests,accounts=[],notifications=[],actor='thedevilangel',options={}){
 const state={
  requests:new Map(requests.map(row=>[row.id,{...row}])),
  accounts:new Map(accounts.map(row=>[row.username.toLowerCase(),{...row}])),
  notifications:notifications.map(row=>({...row}))
 };
 const sql={
  exec(query,...args){
   const result=(rowsWritten=0)=>({rowsWritten,toArray:()=>[]});
   const rows=values=>({toArray:()=>values.map(value=>({...value}))});
   if(query.startsWith('SELECT id,details FROM cosmic_notifications')){
    const needle=String(args[0]||'').replaceAll('%','');
    return rows(state.notifications.filter(row=>row.username==='thedevilangel'&&row.type==='account_signup_request'&&String(row.details||'').includes(needle)).map(row=>({id:row.id,details:row.details})));
   }
   if(query.startsWith('SELECT id,type,title,body,href,details,created_at,read_at FROM cosmic_notifications')){
    return rows(state.notifications.map(row=>({...row,created_at:row.created_at||old,read_at:row.read_at||null})).sort((a,b)=>Number(b.created_at)-Number(a.created_at)).slice(0,100));
   }
   if(query.startsWith("SELECT id,username,password_salt,password_hash,preferred_name,private_name_prompted,request_message,status,created_at,reviewed_at,review_started_at FROM cosmic_account_requests WHERE status IN")){
    return rows([...state.requests.values()].filter(row=>['pending','approving','approved'].includes(row.status)).sort((a,b)=>Number(a.created_at)-Number(b.created_at)));
   }
   if(query.startsWith('SELECT request_token_hash,status FROM cosmic_account_requests WHERE id=?')){
    const row=state.requests.get(args[0]);return rows(row?[{request_token_hash:row.request_token_hash,status:row.status}]:[]);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='cancelled'")){
    const row=state.requests.get(args[0]);
    if(!row||row.status!=='pending')return result(0);
    Object.assign(row,{status:'cancelled',password_salt:'',password_hash:'',review_started_at:0});return result(1);
   }
   if(query.startsWith('SELECT status FROM cosmic_account_requests WHERE id=?')){
    const row=state.requests.get(args[0]);return rows(row?[{status:row.status}]:[]);
   }
   if(query.startsWith('SELECT status,created_at,review_started_at,username,password_salt,password_hash FROM cosmic_account_requests')){
    const row=state.requests.get(args[0]);return rows(row?[row]:[]);
   }
   if(query.startsWith('SELECT enabled FROM cosmic_feature_flags')){
    return rows([]);
   }
   if(query.startsWith('UPDATE cosmic_notifications SET details=?')){
    const [details,id,username]=args;
    const row=state.notifications.find(item=>item.id===id&&item.username===username);
    if(!row)return result(0);
    row.details=details;return result(1);
   }
   if(query.startsWith('SELECT id,username,password_salt,password_hash,preferred_name,private_name_prompted,status FROM cosmic_account_requests WHERE id=?')){
    const row=state.requests.get(args[0]);return rows(row?[row]:[]);
   }
   if(query.startsWith('SELECT id,username,password_salt,password_hash,preferred_name,private_name_prompted,status,created_at,review_started_at FROM cosmic_account_requests')){
    const row=state.requests.get(args[0]);return rows(row?[row]:[]);
   }
   if(query.startsWith('SELECT status,username FROM cosmic_account_requests')){
    const row=state.requests.get(args[0]);return rows(row?[{status:row.status,username:row.username}]:[]);
   }
   if(query.startsWith('SELECT status,review_started_at FROM cosmic_account_requests WHERE id=?')){
    const row=state.requests.get(args[0]);return rows(row?[{status:row.status,review_started_at:row.review_started_at}]:[]);
   }
   if(query.startsWith('SELECT username,account_token,password_salt,password_hash,created_at FROM accounts WHERE username=? COLLATE NOCASE')||
      query.startsWith('SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE')||
      query.startsWith('SELECT username,password_salt,password_hash FROM accounts WHERE username=? COLLATE NOCASE')||
      query.startsWith('SELECT username FROM accounts WHERE username=? COLLATE NOCASE')){
    const row=state.accounts.get(String(args[0]).toLowerCase());return rows(row?[row]:[]);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status='approving'")){
    const row=state.requests.get(args[0]);
    if(!row||row.status!=='approving')return result(0);
    row.status='pending';row.review_started_at=0;return result(1);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status='approved' AND password_salt=? AND password_hash=?")){
    const [id,salt,hash]=args,row=state.requests.get(id);
    if(!row||row.status!=='approved'||row.password_salt!==salt||row.password_hash!==hash)return result(0);
    row.status='pending';row.review_started_at=0;return result(1);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='pending',review_started_at=0 WHERE id=? AND status=?")){
    const [id,expected]=args,row=state.requests.get(id);
    if(!row||row.status!==expected)return result(0);
    row.status='pending';row.review_started_at=0;return result(1);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='blocked'")){
    const [reviewedAt,reviewedBy,id]=args,row=state.requests.get(id);
    if(!row||!['pending','approving','approved'].includes(row.status))return result(0);
    Object.assign(row,{status:'blocked',password_salt:'',password_hash:'',reviewed_at:reviewedAt,reviewed_by:reviewedBy,review_started_at:0});return result(options.requestUpdateRowsWritten??1);
   }
   if(query.startsWith("UPDATE cosmic_account_requests SET status='approved'")){
    const [reviewedAt,reviewedBy,id]=args,row=state.requests.get(id);
    if(!row||!['pending','approving','approved'].includes(row.status))return result(0);
    Object.assign(row,{status:'approved',reviewed_at:row.reviewed_at||reviewedAt,reviewed_by:row.reviewed_by||reviewedBy,review_started_at:0});return result(options.requestUpdateRowsWritten??1);
   }
   if(query.startsWith('INSERT INTO accounts (username,created_at,account_token,password_salt,password_hash) VALUES')){
    const [username,createdAt,accountToken,passwordSalt,passwordHash]=args;
    const key=String(username).toLowerCase();
    if(options.failAccountInsert)return result(0);
    if(state.accounts.has(key))throw new Error('UNIQUE constraint failed: accounts.username');
    state.accounts.set(key,{username,created_at:createdAt,account_token:accountToken,password_salt:passwordSalt,password_hash:passwordHash});
    // A real SQLite insert also writes the username primary-key index. The
    // cursor can therefore report more than one row even for one account.
    return result(options.accountInsertRowsWritten??2);
   }
   if(query.startsWith('INSERT OR IGNORE INTO usernames'))return result(1);
   if(query.startsWith('INSERT INTO cosmic_private_identity'))return result(1);
   throw new Error('Unexpected SQL in decision test: '+query);
  }
 };
 const instance={
  state:{storage:{
   sql,
   transactionSync(callback){
    const before={requests:new Map([...state.requests].map(([key,row])=>[key,{...row}])),accounts:new Map([...state.accounts].map(([key,row])=>[key,{...row}])),notifications:state.notifications.map(row=>({...row}))};
    try{return callback();}
    catch(error){state.requests=before.requests;state.accounts=before.accounts;state.notifications=before.notifications;throw error;}
   }
  }},
  ...methods,
  async hashSessionToken(value){return 'hash-'+String(value);},
  async readLimitedJson(request){return {ok:true,value:request.body,byteLength:32};},
  async authenticatedAccount(){return {key:actor};},
  async consumeRateLimit(){return true;},
  json(body,status=200){return {body,status};}
 };
 return {instance,state};
}
const old=Date.now()-5*60*1000;
function requestRow(id,username,status='pending',createdAt=old,reviewStartedAt=0){
 return {id,request_token_hash:'hash-'+id,username,password_salt:'salt',password_hash:'hash',preferred_name:'',private_name_prompted:0,request_message:'CI fixture',status,created_at:createdAt,review_started_at:reviewStartedAt,reviewed_at:null,reviewed_by:''};
}
function notices(id){
 return ['notification-'+id+'-one','notification-'+id+'-two'].map(notificationId=>({
  id:notificationId,username:'thedevilangel',type:'account_signup_request',
  details:JSON.stringify({request_id:id,username:'candidate'})
 }));
}
async function decide(instance,requestId,decision='allow'){
 return instance.cosmicFeatures({body:{action:'account_request_decide',request_id:requestId,decision,username:'thedevilangel',account_token:'owner-token'}});
}

// The owner queue reads request records directly, even when notification rows are absent.
{
 const pendingId='queue-pending',staleId='queue-stale',activeId='queue-active',reconciledId='queue-reconcile';
 const {instance,state}=fixture([
  requestRow(pendingId,'queue_candidate','pending',old),
  requestRow(staleId,'queue_stale_candidate','approving',old,old),
  requestRow(activeId,'queue_active_candidate','approving',Date.now(),Date.now()),
  requestRow(reconciledId,'queue_reconciled_candidate','approving',old,old),
  requestRow('queue-cancelled','queue_cancelled_candidate','cancelled'),
  requestRow('queue-blocked','queue_blocked_candidate','blocked'),
  requestRow('queue-approved-recoverable','queue_approved_recoverable_candidate','approved'),
  Object.assign(requestRow('queue-approved','queue_approved_candidate','approved'),{password_salt:'',password_hash:''})
 ],[{username:'queue_reconciled_candidate',password_salt:'salt',password_hash:'hash',account_token:'queue-token'}]);
 const response=await instance.cosmicFeatures({body:{action:'account_requests_list',username:'thedevilangel',account_token:'owner-token'}});
 assert.equal(response.status,200);
 assert.equal(response.body.pending_count,4,'pending and all recoverable interrupted legacy requests are immediately actionable');
 assert.equal(response.body.processing_count,0,'there is no two-minute processing lock left in the queue');
 const byId=new Map(response.body.requests.map(row=>[row.id,row]));
 assert.equal(byId.get(pendingId).status,'pending','normal pending requests appear in the queue');
 assert.equal(byId.get(staleId).status,'pending','old claims without an account are presented as retryable');
 assert.equal(byId.get(staleId).stale,true,'the queue explains interrupted reviews');
 assert.match(byId.get(staleId).status_message,/now retryable/);
 assert.equal(state.requests.get(staleId).status,'pending','queue refresh persists recovery, rather than only displaying pending');
 assert.equal(byId.get('queue-approved-recoverable').status,'pending','an old approved row without an account is re-opened when its signup hash is recoverable');
 assert.equal(state.requests.get('queue-approved-recoverable').status,'pending','recovery persists the old approved row as pending');
 assert.equal(byId.get(activeId).status,'pending','a fresh legacy lock is immediately actionable too');
 assert.equal(state.requests.get(activeId).status,'pending','the actual fresh legacy lock is persisted back to pending');
 assert.equal(state.requests.get(reconciledId).status,'approved','a stale claim with an existing account is reconciled without duplicate creation');
 assert.equal(byId.has(reconciledId),false,'a reconciled approved request is not left in the active queue');
 for(const terminal of ['queue-cancelled','queue-blocked'])assert.equal(byId.has(terminal),false,'terminal request '+terminal+' must not expose active actions');
  assert.equal(byId.get('queue-approved').status,'account-mismatch','an older approval without recoverable credentials remains visible for cleanup');
  assert.match(byId.get('queue-approved').status_message,/fresh signup request/);
}
{
 const {instance}=fixture([requestRow('unauthorized-queue','candidate')],[],[],'candidate');
 const response=await instance.cosmicFeatures({body:{action:'account_requests_list',username:'candidate',account_token:'member-token'}});
 assert.equal(response.status,403,'the direct queue remains owner-only');
 assert.equal(response.body.error,'forbidden');
}

// Approved account credentials may later rotate without reopening the old request.
{
 const reviewTime=Date.now()-10000;
 const rows=[
  {...requestRow('approved-reset','reset_candidate','approved'),reviewed_at:reviewTime},
  {...requestRow('approved-uncertain','uncertain_candidate','approved'),reviewed_at:reviewTime},
  {...requestRow('interrupted-mismatch','collision_candidate','approving'),reviewed_at:reviewTime}
 ];
 const accounts=[
  {username:'reset_candidate',password_salt:'new-salt',password_hash:'new-hash',account_token:'token',created_at:reviewTime},
  {username:'uncertain_candidate',password_salt:'new-salt',password_hash:'new-hash',account_token:'token',created_at:reviewTime-1000},
  {username:'collision_candidate',password_salt:'new-salt',password_hash:'new-hash',account_token:'token',created_at:reviewTime}
 ];
 const {instance,state}=fixture(rows,accounts);
 const response=await instance.cosmicFeatures({body:{action:'account_requests_list',username:'thedevilangel',account_token:'owner-token'}});
 const byId=new Map(response.body.requests.map(row=>[row.id,row]));
 assert.equal(byId.has('approved-reset'),false,'an approved request stays complete after the account password rotates');
 assert.equal(state.accounts.get('reset_candidate').password_hash,'new-hash','the queue never changes current account credentials');
 assert.equal(state.requests.get('approved-reset').status,'approved','the request remains approved');
 assert.equal(byId.get('approved-uncertain').status,'account-mismatch','uncertain historical ownership remains visible');
 assert.equal(byId.get('interrupted-mismatch').status,'account-mismatch','an unfinished collision is not silently approved');
}

// The owner queue must not claim a supplied private name was omitted.
{
 const client=await readFile(new URL('./cosmic-features.js',import.meta.url),'utf8');
 const start=client.indexOf('function renderAccountRequestQueue(requests){');
 const end=client.indexOf('async function loadAccountRequests(',start);
 assert.ok(start>=0&&end>start);
 const host={innerHTML:'',querySelectorAll:()=>[]};
 const render=new Function('$','safe',client.slice(start,end)+';return renderAccountRequestQueue;')(
  ()=>host,v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 );
 render([{id:'r',username:'sample',preferred_name:'Provided',private_name_prompted:true,status:'account-mismatch'}]);
 assert.match(host.innerHTML,/Private name: Provided/);
 assert.doesNotMatch(host.innerHTML,/chose not to provide/);
 render([{id:'r',username:'sample',preferred_name:'',private_name_prompted:true,status:'account-mismatch'}]);
 assert.match(host.innerHTML,/chose not to provide/);
}

// Applicant cancellation is token-scoped, state-verified, and safe to retry after a lost response.
{
 const id='cancel-fixture';
 const {instance,state}=fixture([requestRow(id,'candidate_cancel')],[],notices(id));
 const payload={action:'account_request_cancel',request_id:id,request_token:id};
 const response=await instance.cosmicFeatures({body:payload});
 assert.equal(response.status,200);
 assert.equal(response.body.ok,true);
 assert.equal(response.body.status,'cancelled');
 assert.equal(state.requests.get(id).status,'cancelled');
 const retry=await instance.cosmicFeatures({body:payload});
 assert.equal(retry.status,200,'retrying a completed cancellation must not appear to fail');
 assert.equal(retry.body.already_cancelled,true);
 assert.equal(state.accounts.has('candidate_cancel'),false);
 for(const notification of state.notifications)assert.equal(JSON.parse(notification.details).request_status,'cancelled');
}

// Approval creates the account and updates every duplicate notification.
{
 const id='approve-fixture';
 const {instance,state}=fixture([requestRow(id,'candidate_allow')],[],notices(id));
 const response=await decide(instance,id,'allow');
 assert.equal(response.status,200);
 assert.equal(response.body.status,'approved');
 assert.ok(state.accounts.has('candidate_allow'),'Allow must create the requested account');
 assert.equal(state.requests.get(id).status,'approved');
 for(const notification of state.notifications){
  const details=JSON.parse(notification.details);
  assert.equal(details.request_status,'approved');
  assert.equal(details.request_decision,'approved');
 }
 const saved=state.accounts.get('candidate_allow');
 assert.equal(saved.password_salt,'salt','the account keeps the signup password salt');
 assert.equal(saved.password_hash,'hash','the account keeps the signup password hash');
 assert.equal(response.body.account_verified,true,'Allow confirms the account credentials were read back from storage');
 const duplicate=await decide(instance,id,'allow');
 assert.equal(duplicate.status,200,'a processed decision remains idempotently readable');
 assert.equal(duplicate.body.status,'approved','a later opposing decision cannot reverse approval');
 assert.equal(duplicate.body.account_verified,true,'idempotent approval also verifies the saved account');
 assert.equal(duplicate.body.already_reviewed,true,'repeat Allow confirms the already saved account');
 assert.equal(state.accounts.size,1,'repeated approval must not create a second account');
}

// Cloudflare SQL can count table and index writes in rowsWritten. Both decisions
// must succeed when one logical UPDATE reports multiple physical writes.
{
 const allowId='allow-multiple-index-writes';
 const allowFixture=fixture([requestRow(allowId,'candidate_allow_many')],[],notices(allowId),'thedevilangel',{requestUpdateRowsWritten:3});
 const allowed=await decide(allowFixture.instance,allowId,'allow');
 assert.equal(allowed.status,200,'Allow verifies the persisted status instead of demanding rowsWritten === 1');
 assert.equal(allowed.body.status,'approved');
 assert.equal(allowFixture.state.accounts.has('candidate_allow_many'),true);

 const blockId='block-multiple-index-writes';
 const blockFixture=fixture([requestRow(blockId,'candidate_block_many')],[],notices(blockId),'thedevilangel',{requestUpdateRowsWritten:3});
 const blocked=await decide(blockFixture.instance,blockId,'block');
 assert.equal(blocked.status,200,'Block verifies the persisted status instead of demanding rowsWritten === 1');
 assert.equal(blocked.body.status,'blocked');
 assert.equal(blockFixture.state.requests.get(blockId).status,'blocked');
}

// A fresh-looking claim with an already-created account is an interrupted
// post-insert approval. Recover it immediately instead of making the owner wait.
{
 const id='fresh-claim-account-created';
 const username='candidate_already_created';
 const {instance,state}=fixture(
  [requestRow(id,username,'approving',Date.now(),Date.now())],
  [{username,password_salt:'salt',password_hash:'hash',account_token:'created-token'}],
  notices(id)
 );
 const recovered=await decide(instance,id,'allow');
 assert.equal(recovered.status,200);
 assert.equal(recovered.body.status,'approved');
 assert.equal(recovered.body.account_verified,true,'an interrupted approval with an already-created account is verified and finalized without waiting');
 assert.equal(state.requests.get(id).status,'approved');
 assert.equal(state.requests.get(id).status,'approved');
 assert.equal(state.accounts.size,1,'recovery must reuse the account instead of creating another');
 for(const notification of state.notifications)assert.equal(JSON.parse(notification.details).request_status,'approved');
}

// A failed account insert must roll back the approval transaction and keep the request actionable.
{
 const id='account-insert-failed';
 const {instance,state}=fixture([requestRow(id,'candidate_insert_failed')],[],notices(id),'thedevilangel',{failAccountInsert:true});
 const response=await decide(instance,id,'allow');
 assert.equal(response.status,409);
 assert.equal(response.body.error,'account-verification-failed');
 assert.equal(state.requests.get(id).status,'pending','failed account creation must not leave the request marked approved or stuck');
 assert.equal(state.accounts.has('candidate_insert_failed'),false,'failed account creation must leave no partial account');
}
// Blocking never creates the account and synchronizes all duplicate notifications.
{
 const id='block-fixture';
 const {instance,state}=fixture([requestRow(id,'candidate_block')],[],notices(id));
 const response=await decide(instance,id,'block');
 assert.equal(response.status,200);
 assert.equal(response.body.status,'blocked');
 assert.equal(state.requests.get(id).status,'blocked');
 assert.equal(state.accounts.has('candidate_block'),false,'Block must prevent account creation');
 for(const notification of state.notifications){
  const details=JSON.parse(notification.details);
  assert.equal(details.request_status,'blocked');
  assert.equal(details.request_decision,'blocked');
 }
}

// The two legacy stuck-approving states are recovered without guessing a choice.
{
 const recoveredId='old-account-created';
 const resetId='old-account-not-created';
 const {instance,state}=fixture(
  [requestRow(recoveredId,'candidate_recovered','approving',old,old),requestRow(resetId,'candidate_reset','approving',old,old)],
  [{username:'candidate_recovered',password_salt:'salt',password_hash:'hash',account_token:'recovered-token'}],
  [...notices(recoveredId),...notices(resetId)]
 );
 const recovered=await decide(instance,recoveredId,'allow');
 assert.equal(recovered.body.status,'approved','an existing account means the earlier approval committed');
 assert.equal(recovered.body.account_verified,true,'an existing matching account is finalized and verified immediately');
 assert.equal(state.requests.get(recoveredId).status,'approved');
 assert.equal(state.accounts.size,1,'recovery must not create a duplicate account');
 const reset=await decide(instance,resetId,'allow');
 assert.equal(reset.body.status,'approved','an interrupted claim can be retried immediately without waiting');
 assert.equal(state.accounts.has('candidate_reset'),true,'the retry creates and verifies the missing account immediately');
 assert.equal(state.requests.get(resetId).status,'approved');
 for(const notification of state.notifications){
  const details=JSON.parse(notification.details);
  assert.ok(['approved','blocked'].includes(details.request_status),'duplicate notification reflects recovered state');
 }
}

// Notification refresh resolves terminal/missing states and reactivates only genuinely stale claims.
{
 const staleId='stale-visible',approvedId='stale-already-approved',activeId='active-review',missingId='missing-visible';
 const {instance,state}=fixture([
  requestRow(staleId,'stale_candidate','approving',old,old),
  requestRow(approvedId,'already_candidate','approving',old,old),
  requestRow(activeId,'active_candidate','approving',Date.now(),Date.now())
 ],[{username:'already_candidate',password_salt:'salt',password_hash:'hash',account_token:'already-token'}],[...notices(staleId),...notices(approvedId),...notices(activeId),...notices(missingId)]);
 const refreshed=await instance.cosmicFeatures({body:{action:'notifications_list',username:'thedevilangel',account_token:'owner-token'}});
 assert.equal(refreshed.status,200);
 const byId=new Map(refreshed.body.notifications.map(row=>[row.details.request_id,{row,details:row.details}]));
 const staleDetails=byId.get(staleId).row.details;
 assert.equal(staleDetails.request_status,'pending','an interrupted claim without an account becomes actionable on refresh');
 assert.equal(state.requests.get(staleId).status,'pending','notification refresh persists recovery so another click will not say wait again');
 assert.equal(refreshed.body.notifications.filter(row=>row.details.request_id===staleId).every(row=>row.details.request_status==='pending'),true,'all duplicate signup notifications stay actionable after recovery');
 const approvedDetails=byId.get(approvedId).row.details;
 assert.equal(approvedDetails.request_status,'approved','an existing account reconciles the interrupted request to approved');
 assert.equal(state.requests.get(approvedId).status,'approved');
 assert.equal(state.notifications.filter(row=>JSON.parse(row.details).request_id===approvedId).every(row=>JSON.parse(row.details).request_status==='approved'),true,'refresh synchronizes all duplicate notifications after reconciliation');
 const activeDetails=byId.get(activeId).row.details;
 assert.equal(activeDetails.request_status,'pending','notification refresh immediately resets a fresh legacy lock');
 assert.equal(state.requests.get(activeId).status,'pending','the actual fresh legacy request is no longer locked');
 assert.equal(refreshed.body.notifications.filter(row=>row.details.request_id===activeId).every(row=>row.details.request_status==='pending'),true,'all duplicate notifications reflect the unlocked request');
 const missingDetails=byId.get(missingId).row.details;
 assert.equal(missingDetails.request_status,'missing','notifications whose request row is gone are no longer actionable');
}

// Legacy approving records are immediately retryable; no two-minute wait remains.
{
 const freshId='fresh-claim',cancelledId='cancelled-fixture';
 const {instance,state}=fixture([
  requestRow(freshId,'fresh_candidate','approving',Date.now(),Date.now()),
  requestRow(cancelledId,'cancelled_candidate','cancelled')
 ]);
 const retry=await decide(instance,freshId,'allow');
 assert.equal(retry.status,200);
 assert.equal(retry.body.account_verified,true);
 assert.equal(state.requests.get(freshId).status,'approved');
 assert.ok(state.accounts.has('fresh_candidate'),'legacy approving rows do not block a new Allow click');
 const cancelled=await decide(instance,cancelledId,'allow');
 assert.equal(cancelled.status,409);
 assert.equal(cancelled.body.error,'request-cancelled');
 const missing=await decide(instance,'not-present','allow');
 assert.equal(missing.status,404);
 assert.equal(missing.body.error,'request-not-found');
 assert.equal(state.accounts.size,1,'only the retryable request creates an account');
}
// A Block decision applies to one signup request only. It does not ban a
// device, IP address, or even permanently reject a later request for that username.
// Owner notification delivery is best-effort after the pending request is saved.
{
 const reserveStart=worker.indexOf('  async reserve(username');
 const reserveEnd=worker.indexOf('  async accountLogin(',reserveStart);
 assert.ok(reserveStart>=0&&reserveEnd>reserveStart,'signup reserve method must be present');
 const reserveSource=worker.slice(reserveStart,reserveEnd).trim();
 assert.ok(!reserveSource.includes("status='blocked'")&&!reserveSource.includes('findBlocked'),
  'a request-level Block must not become a username/device-wide signup ban');
 const normalize=value=>(typeof value==='string'?value.normalize('NFC').trim():'');
 const key=value=>normalize(value).toLowerCase();
 const privateName=value=>value===undefined||value===null||value===''?'':typeof value==='string'?value.normalize('NFC').trim():null;
 const valid=value=>{const name=normalize(value);return Array.from(name).length>=1&&Array.from(name).length<=128&&Array.from(name).every(char=>{const code=char.codePointAt(0);return !(code<=31||(code>=127&&code<=159)||code===0x2028||code===0x2029);});};
 const reserveMethods=new Function('crypto','normalizeCosmicUsername','cosmicUsernameKey','normalizeCosmicPrivateName','isValidCosmicUsername','COSMIC_TEST_ACCOUNT','return ({'+reserveSource+'})')(
  webcrypto,normalize,key,privateName,valid,'testuser'
 );
 const requests=new Map([['prior-block',{id:'prior-block',username:'candidate_block',status:'blocked'}]]);
 const rows=values=>({toArray:()=>values.map(value=>({...value}))});
 const result=(rowsWritten=1)=>({rowsWritten,toArray:()=>[]});
 const sql={
  exec(query,...args){
   if(query.startsWith('SELECT username FROM accounts WHERE username=? COLLATE NOCASE'))return rows([]);
   if(query.startsWith("SELECT id FROM cosmic_account_requests WHERE username=? AND status IN ('pending','approving')")){
    return rows([...requests.values()].filter(row=>row.username===args[0]&&['pending','approving'].includes(row.status)));
   }
   if(query.startsWith('INSERT INTO cosmic_account_requests')){
    const [id,requestTokenHash,username,passwordSalt,passwordHash,preferredName,privatePrompted,requestMessage,status,createdAt]=args;
    requests.set(id,{id,request_token_hash:requestTokenHash,username,password_salt:passwordSalt,password_hash:passwordHash,preferred_name:preferredName,private_name_prompted:privatePrompted,request_message:requestMessage,status,created_at:createdAt});
    return result(1);
   }
   if(query.startsWith('DELETE FROM cosmic_account_requests WHERE id=?')){
    requests.delete(args[0]);return result(1);
   }
   throw new Error('Unexpected signup SQL: '+query);
  }
 };
 const instance={
  state:{storage:{sql}},
  json(body,status=200){return {body,status};},
  async passwordHash(){return 'password-hash';},
  async hashSessionToken(){return 'request-token-hash';},
  async featureNotify(){throw new Error('simulated notification outage');}
 };
 const response=await reserveMethods.reserve.call(instance,'candidate_block','new-password');
 assert.equal(response.status,200,'a previous request Block must not reject a new signup request');
 assert.equal(response.body.pending,true,'the new signup stays pending for owner approval');
 assert.equal(requests.get('prior-block').status,'blocked','the old request remains blocked');
 const latest=[...requests.values()].find(row=>row.id!=='prior-block'&&row.status==='pending');
 assert.ok(latest,'a fresh pending request is saved even when the owner notification service is unavailable');
 assert.equal(latest.username,'candidate_block','the same username can submit a new request because Block applies to one request only');
}
console.log('Cosmic account-request regression tests passed: allow, block, duplicate notifications, idempotency, stale approvals with and without account creation, active claims, cancelled, and missing requests.');
