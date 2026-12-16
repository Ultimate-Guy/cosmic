#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';

const read = file => readFile(new URL(file, import.meta.url), 'utf8');
const [worker, accountGate, featureUi, featureHtml, hub, cloudProfile, chatClient] = await Promise.all([
  read('../worker.js'),
  read('./cosmic-required-account.js'),
  read('./cosmic-features.js'),
  read('../cosmic-features.html'),
  read('./cosmic-hub.js'),
  read('./cosmic-cloud-profile.js'),
  read('./cosmic-chat.js')
]);
const digest = async value => {
  const bytes = new Uint8Array(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return Array.from(bytes).map(byte => byte.toString(16).padStart(2,'0')).join('');
};
const rows = values => ({toArray:()=>values.map(value=>({...value}))});
const result = (rowsWritten=0) => ({rowsWritten,toArray:()=>[]});
const makeRequest = (body, headers={}) => ({
  json:async()=>body,
  headers:{get:name=>headers[String(name).toLowerCase()]||null}
});
const makeResponse = (body,status=200) => ({body,status});

const deviceHelperStart=worker.indexOf('function cosmicDeviceIdsFromRequest(request) {');
const deviceHelperEnd=worker.indexOf('\nfunction shouldCheckGlobalSiteBan',deviceHelperStart);
assert.ok(deviceHelperStart>=0&&deviceHelperEnd>deviceHelperStart,'browser/cookie device identity helpers must exist');
const deviceHelpers=new Function(worker.slice(deviceHelperStart,deviceHelperEnd)+'\nreturn {cosmicDeviceIdsFromRequest,cosmicDeviceIdFromRequest,cosmicWithDeviceCookie};')();
const deviceHeader='a'.repeat(32),deviceCookie='b'.repeat(32);
const mismatchRequest={method:'POST',headers:{get:name=>({
  'x-cosmic-device':deviceHeader,
  'cookie':'cosmic_device_id='+deviceCookie
})[String(name).toLowerCase()]||null}};
assert.deepEqual(deviceHelpers.cosmicDeviceIdsFromRequest(mismatchRequest),[deviceHeader,deviceCookie],
  'the current browser ID is primary while the older HttpOnly cookie remains a trusted fallback');
assert.equal(deviceHelpers.cosmicDeviceIdFromRequest(mismatchRequest),deviceHeader,
  'all device-bound security checks use the current explicit browser ID first');
const cookieResponse=deviceHelpers.cosmicWithDeviceCookie({status:200,statusText:'OK',headers:new Headers(),body:'ok'},mismatchRequest);
assert.ok(cookieResponse.headers.get('set-cookie')?.includes('cosmic_device_id='+deviceHeader)&&
  cookieResponse.headers.get('set-cookie')?.includes('HttpOnly')&&
  cookieResponse.headers.get('set-cookie')?.includes('Secure')&&
  cookieResponse.headers.get('set-cookie')?.includes('SameSite=None'),
  'a successful login response refreshes a stale Secure HttpOnly cookie that can accompany cross-origin Cloud requests');

const loginStart=worker.indexOf('  async accountLogin(request) {');
const loginEnd=worker.indexOf('\n  async accountPassword(request)',loginStart);
assert.ok(loginStart>=0&&loginEnd>loginStart,'accountLogin method must exist');
const normalizeCosmicUsername=value=>(typeof value==='string'?value:'').normalize('NFC').trim();
const isValidCosmicUsername=value=>{
  const username=normalizeCosmicUsername(value),length=Array.from(username).length;
  return length>=1&&length<=128;
};
const cosmicUsernameKey=value=>normalizeCosmicUsername(value).toLowerCase();
const accountLogin=new Function('crypto','normalizeCosmicUsername','isValidCosmicUsername','cosmicUsernameKey','return ({'+worker.slice(loginStart,loginEnd).trim()+'}).accountLogin')(webcrypto,normalizeCosmicUsername,isValidCosmicUsername,cosmicUsernameKey);

function makeLoginFixture({trusted=[],rateLimited=false,ip='203.0.113.25',userAgent='Test Browser/1.0'}={}){
  const state={
    trusted:new Set(trusted),
    requests:new Map(),
    sessions:[],
    notifications:[],
    sql:{
      exec(query,...args){
        if(query.startsWith('SELECT reason,banned_by FROM cosmic_chat_device_bans'))return rows([]);
        if(query.startsWith('SELECT reason FROM cosmic_chat_ip_bans'))return rows([]);
        if(query.startsWith('SELECT username,account_token,password_salt,password_hash FROM accounts WHERE username = ?')){
          return rows([{username:'ExampleUser',account_token:'old-token',password_salt:'salt',password_hash:'valid-hash'}]);
        }
        if(query.startsWith('SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? AND device_key=?')){
          return rows(state.trusted.has(args[1])?[{device_key:args[1]}]:[]);
        }
        if(query.startsWith("SELECT id FROM cosmic_device_login_requests WHERE username=? AND device_key=? AND status='approved'")){
          const found=[...state.requests.values()].find(item=>item.username===args[0]&&item.device_key===args[1]&&item.status==='approved');
          return rows(found?[{id:found.id}]:[]);
        }
        if(query.startsWith("SELECT id FROM cosmic_device_login_requests WHERE username=? AND status='approved' AND ip_address=? AND user_agent=?")){
          const found=[...state.requests.values()].find(item=>item.username===args[0]&&item.status==='approved'&&item.ip_address===args[1]&&item.user_agent===args[2]&&item.created_at>args[3]);
          return rows(found?[{id:found.id}]:[]);
        }
        if(query.startsWith("SELECT id FROM cosmic_device_login_requests WHERE username=? AND device_key=? AND status='blocked'")){
          const found=[...state.requests.values()].find(item=>item.username===args[0]&&item.device_key===args[1]&&item.status==='blocked');
          return rows(found?[{id:found.id}]:[]);
        }
        if(query.startsWith('SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? LIMIT 1')){
          const first=[...state.trusted][0];
          return rows(first?[{device_key:first}]:[]);
        }
        if(query.startsWith("UPDATE cosmic_device_login_requests SET status='superseded'")){
          for(const item of state.requests.values()){
            if(item.username===args[1]&&item.device_key===args[2]&&item.status==='pending'){
              item.status='superseded';item.reviewed_at=args[0];item.reviewed_by='system';
            }
          }
          return result(1);
        }
        if(query.startsWith('INSERT INTO cosmic_device_login_requests')){
          const [id,tokenHash,username,deviceKey,ipAddress,userAgent,createdAt,expiresAt]=args;
          state.requests.set(id,{id,request_token_hash:tokenHash,username,device_key:deviceKey,ip_address:ipAddress,user_agent:userAgent,status:'pending',created_at:createdAt,expires_at:expiresAt,reviewed_at:null,reviewed_by:''});
          return result(1);
        }
        if(query.startsWith('INSERT INTO cosmic_chat_visitor_sessions'))return result(1);
        if(query.startsWith('INSERT INTO cosmic_chat_device_sessions')){
          state.trusted.add(args[1]);return result(1);
        }
        throw new Error('Unexpected login SQL: '+query);
      }
    },
    storage:{transactionSync:callback=>callback()}
  };
  state.storage={transactionSync:callback=>callback(),sql:state.sql};
  const context={
    state,
    json:(body,status=200)=>makeResponse(body,status),
    cosmicSiteBanForUsername:async()=>null,
    cosmicDeviceKeys:async request=>request.deviceKeys||[request.deviceKey],
    cosmicDeviceKey:async request=>request.deviceKeys?.[0]||request.deviceKey,
    hashSessionToken:digest,
    passwordHash:async password=>password==='correct-password'?'valid-hash':'wrong-hash',
    consumeRateLimit:async()=>!rateLimited,
    createAccountSession:async(username,token,request,label)=>{
      const session={id:'session-'+(state.sessions.length+1),device_label:label,created_at:Date.now(),last_seen_at:Date.now()};
      state.sessions.push({username,token,deviceKey:request.deviceKey});
      return session;
    },
    rememberCosmicDevice:async(username,key)=>{state.trusted.add(key);},
    featureNotify:async(...args)=>{state.notifications.push(args);}
  };
  return {state,login:async(deviceKey,password='correct-password',fallbackDeviceKey='')=>{
    const request=makeRequest({username:'ExampleUser',password},{
      'cf-connecting-ip':ip,'user-agent':userAgent
    });
    request.deviceKey=deviceKey;
    request.deviceKeys=[deviceKey,fallbackDeviceKey].filter(Boolean);
    return accountLogin.call(context,request);
  }};
}

const firstDevice='device-hash-first';
const secondDevice='device-hash-second';
const fixture=makeLoginFixture();
const first=await fixture.login(firstDevice);
assert.equal(first.status,200,'the first successful device should establish the initial trusted device');
assert.equal(first.body.ok,true);
assert.equal(fixture.state.trusted.has(firstDevice),true);
assert.equal(fixture.state.sessions.length,1);

const sameDevice=await fixture.login(firstDevice);
assert.equal(sameDevice.status,200,'an already trusted browser should log in without owner review');
assert.equal(sameDevice.body.ok,true);
assert.equal(fixture.state.sessions.length,2);

const restoredStorageDevice='device-hash-restored-localstorage';
const staleCookieDevice=firstDevice;
const sameBrowserAfterRecovery=await fixture.login(restoredStorageDevice,'correct-password',staleCookieDevice);
assert.equal(sameBrowserAfterRecovery.status,200,
  'a browser with a restored local device ID and its older trusted HttpOnly cookie remains recognized after password recovery');
assert.equal(sameBrowserAfterRecovery.body.ok,true);
assert.equal(fixture.state.sessions.length,3,'same-browser recovery must not wait for owner approval');
assert.equal(fixture.state.trusted.has(restoredStorageDevice),true,
  'successful same-browser recovery reconciles the current browser ID into trusted device records');

const wrongPassword=await fixture.login('device-hash-wrong','not-the-password');
assert.equal(wrongPassword.status,401,'a wrong password must be rejected before a device request is created');
assert.equal(wrongPassword.body.error,'invalid-credentials');
assert.equal(fixture.state.requests.size,0);

const limitedFixture=makeLoginFixture({trusted:[firstDevice],rateLimited:true});
const limited=await limitedFixture.login(secondDevice);
assert.equal(limited.status,429);
assert.deepEqual(limited.body,{ok:false,error:'rate-limited'});
assert.equal(limitedFixture.state.notifications.length,0,'a throttled request must not send another approval notification');

const newDevice=await fixture.login(secondDevice);
assert.equal(newDevice.status,202,'a new browser on an account with a trusted device must be held for owner approval');
assert.equal(newDevice.body.pending,true);
assert.equal(newDevice.body.username,'ExampleUser');
assert.ok(newDevice.body.request_id&&newDevice.body.request_token);
assert.equal(fixture.state.sessions.length,3,'a pending browser must not receive an account session');
assert.equal(fixture.state.trusted.has(secondDevice),false,'a pending browser must not become trusted before approval');
const savedRequest=fixture.state.requests.get(newDevice.body.request_id);
assert.ok(savedRequest,'pending login request must be persisted');
assert.equal(savedRequest.ip_address,'203.0.113.25','IP must come from the server request metadata');
assert.equal(savedRequest.user_agent,'Test Browser/1.0');
assert.ok(savedRequest.created_at>0&&savedRequest.expires_at>savedRequest.created_at);
assert.notEqual(savedRequest.request_token_hash,newDevice.body.request_token,'only a hash of the private request token may be stored');
assert.equal(Object.hasOwn(savedRequest,'password'),false,'the pending request must not store the account password');
assert.equal(Object.hasOwn(savedRequest,'password_hash'),false,'the pending request must not store password hashes');
assert.equal(fixture.state.notifications.length,1,'the owner must be notified about a new-device login');
assert.ok(fixture.state.notifications[0][1]==='device_login_request');

const featureStart=worker.indexOf('  async cosmicFeatures(request) {');
const featureEnd=worker.indexOf('\n  async ',featureStart+12);
assert.ok(featureStart>=0&&featureEnd>featureStart,'cosmicFeatures method must exist');
const cosmicFeatures=new Function('crypto','return ({'+worker.slice(featureStart,featureEnd).trim()+'}).cosmicFeatures')(webcrypto);

function makeFeatureFixture({actor='thedevilangel',row,decision='allow',requestId='request-1'}={}){
  const state={row:{...row},trusted:new Set(['device-hash-first'])};
  const context={
    state:{storage:{
      transactionSync:callback=>callback(),
      sql:{exec(query,...args){
        if(query.startsWith('SELECT request_token_hash,username,status,expires_at FROM cosmic_device_login_requests')){
          return rows(state.row&&state.row.id===args[0]?[state.row]:[]);
        }
        if(query.startsWith('SELECT id,username,device_key,status,expires_at FROM cosmic_device_login_requests')){
          return rows(state.row&&state.row.id===args[0]?[state.row]:[]);
        }
        if(query.startsWith('INSERT INTO cosmic_chat_device_sessions')){
          state.trusted.add(args[1]);return result(1);
        }
        if(query.startsWith('UPDATE cosmic_device_login_requests SET status=?')){
          const [status,reviewedAt,reviewedBy,id]=args;
          if(state.row&&state.row.id===id&&state.row.status==='pending'){
            Object.assign(state.row,{status,reviewed_at:reviewedAt,reviewed_by:reviewedBy});
          }
          return result(1);
        }
        if(query.startsWith("UPDATE cosmic_device_login_requests SET status='expired'")){
          if(state.row&&state.row.id===args[1]&&state.row.status==='pending'&&state.row.expires_at<=args[0]){
            Object.assign(state.row,{status:'expired',reviewed_at:args[0],reviewed_by:'system'});
          }
          return result(1);
        }
        if(query.startsWith('SELECT status FROM cosmic_device_login_requests')){
          return rows(state.row&&state.row.id===args[0]?[{status:state.row.status}]:[]);
        }
        if(query.startsWith('SELECT device_key FROM cosmic_chat_device_sessions WHERE username=? AND device_key=?')){
          return rows(state.trusted.has(args[1])?[{device_key:args[1]}]:[]);
        }
        if(query.startsWith('UPDATE cosmic_device_login_requests SET status='))return result(1);
        throw new Error('Unexpected device approval SQL: '+query);
      }}
    }},
    readLimitedJson:async()=>({ok:true,value:{action:'device_login_request_decide',request_id:requestId,decision,username:'thedevilangel',account_token:'owner-token'}}),
    authenticatedAccount:async()=>({key:actor}),
    consumeRateLimit:async()=>true,
    hashSessionToken:digest,
    json:(body,status=200)=>makeResponse(body,status)
  };
  return {state,decide:()=>cosmicFeatures.call(context,makeRequest({}))};
}
const requestToken='private-request-token';
const requestRow={
  id:'request-1',request_token_hash:await digest(requestToken),username:'exampleuser',
  device_key:secondDevice,ip_address:'203.0.113.25',user_agent:'Test Browser/1.0',
  status:'pending',created_at:Date.now(),expires_at:Date.now()+60_000
};
const ownerDecision=makeFeatureFixture({row:requestRow});
const ownerResult=await ownerDecision.decide();
assert.equal(ownerResult.status,200);
assert.equal(ownerResult.body.ok,true);
assert.equal(ownerResult.body.status,'approved');
assert.equal(ownerDecision.state.trusted.has(secondDevice),true,'Allow must trust the requested browser for only the requested account');
assert.equal(ownerDecision.state.row.reviewed_by,'thedevilangel');

const blockedDecision=makeFeatureFixture({row:{...requestRow,id:'request-2',device_key:'device-hash-blocked'},requestId:'request-2',decision:'block'});
const blocked=await blockedDecision.decide();
assert.equal(blocked.status,200);
assert.equal(blocked.body.status,'blocked');
assert.equal(blockedDecision.state.trusted.has('device-hash-blocked'),false,'Block must not trust the requested browser');
assert.equal(blockedDecision.state.row.reviewed_by,'thedevilangel');

const untrustedOwner=makeFeatureFixture({actor:'another-user',row:{...requestRow,id:'request-3'}});
const denied=await untrustedOwner.decide();
assert.equal(denied.status,403,'only the Cosmic owner may approve a device login request');
assert.equal(untrustedOwner.state.trusted.has(secondDevice),false);

const statusMethod=async()=>{
  const featureSource=worker.slice(featureStart,featureEnd);
  assert.ok(featureSource.includes("if(action==='device_login_request_status')"),'private device-request status action must exist');
  assert.ok(featureSource.includes("row.request_token_hash!==await this.hashSessionToken(requestToken)"),'only the unguessable request token may read its status');
};
await statusMethod();

assert.ok(worker.includes('CREATE TABLE IF NOT EXISTS cosmic_device_login_requests'));
assert.ok(worker.includes('DELETE FROM cosmic_device_login_requests WHERE created_at<?'),'device request metadata must be deleted after the retention period');
assert.ok(worker.includes('device_login_requests_list')&&worker.includes("user!=='thedevilangel'"),'the device approval queue must be owner-only');
assert.ok(worker.includes("status==='approved'")&&worker.includes("status==='blocked'"));
assert.ok(accountGate.includes("action:'device_login_request_status'")&&accountGate.includes('if(data.pending===true)')&&accountGate.includes('Waiting for approval'));
assert.ok(featureUi.includes('function loadDeviceLoginRequests')&&featureUi.includes('device_login_request_decide'));
assert.ok(featureUi.includes('data-device-login-decision="allow"')&&featureUi.includes('data-device-login-decision="block"'));
assert.ok(featureHtml.includes('id="device-login-queue"')&&featureHtml.includes('id="device-login-requests-refresh"'));
assert.ok(hub.includes('waitForDeviceLoginApproval')&&hub.includes('X-Cosmic-Device')&&hub.includes("credentials:'include'"));
assert.ok(cloudProfile.includes("credentials:'include'"),
  'Hub and Cloud profile requests send and retain the same durable HttpOnly device cookie as the account gate and Chat');
assert.ok(cloudProfile.includes('waitForDeviceLoginApproval')&&cloudProfile.includes('X-Cosmic-Device'));

const recoveryStart=chatClient.indexOf("section('Password recovery')");
const recoveryEnd=chatClient.indexOf("section('Backup codes')",recoveryStart);
assert.ok(recoveryStart>=0&&recoveryEnd>recoveryStart,'in-app password recovery controls must exist');
const recoveryUi=chatClient.slice(recoveryStart,recoveryEnd);
assert.ok(chatClient.includes('async function ensureCloudProfileForPasswordRecovery()')&&
  chatClient.includes("script.src='scripts/cosmic-cloud-profile.js?build=cosmic-cloud-sync-safe-v3'")&&
  recoveryUi.includes('await ensureCloudProfileForPasswordRecovery()')&&recoveryUi.includes('await cloud.sync()'),
  'password recovery loads Cloud Sync on demand and attempts a safe local-to-Cloud backup before the server revokes all sessions');
assert.ok(recoveryUi.includes("localStorage.removeItem(ACCOUNT_KEY)")&&recoveryUi.includes("localStorage.removeItem('cosmicCurrentUserV1')"),
  'successful recovery clears only the revoked account session locally');
assert.ok(!recoveryUi.includes("localStorage.removeItem(DEVICE_KEY)")&&!recoveryUi.includes('localStorage.clear()'),
  'password recovery never deletes the stable browser device ID or clears browser storage');
assert.ok(recoveryUi.includes("window.dispatchEvent(new Event('cosmic-account-logged-out'))")&&recoveryUi.includes("window.dispatchEvent(new Event('cosmic-account-changed'))"),
  'successful recovery broadcasts sign-out so all same-origin pages return to Entry');
assert.ok(recoveryUi.includes("syncResult?.direction==='conflict'")&&recoveryUi.includes('Both local and Cloud progress copies were kept'),
  'a pre-recovery sync conflict is preserved and explicitly called out rather than overwritten');
const recoveryHandlerStart=worker.indexOf('  async accountPasswordRecovery(request)');
const recoveryHandlerEnd=worker.indexOf('  async privateIdentity(request)',recoveryHandlerStart);
const recoveryHandler=worker.slice(recoveryHandlerStart,recoveryHandlerEnd);
assert.ok(recoveryHandler.includes("UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL"),
  'password recovery invalidates all old session tokens');
assert.ok(!recoveryHandler.includes('DELETE FROM cosmic_chat_device_sessions')&&!recoveryHandler.includes('DELETE FROM profiles'),
  'password recovery preserves trusted browser records and Cloud progress snapshots');
assert.ok(worker.includes('function cosmicDeviceIdsFromRequest(request)')&&worker.includes('async cosmicDeviceKeys(request)'),
  'the Worker recognizes both the current browser ID and the durable HttpOnly device cookie');
assert.ok(worker.includes('return cosmicWithDeviceCookie(response,request);'),
  'the account login response refreshes an outdated durable device cookie after accepting the current ID');

// Once the owner explicitly approves a browser request, a subsequent login from that same
// browser (same IP + User-Agent) succeeds immediately even if ephemeral storage cleared cosmicDeviceIdV1.
{
  const f = makeLoginFixture();
  const initial = await f.login('device-initial');
  assert.equal(initial.status, 200);
  const pending = await f.login('device-friend-1');
  assert.equal(pending.status, 202);
  const reqRow = f.state.requests.get(pending.body.request_id);
  reqRow.status = 'approved';
  reqRow.reviewed_at = Date.now();
  reqRow.reviewed_by = 'thedevilangel';
  const rotatedFriendLogin = await f.login('device-friend-rotated');
  assert.equal(rotatedFriendLogin.status, 200,
    'an owner-approved browser must not get trapped in repeated approval prompts if local device storage rotates');
  assert.equal(f.state.trusted.has('device-friend-rotated'), true);
}

console.log('Cosmic trusted-device recovery tests passed: credential gate, same-browser ID reconciliation, stale-cookie repair, progress-safe password reset, pending no-session behavior, request-token privacy, owner-only decisions, and frontend wiring.');
