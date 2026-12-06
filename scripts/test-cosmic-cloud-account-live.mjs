#!/usr/bin/env node
import assert from 'node:assert/strict';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';

const API=(process.env.COSMIC_API_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const EXPECTED_COMMIT=process.env.COSMIC_EXPECTED_COMMIT||'';
// /deployment.json is raw (non-API) content, so it is Entry-session gated.
// Exchange the entry code for the signed cookie so the deployment marker is readable.
let deploymentSessionCookie='';
try{ if(process.env.COSMIC_ENTRY_ACCESS_CODE) deploymentSessionCookie=liveSessionCookieHeader(await acquireLiveSessionCookie(API,process.env.COSMIC_ENTRY_ACCESS_CODE)); }catch(_){}
const REQUEST_TIMEOUT_MS=Number(process.env.COSMIC_ACCOUNT_TEST_TIMEOUT_MS||12000);
const report={kind:'cosmic-cloud-account-live-smoke',startedAt:new Date().toISOString(),api:API,expectedCommit:EXPECTED_COMMIT||null,checks:[]};

async function waitForDeployment(){
  if(!EXPECTED_COMMIT)return;
  const deadline=Date.now()+Number(process.env.COSMIC_DEPLOYMENT_WAIT||120000);
  let last=null;
  while(Date.now()<deadline){
    try{
      const response=await fetch(API+'/deployment.json?verify='+encodeURIComponent(EXPECTED_COMMIT)+'&t='+Date.now(),{
        cache:'no-store',
        headers:{'Cache-Control':'no-cache','Pragma':'no-cache',...(deploymentSessionCookie?{'Cookie':deploymentSessionCookie}:{})},
        signal:AbortSignal.timeout(5000)
      });
      if(response.ok){
        last=await response.json();
        if(last.source_commit===EXPECTED_COMMIT){report.deployedCommit=last.source_commit;return;}
      }
    }catch(_){}
    await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw new Error('Live deployment identity did not match expected commit '+EXPECTED_COMMIT+'; last marker: '+JSON.stringify(last));
}

async function api(path,options={}){
  const method=options.method||'GET';
  const body=options.body;
  const headers={Origin:API,...(body?{'Content-Type':'application/json'}:{}),...(options.headers||{})};
  const response=await fetch(API+path,{
    method,
    cache:'no-store',
    signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers,
    ...(body?{body:JSON.stringify(body)}:{})
  });
  const type=(response.headers.get('content-type')||'').toLowerCase();
  const corsOrigin=response.headers.get('access-control-allow-origin');
  const raw=await response.text();
  let data;
  try{data=JSON.parse(raw)}catch(_){data={raw:raw.slice(0,300)}}
  assert.ok(type.includes('application/json'),path+' must return JSON (HTTP '+response.status+'): '+JSON.stringify(data));
  assert.equal(corsOrigin,API,path+' must return the configured CORS origin');
  return {response,data};
}

function check(value,name){
  assert.ok(value,name);
  report.checks.push(name);
}

try{
  await waitForDeployment();

  const deployment=await api('/api/deployment-status');
  check(deployment.response.ok&&deployment.data?.ok===true,
    'live deployment health endpoint returns a healthy JSON response');

  // Account login must reject a nonexistent account after validating that the
  // browser supplied its normal device identifier. This is a read-only probe:
  // it never creates a signup request, account, notification, or session.
  const probeUsername='cosmic_validation_probe_'+Date.now().toString(36);
  const login=await api('/api/accounts/login',{
    method:'POST',
    headers:{'X-Cosmic-Device':'00000000000000000000000000000001'},
    body:{username:probeUsername,password:'not-a-real-account-password'}
  });
  check(login.response.status===401&&login.data?.error==='invalid-credentials',
    'account login rejects an unknown account without creating a session or signup request');

  const featureAuth=await api('/api/cosmic-features',{
    method:'POST',
    body:{action:'notifications_list',username:probeUsername,account_token:'invalid-live-smoke-token'}
  });
  check(featureAuth.response.status===401&&featureAuth.data?.error==='unauthorized',
    'account-scoped notifications remain protected by Cloud account authentication');

  const profileAuth=await api('/api/cosmic-profile?username='+encodeURIComponent(probeUsername),{headers:{Authorization:'Bearer invalid-live-smoke-token'}});
  check(profileAuth.response.status===401,
    'Cloud profile reads reject invalid account tokens without mutating profile data');

  report.outcome='passed';
  report.finishedAt=new Date().toISOString();
  report.sideEffects='read-only: no account signup, cancellation, approval, notification, or profile writes';
  console.log('COSMIC_CLOUD_ACCOUNT_LIVE_SMOKE='+JSON.stringify(report,null,2));
}catch(error){
  report.outcome='failed';
  report.failure=String(error?.stack||error);
  throw error;
}
