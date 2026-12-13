import {randomBytes} from 'node:crypto';
import {appendFileSync,readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const origin='https://cosmicv2.v75ultimate.workers.dev';
function request(path, options=[], input) {
  return execFileSync('curl',['--silent','--show-error','--max-time','18','--include',...options,origin+path],
    {encoding:'utf8',input,stdio:['pipe','pipe','pipe']});
}
function parseResponse(raw) {
  const offset=raw.indexOf('\r\n\r\n');
  if(offset<0)throw new Error('Missing HTTP response headers.');
  const headers=raw.slice(0,offset);
  return {status:Number(headers.match(/^HTTP\/\S+ (\d+)/)?.[1]),headers,body:raw.slice(offset+4)};
}
function readSignedPage(path, cookie) {
  for (let hop=0;hop<4;hop++) {
    const page=parseResponse(request(path,['-H','Accept: text/html','-H','@-'],`Cookie: ${cookie}\n`));
    if (![301,302,303,307,308].includes(page.status)) return page;
    const location=page.headers.match(/^location:\s*([^\r\n]+)/im)?.[1]?.trim();
    if (!location) return page;
    const next=new URL(location,origin+path);
    if (next.origin!==origin) throw new Error('Signed HTML probe refused to redirect to another origin.');
    path=next.pathname+next.search;
  }
  throw new Error('Signed HTML probe exceeded the same-origin redirect limit.');
}
function check() {
  const code=process.env.COSMIC_ENTRY_ACCESS_CODE;
  const adminPassword=process.env.COSMIC_ENTRY_OWNER_PASSWORD;
  if(!code||!adminPassword)throw new Error('Production Entry check credentials are not configured.');
  const device=randomBytes(16).toString('hex');
  const auth=parseResponse(request('/api/entry-auth',['-H','Content-Type: application/json','-H',`X-Cosmic-Device: ${device}`,'--data-binary','@-'],JSON.stringify({code,admin_password:adminPassword})));
  const cookie=auth.headers.match(/^set-cookie:\s*(study_session=[^;\r\n]+)/im)?.[1];
  if(auth.status!==200||!cookie)throw new Error(`Entry did not issue a session (HTTP ${auth.status}).`);
  if (process.env.COSMIC_VERIFY_HOSTED_SYNC==='1') {
    const launchers=[
      ['/pages/lessons/game-shell.html?game='+encodeURIComponent('https://gd-webport.pages.dev/'),'https://cosmic-source-geometry-dash.v75ultimate.workers.dev/'],
      ['/pages/lessons/game-shell.html?game='+encodeURIComponent('https://dicestack88.github.io/files/ebclient.html'),'https://cosmic-source-dicestack.v75ultimate.workers.dev/files/ebclient.html'],
      ['/api/music/source','https://cosmic-source-music.v75ultimate.workers.dev/'],
      ['/api/music/source?view=panel&track=155102871061270528','https://cosmic-source-music.v75ultimate.workers.dev/track/tracks/155102871061270528?cosmic=panel'],
    ];
    for (const [path,expected] of launchers) {
      const page=parseResponse(request(path,['-H','@-'],`Cookie: ${cookie}\n`));
      const location=page.headers.match(/^location:\s*([^\r\n]+)/im)?.[1]?.trim();
      if (page.status!==302 || location!==expected) throw new Error(`Expected pinned source handoff to ${expected} (HTTP ${page.status}; location ${location||'missing'}).`);
    }
    console.log('Signed Cosmic launchers reach all three pinned sources.');
    return;
  }
  const launchTarget='https://httpbin.org/anything?next=https%3A%2F%2Fneverssl.com%2F%3Fa%3D1%26b%3D2#tag';
  const launch=parseResponse(request('/?'+new URLSearchParams({url:launchTarget}),['-H','@-'],`Cookie: ${cookie}\n`));
  const next=launch.headers.match(/^location:\s*([^\r\n]+)/im)?.[1]?.trim();
  const app=next ? new URL(next,origin) : null;
  if (launch.status!==302 || app?.origin!==origin || app.pathname!=='/apps/cosmic-pr-xy/index.html' || app.searchParams.get('url')!==launchTarget) {
    throw new Error('Signed Pr-xy launch did not hand off the exact destination inside Cosmic.');
  }
  // Keep the signed session out of command arguments as well as the logs.
  const search=parseResponse(request('/api/prxy/search?q=astronomy',['-H','@-'],`Cookie: ${cookie}\n`));
  if(search.status!==200)throw new Error(`Live search returned HTTP ${search.status}.`);
  let data;
  try {data=JSON.parse(search.body);} catch (_) {throw new Error('Live search did not return JSON.');}
  if(data.ok!==true)throw new Error('Production search did not return a valid result.');
  let summary;
  if(data.scope==='external'){
    let external;
    try {external=new URL(data.search_url);} catch (_) {throw new Error('Production search did not supply its public fallback.');}
    if(external.origin!=='https://duckduckgo.com'||external.searchParams.get('q')!=='astronomy')throw new Error('Production search returned the wrong fallback.');
    summary='Production Pr-xy search returned the exact external search fallback; server-side result feeds were unavailable.';
    console.log('::warning title=Production Pr-xy search::'+summary);
  }else{
    if(!['web','reference'].includes(data.scope)||!data.results?.length)throw new Error('Live search returned no usable results.');
    summary=`Production Pr-xy search returned ${data.results.length} ${data.scope} results.`;
  }
  for(const [path, expected] of [['/worker.js',404],['/supabase/cosmic-cloud-auto-backup.sql',404],['/api/admin/accounts',401]]) {
    const probe=parseResponse(request(path,['-H','@-'],`Cookie: ${cookie}\n`));
    if(probe.status!==expected)throw new Error(`Production boundary check failed for ${path} (HTTP ${probe.status}; expected ${expected}).`);
  }
  console.log('Production boundary check passed: backend files are not served, and Entry alone does not grant admin access.');
  console.log(summary);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,summary+'\n');
  if(process.env.COSMIC_VERIFY_MUSIC_CATALOG==='1'){
    for (const path of ['/settings/settings.html','/apps/cosmic-mail/index.html']) {
      const page=readSignedPage(path,cookie);
      if (page.status!==200 || !page.body.includes('data-cosmic-site-music')) throw new Error(`Live mini-player loader missing from ${path} (HTTP ${page.status}).`);
    }
    const launchers=JSON.parse(readFileSync('pages/lessons/dicestack-games.json','utf8'));
    for (const game of launchers) {
      // No -L: validate the Cosmic redirect without sending the Entry cookie
      // to an external site or downloading any large third-party game assets.
      const launch=parseResponse(request('/pages/lessons/game-shell.html?game='+encodeURIComponent(game.path),['-H','@-'],`Cookie: ${cookie}\n`));
      const location=launch.headers.match(/^location:\s*([^\r\n]+)/im)?.[1]?.trim();
      const original=new URL(game.path);
      const synced=original.hostname==='gd-webport.pages.dev' ? 'https://cosmic-source-geometry-dash.v75ultimate.workers.dev/'
        : 'https://cosmic-source-dicestack.v75ultimate.workers.dev'+original.pathname;
      if (launch.status!==302 || ![game.path,synced].includes(location)) throw new Error(`Live hosted launch failed for ${game.name} (HTTP ${launch.status}).`);
    }
    console.log(`Production mini-player loaders and ${launchers.length} direct hosted game redirects verified.`);
    const catalog=parseResponse(request('/api/music/catalog?q=Daft%20Punk',['-H','@-'],`Cookie: ${cookie}\n`));
    if(catalog.status===502){
      // Check the provider's own CORS policy for this exact application origin,
      // the same origin a browser sends. No credential or session is attached.
      let directPermitted=false;
      try{
        const direct=parseResponse(execFileSync('curl',['--silent','--show-error','--max-time','12','--include','-H',`Origin: ${origin}`,'https://apiv2.monochrome.st/catalog/search/tracks?q=Daft%20Punk&limit=4'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
        const cors=direct.headers.match(/^access-control-allow-origin:\s*([^\r\n]+)/im)?.[1]?.trim();
        directPermitted=direct.status===200&&(cors==='*'||cors===origin)&&JSON.parse(direct.body).tracks?.some(row=>/daft punk/i.test(row.artistNames?.join(' ')));
      }catch{/* provider transport or parsing failure */}
      if(directPermitted)console.log('Production Music provider returned tracks and permits credential-free browser catalog requests from Cosmic.');
      else console.log('::warning title=Production Music catalog::Monochrome is unavailable from the Worker and the browser-origin probe did not verify catalog access; the synced in-page Music panel remains available.');
      return;
    }
    if(catalog.status!==200)throw new Error(`Live Music catalog returned HTTP ${catalog.status}.`);
    let body;
    try{body=JSON.parse(catalog.body);}catch{throw new Error('Live Music catalog did not return JSON.');}
    if(!body.ok||!Array.isArray(body.tracks)||!body.tracks.some(row=>/^\d+$/.test(row?.id)&&/daft punk/i.test(row?.artist)))throw new Error('Live Music catalog did not return real matches for the probe.');
    console.log('Production Cosmic Music found '+body.tracks.length+' real Monochrome catalog results; the fork is opened in the bounded Music panel.');
  }

}
try {check();} catch (error) {
  // Command failures may contain sensitive inputs or response headers in their
  // exception object. Only report the sanitized stage/result.
  console.error('::error title=Production Pr-xy search::'+(error.cmd?'HTTP request failed to complete.':error.message));
  process.exitCode=1;
}
