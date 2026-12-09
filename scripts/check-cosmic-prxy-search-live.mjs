import {randomBytes} from 'node:crypto';
import {appendFileSync} from 'node:fs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const code=process.env.COSMIC_ENTRY_ACCESS_CODE;
const adminPassword=process.env.COSMIC_ENTRY_OWNER_PASSWORD;
if(!code||!adminPassword)throw new Error('Production Entry check credentials are not configured.');
const auth=await fetch(origin+'/api/entry-auth',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
  headers:{'Content-Type':'application/json','X-Cosmic-Device':randomBytes(16).toString('hex')},
  body:JSON.stringify({code,admin_password:adminPassword})
});
const cookie=auth.headers.getSetCookie().find(c=>c.startsWith('study_session='))?.split(';',1)[0];
if(!auth.ok||!cookie)throw new Error(`Entry did not issue a session (HTTP ${auth.status}).`);
const search=await fetch(origin+'/api/prxy/search?q=astronomy',{
  redirect:'error',signal:AbortSignal.timeout(15000),headers:{Cookie:cookie}
});
if(!search.ok)throw new Error(`Live search returned HTTP ${search.status}.`);
const data=await search.json();
if(data.ok!==true||!['web','reference'].includes(data.scope)||!data.results?.length)throw new Error('Live search returned no usable results.');
const summary=`Production Pr-xy search returned ${data.results.length} ${data.scope} results.`;
console.log(summary);
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
