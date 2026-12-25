(() => {
'use strict';
if(window.CosmicCloudProfile)return;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
const KEY='cosmicCloudAccountV1';
const MANAGED_SAVE_PREFIX='cosmicSaveSlotV1:';
const MAX_SAVE_BYTES=256*1024;
const MAX_SLOT_BASELINE=128;
const GAME_SAVE_KEYS=new Set(['krillion.v1','cosmicNoKrillionV1']);
const ACTIVE_SYNC_INTERVAL_MS=60000;
const RESUME_SYNC_MIN_MS=15000;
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
async function load(){const p=local();if(!p.username||!p.account_token)return null;try{const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username),{headers:{Authorization:'Bearer '+p.account_token}});if(d.profile&&typeof d.profile==='object'){save({...p,...d.profile,username:p.username,account_token:p.account_token});return {...p,...d.profile}}return p}catch(_){return p}}
async function syncActivity(game_name){const p=local();if(!p.username||!p.account_token)return false;try{await requestJson(API+'/api/accounts/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:p.username,account_token:p.account_token,game_name})});return true}catch(_){return false}}
const TRANSIENT_LOCAL_KEYS=new Set([
  'cosmicCloudAccountV1','cosmicAccountsV1','cosmicCurrentUserV1','cosmicDeviceIdV1',
  'cosmicProfileSchemaVersionV1','cosmicProfileMigrationBackupV1',
  'cosmicLastPanicAt','cosmicPanicNoticeV1','cosmicAutoCloakPromptV3','cosmicOwnerAutoCloakV1',
  'nullmail.vault.v1','cosmicPrxySessionV1',
  'cosmicOfflinePackManifestV1','cosmicAccountSignupPendingV1',
  'cosmicPendingProtectedDestinationV1','cosmicExtensionInstallerIdV1','cosmic-music-continue-v1','cosmicYoutubeHomeCacheV3'
]);
function activeAccountUsername(){
  try{
    const acct=local();
    return String(acct?.username||localStorage.getItem('cosmicCurrentUserV1')||'').normalize('NFC').trim();
  }catch(_){return '';}
}
function isEmptyProfileJson(raw){
  try{
    const p=JSON.parse(raw);
    if(!p||typeof p!=='object'||Array.isArray(p))return false;
    const favs=Array.isArray(p.favorites)?p.favorites.length:0;
    const rec=Array.isArray(p.recent)?p.recent.length:0;
    const notes=p.notes&&typeof p.notes==='object'?Object.keys(p.notes).length:0;
    const stats=p.stats&&typeof p.stats==='object'?Object.keys(p.stats).length:0;
    const backlog=p.backlog&&typeof p.backlog==='object'?Object.keys(p.backlog).length:0;
    return !favs&&!rec&&!notes&&!stats&&!backlog&&!p.starlightUnlocked;
  }catch(_){return false;}
}
function belongsToOtherAccount(key,activeKey){
  if(key.startsWith(MANAGED_SAVE_PREFIX))return !activeKey||!key.startsWith(MANAGED_SAVE_PREFIX+encodeURIComponent(activeKey)+':');
  if(!activeKey)return false;
  if(key.startsWith('cosmicProfile:')){
    const owner=key.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase();
    return !!owner&&owner!==activeKey;
  }
  for(const prefix of ['cosmicHubActivityIndexV1:','cosmicHubRecentV1:','cosmicHubActivitySummaryV1:','cosmicHubActivityMigrationV2:','cosmicHubActivityV1:']){
    if(key.startsWith(prefix)){
      const rawScope=key.slice(prefix.length).split(':')[0]||'';
      let scope=rawScope;
      try{scope=decodeURIComponent(rawScope);}catch(_){}
      scope=scope.normalize('NFC').trim().toLowerCase();
      return !!scope&&scope!==activeKey;
    }
  }
  return false;
}
function snapshotLocal(){
  const out={};
  const account=local();
  const canUseSlots=!!(account.username&&account.account_token);
  const activeKey=activeAccountUsername().toLowerCase();
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(!k||TRANSIENT_LOCAL_KEYS.has(k)||k.startsWith('cosmicCloudSync'))continue;
    if(!canUseSlots&&k.startsWith(MANAGED_SAVE_PREFIX)||belongsToOtherAccount(k,activeKey))continue;
    try{
      const v=localStorage.getItem(k);
      if(v===null)continue;
      out[k]=v;
    }catch(_){}
  }
  return out;
}
function applySnapshot(bundle,{includeGuest=false}={}){
  const result={applied:0,failed:[]};
  if(!bundle||typeof bundle!=='object'||Array.isArray(bundle))return result;
  const activeUser=activeAccountUsername();
  const activeLower=activeUser.toLowerCase();
  const account=local();
  const canUseSlots=!!(account.username&&account.account_token);
  let matchedCaseProfileValue=null;
  let hasExactActiveProfile=false;
  const activeProfileKey=activeUser?'cosmicProfile:'+activeUser:'';
  Object.entries(bundle).forEach(([k,v])=>{
    const guestImport=includeGuest&&k.toLowerCase()==='cosmicprofile:guest';
    if(TRANSIENT_LOCAL_KEYS.has(k)||k.startsWith('cosmicCloudSync')||(!canUseSlots&&k.startsWith(MANAGED_SAVE_PREFIX))||(!guestImport&&belongsToOtherAccount(k,activeLower)))return;
    if(activeUser&&k.startsWith('cosmicProfile:')){
      const owner=k.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase();
      if(k===activeProfileKey)hasExactActiveProfile=true;
      else if(owner===activeLower)matchedCaseProfileValue=String(v);
    }
    try{localStorage.setItem(k,String(v));result.applied++}catch(_){result.failed.push(k)}
  });
  if(activeProfileKey&&!hasExactActiveProfile&&matchedCaseProfileValue!==null){
    try{localStorage.setItem(activeProfileKey,matchedCaseProfileValue);result.applied++}catch(_){result.failed.push(activeProfileKey)}
  }
  return result;
}
function hasGameProgress(key,value){
  if(!value)return false;
  try{
    const game=JSON.parse(value);
    if(!game||typeof game!=='object'||Array.isArray(game))return true;
    const hasEntries=field=>!!field&&Object.keys(field).length>0;
    if(key==='cosmicNoKrillionV1')return hasEntries(game.runs)||Number(game.practiceBest)>0;
    return hasEntries(game.daily)||hasEntries(game.ach)||hasEntries(game.modes)||hasEntries(game.log?.found)||
      !!game.player||Number(game.practice?.played)>0||Number(game.endless?.best)>0||game.endless?.runs?.length>0;
  }catch(_){return true;} // Unknown save bytes should never be overwritten automatically.
}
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

function compactBundleForUpload(bundle){
  const copy={...(bundle||{})};
  const byteSize=obj=>{try{return new TextEncoder().encode(JSON.stringify(obj)).byteLength;}catch(_){return JSON.stringify(obj).length;}};
  const SOFT_LIMIT=580*1024;
  const HARD_LIMIT=3*1024*1024;
  if(byteSize(copy)<=SOFT_LIMIT)return copy;
  for(const k of Object.keys(copy)){
    if(k.startsWith('cosmic-bg-image')||k.startsWith('cosmic-music-custom')||k.startsWith('cosmic-music-data')||k==='cosmicHubV1'){
      delete copy[k];
      if(byteSize(copy)<=SOFT_LIMIT)return copy;
    }
  }
  for(const k of Object.keys(copy)){
    const v=String(copy[k]||'');
    if(v.length>32*1024&&/^data:(?:image|audio|video)\//i.test(v)){
      delete copy[k];
      if(byteSize(copy)<=SOFT_LIMIT)return copy;
    }
  }
  if(byteSize(copy)<=2.6*1024*1024)return copy;
  for(const k of Object.keys(copy)){
    if(k==='savedata_cache'||k==='cosmicExtensionsV1'||k.startsWith('cosmicOffline')){
      delete copy[k];
      if(byteSize(copy)<=2.6*1024*1024)return copy;
    }
  }
  if(byteSize(copy)>HARD_LIMIT){
    for(const k of Object.keys(copy)){
      if(!k.startsWith('cosmicProfile:'))continue;
      try{
        const p=JSON.parse(copy[k]);
        if(p&&typeof p==='object'&&p.stats&&typeof p.stats==='object'&&!Array.isArray(p.stats)){
          const topStats=Object.entries(p.stats)
            .sort((a,b)=>(Number(b[1]?.lastOpened||b[1]?.lastPlayed||0)-Number(a[1]?.lastOpened||a[1]?.lastPlayed||0))||(Number(b[1]?.opens||0)-Number(a[1]?.opens||0)))
            .slice(0,150);
          p.stats=Object.fromEntries(topStats);
          copy[k]=JSON.stringify(p);
        }
      }catch(_){}
    }
  }
  return copy;
}

function mergeStatEntry(a,b){
  const x=a&&typeof a==='object'&&!Array.isArray(a)?a:{};
  const y=b&&typeof b==='object'&&!Array.isArray(b)?b:{};
  const mergeByDay=(da,db)=>{
    const out={...(da&&typeof da==='object'?da:{})};
    for(const [day,val] of Object.entries(db&&typeof db==='object'?db:{})){
      out[day]=Math.max(Number(out[day])||0,Number(val)||0);
    }
    return out;
  };
  const out={
    ...y,...x,
    opens:Math.max(Number(x.opens)||0,Number(y.opens)||0),
    sessions:Math.max(Number(x.sessions)||0,Number(y.sessions)||0),
    playtime:Math.max(Number(x.playtime)||0,Number(y.playtime)||0),
    lastPlayed:Math.max(Number(x.lastPlayed)||0,Number(y.lastPlayed)||0),
    lastOpened:Math.max(Number(x.lastOpened)||0,Number(y.lastOpened)||0)
  };
  if(x.playtimeByDay||y.playtimeByDay)out.playtimeByDay=mergeByDay(x.playtimeByDay,y.playtimeByDay);
  if(x.sessionsByDay||y.sessionsByDay)out.sessionsByDay=mergeByDay(x.sessionsByDay,y.sessionsByDay);
  const hx=Number(x.highScore),hy=Number(y.highScore);
  if(Number.isFinite(hx)&&Number.isFinite(hy))out.highScore=String(Math.max(hx,hy));
  else if(x.highScore!==undefined&&x.highScore!=='')out.highScore=x.highScore;
  else if(y.highScore!==undefined&&y.highScore!=='')out.highScore=y.highScore;
  if(!out.lastScore&&y.lastScore)out.lastScore=y.lastScore;
  return out;
}

function mergeProfileJson(localRaw,remoteRaw){
  let lp=null,rp=null;
  try{lp=JSON.parse(localRaw);}catch(_){}
  try{rp=JSON.parse(remoteRaw);}catch(_){}
  if(!lp||typeof lp!=='object'||Array.isArray(lp))return remoteRaw;
  if(!rp||typeof rp!=='object'||Array.isArray(rp))return localRaw;
  const favSet=new Set();
  const favorites=[];
  for(const id of [...(Array.isArray(lp.favorites)?lp.favorites:[]),...(Array.isArray(rp.favorites)?rp.favorites:[])]){
    if(typeof id==='string'&&id&&!favSet.has(id)){favSet.add(id);favorites.push(id);}
  }
  const recSet=new Set();
  const recent=[];
  for(const id of [...(Array.isArray(lp.recent)?lp.recent:[]),...(Array.isArray(rp.recent)?rp.recent:[])]){
    if(typeof id==='string'&&id&&!recSet.has(id)){recSet.add(id);recent.push(id);}
  }
  const notes={...(rp.notes&&typeof rp.notes==='object'?rp.notes:{})};
  for(const [k,v] of Object.entries(lp.notes&&typeof lp.notes==='object'?lp.notes:{})){
    if(String(v||'').trim()||!notes[k])notes[k]=v;
  }
  const backlog={...(rp.backlog&&typeof rp.backlog==='object'?rp.backlog:{})};
  for(const [k,v] of Object.entries(lp.backlog&&typeof lp.backlog==='object'?lp.backlog:{})){
    const prev=backlog[k];
    if(!prev||(Number(v?.updatedAt)||0)>=(Number(prev?.updatedAt)||0))backlog[k]=v;
  }
  const stats={...(rp.stats&&typeof rp.stats==='object'?rp.stats:{})};
  for(const [k,v] of Object.entries(lp.stats&&typeof lp.stats==='object'?lp.stats:{})){
    stats[k]=stats[k]?mergeStatEntry(v,stats[k]):v;
  }
  const merged={
    ...rp,...lp,
    favorites,
    recent:recent.slice(0,16),
    notes,
    backlog,
    stats,
    starlightUnlocked:Boolean(lp.starlightUnlocked||rp.starlightUnlocked)
  };
  return JSON.stringify(merged);
}

function mergeSnapshots(localBundle,remoteBundle,username){
  const merged={...(remoteBundle&&typeof remoteBundle==='object'?remoteBundle:{})};
  const lower=String(username||'').normalize('NFC').trim().toLowerCase();
  const remoteProfileKey=Object.keys(merged).find(k=>k.startsWith('cosmicProfile:')&&k.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase()===lower);
  for(const [k,v] of Object.entries(localBundle||{})){
    if(k.startsWith('cosmicProfile:')&&k.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase()===lower){
      const baseRemote=merged[k]??(remoteProfileKey?merged[remoteProfileKey]:undefined);
      merged[k]=baseRemote!==undefined?mergeProfileJson(v,baseRemote):v;
      continue;
    }
    if(k.startsWith('cosmicHubActivityIndexV1:')||k.startsWith('cosmicHubRecentV1:')){
      try{
        const la=JSON.parse(v),ra=merged[k]?JSON.parse(merged[k]):[];
        if(Array.isArray(la)&&Array.isArray(ra)){
          const seen=new Set(),combined=[];
          for(const item of [...la,...ra]){const s=String(item);if(!seen.has(s)){seen.add(s);combined.push(s);}}
          merged[k]=JSON.stringify(k.startsWith('cosmicHubRecentV1:')?combined.slice(0,16):combined);
          continue;
        }
      }catch(_){}
    }
    if(k.startsWith('cosmicHubActivityV1:')&&merged[k]){
      try{
        merged[k]=JSON.stringify(mergeStatEntry(JSON.parse(v),JSON.parse(merged[k])));
        continue;
      }catch(_){}
    }
    if(k.startsWith('cosmicHubActivitySummaryV1:')&&merged[k]){
      try{
        const ls=JSON.parse(v),rs=JSON.parse(merged[k]);
        merged[k]=JSON.stringify({totalOpens:Math.max(Number(ls?.totalOpens)||0,Number(rs?.totalOpens)||0)});
        continue;
      }catch(_){}
    }
    merged[k]=v;
  }
  return compactBundleForUpload(merged);
}

let activeSyncPromise=null;
let queuedSyncPromise=null;
let pendingScheduledTimer=0;

function isCurrentAccount(account){
  const current=local();
  return current.username===account.username&&current.account_token===account.account_token;
}
// Every first-party feature can use the same account-bound JSON slot. The
// feature owns the schema and decides what progress is safe to serialize.
function openSaveSlot(surface,slot='main',{schema=1}={}){
  const identifier=/^[a-z][a-z0-9-]{0,47}$/;
  if(!identifier.test(surface)||!identifier.test(slot)||!Number.isSafeInteger(schema)||schema<1)throw new TypeError('Invalid Cosmic save slot');
  const account=local();
  if(!account.username||!account.account_token)return null;
  const scope=activeAccountUsername().toLowerCase();
  const key=MANAGED_SAVE_PREFIX+encodeURIComponent(scope)+':'+surface+':'+slot;
  const assertAccount=()=>{if(!isCurrentAccount(account))throw new Error('account-changed');};
  let observed;
  function decode(raw){
    if(raw===null)return null;
    const saved=JSON.parse(raw);
    if(!saved||saved.schema!==schema||!Object.hasOwn(saved,'data'))throw new Error('unsupported-save-schema');
    return saved.data;
  }
  return Object.freeze({
    read(){assertAccount();observed=localStorage.getItem(key);return decode(observed);},
    write(data){
      assertAccount();
      const present=localStorage.getItem(key);
      if(observed===undefined)throw new Error('read-save-before-writing');
      if(present!==observed)throw new Error('save-changed-since-read');
      decode(present); // Never overwrite a newer or unrecognized schema.
      const encoded=JSON.stringify({schema,data});
      if(!Object.hasOwn(JSON.parse(encoded),'data'))throw new TypeError('Save data must be JSON');
      if(new TextEncoder().encode(encoded).byteLength>MAX_SAVE_BYTES)throw new RangeError('Cosmic save exceeds the slot limit');
      if(encoded===present)return false;
      localStorage.setItem(key,encoded);
      observed=encoded;
      scheduleSync();
      return true;
    }
  });
}
const saveSlotKeys=bundle=>Object.keys(bundle||{}).filter(key=>key.startsWith(MANAGED_SAVE_PREFIX));
const legacySaveHash=bundle=>snapshotHash(Object.fromEntries(Object.entries(bundle||{}).filter(([key])=>!key.startsWith(MANAGED_SAVE_PREFIX))));
const slotHash=value=>snapshotHash({value});
async function makeSyncBaseline(bundle,syncedAt,localHash){
  const result={syncedAt,localHash};
  const keys=saveSlotKeys(bundle);
  if(keys.length<=MAX_SLOT_BASELINE){
    result.legacyHash=await legacySaveHash(bundle);
    result.slotHashes=Object.fromEntries(await Promise.all(keys.map(async key=>[key,await slotHash(bundle[key])])));
  }
  return result;
}
async function reconcileManagedSlots(localBundle,remoteBundle,meta,scope){
  if(!meta.slotHashes||!meta.legacyHash)return null;
  const localKeys=saveSlotKeys(localBundle),remoteKeys=saveSlotKeys(remoteBundle);
  if(!localKeys.length&&!remoteKeys.length)return null;
  const keys=new Set([...localKeys,...remoteKeys,...Object.keys(meta.slotHashes)]);
  if(keys.size>MAX_SLOT_BASELINE||[...keys].some(key=>!key.startsWith(MANAGED_SAVE_PREFIX)||belongsToOtherAccount(key,scope)))return null;
  const cloudLegacy=await legacySaveHash(remoteBundle);
  if(cloudLegacy!==meta.legacyHash&&cloudLegacy!==await legacySaveHash(localBundle))return null;
  const merged={...localBundle};
  const pulled=Object.create(null);
  for(const key of keys){
    const here=localBundle[key],there=remoteBundle[key];
    if(here===there)continue;
    const prior=meta.slotHashes[key];
    // A missing slot is not an instruction to delete an established save.
    if(prior&&(here===undefined||there===undefined))return null;
    if(here===undefined||prior&&await slotHash(here)===prior){
      merged[key]=there;
      pulled[key]=there;
    }else if(there!==undefined&&(!prior||await slotHash(there)!==prior))return null;
  }
  return {merged,pulled};
}
async function runSyncOnce(){
  const p=local();
  if(!p.username||!p.account_token)throw new Error('Log in to your Cloud Account first.');
  const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username),{headers:{Authorization:'Bearer '+p.account_token}});
  if(!isCurrentAccount(p))return {direction:'skipped'};
  const remote=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
  const scope=activeAccountUsername().toLowerCase();
  const remoteBundle=remote.syncBundle&&typeof remote.syncBundle==='object'&&!Array.isArray(remote.syncBundle)
    ?Object.fromEntries(Object.entries(remote.syncBundle).filter(([key])=>!TRANSIENT_LOCAL_KEYS.has(key)&&!key.startsWith('cosmicCloudSync')&&!belongsToOtherAccount(key,scope))):null;
  const localBundle=snapshotLocal();
  const remoteHasData=!!remoteBundle&&Object.keys(remoteBundle).length>0;
  const localHasData=Object.keys(localBundle).length>0;
  const meta=readSyncMeta(p.username);
  const remoteAt=Number(remote.syncUpdatedAt||0);
  const syncedAt=Number(meta.syncedAt||0);
  const localHash=await snapshotHash(localBundle);
  if(!isCurrentAccount(p))return {direction:'skipped'};
  const baselineHash=String(meta.localHash||'');
  // A newer Cloud snapshot must not replace this browser's newer/unknown local
  // state. Older clients have no baseline hash, so treat their local data as
  // changed until a successful sync establishes one.
  const localChanged=localHasData&&(!baselineHash||baselineHash!==localHash);
  const matchesOrAdds=remoteHasData&&Object.keys(remoteBundle).every(key=>{
    let localKey=key;
    if(!Object.hasOwn(localBundle,key)&&key.startsWith('cosmicProfile:')){
      localKey=Object.keys(localBundle).find(candidate=>candidate.startsWith('cosmicProfile:')&&candidate.normalize('NFC').toLowerCase()===key.normalize('NFC').toLowerCase())||key;
    }
    return !Object.hasOwn(localBundle,localKey)||localBundle[localKey]===remoteBundle[key]||
      GAME_SAVE_KEYS.has(localKey)&&!hasGameProgress(localKey,localBundle[localKey]);
  });
  const freshDeviceCanRestore=syncedAt===0&&matchesOrAdds;
  // Do not auto-merge unknown app/game blobs on reconnect. The few structured
  // profile data families that mergeSnapshots knows how to combine are safe.
  const conflictsWithGameSave=other=>Object.keys(localBundle).some(key=>other&&Object.hasOwn(other,key)&&other[key]!==localBundle[key]&&
    !/^(?:cosmicProfile:|cosmicHub(?:Recent|Activity(?:Index|Summary)?)V1:)/.test(key));
  let reconciled=null;
  if(remoteHasData&&localHasData&&remoteAt>syncedAt&&localChanged&&!freshDeviceCanRestore){
    reconciled=await reconcileManagedSlots(localBundle,remoteBundle,meta,scope);
    if(!isCurrentAccount(p))return {direction:'skipped'};
    if(!reconciled)return {direction:'conflict',updatedAt:remoteAt,localPreserved:true,cloudPreserved:true,gameSaveConflict:conflictsWithGameSave(remoteBundle)};
  }
  // Download into an empty browser, a fresh browser without conflicting keys,
  // or a browser whose snapshot still matches its acknowledged baseline.
  if(!reconciled&&remoteHasData&&(!localHasData||freshDeviceCanRestore||remoteAt>syncedAt)){
    // Mounted first-party apps and games may keep a copy of their save in
    // memory. Restore before launch, never underneath the running iframe.
    if(window.__COSMIC_SAVE_SURFACE_MOUNTED__&&Object.keys(remoteBundle).some(key=>remoteBundle[key]!==localBundle[key])){
      return {direction:'deferred',updatedAt:remoteAt};
    }
    // A game or another tab may have written while the local hash was in flight.
    const latest=snapshotLocal();
    if(Object.keys(latest).length!==Object.keys(localBundle).length||Object.keys(latest).some(key=>latest[key]!==localBundle[key])){
      return {direction:'conflict',updatedAt:remoteAt,localPreserved:true,cloudPreserved:true,gameSaveConflict:true};
    }
    const restored=applySnapshot(remoteBundle);
    if(restored.failed.length)throw new Error('local-storage-write-failed');
    const restoredBundle=snapshotLocal();
    // A fresh browser can restore disjoint Cloud keys without marking its
    // own new slots as already uploaded.
    const pending=saveSlotKeys(restoredBundle).filter(key=>!Object.hasOwn(remoteBundle,key));
    const acknowledged={...restoredBundle};
    for(const key of pending)delete acknowledged[key];
    const baseline=await makeSyncBaseline(acknowledged,remoteAt,await snapshotHash(acknowledged));
    if(!isCurrentAccount(p))return {direction:'skipped'};
    writeSyncMeta(p.username,baseline);
    if(pending.length)scheduleSync();
    await recordSyncAchievement();
    try{window.dispatchEvent(new Event('cosmic-cloud-sync-complete'));}catch(_){}
    return {direction:'download',updatedAt:remoteAt};
  }
  if(!localHasData)return {direction:'noop',updatedAt:remoteAt};
  if(remoteHasData&&syncedAt>0&&syncedAt>=remoteAt&&baselineHash&&baselineHash===localHash){
    return {direction:'noop',updatedAt:remoteAt};
  }

  const uploadBundle=compactBundleForUpload(reconciled?.merged||localBundle);
  const uploadHash=uploadBundle===localBundle?localHash:await snapshotHash(uploadBundle);
  if(!isCurrentAccount(p))return {direction:'skipped'};
  const now=Math.max(Date.now(),remoteAt+1);
  const saved=await requestJson(API+'/api/cosmic-profile',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:p.username,account_token:p.account_token,profile:{...remote,syncBundle:uploadBundle,syncUpdatedAt:now,syncBaseUpdatedAt:remoteAt}})
  });
  if(!isCurrentAccount(p))return {direction:'skipped'};
  const accepted=saved.profile&&typeof saved.profile==='object'&&!Array.isArray(saved.profile)?saved.profile:null;
  const acceptedAt=Number(accepted?.syncUpdatedAt||0);
  // The Worker detected a concurrent Cloud write. Keep the current browser
  // snapshot untouched; the server still retains the newer Cloud snapshot.
  if(saved.syncConflict){
    return {direction:'conflict',updatedAt:acceptedAt||remoteAt,localPreserved:true,cloudPreserved:true,gameSaveConflict:!accepted||conflictsWithGameSave(accepted.syncBundle)};
  }
  const confirmedBundle=accepted?.syncBundle||uploadBundle;
  const incomingSlots=Object.fromEntries(saveSlotKeys(confirmedBundle)
    .filter(key=>confirmedBundle[key]!==localBundle[key]&&(!Object.hasOwn(uploadBundle,key)||Object.hasOwn(reconciled?.pulled||{},key)))
    .map(key=>[key,confirmedBundle[key]]));
  // A racing runtime write to an incoming slot is a real conflict. Keep both
  // copies, and don't acknowledge the newer Cloud baseline on this device.
  const latest=snapshotLocal();
  if(Object.keys(incomingSlots).some(key=>latest[key]!==localBundle[key])){
    return {direction:'conflict',updatedAt:acceptedAt||now,localPreserved:true,cloudPreserved:true,gameSaveConflict:true};
  }
  if(applySnapshot(incomingSlots).failed.length)throw new Error('local-storage-write-failed');
  const baseline=await makeSyncBaseline(confirmedBundle,acceptedAt||now,confirmedBundle===uploadBundle?uploadHash:await snapshotHash(confirmedBundle));
  if(!isCurrentAccount(p))return {direction:'skipped'};
  writeSyncMeta(p.username,baseline);
  if(Object.keys(incomingSlots).length)try{window.dispatchEvent(new Event('cosmic-cloud-sync-complete'));}catch(_){}
  await recordSyncAchievement();
  return {direction:'upload',updatedAt:acceptedAt||now};
}

function sync(){
  if(activeSyncPromise){
    // Coalesce a burst, but perform one trailing pass: local state may change
    // while the active snapshot is in flight. The trailing pass stays tracked
    // too, so later callers cannot accidentally start overlapping writes.
    if(!queuedSyncPromise){
      const previous=activeSyncPromise;
      const startNext=()=>{
        if(queuedSyncPromise===next)queuedSyncPromise=null;
        return runSyncOnce();
      };
      const next=previous.then(startNext,startNext);
      activeSyncPromise=next;
      queuedSyncPromise=next;
      void next.then(()=>{if(activeSyncPromise===next)activeSyncPromise=null;},()=>{if(activeSyncPromise===next)activeSyncPromise=null;});
    }
    return queuedSyncPromise;
  }
  const run=runSyncOnce();
  activeSyncPromise=run;
  return run.finally(()=>{if(activeSyncPromise===run)activeSyncPromise=null;});
}

// Only the launcher invokes this for same-origin content. Never pass a token
// through an iframe URL or use an external app/game as a Cloud endpoint.
async function hydrateForLaunch(){
  const account=local();
  if(!account.username||!account.account_token||typeof navigator!=='undefined'&&navigator.onLine===false)return true;
  try{
    const result=await sync();
    if(result?.direction==='conflict'&&isCurrentAccount(account))showConflictBanner();
  }catch(error){
    if(error?.status===401||error?.status===403)return false;
    // An outage must not prevent a legitimate offline/local launch.
  }
  return isCurrentAccount(account);
}

const OFFLINE_PENDING_PREFIX='cosmicCloudSyncPendingOfflineV1:';
function offlinePendingKey(username){
  const u=String(username||local().username||'').trim().toLowerCase();
  return u?OFFLINE_PENDING_PREFIX+u:'';
}
function hasOfflinePendingSync(username){
  const key=offlinePendingKey(username);
  if(!key)return false;
  try{return localStorage.getItem(key)==='1';}catch(_){return false;}
}
function markOfflineProgressDirty(username){
  const key=offlinePendingKey(username);
  if(!key)return false;
  try{localStorage.setItem(key,'1');return true;}catch(_){return false;}
}
function clearOfflineProgressDirty(username){
  const key=offlinePendingKey(username);
  if(!key)return;
  try{localStorage.removeItem(key);}catch(_){}
}
async function flushOfflineSync(){
  const p=local();
  if(!p.username||!p.account_token)return {direction:'skipped'};
  if(typeof navigator!=='undefined'&&navigator.onLine===false){
    markOfflineProgressDirty(p.username);
    return {direction:'offline-queued'};
  }
  if(!hasOfflinePendingSync(p.username)){
    return {direction:'noop'};
  }
  const result=await sync();
  if(!isCurrentAccount(p))return {direction:'skipped'};
  if(result?.direction==='conflict'){
    if(result.gameSaveConflict){showConflictBanner();return result;}
    const merged=await resolveConflict('merge');
    clearOfflineProgressDirty(p.username);
    return {direction:'merged',merged};
  }
  if(result?.direction==='upload'||result?.direction==='download'||result?.direction==='noop'){
    clearOfflineProgressDirty(p.username);
  }
  return result;
}
function scheduleSync(delayMs=1500){
  const p=local();
  if(!p.username||!p.account_token)return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false){
    markOfflineProgressDirty(p.username);
    return;
  }
  if(pendingScheduledTimer)clearTimeout(pendingScheduledTimer);
  pendingScheduledTimer=setTimeout(()=>{
    pendingScheduledTimer=0;
    const current=local();
    if(!isCurrentAccount(p))return;
    if(typeof navigator!=='undefined'&&navigator.onLine===false){
      markOfflineProgressDirty(current.username);
      return;
    }
    sync().then(result=>{
      if(!isCurrentAccount(current))return;
      if(result?.direction==='upload'||result?.direction==='download'||result?.direction==='noop'){
        clearOfflineProgressDirty(current.username);
      }else if(result?.direction==='conflict'){
        if(hasOfflinePendingSync(current.username)&&!result.gameSaveConflict){
          void resolveConflict('merge').then(()=>clearOfflineProgressDirty(current.username)).catch(()=>{
            try{window.dispatchEvent(new Event('cosmic-cloud-sync-conflict'));}catch(_){}
            showConflictBanner();
          });
          return;
        }
        try{window.dispatchEvent(new Event('cosmic-cloud-sync-conflict'));}catch(_){}
        showConflictBanner();
      }
    }).catch(()=>{markOfflineProgressDirty(current.username);});
  },Math.max(150,Number(delayMs)||1500));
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
  const d=await requestJson(API+'/api/cosmic-profile?username='+encodeURIComponent(p.username),{headers:{Authorization:'Bearer '+p.account_token}});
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
  if(!['keep-local','use-cloud','merge'].includes(choice))throw new Error('Choose Keep this device, Use Cloud, or Merge both.');
  const p=local();
  if(!p.username||!p.account_token)throw new Error('Log in to your Cloud Account first.');
  const review=details&&typeof details==='object'?details:await inspectConflict();
  if(!isCurrentAccount(p)||review.username&&review.username!==p.username)throw new Error('account-changed');
  const expectedAt=Number(review.cloudUpdatedAt||0);
  if(choice==='merge'){
    const mergedBundle=mergeSnapshots(review.localBundle||snapshotLocal(),review.cloudBundle||{},p.username);
    const applyResult=applySnapshot(mergedBundle);
    if(applyResult.failed.length)throw new Error('Browser storage could not apply the merged save. Free storage space and retry.');
    const body={username:p.username,account_token:p.account_token,choice:'keep-local',expected_updated_at:expectedAt,local_bundle:mergedBundle};
    const d=await requestJson(API+'/api/cosmic-profile/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const profile=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
    const bundle=snapshotLocal();
    const updatedAt=Number(profile.syncUpdatedAt||d.resolved_at||expectedAt);
    const baseline=await makeSyncBaseline(bundle,updatedAt,await snapshotHash(bundle));
    if(!isCurrentAccount(p))throw new Error('account-changed');
    writeSyncMeta(p.username,baseline);
    try{window.dispatchEvent(new Event('cosmic-cloud-sync-resolved'));}catch(_){}
    try{window.dispatchEvent(new Event('cosmic-cloud-sync-complete'));}catch(_){}
    return {choice:'merge',updatedAt,localPreserved:true,cloudPreserved:true};
  }
  const body={username:p.username,account_token:p.account_token,choice,expected_updated_at:expectedAt};
  if(choice==='keep-local')body.local_bundle=compactBundleForUpload(snapshotLocal());
  const d=await requestJson(API+'/api/cosmic-profile/resolve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const profile=d.profile&&typeof d.profile==='object'&&!Array.isArray(d.profile)?d.profile:{};
  if(!isCurrentAccount(p))throw new Error('account-changed');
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
        if(protectedKeys.has(key)||TRANSIENT_LOCAL_KEYS.has(key)||key.startsWith('cosmicCloudSync')||belongsToOtherAccount(key,activeAccountUsername().toLowerCase())||originalKeys.has(key))continue;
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
  const bundle=snapshotLocal();
  const updatedAt=Number(profile.syncUpdatedAt||d.resolved_at||expectedAt);
  const baseline=await makeSyncBaseline(bundle,updatedAt,await snapshotHash(bundle));
  if(!isCurrentAccount(p))throw new Error('account-changed');
  writeSyncMeta(p.username,baseline);
  try{window.dispatchEvent(new Event('cosmic-cloud-sync-resolved'));}catch(_){}
  try{window.dispatchEvent(new Event('cosmic-cloud-sync-complete'));}catch(_){}
  return {choice,updatedAt,localPreserved:choice==='keep-local'||Number(review.localOnlyCount)>0,cloudPreserved:true};
}
function friendlySyncError(err){
  const code=String(err?.message||err||'');
  const map={
    'snapshot-too-large':'Your local browser snapshot is larger than Cosmic Cloud allows. Try removing large uploaded media in Settings or choose Use Cloud.',
    'invalid-snapshot-key':'A local browser item exceeded the allowed Cloud sync size. Try clearing large custom media in Settings and retry.',
    'sync-conflict-changed':'Cosmic Cloud was updated in another session just now. Retrying with the latest snapshot…',
    'unauthorized':'Your Cosmic Cloud session expired. Sign out and sign back in to continue syncing.',
    'account-service-unavailable':'Cosmic Cloud could not be reached. Check your connection and try again.',
    'account-request-timeout':'Cosmic Cloud took too long to respond. Please try again.',
    'cosmic-cloud-unavailable':'Cosmic Cloud is temporarily unavailable. Please try again in a moment.'
  };
  return map[code]||code||'Could not finish Cloud sync.';
}
function showConflictBanner(){
  if(typeof document==='undefined'||!document.body)return;
  if(/\/cosmic-features(?:\.html)?$/i.test(location.pathname||''))return;
  if(document.getElementById('cosmic-cloud-conflict-banner'))return;
  const bar=document.createElement('aside');
  bar.id='cosmic-cloud-conflict-banner';
  bar.setAttribute('role','dialog');
  bar.setAttribute('aria-label','Cosmic Cloud sync choice');
  bar.style.cssText='position:fixed;right:14px;bottom:56px;z-index:2147483645;width:min(380px,92vw);padding:14px 16px;border:1px solid #2dccff;border-radius:14px;background:#07151f;color:#eefaff;font:13px/1.45 system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.6)';
  const title=document.createElement('strong');
  title.textContent='Cosmic Cloud has progress from another session';
  title.style.cssText='display:block;color:#8be9ff;margin-bottom:6px';
  const copy=document.createElement('p');
  copy.textContent='Merge combines favorites, recent games, and stats. It keeps this browser’s copy when a game save differs.';
  copy.style.cssText='margin:0 0 10px;color:#c2d7e2';
  const statusEl=document.createElement('p');
  statusEl.style.cssText='margin:0 0 8px;color:#ffd099;font-size:12px;display:none';
  const row=document.createElement('div');
  row.style.cssText='display:flex;gap:6px;flex-wrap:wrap';
  const mkBtn=(label,primary)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=label;
    btn.style.cssText=primary
      ?'border:1px solid #2dccff;border-radius:8px;padding:7px 10px;background:#2dccff;color:#031721;font-weight:800;cursor:pointer'
      :'border:1px solid #2c5b6f;border-radius:8px;padding:7px 10px;background:#0c2330;color:#d6f4ff;font-weight:700;cursor:pointer';
    return btn;
  };
  const mergeBtn=mkBtn('Merge Both',true);
  const cloudBtn=mkBtn('Use Cloud',false);
  const localBtn=mkBtn('Keep Browser',false);
  const dismissBtn=mkBtn('Dismiss',false);
  const choose=async choice=>{
    [mergeBtn,cloudBtn,localBtn,dismissBtn].forEach(b=>{b.disabled=true;});
    statusEl.style.display='block';
    statusEl.textContent='Syncing Cosmic Cloud…';
    try{
      const detail=await inspectConflict();
      await resolveConflict(choice,detail);
      bar.remove();
    }catch(err){
      if(err?.message==='sync-conflict-changed'){
        try{
          const freshDetail=await inspectConflict();
          await resolveConflict(choice,freshDetail);
          bar.remove();
          return;
        }catch(retryErr){
          statusEl.textContent=friendlySyncError(retryErr);
        }
      }else{
        statusEl.textContent=friendlySyncError(err);
      }
      [mergeBtn,cloudBtn,localBtn,dismissBtn].forEach(b=>{b.disabled=false;});
    }
  };
  mergeBtn.onclick=()=>choose('merge');
  cloudBtn.onclick=()=>choose('use-cloud');
  localBtn.onclick=()=>choose('keep-local');
  dismissBtn.onclick=()=>bar.remove();
  row.append(mergeBtn,cloudBtn,localBtn,dismissBtn);
  bar.append(title,copy,statusEl,row);
  document.body.appendChild(bar);
}
async function syncAfterAuthentication(){
  try{
    const result=await sync();
    if(result?.direction==='skipped')return result;
    const eventName=result?.direction==='conflict'?'cosmic-cloud-sync-conflict':'cosmic-cloud-sync-complete';
    try{window.dispatchEvent(new Event(eventName));}catch(_){}
    if(result?.direction==='conflict')showConflictBanner();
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
  const bundle={};
  const mergeRecord=(record)=>{
    if(!record||typeof record!=='object'||Array.isArray(record))return;
    for(const [k,v] of Object.entries(record)){
      if(!k||TRANSIENT_LOCAL_KEYS.has(k)||k.startsWith('cosmicCloudSync')||v===undefined||v===null)continue;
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
  const result=applySnapshot(bundle,{includeGuest:true});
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
window.addEventListener('cosmic-account-authenticated',()=>{
  if(hasOfflinePendingSync())void flushOfflineSync().catch(()=>{});
});
// Once the opener starts the cloak, its frame owns verification and sync.
function cloakOwnsSync(){return window.__COSMIC_ENTRY_CLOAK_HANDLED__===true&&window.top===window;}
window.addEventListener('online',()=>{
  if(!cloakOwnsSync())void flushOfflineSync().catch(()=>{});
});
if(typeof document!=='undefined'){
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'&&!cloakOwnsSync()){
      const p=local();
      if(p.username&&p.account_token)void sync().catch(()=>{});
    }
  });
}
// Embedded same-origin apps and games write localStorage from another
// document. Schedule a save right away instead of waiting for the minute poll.
window.addEventListener('storage',event=>{
  const key=event.key;
  if(!window.__COSMIC_SAVE_SURFACE_MOUNTED__||!key||TRANSIENT_LOCAL_KEYS.has(key)||key.startsWith('cosmicCloudSync'))return;
  if(event.storageArea===localStorage&&event.newValue!==event.oldValue&&!belongsToOtherAccount(key,activeAccountUsername().toLowerCase()))scheduleSync();
});
window.addEventListener('pagehide',()=>{
  if(cloakOwnsSync())return;
  const p=local();
  if(p.username&&p.account_token)void sync().catch(()=>{});
});
// Visible devices must pull even when their local snapshot is clean; a
// different approved device may have just written a newer version.
let lastAutomaticCheck=Date.now();
function checkForProgress({resuming=false}={}){
  if(cloakOwnsSync())return;
  const p=local();
  if(!p.username||!p.account_token)return;
  if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
  if(resuming&&Date.now()-lastAutomaticCheck<RESUME_SYNC_MIN_MS)return;
  lastAutomaticCheck=Date.now();
  void sync().then(result=>{
    if(result?.direction==='conflict'&&isCurrentAccount(p))showConflictBanner();
  }).catch(()=>{});
}
if(typeof document!=='undefined'){
  setInterval(()=>{
    if(document.visibilityState==='visible')checkForProgress();
  },ACTIVE_SYNC_INTERVAL_MS);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')checkForProgress({resuming:true});
  });
}
window.addEventListener('online',()=>checkForProgress({resuming:true}));
if(window.__COSMIC_ACCOUNT_AUTHENTICATED__===true){
  void syncAfterAuthentication();
}
window.CosmicCloudProfile={local,reserve,login,setPassword,load,syncActivity,sync,scheduleSync,openSaveSlot,hydrateForLaunch,syncAfterAuthentication,markOfflineProgressDirty,hasOfflinePendingSync,flushOfflineSync,inspectConflict,resolveConflict,showConflictBanner,mergeSnapshots,snapshotLocal,applySnapshot,hashSnapshot:snapshotHash,api:API,profileSchemaVersion:PROFILE_SCHEMA_VERSION,migration:()=>({...profileMigration}),exportLocalData:()=>({format:'cosmic-account-export',version:1,exportedAt:new Date().toISOString(),profileSchemaVersion:PROFILE_SCHEMA_VERSION,data:snapshotLocal()}),importLocalData};
})();