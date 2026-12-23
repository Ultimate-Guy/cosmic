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
const geometryTarget='https://gd-webport.pages.dev/';
function verifyGeometryShell(page) {
  if(page.status!==200||!page.body.includes('src="https://cosmic-source-geometry-dash.v75ultimate.workers.dev/play/v5"')||
     !page.body.includes('id="geometry-panic"')||!page.body.includes('href="/pages/lessons/lessons.html"')) {
    throw new Error(`Live Geometry Dash shell or controls missing (HTTP ${page.status}).`);
  }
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
    verifyGeometryShell(parseResponse(request('/pages/lessons/game-shell.html?game='+encodeURIComponent(geometryTarget),['-H','@-'],`Cookie: ${cookie}\n`)));
    const launchers=[
      ['/pages/lessons/game-shell.html?game='+encodeURIComponent('https://dicestack88.github.io/files/ebclient.html'),'https://cosmic-source-dicestack.v75ultimate.workers.dev/files/ebclient.html'],
    ];
    for (const [path,expected] of launchers) {
      const page=parseResponse(request(path,['-H','@-'],`Cookie: ${cookie}\n`));
      const location=page.headers.match(/^location:\s*([^\r\n]+)/im)?.[1]?.trim();
      if (page.status!==302 || location!==expected) throw new Error(`Expected pinned source handoff to ${expected} (HTTP ${page.status}; location ${location||'missing'}).`);
    }
    console.log('Signed Cosmic launchers reach both pinned game sources.');
    return;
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
  if(process.env.COSMIC_VERIFY_PRXY_HANDOFF==='1'){
    const registry=JSON.parse(readSignedPage('/apps/apps.json',cookie).body);
    const prxy=registry.filter(app=>app.name==='Cosmic Pr-xy');
    const launcher='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg';
    if(prxy.length!==1||prxy[0].path!==launcher||registry.some(app=>String(app.path).includes('cosmicpr0xy.p-5778.workers.dev')))throw new Error('Unexpected production Pr-xy launcher.');
    const previous='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
    let configured, currentFrame=launcher;
    try {
      configured=new URL(process.env.COSMIC_PRXY_WORKER_URL).href;
      currentFrame=configured.replaceAll('&','&amp;').replaceAll("'",'&#39;');
    } catch { throw new Error('Invalid configured Pr-xy Worker address'); }
    for(const path of ['/apps/cosmic-pr-xy/embed','/apps/cosmic-pr-xy/launch']){
      const tile=parseResponse(request(path));
      if(tile.status!==200||!tile.body.includes(`id="appframe" title="Cosmic Pr-xy" src="${currentFrame}"`)||
        !/^cache-control:[^\r\n]*\bno-store\b/im.test(tile.headers))
        throw new Error('The Apps viewer did not iframe the exact configured Worker.');
    }
    for (const suffix of ['', '/', '/index', '/index.html']) {
      const oldApp=readSignedPage('/apps/cosmic-pr-xy'+suffix,cookie);
      if(oldApp.status!==200||!oldApp.body.includes(`src="${currentFrame}"`)||/data-proxy-option|notes-proxy-contract/.test(oldApp.body))
        throw new Error('An old Cosmic Pr-xy app bookmark did not use the configured launcher.');
    }
    for (const path of [launcher,previous,'https://cosmicpr0xy.p-5778.workers.dev/','https://cosmicpr0xy.v75ultimate.workers.dev/']) {
      const launcherPath='/apps/app.html?url='+encodeURIComponent(path)+'&name=Cosmic+Pr-xy';
      const page=readSignedPage(launcherPath,cookie);
      if(page.status!==200||!page.body.includes(`src="${currentFrame}"`)||page.body.includes('Page fallback:')||page.body.includes('cosmicpr0xy.p-5778.workers.dev'))
        throw new Error('Current or cached launcher link does not serve the fixed DogeHub iframe.');
    }
    const youtube=readSignedPage('/youtube/youtube.html',cookie);
    const youtubeFallback=readSignedPage('/scripts/cosmic-youtube-prxy-fallback.mjs?v=in-page-prxy-v2',cookie);
    if(youtube.status!==200||!youtube.body.includes('id="youtubePrxyFallback" hidden')||!youtube.body.includes('id="shortPrxyFallback" hidden')||youtube.body.includes('id="youtubePrxyFrame"')||
       youtubeFallback.status!==200||!youtubeFallback.body.includes("/apps/cosmic-pr-xy/embed"))throw new Error('Deployed Cosmic YouTube handoff or Apps launcher module is missing.');
    console.log('::notice title=Cosmic YouTube handoff::Production Watch and Shorts use the same-tab launcher for the configured Cosmic Pr-xy app.');
    const expectedLogin=readFileSync('apps/cosmic-pr-xy/login.html','utf8');
    for (const path of ['/apps/cosmic-pr-xy/login.html','/apps/cosmic-pr-xy/login']) {
      const login=parseResponse(request(path,['-H','Accept: text/html']));
      if(login.status!==200 || /cloak|global\s+notice|choose how cosmic opens/i.test(login.body) ||
         login.body.trim()!==expectedLogin.trim() ||
         !/^content-security-policy:[^\r\n]*frame-ancestors 'none'/im.test(login.headers)) {
        throw new Error(`Production Pr-xy sign-in at ${path} differs from the isolated login page.`);
      }
    }
    console.log('::notice title=Cosmic Pr-xy sign-in::Both public URLs serve the committed login HTML without cloak or Global Notice text and with frame-ancestors none.');
    const study=readSignedPage('/','');
    const lab=readSignedPage('/limit-lab/','');
    if(study.status!==200 || !study.body.includes('href="/limit-lab/"') ||
       !study.body.includes('action="/api/entry-auth" method="post"') ||
       !study.body.includes('action="/api/study-account-request" method="post"') ||
       lab.status!==200 || !lab.body.includes('72</strong>') || !lab.body.includes('href="/limit-lab/exam/"')) {
      throw new Error('Production study page lost Limit Lab or its existing account forms.');
    }
    console.log('::notice title=Cosmic calculus::Public Limit Lab course and existing Study Studio sign-in and account request forms verified.');
    const wrapper=readSignedPage('/apps/app.html',cookie);
    const bridge=readSignedPage('/scripts/cosmic-prxy-session.js',cookie);
    if(wrapper.status!==200||!wrapper.body.includes('/scripts/cosmic-prxy-session.js')||
       !wrapper.body.includes('bindCosmicPrxySession')||bridge.status!==200||
       bridge.body.trim()!==readFileSync('scripts/cosmic-prxy-session.js','utf8').trim()) {
      throw new Error('Production Cosmic Apps wrapper or Pr-xy bridge does not match the checked-in handoff.');
    }
    // Account passwords and bearer responses must not cross into a shared CDN
    // origin. No credentials are needed for these browser preflight probes.
    for (const [path,method,headers] of [
      ['/api/accounts/login','POST','content-type,x-cosmic-device'],
      ['/api/cosmic-profile','GET','authorization,x-cosmic-device']
    ]) {
      for (const source of ['https://cdn.jsdelivr.net', origin]) {
        const preflight=parseResponse(request(path,['-X','OPTIONS','-H',`Origin: ${source}`,
          '-H',`Access-Control-Request-Method: ${method}`,'-H',`Access-Control-Request-Headers: ${headers}`]));
        const allowed=preflight.headers.match(/^access-control-allow-origin:\s*([^\r\n]+)/im)?.[1]?.trim();
        if(preflight.status!==204 || allowed!==(source===origin?origin:undefined)) {
          throw new Error('Unexpected production account CORS preflight.');
        }
      }
    }
    console.log('::notice title=Cosmic account CORS::Login and profile preflights allow the Cosmic origin only among the origins tested; cdn.jsdelivr.net gets no Access-Control-Allow-Origin header.');
    const session='/api/cosmic-pr-xy/session';
    const publicProbe=parseResponse(request(session,['-H',`Origin: ${origin}`,'-H','Content-Type: application/json','--data-binary','{}']));
    if(publicProbe.status!==401||JSON.parse(publicProbe.body).ticket)throw new Error('Production Pr-xy ticket endpoint did not reject a request without Entry.');
    const payload=JSON.stringify({username:'cosmic_signed_out_probe',nonce:randomBytes(16).toString('hex')});
    const probe=originHeader=>parseResponse(request(session,['-H','@-','--data-binary',payload],
      `Cookie: ${cookie}\nOrigin: ${originHeader}\nContent-Type: application/json\n`));
    for(const [originHeader,status] of [[origin,401],['https://cosmicpr0xy.p-5778.workers.dev',403]]){
      const result=probe(originHeader);
      const body=JSON.parse(result.body);
      if(result.status!==status||body.ticket||/^access-control-allow-origin:/im.test(result.headers)) {
        throw new Error(`Production Pr-xy ticket denial check failed (expected HTTP ${status}).`);
      }
    }
    const response=parseResponse(request('/api/cosmic-pr-xy/session-config',['-H','@-'],`Cookie: ${cookie}\n`));
    const config=JSON.parse(response.body);
    if(response.status!==200||typeof config.ready!=='boolean'||typeof config.signingSecretConfigured!=='boolean'||
       config.ready!==false)throw new Error('Invalid production Pr-xy session configuration status.');
    const lines=[
      'Production Pr-xy: Ultimate-Guy is the registered launcher; legacy links use the same CDN iframe; no ticket issued without a Cosmic account (401) or to the companion origin directly (403).',
      `Production Pr-xy: signing secret configured: ${config.signingSecretConfigured?'yes':'no'}; embedded launch ready: ${config.ready?'yes':'no'}.`
    ];
    lines.forEach(line=>console.log(line));
    console.log(`::notice title=Cosmic Pr-xy account handoff::CDN launcher and legacy URL compatibility passed. Signed-out and cross-origin denial passed. Signing secret configured: ${config.signingSecretConfigured?'yes':'no'}. Embedded launch ready: ${config.ready?'yes':'no'}.`);
    if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
  }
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
      if(game.path===geometryTarget){verifyGeometryShell(launch);continue;}
      const synced='https://cosmic-source-dicestack.v75ultimate.workers.dev'+original.pathname;
      if (launch.status!==302 || ![game.path,synced].includes(location)) throw new Error(`Live hosted launch failed for ${game.name} (HTTP ${launch.status}).`);
    }
    console.log(`Production mini-player loaders and ${launchers.length} hosted game launchers verified.`);
    const catalog=parseResponse(request('/api/music/library',['-H','@-'],`Cookie: ${cookie}\n`));
    if(catalog.status!==200)throw new Error(`Live Music library returned HTTP ${catalog.status}.`);
    const body=JSON.parse(catalog.body);
    if(body?.ok!==true||!Array.isArray(body.tracks))throw new Error('Live Music library did not return a valid catalog.');
    console.log(`Production Music library verified (${body.tracks.length} approved recordings).`);
    const musicConfig=parseResponse(request('/api/music/download-config',['-H','@-'],`Cookie: ${cookie}\n`));
    if(musicConfig.status!==200)throw new Error(`Cosmic download configuration returned HTTP ${musicConfig.status}.`);
    const musicConfigured=!!JSON.parse(musicConfig.body).playbackSiteKey;
    if(!musicConfigured)console.warn('::warning::The production Worker has no Monochrome verification site key. Protected downloads are not enabled.');
    const provider=parseResponse(request('/api/music/catalog?q=Blue%20Moon',['-H','@-'],`Cookie: ${cookie}\n`));
    if(provider.status===200&&Array.isArray(JSON.parse(provider.body)?.tracks)) {
      console.log(`Production Monochrome metadata search verified (${JSON.parse(provider.body).tracks.length} results).`);
    }else if(provider.status===502){
      console.warn('::warning::Monochrome public metadata was unavailable from the Worker; the browser will try the public search endpoint directly.');
    }else throw new Error(`Unexpected Cosmic metadata route response (HTTP ${provider.status}).`);

  }

}
try {check();} catch (error) {
  // Command failures may contain sensitive inputs or response headers in their
  // exception object. Only report the sanitized stage/result.
  console.error('::error title=Production Pr-xy search::'+(error.cmd?'HTTP request failed to complete.':error.message));
  process.exitCode=1;
}
