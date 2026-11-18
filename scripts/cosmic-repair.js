(() => {
'use strict';
if(window.__COSMIC_SELF_REPAIR__)return;
window.__COSMIC_SELF_REPAIR__=true;
const $=id=>document.getElementById(id);
const API_ORIGIN=window.CosmicCloudProfile?.api||(location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin);
const results=[];
let reportText='';
function status(message,error=false){
 const node=$('repair-status');node.textContent=message;node.className='status'+(error?' error':' good');
}
function addResult(name,ok,detail){
 results.push({name,ok:!!ok,detail:String(detail||'').slice(0,360)});
 const host=$('diagnostic-results');
 const row=document.createElement('div');row.className='check';
 const copy=document.createElement('div'),title=document.createElement('strong'),desc=document.createElement('small'),state=document.createElement('span');
 title.textContent=name;desc.textContent=detail||'Check completed.';
 state.className='state '+(ok?'ok':'warn');state.textContent=ok?'PASS':'CHECK';
 copy.append(title,desc);row.append(copy,state);host.append(row);
}
async function safeFetch(path,options={}){
 const method=options.method||'GET';
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch(path,{
   method,cache:'no-store',credentials:'same-origin',
   headers:options.expectScript?{'Accept':'application/javascript, text/javascript, */*'}:undefined,
   signal:controller.signal
  });
  const contentType=response.headers.get('content-type')||'';
  let excerpt='';
  if(!response.ok){
   try{excerpt=(await response.text()).replace(/\\s+/g,' ').trim().slice(0,140)}catch(_){}
  }
  const isHtml=options.expectScript&&/text\\/html/i.test(contentType);
  return {
   ok:response.ok&&!isHtml,
   status:response.status,
   url:response.url||String(path),
   contentType,
   reason:isHtml?'server returned HTML instead of a JavaScript asset':excerpt
  };
 }catch(error){
  return {ok:false,status:0,url:String(path),reason:error?.name==='AbortError'?'timed out':'network error'};
 }finally{clearTimeout(timeout);}
}
async function runDiagnostics(){
 results.length=0;$('diagnostic-results').replaceChildren();$('copy-report').disabled=true;
 status('Running read-only diagnostics…');
 const checks=[];
 const deployment=await safeFetch(new URL('/api/deployment-status',API_ORIGIN).href);
 addResult('Cosmic deployment API',deployment.ok,deployment.ok?'The deployment health endpoint responded.':deployment.reason||('HTTP '+deployment.status));
 const shell=await safeFetch('./index.html');
 addResult('Cosmic application shell',shell.ok,shell.ok?'The main application document is reachable.':shell.reason||('HTTP '+shell.status));
 const repairCacheKey='repair='+Date.now().toString(36);
 const scriptBase=new URL('./scripts/',document.baseURI);
 const scripts=['cosmic-chat.js','cosmic-cloud-profile.js','cosmic-spaces.js'].map(name=>{
  const url=new URL(name,scriptBase);url.searchParams.set('repair',repairCacheKey.slice(7));return url.href;
 });
 const assets=await Promise.all(scripts.map(url=>safeFetch(url,{expectScript:true})));
 const assetOk=assets.every(x=>x.ok);
 addResult('Core application scripts',assetOk,assets.map((x,i)=>{
  const label=scripts[i].split('/').pop().split('?')[0];
  return label+': '+(x.ok?'available':(x.status?'HTTP '+x.status:'unreachable'))+
    (x.contentType?' · '+x.contentType:'')+(x.reason?' · '+x.reason:'');
 }).join(' · '));
 let storageOk=false,storageMessage='Browser storage is unavailable.';
 try{storageOk=typeof localStorage!=='undefined';void localStorage.length;storageMessage=storageOk?'Local storage is readable; no values were changed.':'Local storage is unavailable.'}catch(_){storageMessage='Local storage access is blocked by the browser.'}
 addResult('Browser local storage',storageOk,storageMessage);
 const serviceWorker=!!navigator.serviceWorker;
 let registration=null,swOk=false,swMessage=serviceWorker?'No service-worker registration was found.':'This browser does not support service workers.';
 if(serviceWorker){
  try{registration=await navigator.serviceWorker.getRegistration();swOk=!!registration;swMessage=registration?'Registration found · '+(registration.active?'active':'no active worker')+(navigator.serviceWorker.controller?' · controlling this page':' · not controlling this page'):'No registration found for this page.'}catch(_){swMessage='The service-worker registration could not be inspected.'}
 }
 addResult('Service worker',swOk,swMessage);
 addResult('Browser capabilities',!!(window.fetch&&window.Promise&&window.URL),'Fetch: '+!!window.fetch+' · Promise: '+!!window.Promise+' · URL: '+!!window.URL+' · WebSocket: '+!!window.WebSocket+' · Iframes: '+!!window.HTMLIFrameElement);
 let storageEstimate='Storage estimate is not exposed by this browser.';
 try{if(navigator.storage?.estimate){const estimate=await navigator.storage.estimate();storageEstimate='Approximate usage: '+Math.round((estimate.usage||0)/1024/1024)+' MB of '+Math.round((estimate.quota||0)/1024/1024)+' MB browser quota.';addResult('Browser storage estimate',Number(estimate.quota||0)>0,storageEstimate)}else addResult('Browser storage estimate',false,storageEstimate)}catch(_){addResult('Browser storage estimate',false,'The browser did not provide a storage estimate.')}
 let accountOk=false,accountMessage='No saved Cosmic account token was found.';
 try{
  const saved=window.CosmicCloudProfile?.local?.();
  if(saved?.username&&saved?.account_token){
   const url=window.CosmicCloudProfile.api+'/api/cosmic-profile?username='+encodeURIComponent(saved.username)+'&account_token='+encodeURIComponent(saved.account_token);
   const result=await safeFetch(url);
   accountOk=result.ok;
   accountMessage=result.ok?'Cosmic Cloud accepted the current account session.':result.status===401?'Cloud rejected the saved session. Sign in again manually if needed.':result.reason||('Cloud session check returned HTTP '+result.status+'.');
  }
 }catch(_){accountMessage='The account session could not be checked.'}
 addResult('Cloud account session',accountOk,accountMessage);
 const secure=window.isSecureContext===true;
 addResult('Secure browser context',secure,secure?'This page is running in a secure context.':'Microphone and some browser APIs may require HTTPS.');
 const timestamp=new Date().toISOString();
 const report={format:'cosmic-safe-diagnostic',version:1,created_at:timestamp,checks:results.map(x=>({name:x.name,ok:x.ok,detail:x.detail})),capabilities:{secure_context:secure,service_worker:serviceWorker,websocket:!!window.WebSocket,media_devices:!!navigator.mediaDevices}};
 reportText=JSON.stringify(report,null,2);$('diagnostic-report').value=reportText;$('copy-report').disabled=false;
 const failed=results.filter(x=>!x.ok).length;
 status(failed?failed+' check(s) need attention. No data was changed.':'All read-only checks passed. No data was changed.',failed>0);
 return report;
}
async function refreshShell(){
 const button=$('refresh-shell');button.disabled=true;
 try{
  if(navigator.serviceWorker){
   const registration=await navigator.serviceWorker.getRegistration();
   if(registration)await registration.update();
  }
  status('Cosmic checked for a service-worker update. Reloading this page now; no cache or saved data was cleared.');
  window.location.reload();
 }catch(error){status('The shell refresh check failed: '+(error?.message||'unknown error')+'. You can reload the page manually.',true);}
 finally{button.disabled=false;}
}
async function revalidateAccount(){
 const button=$('revalidate-account');button.disabled=true;
 try{
  const saved=window.CosmicCloudProfile?.local?.();
  if(!saved?.username||!saved?.account_token)throw new Error('No saved account session was found. Open Cosmic Account and sign in normally.');
  const url=window.CosmicCloudProfile.api+'/api/cosmic-profile?username='+encodeURIComponent(saved.username)+'&account_token='+encodeURIComponent(saved.account_token);
  const result=await safeFetch(url);
  if(result.ok){status('Cosmic Cloud accepted the current account session. Your sign-in state and saved data were left unchanged.');return;}
  if(result.status===401)throw new Error('Cosmic Cloud rejected the saved session. Sign in again manually; Cosmic did not sign you out.');
  throw new Error(result.reason||'Cloud returned HTTP '+result.status+'. Try again when the service is reachable.');
 }catch(error){status(error.message||'Session check failed.',true);}
 finally{button.disabled=false;}
}
$('run-diagnostics')?.addEventListener('click',()=>runDiagnostics().catch(error=>status(error.message||'Diagnostics could not finish.',true)));
$('copy-report')?.addEventListener('click',async()=>{
 if(!reportText)return;
 try{await navigator.clipboard.writeText(reportText);status('Privacy-safe report copied.')}
 catch(_){$('diagnostic-report').focus();$('diagnostic-report').select();status('Select the report text and copy it from your browser.')}
});
$('refresh-shell')?.addEventListener('click',refreshShell);
$('revalidate-account')?.addEventListener('click',revalidateAccount);
})();