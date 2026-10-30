(() => {
'use strict';
if(window.CosmicCloudProfile)return;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
const KEY='cosmicCloudAccountV1';
const PROFILE_SCHEMA_VERSION=1;
const PROFILE_SCHEMA_KEY='cosmicProfileSchemaVersionV1';
const PROFILE_MIGRATION_BACKUP='cosmicProfileMigrationBackupV1';
function migrateLocalProfiles(){let prior=0;try{prior=Number(localStorage.getItem(PROFILE_SCHEMA_KEY)||0)}catch(_){}if(prior>=PROFILE_SCHEMA_VERSION)return {version:prior,migrated:false};const backup={version:prior,createdAt:new Date().toISOString(),entries:{}};try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!/^cosmicProfile:/.test(k))continue;const raw=localStorage.getItem(k);if(raw==null)continue;try{const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))backup.entries[k]={raw,reason:'non-object-profile'};else if(prior===0)backup.entries[k]={raw,reason:'pre-schema-profile'}}catch(_){backup.entries[k]={raw,reason:'invalid-json-preserved'}}}if(Object.keys(backup.entries).length)localStorage.setItem(PROFILE_MIGRATION_BACKUP,JSON.stringify(backup));localStorage.setItem(PROFILE_SCHEMA_KEY,String(PROFILE_SCHEMA_VERSION));return {version:PROFILE_SCHEMA_VERSION,migrated:true,backupCount:Object.keys(backup.entries).length}}catch(_){return {version:prior,migrated:false,error:'storage-unavailable'}}}
const profileMigration=migrateLocalProfiles();
const local=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(_){return {}}};
const save=x=>{try{localStorage.setItem(KEY,JSON.stringify(x))}catch(_){}};
function saveAuthenticated(account){save(account);try{localStorage.setItem('cosmicCurrentUserV1',account.username)}catch(_){}try{window.dispatchEvent(new Event('cosmic-account-changed'));window.dispatchEvent(new Event('cosmic-account-authenticated'))}catch(_){}return account}
async function requestJson(url,options={}) {
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),10000);
  let r;
  try {
    r=await fetch(url,{...options,cache:'no-store',signal:controller.signal});
  } catch(error) {
    throw new Error(error?.name==='AbortError'?'account-request-timeout':'account-service-unavailable');
  } finally {
    window.clearTimeout(timeout);
  }
  const type=r.headers.get('content-type')||'';
  const text=await r.text();
  if(!type.toLowerCase().includes('application/json')) {
    throw new Error(!r.ok?'cosmic-cloud-unavailable':'invalid-api-response');
  }
  let d;
  try{d=JSON.parse(text)}catch(_){throw new Error('invalid-api-response')}
  if(!r.ok||d?.ok===false) {
    const error=new Error(d?.error||(!r.ok?'cosmic-cloud-unavailable':'account-service-unavailable'));
    error.status=r.status;
    throw error;
  }
  return d;
}
async function reserve(username,password,requestMessage=''){username=String(username??'').normalize('NFC').trim();requestMessage=String(requestMessage??'').normalize('NFC').trim();if(!username||Array.from(username).length>128||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(username))throw new Error('Enter a username without control characters. Spaces, symbols, and non-English characters are allowed.');if(Array.from(requestMessage).length>280||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(requestMessage))throw new Error('Keep the optional request message under 280 characters and remove control characters.');const d=await requestJson(API+'/api/usernames/reserve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password,request_message:requestMessage})});if(!d.pending||!d.request_id||!d.request_token)throw new Error('invalid-api-response');const pending={username:d.username||username,request_id:d.request_id,request_token:d.request_token};try{sessionStorage.setItem('cosmicAccountSignupPendingV1',JSON.stringify(pending))}catch(_){}return {pending:true,...pending}}
async function load(){const p=local();if(!p.username||!p.account_token)return null;try{const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username)+'&account_token='+encodeURIComponent(p.account_token));if(d.profile&&typeof d.profile==='object'){save({...p,...d.profile,username:p.username,account_token:p.account_token});return {...p,...d.profile}}return p}catch(_){return p}}
async function syncActivity(game_name){const p=local();if(!p.username||!p.account_token)return false;try{await requestJson(API+'/api/accounts/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:p.username,account_token:p.account_token,game_name})});return true}catch(_){return false}}
function snapshotLocal(){const out={};const blocked=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1','cosmicProfileSchemaVersionV1','cosmicProfileMigrationBackupV1']);for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||blocked.has(k)||k.startsWith('cosmicCloudSync'))continue;try{out[k]=localStorage.getItem(k)}catch(_){}}return out}
function applySnapshot(bundle){if(!bundle||typeof bundle!=='object')return;const blocked=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1']);Object.entries(bundle).forEach(([k,v])=>{if(blocked.has(k))return;try{localStorage.setItem(k,String(v))}catch(_){}})}
async function login(username,password){const d=await requestJson(API+'/api/accounts/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});const p={username:d.username,account_token:d.account_token};return saveAuthenticated(p)}
async function setPassword(password){const p=local();if(!p.username||!p.account_token)throw new Error('Connect a Cosmic account first.');await requestJson(API+'/api/accounts/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:p.username,account_token:p.account_token,password})});}
function syncMetaKey(username){return 'cosmicCloudSyncMetaV1:'+encodeURIComponent(String(username||'').normalize('NFC').toLowerCase())}
function readSyncMeta(username){try{return JSON.parse(localStorage.getItem(syncMetaKey(username)))||{}}catch(_){return {}}}
function writeSyncMeta(username,value){try{localStorage.setItem(syncMetaKey(username),JSON.stringify(value))}catch(_){}}
async function sync(){
  const p=local();
  if(!p.username||!p.account_token)throw new Error('Log in to your Cloud Account first.');
  const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username)+'&account_token='+encodeURIComponent(p.account_token));
  const remote=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
  const remoteBundle=remote.syncBundle&&typeof remote.syncBundle==='object'&&!Array.isArray(remote.syncBundle)?remote.syncBundle:null;
  const localBundle=snapshotLocal();
  const remoteHasData=!!remoteBundle&&Object.keys(remoteBundle).length>0;
  const localHasData=Object.keys(localBundle).length>0;
  const meta=readSyncMeta(p.username);
  const remoteAt=Number(remote.syncUpdatedAt||0);
  const syncedAt=Number(meta.syncedAt||0);

  // On first sync for an account, prefer an existing Cloud backup. A blank
  // local snapshot must never overwrite stored Cloud data.
  if(remoteHasData&&(!syncedAt||remoteAt>syncedAt||!localHasData)){
    applySnapshot(remoteBundle);
    writeSyncMeta(p.username,{syncedAt:remoteAt});
    return {direction:'download',updatedAt:remoteAt};
  }
  // Avoid creating or uploading an empty snapshot when both sides have no data.
  if(!localHasData)return {direction:'noop',updatedAt:remoteAt};

  const now=Math.max(Date.now(),remoteAt+1);
  const saved=await requestJson(API+'/api/cosmic-profile',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:p.username,account_token:p.account_token,profile:{...remote,syncBundle:localBundle,syncUpdatedAt:now,syncBaseUpdatedAt:remoteAt}})
  });
  const accepted=saved.profile&&typeof saved.profile==='object'&&!Array.isArray(saved.profile)?saved.profile:null;
  const acceptedBundle=accepted?.syncBundle&&typeof accepted.syncBundle==='object'&&!Array.isArray(accepted.syncBundle)?accepted.syncBundle:null;
  const acceptedAt=Number(accepted?.syncUpdatedAt||0);
  if(saved.syncConflict&&acceptedBundle){
    applySnapshot(acceptedBundle);
    writeSyncMeta(p.username,{syncedAt:acceptedAt});
    return {direction:'download',updatedAt:acceptedAt};
  }
  writeSyncMeta(p.username,{syncedAt:acceptedAt||now});
  return {direction:'upload',updatedAt:acceptedAt||now};
}
window.CosmicCloudProfile={local,reserve,login,setPassword,load,syncActivity,sync,snapshotLocal,applySnapshot,api:API,profileSchemaVersion:PROFILE_SCHEMA_VERSION,migration:()=>({...profileMigration}),exportLocalData:()=>({format:'cosmic-account-export',version:1,exportedAt:new Date().toISOString(),profileSchemaVersion:PROFILE_SCHEMA_VERSION,data:snapshotLocal()})};
})();