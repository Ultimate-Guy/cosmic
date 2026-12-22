// Deployment diagnostics for the two fixed Pr-xy hosts. Cloudflare credentials
// are used only against its management API. No account credentials are needed.
import {appendFileSync} from 'node:fs';
const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const legacy='https://cosmicpr0xy.p-5778.workers.dev';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const main='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
const rollback='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg';
const pages='https://ultimate-guy.github.io/dogehub-staticv2/';
const configured=process.env.COSMIC_PRXY_WORKER_URL;
let expectedFrame=main;
if(configured){
  try { expectedFrame=new URL(configured).href.replaceAll('&','&amp;').replaceAll("'",'&#39;'); }
  catch { throw new Error('Invalid configured Pr-xy Worker address'); }
}

const duck='https://duckduckgo.com/?q=cosmic-browser-test';
const launcher=target=>cosmic+'/apps/app.html?url='+encodeURIComponent(target)+'&name=Cosmic+Pr-xy';
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const token=process.env.CLOUDFLARE_API_TOKEN;
const expected=process.env.COSMIC_EXPECTED_COMMIT;
const mode=process.argv[2];
if (!['before','after','audit'].includes(mode)) throw new Error('Expected before, after, or audit');
const apiRoot='https://api.cloudflare.com/client/v4';
function note(title,message){
  console.log(`::notice title=${title}::${message}`);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,`- **${title}:** ${message}\n`);
}
async function cloud(path,body){
  try {
    const r=await fetch(apiRoot+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const data=await r.json();
    return {status:r.status,ok:r.ok&&data.success===true,result:data.result};
  } catch (_) { return {status:'unavailable',ok:false}; }
}
const get=url=>fetch(url,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(9000),headers:{'Cache-Control':'no-cache',Accept:'text/html,*/*;q=0.8'}});
const hasFallback=html=>/Page fallback:|Ultraviolet exhausted its retries/i.test(html);
async function publicProbe(url){
  try {
    const r=await get(url);
    const html=await r.text();
    return {status:r.status, fallback:hasFallback(html),title:clean(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]),headers:r.headers};
  } catch (_) {return {status:'unavailable',fallback:null};}
}
function clean(value){return String(value??'').replace(/[^A-Za-z0-9 ._:/%*'+=-]/g,'').slice(0,180);}
async function inventory(){
  if(!account||!token) return note('Cloudflare inventory','Cloudflare deploy credentials unavailable.');
  const root=`/accounts/${encodeURIComponent(account)}`;
  const [sub,scripts,domains,deployments,zones,companionSubdomain,companionDeployments]=await Promise.all([
    cloud(root+'/workers/subdomain'),cloud(root+'/workers/scripts'),cloud(root+'/workers/domains'),
    cloud(root+'/workers/scripts/cosmicv2/deployments'),cloud(`/zones?account.id=${encodeURIComponent(account)}&name=workers.dev`),
    cloud(root+'/workers/scripts/cosmicpr0xy/subdomain'),cloud(root+'/workers/scripts/cosmicpr0xy/deployments')
  ]);
  if (mode!=='after') {
    const names=scripts.ok&&Array.isArray(scripts.result)?scripts.result.map(s=>clean(s.id||s.name)).filter(Boolean).sort().join(', '):`unavailable (HTTP ${scripts.status})`;
    const routes=domains.ok&&Array.isArray(domains.result)?domains.result.filter(d=>[new URL(cosmic).hostname,new URL(legacy).hostname].includes(d.hostname)).map(d=>`${clean(d.hostname)} → ${clean(d.service)}`).join(', ')||'none matching either hostname':`unavailable (HTTP ${domains.status})`;
    note('Cloudflare routes',`Token-visible workers.dev subdomain: ${sub.ok?clean(sub.result?.subdomain):`unavailable (HTTP ${sub.status})`}; scripts: ${names}; matching custom domains: ${routes}.`);
    const similar=companionDeployments.result?.deployments?.[0];
    note('Cloudflare same-name script',`cosmicpr0xy on the ${clean(sub.result?.subdomain)} account: workers.dev ${companionSubdomain.ok?(companionSubdomain.result?.enabled?'enabled':'disabled'):`HTTP ${companionSubdomain.status}`}; deployment ${clean(similar?.id)||'unavailable'}. This API path does not identify the p-5778 account deployment.`);
  }
  const active=deployments.result?.deployments?.[0];
  const versions=active?.versions?.map(v=>`${clean(v.version_id)} (${Number(v.percentage)}%)`).join(', ');
  note(`Cloudflare ${mode} deployment`,active?`cosmicv2 deployment ${clean(active.id)}; version ${versions}.`:`cosmicv2 deployment unavailable via API (HTTP ${deployments.status}).`);
  if(mode==='after'){
    const zone=zones.ok&&Array.isArray(zones.result)?zones.result.find(z=>z.name==='workers.dev'):null;
    if(!zone?.id){
      note('Cloudflare cache purge',zones.ok?'Not available: workers.dev is not a zone in this account. Re-fetching with cache bypass.':`Could not enumerate the workers.dev zone (HTTP ${zones.status}). Re-fetching with cache bypass.`);
    } else {
      const result=await cloud(`/zones/${encodeURIComponent(zone.id)}/purge_cache`,{files:[cosmic+'/',cosmic+'/apps/apps.json',launcher(main),launcher(cdn),launcher(legacy+'/')]});
      note('Cloudflare cache purge',result.ok?'Targeted URL purge succeeded.':`Targeted URL purge denied or unavailable (HTTP ${result.status}); using cache bypass.`);
    }
  }
}
const launches=['/apps/app.html','/apps/app'].flatMap(path=>[
  [main,expectedFrame], [cdn,expectedFrame], [legacy+'/',expectedFrame], [rollback,rollback]
].map(([target,frame])=>({url:launcher(target).replace('/apps/app.html?',path+'?'),frame})));
launches.push({url:launcher(main).replace(/name=.*/, 'name=DogeHub'),frame:expectedFrame},
  {url:launcher(legacy+'/legacy').replace(/&name=.*/,''),frame:expectedFrame});
async function verifyLiveRoutes() {
  const [marker,root,...embeds]=await Promise.all([
    get(cosmic+'/api/deployment-status'),publicProbe(cosmic+'/'),...launches.map(({url})=>get(url))
  ]);
  const release=marker.ok?await marker.json():{};
  const checks=await Promise.all(embeds.map(async (r,i)=>{
    const html=await r.text();
    return {url:r.url,status:r.status,ok:r.ok,commit:r.headers.get('x-cosmic-commit'),
      version:r.headers.get('x-cosmic-worker-version'),correctFrame:html.includes(`src="${launches[i].frame}"`),
      fallback:hasFallback(html),containsLegacyHost:html.includes(legacy)};
  }));
  const valid=marker.ok&&release.service==='cosmicv2'&&/^[a-f0-9]{40}$/.test(release.source_commit)&&
    (!expected||release.source_commit===expected)&&root.status===200&&!root.fallback&&
    checks.every(r=>r.ok&&r.commit===release.source_commit&&(!release.worker_version_id||r.version===release.worker_version_id)&&
      r.correctFrame&&!r.fallback&&!r.containsLegacyHost);
  return {valid,markerStatus:marker.status,release,checks,root};
}

await inventory();
if(mode==='before') {
  const [marker,main,old]=await Promise.all([get(cosmic+'/api/deployment-status'),publicProbe(cosmic+'/'),publicProbe(legacy+'/')]);
  const release=marker.ok?await marker.json():{};
  note('Previous public response',`${cosmic}/: HTTP ${main.status}, fallback=${main.fallback}; /api/deployment-status: ${clean(release.source_commit)}. ${legacy}/: HTTP ${old.status}, fallback=${old.fallback}; separately hosted.`);
} else {
  const externals=Promise.all([publicProbe(duck),publicProbe(cdn),publicProbe(pages),publicProbe(legacy+'/')]);
  let snapshot;
  // Each route can reach a different edge during a rollout. Wait for one
  // complete matching snapshot rather than accepting a mixture of versions.
  for(const delay of [0,2000,4000,8000,16000]) {
    if(delay) {
      console.log(`Live routes have not converged; retrying after ${delay} ms.`);
      await new Promise(resolve=>setTimeout(resolve,delay));
    }
    snapshot=await verifyLiveRoutes().catch(()=>null);
    if(snapshot?.valid)break;
  }
  const [duckResult,cdnResult,pagesResult,legacyResult]=await externals;
  note('Legacy direct response',`${legacy}/: HTTP ${legacyResult.status}; title ${legacyResult.title||'not observed'}; fallback=${legacyResult.fallback}.`);
  note('External DogeHub hosts',`${cdn}: HTTP ${cdnResult.status}, fallback=${cdnResult.fallback}; ${pages}: HTTP ${pagesResult.status}, fallback=${pagesResult.fallback}.`);
  const xfo=duckResult.headers?.get('x-frame-options');
  const csp=duckResult.headers?.get('content-security-policy')?.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i)?.[1];
  note('DuckDuckGo framing headers',`${duck}: HTTP ${duckResult.status}; X-Frame-Options=${clean(xfo)||'not observed'}; CSP frame-ancestors=${clean(csp)||'not observed'}.`);
  if(!snapshot)throw new Error('Unable to fetch the live Worker routes.');
  const {release,markerStatus,checks,root,valid}=snapshot;
  note('Live Worker marker',`${cosmic}/api/deployment-status: HTTP ${markerStatus}; SHA ${clean(release.source_commit)||'not observed'}; binding version ${clean(release.worker_version_id)||'not observed'}.`);
  for(const {url,status,commit,version,correctFrame,fallback} of checks){
    note('Cosmic launcher response',`${url}: HTTP ${status}; SHA ${clean(commit)||'not observed'}; version ${clean(version)||'not observed'}; expected iframe=${correctFrame}; fallback=${fallback}.`);
  }
  note('Cosmic root response',`${cosmic}/: HTTP ${root.status}; fallback=${root.fallback}.`);
  if(!valid)throw new Error('Live routes did not converge to the expected build, framing, and content.');
}
