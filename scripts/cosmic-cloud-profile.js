(() => {
'use strict';
if(window.CosmicCloudProfile)return;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
const KEY='cosmicCloudAccountV1';
function cosmicDeviceId(){
  try{
    let id=String(localStorage.getItem('cosmicDeviceIdV1')||'').trim().toLowerCase();
    if(!/^[a-f0-9]{32}$/.test(id)){
      id=Array.from(crypto.getRandomValues(new Uint8Array(16))).map(value=>value.toString(16).padStart(2,'0')).join('');
      localStorage.setItem('cosmicDeviceIdV1',id);
    }
    return id;
  }catch(_){return '';}
}
const PROFILE_SCHEMA_VERSION=1;
const PROFILE_SCHEMA_KEY='cosmicProfileSchemaVersionV1';
function migrateLocalProfiles(){
  let prior=0;
  try{prior=Number(localStorage.getItem(PROFILE_SCHEMA_KEY)||0)}catch(_){}
  if(prior>=PROFILE_SCHEMA_VERSION)return {version:prior,migrated:false};
  // Schema v1 does not rewrite profile data. Mark it in place rather than
  // scanning, parsing, and duplicating every user's full localStorage record.
  // Malformed and legacy bytes stay untouched under their original key.
  try{
    localStorage.setItem(PROFILE_SCHEMA_KEY,String(PROFILE_SCHEMA_VERSION));
    return {version:PROFILE_SCHEMA_VERSION,migrated:true,backupCount:0};
  }catch(_){
    return {version:prior,migrated:false,error:'storage-unavailable'};
  }
}
const profileMigration=migrateLocalProfiles();
const local=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(_){return {}}};
const save=x=>{try{localStorage.setItem(KEY,JSON.stringify(x))}catch(_){}};
function saveAuthenticated(account){save(account);try{localStorage.setItem('cosmicCurrentUserV1',account.username)}catch(_){}try{window.dispatchEvent(new Event('cosmic-account-changed'));window.dispatchEvent(new Event('cosmic-account-authenticated'))}catch(_){}return account}
async function requestJson(url,options={}) {
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),10000);
  let r;
  try {
    const headers=new Headers(options.headers||{});
    const deviceId=cosmicDeviceId();
    if(deviceId)headers.set('X-Cosmic-Device',deviceId);
    r=await fetch(url,{...options,headers,credentials:'include',cache:'no-store',signal:controller.signal});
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
function snapshotLocal(){const out={};const blocked=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1','cosmicDeviceIdV1','cosmicProfileSchemaVersionV1','cosmicProfileMigrationBackupV1']);for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||blocked.has(k)||k.startsWith('cosmicCloudSync'))continue;try{out[k]=localStorage.getItem(k)}catch(_){}}return out}
function applySnapshot(bundle){const result={applied:0,failed:[]};if(!bundle||typeof bundle!=='object'||Array.isArray(bundle))return result;const blocked=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1','cosmicDeviceIdV1']);Object.entries(bundle).forEach(([k,v])=>{if(blocked.has(k))return;try{localStorage.setItem(k,String(v));result.applied++}catch(_){result.failed.push(k)}});return result}
async function waitForDeviceLoginApproval(requestData){
  if(!requestData?.request_id||!requestData?.request_token)throw new Error('invalid-api-response');
  try{window.dispatchEvent(new CustomEvent('cosmic-device-login-pending',{detail:{username:requestData.username||'',expires_at:requestData.expires_at||0}}))}catch(_){}
  const expiresAt=Number(requestData.expires_at)||Date.now()+24*60*60*1000;
  while(Date.now()<expiresAt){
    await new Promise(resolve=>window.setTimeout(resolve,8000));
    let result;
    try{
      result=await requestJson(API+'/api/cosmic-features',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'device_login_request_status',request_id:String(requestData.request_id),request_token:String(requestData.request_token)})
      });
    }catch(error){
      if(Number(error?.status)>=400&&Number(error?.status)<500)throw error;
      continue;
    }
    if(result.status==='approved')return true;
    if(result.status==='blocked')throw new Error('device-login-blocked');
    if(result.status==='expired')throw new Error('device-login-expired');
    if(result.status==='superseded')throw new Error('device-login-superseded');
  }
  throw new Error('device-login-expired');
}
async function login(username,password){
  let data=await requestJson(API+'/api/accounts/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
  if(data.pending===true){
    await waitForDeviceLoginApproval(data);
    data=await requestJson(API+'/api/accounts/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});
    if(data.pending===true)throw new Error('device-login-still-pending');
  }
  if(!data.account_token)throw new Error('invalid-api-response');
  const p={username:data.username||username,account_token:data.account_token};
  return saveAuthenticated(p);
}
async function setPassword(password){const p=local();if(!p.username||!p.account_token)throw new Error('Connect a Cosmic account first.');await requestJson(API+'/api/accounts/password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:p.username,account_token:p.account_token,password})});}
function syncMetaKey(username){return 'cosmicCloudSyncMetaV1:'+encodeURIComponent(String(username||'').normalize('NFC').toLowerCase())}
function readSyncMeta(username){try{return JSON.parse(localStorage.getItem(syncMetaKey(username)))||{}}catch(_){return {}}}
function writeSyncMeta(username,value){try{localStorage.setItem(syncMetaKey(username),JSON.stringify(value))}catch(_){}}
async function snapshotHash(bundle){
  const stable=Object.keys(bundle||{}).sort().map(key=>[key,String(bundle[key])]);
  const bytes=new TextEncoder().encode(JSON.stringify(stable));
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest)).map(value=>value.toString(16).padStart(2,'0')).join('');
}
async function recordSyncAchievement(){
  const p=local();
  if(!p.username||!p.account_token)return null;
  try{
    return await requestJson(API+'/api/cosmic-features',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'record_sync',username:p.username,account_token:p.account_token})
    });
  }catch(error){
    console.warn('Cosmic Cloud sync achievement could not be recorded:',error?.message||'unknown-error');
    return null;
  }
}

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
  const localHash=await snapshotHash(localBundle);
  const baselineHash=String(meta.localHash||'');
  // A newer Cloud snapshot must not replace this browser's newer/unknown local
  // state. Older clients have no baseline hash, so treat their local data as
  // changed until a successful sync establishes one.
  const localChanged=localHasData&&(!baselineHash||baselineHash!==localHash);
  if(remoteHasData&&localHasData&&remoteAt>syncedAt&&localChanged){
    return {direction:'conflict',updatedAt:remoteAt,localPreserved:true,cloudPreserved:true};
  }
  // Download only when this browser has no data, or when its local snapshot is
  // unchanged since the last acknowledged sync.
  if(remoteHasData&&(!localHasData||remoteAt>syncedAt)){
    applySnapshot(remoteBundle);
    const restoredHash=await snapshotHash(snapshotLocal());
    writeSyncMeta(p.username,{syncedAt:remoteAt,localHash:restoredHash});
    await recordSyncAchievement();
    return {direction:'download',updatedAt:remoteAt};
  }
  if(!localHasData)return {direction:'noop',updatedAt:remoteAt};

  const now=Math.max(Date.now(),remoteAt+1);
  const saved=await requestJson(API+'/api/cosmic-profile',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:p.username,account_token:p.account_token,profile:{...remote,syncBundle:localBundle,syncUpdatedAt:now,syncBaseUpdatedAt:remoteAt}})
  });
  const accepted=saved.profile&&typeof saved.profile==='object'&&!Array.isArray(saved.profile)?saved.profile:null;
  const acceptedAt=Number(accepted?.syncUpdatedAt||0);
  // The Worker detected a concurrent Cloud write. Keep the current browser
  // snapshot untouched; the server still retains the newer Cloud snapshot.
  if(saved.syncConflict){
    return {direction:'conflict',updatedAt:acceptedAt||remoteAt,localPreserved:true,cloudPreserved:true};
  }
  writeSyncMeta(p.username,{syncedAt:acceptedAt||now,localHash});
  await recordSyncAchievement();
  return {direction:'upload',updatedAt:acceptedAt||now};
}
function conflictCategory(key){
  const value=String(key||'').toLowerCase();
  if(value.includes('youtube'))return 'YouTube';
  if(value.includes('game')||value.includes('recent')||value.includes('favorite'))return 'Games';
  if(value.includes('mission')||value.includes('quest'))return 'Missions';
  if(value.includes('setting')||value.includes('theme')||value.includes('accessibility'))return 'Settings';
  if(value.includes('space')||value.includes('workspace'))return 'Spaces';
  if(value.includes('chat')||value.includes('friend')||value.includes('social'))return 'Community';
  return 'Other / unclassified';
}
async function inspectConflict(){
  const p=local();
  if(!p.username||!p.account_token)throw new Error('Log in to your Cloud Account first.');
  const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username)+'&account_token='+encodeURIComponent(p.account_token));
  const profile=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
  const cloudBundle=profile.syncBundle&&typeof profile.syncBundle==='object'&&!Array.isArray(profile.syncBundle)?profile.syncBundle:{};
  const localBundle=snapshotLocal();
  const localKeys=Object.keys(localBundle),cloudKeys=Object.keys(cloudBundle);
  const localOnly=localKeys.filter(key=>!Object.prototype.hasOwnProperty.call(cloudBundle,key));
  const cloudOnly=cloudKeys.filter(key=>!Object.prototype.hasOwnProperty.call(localBundle,key));
  const different=localKeys.filter(key=>Object.prototype.hasOwnProperty.call(cloudBundle,key)&&String(localBundle[key])!==String(cloudBundle[key]));
  const categories=[...new Set([...localOnly,...cloudOnly,...different].map(conflictCategory))].sort();
  const baseline=readSyncMeta(p.username);
  return {
    username:p.username,cloudUpdatedAt:Number(profile.syncUpdatedAt||0),localSyncedAt:Number(baseline.syncedAt||0),
    localCount:localKeys.length,cloudCount:cloudKeys.length,localOnlyCount:localOnly.length,cloudOnlyCount:cloudOnly.length,
    differentCount:different.length,categories,hasCloudSnapshot:cloudKeys.length>0,
    localBundle,cloudBundle
  };
}
async function resolveConflict(choice,details){
  if(!['keep-local','use-cloud'].includes(choice))throw new Error('Choose Keep this device or Use Cloud.');
  const p=local();
  if(!p.username||!p.account_token)throw new Error('Log in to your Cloud Account first.');
  const review=details&&typeof details==='object'?details:await inspectConflict();
  const expectedAt=Number(review.cloudUpdatedAt||0);
  const body={username:p.username,account_token:p.account_token,choice,expected_updated_at:expectedAt};
  if(choice==='keep-local')body.local_bundle=snapshotLocal();
  const d=await requestJson(API+'/api/cosmic-profile/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const profile=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
  if(choice==='use-cloud'){
    const bundle=profile.syncBundle&&typeof profile.syncBundle==='object'&&!Array.isArray(profile.syncBundle)?profile.syncBundle:{};
    // Cloud-only replacement is deliberately non-destructive: keys that exist
    // only on this device remain untouched and are reported in the review.
    const applyResult=applySnapshot(bundle);
    if(applyResult.failed.length){
      // Roll back only keys changed by this attempted operation. Local-only
      // values are never touched, and Cloud-only keys created during the failed
      // attempt are removed so the browser is not left half-merged.
      const original=review.localBundle&&typeof review.localBundle==='object'?review.localBundle:{};
      const originalKeys=new Set(Object.keys(original));
      const protectedKeys=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1']);
      let rollbackFailures=0;
      for(const key of Object.keys(bundle)){
        if(protectedKeys.has(key)||originalKeys.has(key))continue;
        try{localStorage.removeItem(key)}catch(_){rollbackFailures++;}
      }
      const restore={};
      for(const key of originalKeys)if(Object.prototype.hasOwnProperty.call(bundle,key))restore[key]=original[key];
      const restoreResult=applySnapshot(restore);
      if(rollbackFailures||restoreResult.failed.length){
        throw new Error('Cloud data could not be applied completely and browser storage could not fully roll back the attempt. The conflict remains unresolved. Avoid further sync changes and review this device before retrying.');
      }
      throw new Error('Browser storage could not apply every Cloud value. The attempted merge was rolled back; local-only keys were preserved. Free browser storage space and retry.');
    }
  }
  const localHash=await snapshotHash(snapshotLocal());
  const updatedAt=Number(profile.syncUpdatedAt||d.resolved_at||expectedAt);
  writeSyncMeta(p.username,{syncedAt:updatedAt,localHash});
  try{window.dispatchEvent(new Event('cosmic-cloud-sync-resolved'));}catch(_){}
  return {choice,updatedAt,localPreserved:choice==='keep-local'||Number(review.localOnlyCount)>0,cloudPreserved:true};
}
async function syncAfterAuthentication(){
  try{
    const result=await sync();
    const eventName=result?.direction==='conflict'?'cosmic-cloud-sync-conflict':'cosmic-cloud-sync-complete';
    try{window.dispatchEvent(new Event(eventName));}catch(_){}
    return result;
  }catch(error){
    try{window.dispatchEvent(new Event('cosmic-cloud-sync-error'));}catch(_){}
    console.warn('Cosmic Cloud automatic profile sync could not complete:',error?.message||'unknown-error');
    return null;
  }
}
function extractImportBundle(rawPayload){
  let parsed=rawPayload;
  if(typeof parsed==='string'){
    try{parsed=JSON.parse(parsed);}catch(_){throw new Error('The selected file is not valid JSON.');}
  }
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)){
    throw new Error('The selected file does not contain a Cosmic export object.');
  }
  const blocked=new Set(['cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1','cosmicDeviceIdV1','cosmicProfileSchemaVersionV1','cosmicProfileMigrationBackupV1']);
  const bundle={};
  const mergeRecord=(record)=>{
    if(!record||typeof record!=='object'||Array.isArray(record))return;
    for(const [k,v] of Object.entries(record)){
      if(!k||blocked.has(k)||k.startsWith('cosmicCloudSync')||v===undefined||v===null)continue;
      bundle[k]=typeof v==='string'?v:JSON.stringify(v);
    }
  };
  let recognized=false;
  if(parsed.format==='cosmic-account-export'&&parsed.data&&typeof parsed.data==='object'){
    recognized=true;
    mergeRecord(parsed.data);
  }
  if(parsed.cloud&&typeof parsed.cloud==='object'){
    recognized=true;
    mergeRecord(parsed.cloud.profile?.syncBundle);
    mergeRecord(parsed.cloud.archive?.profile?.syncBundle);
  }
  if(parsed.local&&typeof parsed.local==='object'&&parsed.local.items&&typeof parsed.local.items==='object'){
    recognized=true;
    mergeRecord(parsed.local.items);
  }
  if(parsed.items&&typeof parsed.items==='object'&&!Array.isArray(parsed.items)){
    recognized=true;
    mergeRecord(parsed.items);
  }
  if(!recognized){
    const keys=Object.keys(parsed);
    if(keys.some(k=>k.startsWith('cosmic')||k==='savedata_cache')){
      recognized=true;
      mergeRecord(parsed);
    }
  }
  if(!recognized||!Object.keys(bundle).length){
    throw new Error('No importable Cosmic profile, settings, or game data was found in that file.');
  }
  const activeUser=String(local().username||(()=>{try{return localStorage.getItem('cosmicCurrentUserV1')||'';}catch(_){return '';}})()).trim();
  if(activeUser){
    const activeProfileKey='cosmicProfile:'+activeUser;
    if(!Object.prototype.hasOwnProperty.call(bundle,activeProfileKey)){
      const importedProfileKeys=Object.keys(bundle).filter(k=>k.startsWith('cosmicProfile:'));
      const caseMatch=importedProfileKeys.find(k=>k.slice('cosmicProfile:'.length).toLowerCase()===activeUser.toLowerCase());
      const sourceKey=caseMatch||importedProfileKeys[0];
      if(sourceKey)bundle[activeProfileKey]=bundle[sourceKey];
    }
  }
  return {bundle,parsed};
}
async function importLocalData(rawPayload,options={}){
  const {bundle,parsed}=extractImportBundle(rawPayload);
  const result=applySnapshot(bundle);
  if(!result.applied&&result.failed.length){
    throw new Error('Browser storage could not save the imported Cosmic data.');
  }
  try{
    window.dispatchEvent(new CustomEvent('cosmic-data-imported',{detail:{applied:result.applied,keys:Object.keys(bundle)}}));
  }catch(_){}
  let syncDirection=null;
  const p=local();
  if(options.sync!==false&&p.username&&p.account_token){
    try{
      const syncResult=await sync();
      syncDirection=syncResult?.direction||null;
    }catch(_){
      syncDirection='error';
    }
  }
  return {ok:true,applied:result.applied,failed:result.failed,keys:Object.keys(bundle),syncDirection,parsed};
}
window.addEventListener('cosmic-account-authenticated',()=>{void syncAfterAuthentication()});
window.CosmicCloudProfile={local,reserve,login,setPassword,load,syncActivity,sync,syncAfterAuthentication,inspectConflict,resolveConflict,snapshotLocal,applySnapshot,hashSnapshot:snapshotHash,api:API,profileSchemaVersion:PROFILE_SCHEMA_VERSION,migration:()=>({...profileMigration}),exportLocalData:()=>({format:'cosmic-account-export',version:1,exportedAt:new Date().toISOString(),profileSchemaVersion:PROFILE_SCHEMA_VERSION,data:snapshotLocal()}),importLocalData};
})();