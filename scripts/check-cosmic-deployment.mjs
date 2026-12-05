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
  return {sourceCommit:data.source_commit};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try {const result=await checkDeployment(process.env.COSMIC_EXPECTED_COMMIT);console.log('Read-only post-deploy check passed for '+result.sourceCommit+'.');}
  catch(err){console.error('Post-deploy check failed: '+(err?.message||'unknown error'));process.exitCode=1;}
}
