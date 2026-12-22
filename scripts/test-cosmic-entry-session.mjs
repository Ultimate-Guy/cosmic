#!/usr/bin/env node
// Server-side Entry session regression suite.
//
// Verifies that the Worker:
//   1. answers every raw GET without a session cookie with the AP Calculus
//      facade (decoy page, stub scripts, decoy SW/manifest, 404s for app
//      assets) instead of the real application surface;
//   2. verifies the access code in /api/entry-auth and issues a signed
//      HttpOnly session cookie (never embedding the code in served HTML);
//   3. rate-limits failed entry attempts per client;
//   4. releases the real HTML/scripts/assets only to valid sessions, and
//      flags the real lessons.html so the Entry gate auto-advances.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const ENTRY_CODE = 'test-entry-access-code';
const OWNER_PASSWORD = 'test-owner-password';
const validationWorkflow = fs.readFileSync('.github/workflows/static.yml', 'utf8');
assert.equal((validationWorkflow.match(/COSMIC_ENTRY_OWNER_PASSWORD: \$\{\{ secrets\.COSMIC_ADMIN_PASSWORD \}\}/g) || []).length, 11,
  'all live entry checks must use the existing GitHub admin-password secret');
assert.ok(!validationWorkflow.includes('secrets.COSMIC_ENTRY_OWNER_PASSWORD'), 'no duplicate GitHub secret is required');
const liveSearchStep=validationWorkflow.split('      - name: Verify a signed-in production Pr-xy search')[1]?.split('\n  validate-prxy-search:')[0]||'';
assert.match(liveSearchStep,/COSMIC_ENTRY_OWNER_PASSWORD: \$\{\{ secrets\.COSMIC_ADMIN_PASSWORD \}\}/,'search credentials are scoped to the live verification step');
const geometryStep=validationWorkflow.split('      - name: Launch live Geometry Dash and wait for gameplay')[1]?.split('\n  github-pages:')[0]||'';
assert.match(geometryStep,/COSMIC_ENTRY_OWNER_PASSWORD: \$\{\{ secrets\.COSMIC_ADMIN_PASSWORD \}\}/,'Geometry Dash Entry credentials are scoped to the live verification step');
assert.match(geometryStep.split('- name: Download the live offline pack')[1]||'',/COSMIC_ENTRY_OWNER_PASSWORD: \$\{\{ secrets\.COSMIC_ADMIN_PASSWORD \}\}/,'the live Studio offline test has its own scoped Entry credentials');
const ORIGIN = 'https://cosmicv2.test';
const DEVICE = (n) => ('ab'.repeat(15) + String(n)).slice(0, 32);

const MARKERS = {
  '/': '<!doctype html><html><head><title>Learn Calculus</title></head><body><div id="cc-root"></div></body></html>',
  '/index.html': '<!doctype html><html><head><title>Learn Calculus</title></head><body><div id="cc-root"></div></body></html>',
  '/pages/lessons/lessons.html': '<!doctype html><html><head><title>Learn Calculus</title></head><body><div id="password-gate"></div><script src="../../scripts/cosmic-hub.js"></script></body></html>',
  '/scripts/cosmic-hub.js': 'const COSMIC_HUB_RELEASE = "cosmic-hub-v15-aran-profile-compaction";',
  '/sw.js': "self.addEventListener('install', () => {});",
  '/manifest.json': '{"name":"Calculus Studio","short_name":"Calculus"}',
  '/pages/lessons/games.json': '[{"name":"Test Game","path":"pages/lessons/test/index.html"}]',
  '/deployment.json': '{"source_commit":"abc123"}',
  '/css/otherpages.css': 'body{color:#061410}',
  '/favicon.ico': 'ICO-BYTES',
  '/pages/lessons/Test Game/index.html': '<!doctype html><html><body>game</body></html>'
};

const assets = {
  fetch: async (request) => {
    const url = new URL(request.url);
    const marker = MARKERS[url.pathname];
    if (marker === undefined) return new Response('not found', { status: 404 });
    return new Response(marker, {
      status: 200,
      headers: {
        'content-type': url.pathname.endsWith('.json') ? 'application/json'
          : url.pathname.endsWith('.js') ? 'application/javascript'
          : url.pathname.endsWith('.css') ? 'text/css'
          : 'text/html; charset=UTF-8'
      }
    });
  }
};

globalThis.fetch = async () => new Response('upstream-not-expected', { status: 500 });

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmic-entry-session-'));
const modulePath = path.join(directory, 'worker.mjs');
fs.copyFileSync('worker.js', modulePath);

try {
  const worker = (await import(pathToFileURL(modulePath).href)).default;
  const env = { ASSETS: assets, ENTRY_ACCESS_CODE: ENTRY_CODE, COSMIC_ADMIN_PASSWORD: OWNER_PASSWORD };

  const req = (path, headers = {}) => new Request(ORIGIN + path, { headers });
  const browser = (path, headers = {}) =>
    req(path, { 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'User-Agent': 'Mozilla/5.0', ...headers });
  const cookieFrom = (response) => {
    const raw = String(response.headers.get('set-cookie') || '');
    const match = raw.match(/study_session=([^;]+)/);
    assert.ok(match, 'Set-Cookie must carry the study_session cookie');
    return 'study_session=' + match[1];
  };

  const probeId='9'.repeat(32);
  const documentCheck=await worker.fetch(req('/api/document-check?id='+probeId),env);
  assert.equal(documentCheck.status,200);
  assert.equal(documentCheck.headers.get('cache-control'),'no-store');
  assert.match(await documentCheck.text(),new RegExp(`^<!doctype html><title>Document check</title><p>document-check:${probeId}</p>$`));
  assert.equal((await worker.fetch(req('/api/document-check?id=%3Cscript%3E'),env)).status,404);

  // 1. Unauthenticated raw inspection sees only the AP Calculus facade.
  const facadeRoot = await worker.fetch(browser('/'), env);
  assert.equal(facadeRoot.status, 200);
  const facadeHtml = await facadeRoot.text();
  assert.ok(facadeHtml.includes('AP Calculus AB — Interactive Study Studio'));
  for (const shortcut of ['1','sheet','quiz']) assert.ok(facadeHtml.includes('data-study-go="'+shortcut+'"'));
  assert.ok(facadeHtml.includes('name="admin_password"') && facadeHtml.includes('method="post"'));
  assert.match(facadeHtml,/action="\/api\/study-account-request" method="post"/);
  assert.equal(facadeRoot.headers.get('cache-control'),'no-store');
  assert.equal(facadeRoot.headers.get('x-cosmic-study-page'),'1');
  const reserveCalls=[];
  const denied={ok:true,banned:true,reason:'<script>not executable</script>'};
  const bannedId='a'.repeat(32);
  const testEnv={...env,USERNAME_REGISTRY:{idFromName:()=>0,get:()=>({async fetch(req){
    if(new URL(req.url).pathname==='/site-ban-check'){
      return Response.json((req.headers.get('Cookie')||'').includes(bannedId)?denied:{ok:true,banned:false});
    }
    assert.equal(new URL(req.url).pathname,'/reserve');
    const fields=await req.json();reserveCalls.push(fields);
    if(fields.username==='blocked')return Response.json({...denied,ok:false,error:'site-banned'},{status:403});
    if(fields.username==='existing')return Response.json({ok:false,error:'taken'},{status:409});
    return Response.json({ok:true,pending:true,request_id:'mock-private-id',request_token:'mock-private-token'});
  }})}};
  const signup=async(username,overrides={})=>worker.fetch(new Request(ORIGIN+'/api/study-account-request',{
    method:'POST',headers:{Origin:ORIGIN,...overrides.headers},
    body:new URLSearchParams({username,password:'test-form-password',confirm_password:overrides.confirm||'test-form-password'})
  }),testEnv);
  const pending=await signup('new applicant');assert.equal(pending.status,202);
  const receipt=await pending.text();assert.match(receipt,/sent to the owner/);
  assert.doesNotMatch(receipt,/mock-private|test-form-password/,'receipt never exposes tokens or passwords');
  assert.deepEqual(reserveCalls,[{username:'new applicant',password:'test-form-password'}]);
  assert.equal((await signup('new applicant',{confirm:'mismatch'})).status,400);
  assert.equal((await signup('new applicant',{headers:{Origin:'https://untrusted.example'}})).status,403);
  assert.equal(reserveCalls.length,1,'invalid form posts never reach signup');
  assert.equal((await signup('existing')).status,409);
  const blocked=await signup('blocked');assert.equal(blocked.status,403);
  const banText=await blocked.text();assert.match(banText,/You are banned from Cosmic/);
  assert.doesNotMatch(banText,/<script>not executable/);
  const cookie='cosmic_device_id='+bannedId;
  const blockedRoot=await worker.fetch(req('/',{Cookie:cookie}),testEnv);
  assert.equal(blockedRoot.status,403,'ban also blocks bare GET without Accept');
  assert.match(await blockedRoot.text(),/You are banned from Cosmic/);
  const blockedSignin=await worker.fetch(new Request(ORIGIN+'/api/entry-auth',{
    method:'POST',headers:{Cookie:cookie},body:new URLSearchParams({code:ENTRY_CODE,admin_password:OWNER_PASSWORD})
  }),testEnv);
  assert.equal(blockedSignin.status,403);assert.equal(blockedSignin.headers.get('set-cookie'),null);
  assert.doesNotMatch(await blockedSignin.text(),/Interactive Study Studio/);
  const inlineScript=facadeHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(inlineScript, 'study page keeps its self-contained interactive script');
  new vm.Script(inlineScript[1], {filename:'study-page.js'});
  const progressStart=inlineScript[1].indexOf('var rec=state.units[unitKey]');
  const progressEnd=inlineScript[1].indexOf('refreshProgress();',progressStart)+'refreshProgress();'.length;
  assert.ok(progressStart>=0 && progressEnd>progressStart);
  const state={units:{}};
  const updateProgress=new Function('state','unitKey','qIndex','ok','qs','saveState','refreshProgress',inlineScript[1].slice(progressStart,progressEnd));
  const update=(question,correct)=>updateProgress(state,'1',question,correct,[1,2,3],()=>{},()=>{});
  update(0,true); update(0,true); update(1,false); update(1,true);
  assert.equal(state.units['1'].correct,2, 'reloading and repeating a correct answer must not inflate progress');
  assert.equal(state.units['1'].answered,2, 'each question only counts once');
  assert.ok(facadeHtml.includes('At the point (3, 3), dy/dx'), 'implicit differentiation example uses a point on the curve');

  for (const [path, expect, extra] of [
    ['/index.html', 'facade'],
    ['/pages/lessons/lessons.html', 'facade'],
    ['/scripts/cosmic-hub.js', 'stub', { 'Sec-Fetch-Dest': 'script', 'Sec-Fetch-Site': 'same-origin' }],
    ['/sw.js', 'stub-sw'],
    ['/manifest.json', 'facade-json'],
    ['/pages/lessons/games.json', 'facade-json'],
    ['/deployment.json', 'not-found'],
    ['/css/otherpages.css', 'not-found'],
    ['/favicon.ico', 'favicon'],
    ['/pages/lessons/Test Game/index.html', 'not-found'],
    ['/settings/settings.html', 'not-found'],
    ['/robots.txt', 'robots']
  ]) {
    const response = await worker.fetch(browser(path, extra || {}), env);
    const text = await response.text();
    switch (expect) {
      case 'facade':
        assert.equal(response.status, 200, path);
        assert.ok(text.includes('AP Calculus AB'), path + ' must serve the study facade');
        assert.ok(!text.includes('cc-root') && !text.includes('COSMIC_HUB_RELEASE'), path + ' must not leak the app shell');
        break;
      case 'stub':
        assert.equal(response.status, 200, path);
        assert.ok(text.includes('CalculusStudyMeta'), path + ' must serve the script stub');
        assert.ok(!text.includes('COSMIC_HUB_RELEASE'), path + ' must not leak the real script');
        break;
      case 'stub-sw':
        assert.equal(response.status, 200, path);
        assert.ok(text.includes('Calculus Studio service worker'), path + ' must serve the decoy service worker');
        assert.ok(!text.includes('cosmic-shell'), path + ' must not leak the real service worker');
        break;
      case 'facade-json':
        assert.equal(response.status, 200, path);
        assert.ok(text.includes('AP Calculus AB'), path + ' must serve the course JSON facade');
        assert.ok(!text.includes('Test Game'), path + ' must not leak the real catalog');
        break;
      case 'not-found':
        assert.equal(response.status, 404, path);
        assert.ok(!text.includes('COSMIC_HUB_RELEASE') && !text.includes('source_commit'), path + ' must not leak app data');
        break;
      case 'favicon':
        assert.equal(response.status, 200, path);
        assert.ok(response.headers.get('content-type').includes('image/svg+xml'), path);
        assert.ok(!text.includes('ICO-BYTES'), path + ' must not leak the real favicon');
        break;
      case 'robots':
        assert.equal(response.status, 200, path);
        assert.ok(text.includes('User-agent'), path);
        break;
      default:
        assert.fail('unexpected expectation ' + expect);
    }
  }

  // 2. Entry verification: wrong code rejected, right code issues a cookie.
  const wrongMethod = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', { method: 'PUT' }), env);
  assert.equal(wrongMethod.status, 405, 'only GET/POST/OPTIONS are allowed on /api/entry-auth');
  const wrongPost = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cosmic-Device': DEVICE(1) },
    body: JSON.stringify({ code: 'wrong-code-12345' })
  }), env);
  assert.equal(wrongPost.status, 401);
  assert.ok(!wrongPost.headers.get('set-cookie'));

  const noOwner = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'Content-Type':'application/json', 'X-Cosmic-Device':DEVICE(2)},
    body:JSON.stringify({code:ENTRY_CODE})
  }), env);
  assert.equal(noOwner.status, 401, 'new browsers require owner approval');
  assert.ok(!noOwner.headers.get('set-cookie'));
  const badOwner = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'Content-Type':'application/json', 'X-Cosmic-Device':DEVICE(2)},
    body:JSON.stringify({code:ENTRY_CODE,admin_password:'wrong-owner'})
  }), env);
  assert.equal(badOwner.status, 401);
  assert.ok(!badOwner.headers.get('set-cookie'));
  const forgedOwnerBypass = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'Content-Type':'application/json',Cookie:'study_session=invalid.invalid','X-Cosmic-Device':DEVICE(2)},
    body:JSON.stringify({code:ENTRY_CODE})
  }), env);
  assert.equal(forgedOwnerBypass.status, 401, 'a forged returning-browser cookie cannot bypass owner approval');
  assert.ok(!forgedOwnerBypass.headers.get('set-cookie'));
  for(const version of [1,2]){
    const encoded=Buffer.from(JSON.stringify({v:version,exp:Date.now()+60000})).toString('base64url');
    const signingSecret=version===1?ENTRY_CODE:'cosmic-entry-session-v2:'+ENTRY_CODE;
    const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(signingSecret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const signature=Buffer.from(await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(encoded))).toString('base64url');
    const attacker=await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
      method:'POST', headers:{'Content-Type':'application/json',Cookie:'study_session='+encoded+'.'+signature,'X-Cosmic-Device':DEVICE(2)},
      body:JSON.stringify({code:ENTRY_CODE})
    }),env);
    assert.equal(attacker.status,401, 'a cookie signed using the shared entry code cannot bypass owner approval');
    assert.ok(!attacker.headers.get('set-cookie'));
  }
  const goodPost = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cosmic-Device': DEVICE(2) },
    body: JSON.stringify({ code: ENTRY_CODE, admin_password: OWNER_PASSWORD })
  }), env);
  assert.equal(goodPost.status, 200);
  const setCookie = String(goodPost.headers.get('set-cookie') || '');
  assert.ok(setCookie.includes('HttpOnly') && setCookie.includes('Secure'), 'session cookie must be HttpOnly and Secure');
  const sessionCookie = cookieFrom(goodPost);
  const returnPost = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'Content-Type':'application/json',Cookie:sessionCookie,'X-Cosmic-Device':DEVICE(6)},
    body:JSON.stringify({code:ENTRY_CODE})
  }), env);
  assert.equal(returnPost.status, 200, 'a previously approved browser does not need the owner password again');
  const missingConfiguration = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'Content-Type':'application/json','X-Cosmic-Device':DEVICE(7)},
    body:JSON.stringify({code:ENTRY_CODE,admin_password:OWNER_PASSWORD})
  }), {...env,COSMIC_ADMIN_PASSWORD:''});
  assert.equal(missingConfiguration.status, 503, 'new browsers fail closed when owner verification is not configured');
  assert.ok(!missingConfiguration.headers.get('set-cookie'));

  // 3. Valid session releases the real content (and only then).
  const realRoot = await worker.fetch(browser('/', { Cookie: sessionCookie }), env);
  assert.equal(realRoot.status, 200);
  assert.ok((await realRoot.text()).includes('cc-root'), 'session holders must receive the real root shell');

  const realScript = await worker.fetch(req('/scripts/cosmic-hub.js', { 'Sec-Fetch-Dest': 'script', 'Sec-Fetch-Site': 'same-origin', Cookie: sessionCookie }), env);
  assert.equal(realScript.status, 200);
  assert.ok((await realScript.text()).includes('COSMIC_HUB_RELEASE'), 'session holders must receive the real script');

  const realLessons = await worker.fetch(browser('/pages/lessons/lessons.html', { Cookie: sessionCookie }), env);
  assert.equal(realLessons.status, 200);
  const lessonsHtml = await realLessons.text();
  assert.ok(lessonsHtml.includes('password-gate'), 'session holders must receive the real Entry page');
  assert.ok(lessonsHtml.includes('window.__COSMIC_ENTRY_SESSION__=true'), 'verified sessions must be flagged into the real page for auto-advance');

  const realCatalog = await worker.fetch(req('/pages/lessons/games.json', { 'Sec-Fetch-Dest': 'empty', 'Sec-Fetch-Site': 'same-origin', Cookie: sessionCookie }), env);
  assert.ok((await realCatalog.text()).includes('Test Game'), 'session holders must receive the real catalog');

  // 3b. Classic HTML form entry (the facade sidebar form): sign-in must work
  // with no JavaScript and in browsers without <dialog> support. Form success
  // 303-redirects back to the site with the session cookie installed; form
  // failure answers with a themed page, not JSON, and never leaks the app.
  const formWrong = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Cosmic-Device': DEVICE(4) },
    body: 'code=wrong-form-code'
  }), env);
  assert.equal(formWrong.status, 401);
  const formWrongText = await formWrong.text();
  assert.ok(formWrongText.includes('<!doctype html'), 'form failure answers with a themed page');
  assert.ok(formWrongText.includes('not recognized'), 'form failure explains the problem');
  assert.ok(!formWrongText.includes('cc-root'), 'form failure must not leak the app shell');
  assert.ok(!formWrong.headers.get('set-cookie'), 'form failure must not issue a cookie');

  const formGood = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Cosmic-Device': DEVICE(5) },
    body: 'code=' + encodeURIComponent(ENTRY_CODE) + '&admin_password=' + encodeURIComponent(OWNER_PASSWORD)
  }), env);
  assert.equal(formGood.status, 303, 'form success redirects back to the site');
  assert.equal(formGood.headers.get('location'), '/');
  const formCookie = cookieFrom(formGood);
  const formHolderRoot = await worker.fetch(browser('/', { Cookie: formCookie }), env);
  assert.equal(formHolderRoot.status, 200);
  const signedHome=await formHolderRoot.text();
  assert.ok(signedHome.includes('cc-root'), 'form-minted session releases the real root shell');
  assert.match(signedHome,/__COSMIC_HOME_ENTRY_VERIFIED__=true/, 'Home may restore Entry only after server verification');
  assert.match(formHolderRoot.headers.get('cache-control'),/no-store/);
  const unsignedHome=await worker.fetch(browser('/'),env);
  assert.doesNotMatch(await unsignedHome.text(),/__COSMIC_HOME_ENTRY_VERIFIED__/, 'public root never carries the signed Home marker');

  const approvedForm = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{Cookie:formCookie}, body:new URLSearchParams({code: ENTRY_CODE})
  }), env);
  assert.equal(approvedForm.status,303,'approved browsers can submit a form without owner approval');
  const newForm = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method:'POST', headers:{'CF-Connecting-IP':'192.0.2.6'}, body:new URLSearchParams({code: ENTRY_CODE})
  }), env);
  assert.equal(newForm.status,401);assert.match(await newForm.text(),/needs owner approval/);
  assert.equal(newForm.headers.get('set-cookie'),null);

  const musicRequests=[];
  const musicEnv={...env,COSMIC_SOURCE_MUSIC:{fetch:async(request)=>{
    musicRequests.push(new URL(request.url).pathname);
    for(const name of ['Cookie','Authorization','Origin','Referer'])assert.equal(request.headers.has(name),false);
    if(musicRequests.at(-1)==='/library')return Response.json({ok:true,tracks:[]});
    return new Response('small fixture',{headers:{'Content-Type':'audio/flac','Content-Length':'13'}});
  }}};
  const library='/api/music/library';
  const recording='/api/music/recording/track-1/'+'a'.repeat(40);
  assert.equal((await worker.fetch(req(library),musicEnv)).status,404);
  assert.equal((await worker.fetch(req(recording),musicEnv)).status,404);
  assert.equal((await worker.fetch(req('/api/music/source',{Cookie:formCookie}),musicEnv)).status,410);
  assert.deepEqual(await (await worker.fetch(req(library,{Cookie:formCookie,Authorization:'discard-me'}),musicEnv)).json(),{ok:true,tracks:[]});
  const musicFile=await worker.fetch(req(recording,{Cookie:formCookie}),musicEnv);
  assert.equal(musicFile.headers.get('content-type'),'audio/flac');
  assert.equal(musicFile.headers.get('cache-control'),'private, no-store');
  assert.equal(await musicFile.text(),'small fixture');
  assert.deepEqual(musicRequests,['/library',recording.slice('/api/music'.length)]);

  const config='/api/music/download-config';
  assert.equal((await worker.fetch(req(config),musicEnv)).status,404);
  assert.deepEqual(await (await worker.fetch(req(config,{Cookie:formCookie}),musicEnv)).json(),{playbackSiteKey:null});
  assert.deepEqual(await (await worker.fetch(req(config,{Cookie:formCookie}),{...musicEnv,COSMIC_MONOCHROME_TURNSTILE_SITE_KEY:'fixture_cosmic_site_key'})).json(),{playbackSiteKey:'fixture_cosmic_site_key'});
  const catalogPath='/api/music/catalog?q=fixture';
  assert.equal((await worker.fetch(req(catalogPath),musicEnv)).status,404);
  assert.equal((await worker.fetch(req('/api/music/catalog',{Cookie:formCookie}),musicEnv)).status,400);
  const savedFetch=globalThis.fetch;
  try{
    globalThis.fetch=async(target,options)=>{
      assert.equal(String(target),'https://apiv2.monochrome.st/catalog/search/tracks?q=fixture&limit=16');
      assert.equal(new Headers(options.headers).has('cookie'),false);
      return Response.json({tracks:[{trackId:'123456789012345678',title:'Fixture Song',artistNames:['Artist'],artwork:'https://apiv2.monochrome.st/default/proxy/mi/fixture.jpg',privateUrl:'discard'}, {trackId:'x:no',title:'Unavailable',playable:false}]});
    };
    const search=await worker.fetch(req(catalogPath,{Cookie:formCookie}),musicEnv);
    assert.equal(search.status,200);
    assert.deepEqual(await search.json(),{ok:true,tracks:[{id:'123456789012345678',title:'Fixture Song',artist:'Artist',explicit:false,artwork:'https://apiv2.monochrome.st/default/proxy/mi/fixture.jpg'}]});
  }finally{globalThis.fetch=savedFetch;}

  const forged = await worker.fetch(browser('/', { Cookie: 'study_session=eyJ2IjoxLCJleHAiOjk5OTk5OTk5OTk5fQ.forge' }), env);
  assert.ok((await forged.text()).includes('AP Calculus AB'), 'a forged signature must not release the app');

  // 4. Failed attempts are rate-limited per client (8 in 15 minutes).
  const bombDevice = DEVICE(3);
  for (let i = 0; i < ENTRY_CODE.length && i < 8; i++) {
    const probe = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Cosmic-Device': bombDevice },
      body: JSON.stringify({ code: 'xxxxxxxxxxxx' })
    }), env);
    assert.equal(probe.status, 401, 'attempt ' + (i + 1));
  }
  const locked = await worker.fetch(new Request(ORIGIN + '/api/entry-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Cosmic-Device': bombDevice },
    body: JSON.stringify({ code: ENTRY_CODE })
  }), env);
  assert.equal(locked.status, 429, 'the client must be locked out after repeated failures');
  assert.ok(!locked.headers.get('set-cookie'));
  const status = await worker.fetch(req('/api/entry-auth', { Cookie: sessionCookie }), env);
  const statusBody = await status.json();
  assert.equal(status.status, 200);
  assert.equal(statusBody.authenticated, true, 'GET /api/entry-auth must report the session state');

  // The legacy lessons page may be hosted on another origin. It must lead a
  // new browser to the real first-party math sign-in without leaking the code
  // into a URL or asking for the owner password inside the hub.
  const lessons = fs.readFileSync('pages/lessons/lessons.html','utf8');
  const fallback = lessons.slice(lessons.indexOf('let entrySubmitting=false;'),lessons.indexOf("        document.getElementById('pass-field').addEventListener"));
  async function exerciseFallback(origin,reply) {
    const field={value:ENTRY_CODE},error={style:{display:'none'},textContent:''};
    let calls=0,target='',finished=false,opts=null;
    const context={AbortSignal,WORKER_ORIGIN:ORIGIN,location:{origin,assign:url=>{target=url;}},document:{getElementById:id=>id==='pass-field'?field:error},window:{},hasKnownCosmicAccount:()=>false,finishEntry:()=>{finished=true;},fetch:async (_url,options)=>{calls++;opts=options;return reply;}};
    vm.runInNewContext(fallback+'\nthis.runCheck=checkPass;',context);
    await context.runCheck();return {field,error,calls,target,finished,opts};
  }
  let fallbackCase=await exerciseFallback('https://mirror.example',null);
  assert.equal(fallbackCase.calls,0);assert.equal(fallbackCase.target,ORIGIN+'/');assert.equal(fallbackCase.field.value,'');
  fallbackCase=await exerciseFallback(ORIGIN,{ok:false,status:401,json:async()=>({error:'invalid-owner-password'})});
  assert.equal(fallbackCase.target,ORIGIN+'/');assert.equal(fallbackCase.field.value,'');assert.equal(fallbackCase.opts.credentials,'include');
  fallbackCase=await exerciseFallback(ORIGIN,{ok:true,status:200,json:async()=>({ok:true})});
  assert.equal(fallbackCase.finished,true);assert.equal(fallbackCase.target,'');
  console.log('Entry session tests passed: facade-only raw inspection, server-side code verification, signed HttpOnly cookie, real-content release, cross-origin fallback and per-client rate limiting.');
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
