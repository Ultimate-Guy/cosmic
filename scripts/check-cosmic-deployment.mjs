// Bounded, read-only post-deploy check. Does not use accounts, secrets or
// browser sweeps. Exported for local testing with a fake fetch implementation.
import {pathToFileURL} from 'node:url';
const ORIGIN='https://cosmicv2.v75ultimate.workers.dev';
export async function checkDeployment(expected, fetchFn=fetch) {
  if (!/^[a-f0-9]{40}$/i.test(expected||'')) throw new Error('Missing or invalid expected deployment commit.');
  const options={method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)};
  const status=await fetchFn(ORIGIN+'/api/deployment-status',options);
  if(!status.ok)throw new Error('Deployment status returned HTTP '+status.status+'.');
  const data=await status.json();
  if(data.ok!==true || data.service!=='cosmicv2' || data.source_commit!==expected)
    throw new Error('Deployment version does not match the completed workflow (it may have been superseded).');
  const home=await fetchFn(ORIGIN+'/',{...options,headers:{Accept:'text/html'}});
  if(!home.ok)throw new Error('Public entry returned HTTP '+home.status+'.');
  const html=await home.text();
  if(!html.includes('AP Calculus AB — Interactive Study Studio')||!html.includes('Mixed Quiz'))
    throw new Error('Public entry did not return the expected study facade.');
  if(/cosmic/i.test(html))throw new Error('Public study facade exposed a Cosmic marker.');
  return {sourceCommit:data.source_commit};
}
// A fresh Worker version can take time to reach the runner's edge. Retry the
// strict check without accepting a stale commit or extending the runner timeout.
export async function verifyDeployment(expected, {attempts=1, fetchFn=fetch,
  sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)), onRetry=()=>{}}={}) {
  const limit=Math.max(1,Math.min(4,Math.trunc(Number(attempts))||1));
  if (!/^[a-f0-9]{40}$/i.test(expected||'')) throw new Error('Missing or invalid expected deployment commit.');
  for(let attempt=1;attempt<=limit;attempt++) {
    try { return await checkDeployment(expected,fetchFn); }
    catch(err) {
      if(attempt===limit) throw err;
      onRetry(err,attempt,limit);
      await sleep(3000 * 2 ** (attempt - 1));
    }
  }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {
    const result=await verifyDeployment(process.env.COSMIC_EXPECTED_COMMIT,{
      attempts:process.env.COSMIC_DEPLOYMENT_CHECK_ATTEMPTS,
      onRetry:(err,attempt,limit)=>console.log(`Deployment verification attempt ${attempt}/${limit}: ${err.message} Retrying.`)
    });
    console.log('Read-only post-deploy check passed for '+result.sourceCommit+'.');
  } catch(err) {
    console.error('Post-deploy check failed: '+(err?.message||'unknown error'));
    process.exitCode=1;
  }
}
