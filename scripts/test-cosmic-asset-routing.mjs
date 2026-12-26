// Integration test the actual Wrangler assets router, not just worker.fetch().
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import net from 'node:net';

const socket=net.createServer();
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const dev=spawn('npx',['--yes','wrangler@4','dev','--local','--ip','127.0.0.1','--port',String(port),'--var','COSMIC_HOSTED_SOURCE_SYNC:disabled','--var','COSMIC_PRXY_WORKER_URL:https://companion.test/','--var','ENTRY_ACCESS_CODE:test-entry-only','--var','COSMIC_ADMIN_PASSWORD:test-owner-only'],{stdio:['ignore','pipe','pipe'],detached:true});
let logs='';
for(const stream of [dev.stdout,dev.stderr])stream.on('data',chunk=>{logs+=chunk.toString();if(logs.length>20000)logs=logs.slice(-20000);});
try{
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Wrangler startup timed out: '+logs.slice(-2000))),60000);
    function ready(chunk){if(chunk.toString().includes('Ready on')){clearTimeout(timer);resolve();}}
    dev.stdout.on('data',ready);dev.stderr.on('data',ready);
    dev.once('exit',code=>{clearTimeout(timer);reject(new Error('Wrangler exited '+code+': '+logs.slice(-2000)));});
  });
  const base=`http://127.0.0.1:${port}`;
  async function get(path,options){return fetch(base+path,options);}
  let r=await get('/');assert.equal(r.status,200);assert.match(await r.text(),/AP Calculus AB/);
  r=await get('/pages/lessons/lessons.html');const publicHtml=await r.text();assert.match(publicHtml,/AP Calculus AB/);assert.doesNotMatch(publicHtml,/data-cosmic-(?:quick-exit|site-music)/);
  r=await get('/pages/lessons/lessons');
  assert.equal(r.status,200);
  const publicCleanEntry=await r.text();
  assert.match(publicCleanEntry,/AP Calculus AB/);
  assert.doesNotMatch(publicCleanEntry,/window\.__COSMIC_ENTRY_SESSION__=true|data-cosmic-(?:quick-exit|site-music)/);
  assert.match(publicHtml,/href="\/limit-lab\/"/);
  assert.match(publicHtml,/action="\/api\/entry-auth" method="post"/);
  assert.match(publicHtml,/action="\/api\/study-account-request" method="post"/);
  r=await get('/limit-lab/');assert.equal(r.status,200);assert.match(await r.text(),/72<\/strong>/);
  r=await get('/limit-lab/units/3/implicit-differentiation/');assert.equal(r.status,200);assert.match(await r.text(),/src="\/limit-lab\/assets\/study\.mjs"/);
  r=await get('/limit-lab/assets/study.mjs');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);
  r=await get('/calculus-study/build.mjs');assert.equal(r.status,404);
  r=await get('/pages/lessons/games.json');assert.match(await r.text(),/AP Calculus AB/);
  r=await get('/scripts/cosmic-hub.js');assert.equal(r.status,200);assert.match(await r.text(),/COSMIC_HUB_RELEASE/);
  r=await get('/apps/cosmic-pr-xy/notes-proxy-contract.mjs');assert.equal(r.status,200);assert.match(await r.text(),/NOTES_PROXY_OPTIONS/);
  r=await get('/css/fontawesome.css');assert.equal(r.status,200);assert.match(await r.text(),/fontawesome|font-face/i);
  r=await get('/imgs/cosmic.png');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/image\/png/);
  for(const path of ['/worker.js','/wrangler.jsonc','/ugs-cdn/gh/example/public@'+'a'.repeat(40)+'/asset.png']){
    r=await get(path);assert.equal(r.status,404,`${path} must not bypass the Entry gate`);
  }
  for(const path of ['/apps/cosmic-pr-xy/login.html','/apps/cosmic-pr-xy/login']) {
    r=await get(path+'?return=fixture',{redirect:'manual'});
    assert.equal(r.status,200,`${path} must be public without a redirect`);
    assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
    const html=await r.text();
    assert.doesNotMatch(html,/cloak|global\s+notice|choose how cosmic opens/i);
    assert.equal(html,readFileSync('apps/cosmic-pr-xy/login.html','utf8'));
  }
  for(const [file,type] of [['login.js',/javascript/],['login.css',/text\/css/]]) {
    r=await get('/apps/cosmic-pr-xy/'+file);assert.equal(r.status,200);assert.match(r.headers.get('content-type')||'',type);
    if(file==='login.js') assert.match(r.headers.get('cache-control')||'',/\bno-store\b/,'login.js must not be reused from a browser cache');
  }
  r=await get('/api/cosmic-pr-xy/return-config',{headers:{Origin:'https://cdn.jsdelivr.net'}});
  assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),null);
  assert.deepEqual((await r.json()).copies,['Ultimate-Guy/dogehub-staticv2']);
  r=await get('/apps/cosmic-pr-xy/session-check.html',{headers:{Origin:'https://ultimate-guy.github.io'}});
  assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),null);
  assert.match(r.headers.get('content-security-policy'),/; frame-ancestors https:\/\/ultimate-guy\.github\.io https:\/\/cdn\.jsdelivr\.net https:\/\/cosmicv2\.v75ultimate\.workers\.dev https:\/\/companion\.test$/);
  assert.match(await r.text(),/signedIn:false, entry:false, allowAutoCloak:false/);
  const check='/apps/cosmic-pr-xy/session-check.html';
  r=await get(check+'?parent-handoff=1',{method:'POST',headers:{Origin:'https://companion.test'}});
  assert.equal(r.status,403,'the embedded Worker cannot call the parent entitlement check');
  assert.equal(r.headers.get('access-control-allow-origin'),null);
  r=await get(check+'?parent-handoff=1',{method:'POST',headers:{Origin:base}});
  assert.equal(r.status,200);
  assert.equal(r.headers.get('set-cookie'),null,'the entitlement check must not clear or reissue a status cookie');
  assert.deepEqual(await r.json(),{allowAutoCloak:false});
  const fixedDogeHub='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
  const pinnedLaunch='/apps/app.html?'+new URLSearchParams({url:fixedDogeHub,name:'Cosmic Pr-xy'});
  r=await get(pinnedLaunch);assert.equal(r.status,200);
  const pinnedHtml=await r.text();
  assert.ok(pinnedHtml.includes(`src="https://companion.test/"`));
  const standardApp=readFileSync('apps/app.html','utf8');
  function gamesControl(html){
    return [html.match(/<button[^>]*id="home"[^>]*>[^<]+<\/button>/)?.[0],
      ...['style','script'].map(tag=>html.match(new RegExp(`<${tag}[^>]*data-cosmic-games-button>([\\s\\S]*?)</${tag}>`))?.[1])];
  }
  const [standardButton,buttonStyle,buttonScript]=gamesControl(standardApp);
  assert.ok(standardButton && buttonStyle && buttonScript);
  assert.match(standardButton,/>← Games<\/button>$/);
  const expectedControl=[standardButton.replace('>← Games<','>← g-mes<'),buttonStyle,buttonScript];
  assert.deepEqual(gamesControl(pinnedHtml),expectedControl,'only the visible label differs from ordinary Apps');
  assert.doesNotMatch(pinnedHtml,/<nav|Page fallback/);
  for (const pin of ['86a8d8fb2872460e0cc9f6d89c31833dbd783fbb','c1709d73b3d13e352e222bac4e98dc0486dad839','0b0da010966226a94147d6fcb54f6577d7a4c0eb']) {
    const previousDogeHub=fixedDogeHub.replace('ed711ffd25eac12377e9b64b7a4d463291600981',pin);
    r=await get('/apps/app.html?'+new URLSearchParams({url:previousDogeHub,name:'Cosmic Pr-xy'}));
    assert.equal(r.status,200);
    const previousHtml=await r.text();
    assert.ok(previousHtml.includes(`src="${previousDogeHub}"`));
    assert.deepEqual(gamesControl(previousHtml),expectedControl);
  }
  const dogehubLaunch='/apps/app.html?url='+encodeURIComponent('https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg')+'&name=DogeHub';
  r=await get(dogehubLaunch);assert.equal(r.status,200);
  const launchHtml=await r.text();
  assert.deepEqual(gamesControl(launchHtml),expectedControl);
  assert.match(launchHtml,/src="https:\/\/companion\.test\/"/);
  assert.match(launchHtml,/sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"/);
  // The launcher intentionally has one new nonce-backed handoff. Check its
  // actual script elements; popup markup inside the JS is not page markup.
  const scripts=[...launchHtml.matchAll(/<script\b([^>]*)>[\s\S]*?<\/script>/gi)];
  const csp=r.headers.get('content-security-policy');
  const launcherNonce=csp.match(/script-src 'nonce-([^']+)'/)?.[1];
  assert.ok(launcherNonce);
  assert.deepEqual(scripts.map(([,attributes])=>attributes.replace(` nonce="${launcherNonce}"`,'')),[
    ' data-dogehub-return',' data-cosmic-games-button',' data-cosmic-prxy-parent-handoff'
  ]);
  assert.ok(scripts.every(([,attributes])=>attributes.includes(` nonce="${launcherNonce}"`)));
  assert.doesNotMatch(launchHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''),/cosmic-site|http-equiv/i);
  assert.ok(csp.split(';').map(part=>part.trim()).includes('connect-src '+base+check));
  r=await get('/apps/app.html?url='+encodeURIComponent('https://cosmicpr0xy.p-5778.workers.dev/')+'&name=Cosmic+Pr-xy');
  assert.equal(r.status,200);
  const oldLaunch=await r.text();
  assert.ok(oldLaunch.includes(`src="https://companion.test/"`));
  assert.deepEqual(gamesControl(oldLaunch),expectedControl);
  assert.doesNotMatch(oldLaunch,/cosmicpr0xy\.p-5778|Page fallback/);
  r=await get('/apps/apps.html');assert.doesNotMatch(await r.text(),/id="appsgrid"/,'ordinary Apps must remain Entry gated');
  r=await get('/music/index.html');assert.equal(r.status,404,'music page must remain Entry gated');
  for(const route of ['/music/online','/music/online.html']){r=await get(route);assert.equal(r.status,404,'online music must remain Entry gated');}
  r=await get('/api/music/search',{method:'POST',body:'{}'});assert.equal(r.status,404,'unsigned callers cannot reach retired music APIs');
  r=await get('/api/entry-auth');assert.equal((await r.json()).authenticated,false);
  r=await get('/api/entry-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'test-entry-only',admin_password:'test-owner-only'})});
  assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
  r=await get('/',{headers:{cookie}});assert.match(await r.text(),/cc-root/,'signed Entry session still opens real home');
  r=await get(check+'?parent-handoff=1',{method:'POST',headers:{Origin:base,cookie}});
  assert.deepEqual(await r.json(),{allowAutoCloak:false},'Entry alone cannot authorize Auto Cloak');
  for(const path of ['/pages/lessons/lessons','/pages/lessons/lessons.html']) {
    r=await get(path,{headers:{cookie}});
    assert.equal(r.status,200);
    assert.match(await r.text(),/<script>window\.__COSMIC_ENTRY_SESSION__=true;<\/script>/,
      `${path} must carry the verified Entry handoff after Wrangler HTML normalization`);
  }
  for(const path of ['/worker.js','/wrangler.jsonc','/deploy-worker.sh','/supabase/cosmic-cloud-auto-backup.sql','/docs/cosmic-backend-boundaries.md','/scripts/check-cosmic-prxy-search-live.mjs','/scripts/cosmic-prxy-reviewed-cdn.mjs','/memory-bank/projectbrief.md']){
    r=await get(path,{headers:{cookie}});
    assert.equal(r.status,404,`${path} must not be published even to a normal Entry session`);
  }
  const dailyApps=JSON.parse(readFileSync('apps/apps.json','utf8')).filter(app=>app.path==='/apps/cosmic-pr-xy/embed');
  assert.equal(dailyApps.length,2);
  for(const [entry,address] of [['?game=krillion','http://krillion.io/'],['?game=nokrillion','http://playdaily.org/noillirk']]) {
    const app=dailyApps.find(item=>item.entry===entry);
    assert.ok(app,'the fixed launch is in the Apps catalog');
    const path=app.path+entry;
    const generic='/apps/app.html?'+new URLSearchParams({url:base+path,name:app.name});
    for(const url of [generic,path]) {
      r=await get(url,{redirect:'manual'});
      assert.equal(r.status,200);
      assert.doesNotMatch(await r.text(),/prxy-daily-url|companion\.test/,'daily Apps remain Entry-gated');
    }
    r=await get(generic,{headers:{cookie},redirect:'manual'});
    assert.equal(r.status,302);
    assert.equal(r.headers.get('location'),path);
    r=await get(path,{headers:{cookie}});
    assert.equal(r.status,200);
    const html=await r.text();
    assert.ok(html.includes(`id="prxy-daily-url" readonly value="${address}"`));
    assert.match(html,/id="appframe"[^>]+src="https:\/\/companion\.test\/"[^>]+sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"/);
    assert.doesNotMatch(html,/sj2-route|fvt75q45|vbs5oq2i/);
    assert.equal((await get(path+'&url=https://example.com',{headers:{cookie}})).status,400);
  }
  r=await get('/api/admin/accounts',{headers:{cookie}});
  assert.equal(r.status,401,'Entry alone must not authorize the admin account API');
  r=await get('/music/index.html',{headers:{cookie}});assert.equal(r.status,200);assert.match(await r.text(),/Cosmic Music/);
  for(const path of ['/','/pages/lessons/lessons.html','/settings/settings.html','/apps/cosmic-mail/index.html','/music/index.html','/offline-packs','/pages/lessons/game-shell.html']) {
    r=await get(path,{headers:{cookie}});assert.equal(r.status,200);const html=await r.text();assert.match(html,/data-cosmic-quick-exit/);assert.match(html,/data-cosmic-site-music/);assert.match(html,/data-cosmic-site-exit/);
  }
  const hosted = (game,signed=true,extra={}) => get('/pages/lessons/game-shell.html?game='+encodeURIComponent(game),{redirect:'manual',headers:{...(signed?{cookie}:{}),...extra}});
  const launchers=JSON.parse(readFileSync('pages/lessons/dicestack-games.json','utf8'));
  assert.equal(launchers.length,18);
  const gd='https://gd-webport.pages.dev/';
  const gdFrame='https://cosmic-source-geometry-dash.v75ultimate.workers.dev/play/v5';
  for (const {path:game} of launchers) {
    r=await hosted(game);assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    if(game===gd){
      assert.equal(r.status,200);
      assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'self'/);
      const body=await r.text();
      assert.ok(body.includes(`src="${gdFrame}"`));
      assert.match(body,/href="\/pages\/lessons\/lessons.html">← Games/);
      assert.match(body,/id="geometry-panic"/);
    } else {
      assert.equal(r.status,302);assert.equal(r.headers.get('location'),game);
    }
    r=await hosted(game,false);assert.notEqual(r.status,302,'external game route cannot bypass Entry');
    assert.ok(!(await r.text()).includes(gdFrame));
    r=await hosted(game,true,{'Sec-Fetch-Dest':'iframe'});assert.equal(r.status,200);
    assert.match(await r.text(),game===gd?/id="geometry-frame"/:/target="_top"/);
  }
  r=await hosted('https://dicestack88.github.io/Tuffclient');assert.equal(r.headers.get('location'),'https://dicestack88.github.io/Tuffclient/files/1_1UT15/JS/');
  r=await hosted('https://dicestack88.github.io/geometrydash.html');assert.equal(r.status,200);assert.ok((await r.text()).includes(gdFrame));
  for (const game of ['https://dicestack88.github.io/unknown','https://gd-webport.pages.dev/?outside=1','https://name:pass@dicestack88.github.io/files/PrecisionOffline.html']) {
    r=await hosted(game);assert.equal(r.status,404);
  }

  for(const path of ['/scripts/cosmic-music-player.js','/scripts/cosmic-music-popup.js','/music/mini-player.css']) {
    r=await get(path,{headers:{cookie}});assert.equal(r.status,200,`${path} should load on Cosmic pages`);
    assert.match(r.headers.get('content-type'),/javascript|text\/css/);
  }
  for(const path of ['/music/online?q=test','/music/online.html']){
    r=await get(path,{redirect:'manual',headers:{cookie}});
    assert.equal(r.status,302);assert.equal(r.headers.get('location'),'/music/index.html');
  }
  r=await get('/api/music/library');assert.equal(r.status,404,'library is Entry gated');
  r=await get('/api/music/source',{headers:{cookie}});assert.equal(r.status,410,'online source is retired');
  r=await get('/api/music/search',{method:'POST',headers:{cookie,'CF-Connecting-IP':'192.0.2.1'},body:'{}'});assert.equal(r.status,410,'signed Entry cannot reach a retired provider');
  console.log('Wrangler asset routing passed: public bundles; gated HTML, catalog, proxy and server files; signed Entry.');
}finally{
  try{process.kill(-dev.pid,'SIGTERM');}catch{}
}
