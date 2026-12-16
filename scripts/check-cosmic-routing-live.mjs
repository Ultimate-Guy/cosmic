// Deployment diagnostics for the two fixed Pr-xy hosts. Cloudflare credentials
// are used only against its management API. No account credentials are needed.
import {appendFileSync} from 'node:fs';
const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const legacy='https://cosmicpr0xy.p-5778.workers.dev';
const cdn='https://cdn.jsdelivr.net/gh/XHunter75/dogehub-static@main/index.svg';
const pages='https://xhunter75.github.io/dogehub-static/';
const duck='https://duckduckgo.com/?q=cosmic-browser-test';
const launcher=target=>cosmic+'/apps/app.html?url='+encodeURIComponent(target)+'&name=Cosmic+Pr-xy';
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const token=process.env.CLOUDFLARE_API_TOKEN;
const expected=process.env.COSMIC_EXPECTED_COMMIT;
const mode=process.argv[2];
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
    return {status:r.status, fallback:hasFallback(await r.text()),headers:r.headers};
  } catch (_) {return {status:'unavailable',fallback:null};}
}
function clean(value){return String(value??'').replace(/[^A-Za-z0-9 ._:/%*'+=-]/g,'').slice(0,180);}
async function inventory(){
  if(!account||!token) return note('Cloudflare inventory','Cloudflare deploy credentials unavailable.');
  const root=`/accounts/${encodeURIComponent(account)}`;
  const [sub,scripts,domains,deployments,zones]=await Promise.all([
    cloud(root+'/workers/subdomain'),cloud(root+'/workers/scripts'),cloud(root+'/workers/domains'),
    cloud(root+'/workers/scripts/cosmicv2/deployments'),cloud(`/zones?account.id=${encodeURIComponent(account)}&name=workers.dev`)
  ]);
  if (mode==='before') {
    const names=scripts.ok&&Array.isArray(scripts.result)?scripts.result.map(s=>clean(s.id||s.name)).filter(Boolean).sort().join(', '):`unavailable (HTTP ${scripts.status})`;
    const routes=domains.ok&&Array.isArray(domains.result)?domains.result.filter(d=>[new URL(cosmic).hostname,new URL(legacy).hostname].includes(d.hostname)).map(d=>`${clean(d.hostname)} → ${clean(d.service)}`).join(', ')||'none matching either hostname':`unavailable (HTTP ${domains.status})`;
    note('Cloudflare routes',`Token-visible workers.dev subdomain: ${sub.ok?clean(sub.result?.subdomain):`unavailable (HTTP ${sub.status})`}; scripts: ${names}; matching custom domains: ${routes}.`);
  }
  const active=deployments.result?.deployments?.[0];
  const versions=active?.versions?.map(v=>`${clean(v.version_id)} (${Number(v.percentage)}%)`).join(', ');
  note(`Cloudflare ${mode} deployment`,active?`cosmicv2 deployment ${clean(active.id)}; version ${versions}.`:`cosmicv2 deployment unavailable via API (HTTP ${deployments.status}).`);
  if(mode==='after'){
    const zone=zones.ok&&Array.isArray(zones.result)?zones.result.find(z=>z.name==='workers.dev'):null;
    if(!zone?.id){
      note('Cloudflare cache purge',zones.ok?'Not available: workers.dev is not a zone in this account. Re-fetching with cache bypass.':`Could not enumerate the workers.dev zone (HTTP ${zones.status}). Re-fetching with cache bypass.`);
    } else {
      const result=await cloud(`/zones/${encodeURIComponent(zone.id)}/purge_cache`,{files:[cosmic+'/',cosmic+'/apps/apps.json',launcher(cdn),launcher(legacy+'/')]});
      note('Cloudflare cache purge',result.ok?'Targeted URL purge succeeded.':`Targeted URL purge denied or unavailable (HTTP ${result.status}); using cache bypass.`);
    }
  }
}
await inventory();
const marker=await get(cosmic+'/api/deployment-status');
const release=marker.ok?await marker.json():{};
if(mode==='before') {
  const [main,old]=await Promise.all([publicProbe(cosmic+'/'),publicProbe(legacy+'/')]);
  note('Previous public response',`${cosmic}/: HTTP ${main.status}, fallback=${main.fallback}; /api/deployment-status: ${clean(release.source_commit)}. ${legacy}/: HTTP ${old.status}, fallback=${old.fallback}; separately hosted.`);
} else {
  if(!marker.ok||release.service!=='cosmicv2'||release.source_commit!==expected||!release.worker_version_id) throw new Error('Public deployment marker did not match the expected revision.');
  note('Live Worker marker',`${cosmic}/api/deployment-status: ${release.source_commit}; version ${clean(release.worker_version_id)}.`);
  const [root,embed,oldEmbed,duckResult,cdnResult,pagesResult]=await Promise.all([get(cosmic+'/'),get(launcher(cdn)),get(launcher(legacy+'/')),publicProbe(duck),publicProbe(cdn),publicProbe(pages)]);
  if(!root.ok||hasFallback(await root.text()))throw new Error('Unexpected top-level Cosmic public entry response.');
  for(const r of [embed,oldEmbed]){
    const html=await r.text();
    if(!r.ok||r.headers.get('x-cosmic-commit')!==expected||r.headers.get('x-cosmic-worker-version')!==release.worker_version_id||
      !html.includes(`src="${cdn}"`)||hasFallback(html)||html.includes(legacy)) throw new Error('Wrong version, frame, or old fallback on launcher.');
  }
  note('Cosmic launcher response',`${cosmic}/, ${launcher(cdn)} and ${launcher(legacy+'/')}: no Page fallback text. Both wrappers served the exact XHunter75 iframe and the verified Worker build headers.`);
  note('External DogeHub hosts',`${cdn}: HTTP ${cdnResult.status}, fallback=${cdnResult.fallback}; ${pages}: HTTP ${pagesResult.status}, fallback=${pagesResult.fallback}.`);
  const xfo=duckResult.headers?.get('x-frame-options');
  const csp=duckResult.headers?.get('content-security-policy')?.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i)?.[1];
  note('DuckDuckGo framing headers',`${duck}: HTTP ${duckResult.status}; X-Frame-Options=${clean(xfo)||'not observed'}; CSP frame-ancestors=${clean(csp)||'not observed'}.`);
}
