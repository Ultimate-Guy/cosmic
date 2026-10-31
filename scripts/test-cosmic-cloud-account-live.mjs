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
async function api(path,options={}){
  const method=options.method||'GET',body=options.body,headers=options.headers||{};
  const response=await fetch(API+path,{
    method,cache:'no-store',signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers:{Origin:API,...(body?{'Content-Type':'application/json'}:{}),...headers},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const contentType=(response.headers.get('content-type')||'').toLowerCase();
  const corsOrigin=response.headers.get('access-control-allow-origin');
  const raw=await response.text();let data;
  try{data=JSON.parse(raw)}catch(_){data={raw:raw.slice(0,500)}}
  assert.ok(contentType.includes('application/json'),path+' must return JSON (HTTP '+response.status+'): '+JSON.stringify(data));
  assert.equal(corsOrigin,API,path+' must return the configured CORS origin');
  return {response,data};
}
function check(value,name){assert.ok(value,name);report.checks.push(name);}
async function requestAction(action,fields){
  return api('/api/cosmic-features',{method:'POST',body:Object.assign({action},fields||{})});
}
const nonce=crypto.randomUUID().replace(/-/g,'').slice(0,14);
const username='cosmic_ci_'+Date.now().toString(36)+'_'+nonce;
const password='CiTest_'+crypto.randomUUID();
let pendingRequest=null;
let requestCancelled=false;
async function cancelPendingRequest(){
  if(!pendingRequest||requestCancelled)return false;
  try{
    const result=await requestAction('account_request_cancel',pendingRequest);
    if(result.response.ok&&result.data.ok===true&&result.data.status==='cancelled'){
      requestCancelled=true;
      return true;
    }
    return false;
  }catch(_){return false;}
}

try{
  await waitForDeployment();

  // Cosmic signup is deliberately owner-reviewed. A successful reserve call
  // creates a pending request, not an account or login session.
  const signup=await Promise.all([
    api('/api/usernames/reserve',{method:'POST',body:{username,password}}),
    api('/api/usernames/reserve',{method:'POST',body:{username,password}})
  ]);
  const pending=signup.filter(x=>x.response.ok&&x.data.ok===true&&x.data.pending===true&&typeof x.data.request_id==='string'&&typeof x.data.request_token==='string');
  const duplicate=signup.filter(x=>x.response.status===409&&x.data.error==='request-pending');
  if(pending.length===1)pendingRequest={request_id:pending[0].data.request_id,request_token:pending[0].data.request_token};
  const signupSummary=signup.map(x=>({status:x.response.status,error:x.data.error||null,pending:x.data.pending===true,requestIdIssued:typeof x.data.request_id==='string',requestTokenIssued:typeof x.data.request_token==='string'}));
  check(pending.length===1&&duplicate.length===1,'concurrent signups produce one pending owner-approval request and one request-pending response; observed='+JSON.stringify(signupSummary));

  const requestStatus=await requestAction('account_request_status',pendingRequest);
  check(requestStatus.response.ok&&requestStatus.data.ok===true&&requestStatus.data.status==='pending'&&requestStatus.data.username===username,
    'private request token reads the matching pending signup status');

  const prematureLogin=await api('/api/accounts/login',{method:'POST',body:{username,password}});
  check(prematureLogin.response.status===401&&prematureLogin.data.error==='invalid-credentials',
    'pending signup cannot log in before owner approval');

  check(await cancelPendingRequest(),'request token can cancel only its own pending signup request');
  const cancelledStatus=await requestAction('account_request_status',pendingRequest);
  check(cancelledStatus.response.ok&&cancelledStatus.data.ok===true&&cancelledStatus.data.status==='cancelled',
    'cancelled signup no longer occupies the username');

  const retry=await api('/api/usernames/reserve',{method:'POST',body:{username,password}});
  const retryPending=retry.response.ok&&retry.data.ok===true&&retry.data.pending===true&&typeof retry.data.request_id==='string'&&typeof retry.data.request_token==='string';
  if(retryPending){
    pendingRequest={request_id:retry.data.request_id,request_token:retry.data.request_token};
    requestCancelled=false;
  }
  check(retryPending,'username can submit a fresh request after cancelling its earlier pending request');
  check(await cancelPendingRequest(),'the second disposable pending request is cleaned up using its request token');

  report.outcome='passed';
  report.finishedAt=new Date().toISOString();
  report.signupFlow='pending-owner-approval';
  console.log('COSMIC_CLOUD_ACCOUNT_E2E='+JSON.stringify(report,null,2));
}catch(error){
  report.outcome='failed';
  report.failure=String(error?.stack||error);
  throw error;
}finally{
  if(pendingRequest&&!requestCancelled){
    const cleaned=await cancelPendingRequest();
    report.cleanup={attempted:true,cancelled:cleaned};
    if(!cleaned)console.error('WARNING: temporary pending signup could not be cancelled for '+username);
  }else{
    report.cleanup={attempted:!!pendingRequest,cancelled:requestCancelled};
  }
}
