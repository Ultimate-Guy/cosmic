#!/usr/bin/env node
import assert from 'node:assert/strict';

const API=(process.env.COSMIC_API_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const EXPECTED_COMMIT=process.env.COSMIC_EXPECTED_COMMIT||'';
const REQUEST_TIMEOUT_MS=Number(process.env.COSMIC_ACCOUNT_TEST_TIMEOUT_MS||12000);
const report={kind:'cosmic-cloud-account-live-e2e',startedAt:new Date().toISOString(),api:API,expectedCommit:EXPECTED_COMMIT||null,checks:[],cleanup:null};

async function waitForDeployment(){
  if(!EXPECTED_COMMIT)return;
  const deadline=Date.now()+Number(process.env.COSMIC_DEPLOYMENT_WAIT||120000);
  let last=null;
  while(Date.now()<deadline){
    try{
      const r=await fetch(API+'/deployment.json?verify='+encodeURIComponent(EXPECTED_COMMIT)+'&t='+Date.now(),{
        cache:'no-store',headers:{'Cache-Control':'no-cache','Pragma':'no-cache'},signal:AbortSignal.timeout(5000)
      });
      if(r.ok){
        last=await r.json();
        if(last.source_commit===EXPECTED_COMMIT){report.deployedCommit=last.source_commit;return;}
      }
    }catch(_){}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw new Error('Live deployment identity did not match expected commit '+EXPECTED_COMMIT+'; last marker: '+JSON.stringify(last));
}

async function api(path,{method='GET',body,headers={}}={}){
  const response=await fetch(API+path,{
    method,cache:'no-store',signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers:{Origin:API,...(body?{'Content-Type':'application/json'}:{}),...headers},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const contentType=(response.headers.get('content-type')||'').toLowerCase();
  const corsOrigin=response.headers.get('access-control-allow-origin');
  const raw=await response.text();
  let data;
  try{data=JSON.parse(raw)}catch(_){data={raw:raw.slice(0,500)}}
  assert.ok(contentType.includes('application/json'),path+' must return JSON (HTTP '+response.status+'): '+JSON.stringify(data));
  assert.equal(corsOrigin,API,path+' must return the configured CORS origin');
  return {response,data};
}

function check(value,name){assert.ok(value,name);report.checks.push(name)}
const nonce=crypto.randomUUID().replace(/-/g,'').slice(0,14);
const username='cosmic_ci_'+Date.now().toString(36)+'_'+nonce;
const passwordA='CiTest_'+crypto.randomUUID();
const passwordB='CiTest_'+crypto.randomUUID();
let currentToken='';
let currentPassword=passwordA;
let created=false;
let deleted=false;

async function deleteTestAccount(token,password){
  if(!username||!token)return false;
  try{
    const {response,data}=await api('/api/accounts/delete',{method:'POST',body:{username,account_token:token,confirm_username:username,password}});
    if(response.ok&&data.ok===true&&data.deleted===true){deleted=true;return true;}
    return false;
  }catch(_){return false;}
}

try{
  await waitForDeployment();

  // Race two distinct signup submissions for the same temporary name. The
  // winner must succeed; the loser must receive a clean 409/taken response,
  // never a generic 500/fetch failure.
  const signup=await Promise.all([
    api('/api/usernames/reserve',{method:'POST',body:{username,password:passwordA}}),
    api('/api/usernames/reserve',{method:'POST',body:{username,password:passwordB}})
  ]);
  const winners=signup.filter(x=>x.response.ok&&x.data.ok===true&&typeof x.data.account_token==='string');
  const losers=signup.filter(x=>x.response.status===409&&x.data.error==='taken');
  // Register cleanup credentials before asserting so even a failed race test
  // never deliberately leaves a successfully created disposable account behind.
  if(winners.length===1){
    currentToken=winners[0].data.account_token;
    currentPassword=signup[0]===winners[0]?passwordA:passwordB;
    created=true;
  }
  const signupSummary=signup.map(x=>({status:x.response.status,ok:x.data.ok===true,error:x.data.error||null,diagnostic:x.data.diagnostic||null,username:x.data.username||null,tokenIssued:typeof x.data.account_token==='string'}));
  check(winners.length===1&&losers.length===1,
    'concurrent signups yield one account and one HTTP 409 taken response; observed='+JSON.stringify(signupSummary));

  const profileRead=await api('/api/cosmic-profile?username='+encodeURIComponent(username)+'&account_token='+encodeURIComponent(currentToken));
  check(profileRead.response.ok&&profileRead.data.ok===true&&profileRead.data.profile&&typeof profileRead.data.profile==='object',
    'newly created account can read its authenticated Cloud profile');

  const login=await api('/api/accounts/login',{method:'POST',body:{username,password:currentPassword}});
  check(login.response.ok&&login.data.ok===true&&typeof login.data.account_token==='string',
    'Cloud login verifies the stored password and issues a usable session');
  currentToken=login.data.account_token;

  const sessions=await api('/api/accounts/sessions',{headers:{
    'X-Cosmic-Username':username,'Authorization':'Bearer '+currentToken
  }});
  const sessionSummary={
    status:sessions.response.status,error:sessions.data.error||null,ok:sessions.data.ok===true,
    currentSessionIdPresent:typeof sessions.data.current_session_id==='string',
    sessionsIsArray:Array.isArray(sessions.data.sessions),
    sessionCount:Array.isArray(sessions.data.sessions)?sessions.data.sessions.length:null,
    currentFlags:Array.isArray(sessions.data.sessions)?sessions.data.sessions.map(s=>s.current===true):null
  };
  check(sessions.response.ok&&sessions.data.ok===true&&Array.isArray(sessions.data.sessions)&&sessions.data.sessions.some(s=>s.current===true),
    'session listing includes the active authenticated session; observed='+JSON.stringify(sessionSummary));

  const syncKey='cosmic-ci-e2e:'+username;
  const syncValue='roundtrip:'+nonce;
  const syncWrite=await api('/api/cosmic-profile',{method:'POST',body:{
    username,account_token:currentToken,
    profile:{syncBundle:{[syncKey]:syncValue},syncUpdatedAt:Date.now(),syncBaseUpdatedAt:0}
  }});
  check(syncWrite.response.ok&&syncWrite.data.ok===true&&syncWrite.data.profile?.syncBundle?.[syncKey]===syncValue,
    'Cloud profile sync writes a snapshot without losing the saved marker');

  const syncRead=await api('/api/cosmic-profile?username='+encodeURIComponent(username)+'&account_token='+encodeURIComponent(currentToken));
  const syncReadSummary={
    status:syncRead.response.status,error:syncRead.data.error||null,ok:syncRead.data.ok===true,
    profileType:syncRead.data.profile&&typeof syncRead.data.profile,
    profileKeys:syncRead.data.profile&&typeof syncRead.data.profile==='object'?Object.keys(syncRead.data.profile):null,
    bundleKeys:syncRead.data.profile?.syncBundle&&typeof syncRead.data.profile.syncBundle==='object'?Object.keys(syncRead.data.profile.syncBundle):null,
    marker:syncRead.data.profile?.syncBundle?.[syncKey]??null
  };
  check(syncRead.response.ok&&syncRead.data.ok===true&&syncRead.data.profile?.syncBundle?.[syncKey]===syncValue,
    'Cloud profile sync reads the persisted snapshot back; observed='+JSON.stringify(syncReadSummary));

  const changePassword=await api('/api/accounts/password',{method:'POST',body:{username,account_token:currentToken,current_password:currentPassword,password:passwordB}});
  check(changePassword.response.ok&&changePassword.data.ok===true&&changePassword.data.sessions_revoked===true,
    'password change succeeds and reports other sessions revoked');
  currentPassword=passwordB;

  const relogin=await api('/api/accounts/login',{method:'POST',body:{username,password:passwordB}});
  check(relogin.response.ok&&relogin.data.ok===true&&typeof relogin.data.account_token==='string',
    'updated password works for a fresh login');
  currentToken=relogin.data.account_token;

  check(await deleteTestAccount(currentToken,currentPassword),'temporary account and its Cloud data are deleted cleanly');
  const verifyDeleted=await api('/api/cosmic-profile?username='+encodeURIComponent(username)+'&account_token='+encodeURIComponent(currentToken));
  check(verifyDeleted.response.status===401&&verifyDeleted.data.error==='unauthorized',
    'deleted account sessions no longer authorize Cloud profile reads');

  report.outcome='passed';
  report.finishedAt=new Date().toISOString();
  console.log('COSMIC_CLOUD_ACCOUNT_E2E='+JSON.stringify(report,null,2));
}catch(error){
  report.outcome='failed';
  report.failure=String(error?.stack||error);
  throw error;
}finally{
  if(created&&!deleted&&currentToken){
    const cleaned=await deleteTestAccount(currentToken,currentPassword);
    report.cleanup={attempted:true,deleted:cleaned};
    if(!cleaned)console.error('WARNING: temporary Cosmic account cleanup could not be confirmed for '+username);
  }else report.cleanup={attempted:created,deleted};
}
