// Integration test the actual Wrangler assets router, not just worker.fetch().
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import net from 'node:net';

const socket=net.createServer();
await new Promise(resolve=>socket.listen(0,'127.0.0.1',resolve));
const port=socket.address().port;
await new Promise(resolve=>socket.close(resolve));
const dev=spawn('npx',['--yes','wrangler@4','dev','--local','--ip','127.0.0.1','--port',String(port),'--var','COSMIC_HOSTED_SOURCE_SYNC:disabled','--var','ENTRY_ACCESS_CODE:test-entry-only','--var','COSMIC_ADMIN_PASSWORD:test-owner-only'],{stdio:['ignore','pipe','pipe'],detached:true});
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
  r=await get('/pages/lessons/games.json');assert.match(await r.text(),/AP Calculus AB/);
  r=await get('/scripts/cosmic-hub.js');assert.equal(r.status,200);assert.match(await r.text(),/COSMIC_HUB_RELEASE/);
  r=await get('/scripts/cosmic-poki-proxy.mjs');assert.equal(r.status,200);assert.match(await r.text(),/proxyCandidates/);
  r=await get('/apps/cosmic-pr-xy/notes-proxy-contract.mjs');assert.equal(r.status,200);assert.match(await r.text(),/NOTES_PROXY_OPTIONS/);
  r=await get('/css/fontawesome.css');assert.equal(r.status,200);assert.match(await r.text(),/fontawesome|font-face/i);
  r=await get('/imgs/cosmic.png');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/image\/png/);
  for(const path of ['/worker.js','/wrangler.jsonc','/ugs-cdn/gh/example/public@'+'a'.repeat(40)+'/asset.png']){
    r=await get(path);assert.equal(r.status,404,`${path} must not bypass the Entry gate`);
  }
  r=await get('/music/index.html');assert.equal(r.status,404,'music page must remain Entry gated');
  for(const route of ['/music/online','/music/online.html']){r=await get(route);assert.equal(r.status,404,'online music must remain Entry gated');}
  r=await get('/api/music/search',{method:'POST',body:'{}'});assert.equal(r.status,410,'legacy music relay is retired');
  r=await get('/api/entry-auth');assert.equal((await r.json()).authenticated,false);
  r=await get('/api/entry-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'test-entry-only',admin_password:'test-owner-only'})});
  assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
  r=await get('/',{headers:{cookie}});assert.match(await r.text(),/cc-root/,'signed Entry session still opens real home');
  const launchTarget='https://httpbin.org/anything?next=https%3A%2F%2Fneverssl.com%2F%3Fa%3D1%26b%3D2#tag';
  const launchRoot='/?'+new URLSearchParams({url:launchTarget});
  r=await get(launchRoot,{redirect:'manual'});assert.notEqual(r.status,302,'public Entry facade does not release the browser launcher');
  r=await get(launchRoot,{redirect:'manual',headers:{cookie}});assert.equal(r.status,302);
  const app=new URL(r.headers.get('location'),base);
  assert.equal(app.origin,base);assert.equal(app.pathname,'/apps/cosmic-pr-xy/index.html');
  assert.equal(app.searchParams.get('url'),launchTarget);
  for(const path of ['/worker.js','/wrangler.jsonc','/deploy-worker.sh','/supabase/cosmic-cloud-auto-backup.sql','/docs/cosmic-backend-boundaries.md','/scripts/check-cosmic-prxy-search-live.mjs','/memory-bank/projectbrief.md']){
    r=await get(path,{headers:{cookie}});
    assert.equal(r.status,404,`${path} must not be published even to a normal Entry session`);
  }
  r=await get('/api/admin/accounts',{headers:{cookie}});
  assert.equal(r.status,401,'Entry alone must not authorize the admin account API');
  r=await get('/music/index.html',{headers:{cookie}});assert.equal(r.status,200);assert.match(await r.text(),/Cosmic Music/);
  for(const path of ['/','/pages/lessons/lessons.html','/settings/settings.html','/apps/cosmic-mail/index.html','/music/index.html','/music/online.html','/offline-packs','/pages/lessons/game-shell.html']) {
    r=await get(path,{headers:{cookie}});assert.equal(r.status,200);const html=await r.text();assert.match(html,/data-cosmic-quick-exit/);assert.match(html,/data-cosmic-site-music/);assert.match(html,/data-cosmic-site-exit/);
  }
  const hosted = (game,signed=true,extra={}) => get('/pages/lessons/game-shell.html?game='+encodeURIComponent(game),{redirect:'manual',headers:{...(signed?{cookie}:{}),...extra}});
  const launchers=JSON.parse(readFileSync('pages/lessons/dicestack-games.json','utf8'));
  assert.equal(launchers.length,18);
  for (const {path:game} of launchers) {
    r=await hosted(game);assert.equal(r.status,302);assert.equal(r.headers.get('location'),game);assert.equal(r.headers.get('referrer-policy'),'no-referrer');
    r=await hosted(game,false);assert.notEqual(r.status,302,'external game route cannot bypass Entry');
    r=await hosted(game,true,{'Sec-Fetch-Dest':'iframe'});assert.equal(r.status,200);assert.match(await r.text(),/target="_top"/);
  }
  r=await hosted('https://dicestack88.github.io/Tuffclient');assert.equal(r.headers.get('location'),'https://dicestack88.github.io/Tuffclient/files/1_1UT15/JS/');
  r=await hosted('https://dicestack88.github.io/geometrydash.html');assert.equal(r.headers.get('location'),'https://gd-webport.pages.dev/');
  for (const game of ['https://dicestack88.github.io/unknown','https://gd-webport.pages.dev/?outside=1','https://name:pass@dicestack88.github.io/files/PrecisionOffline.html']) {
    r=await hosted(game);assert.equal(r.status,404);
  }

  for(const path of ['/scripts/cosmic-music-player.js','/scripts/cosmic-music-popup.js','/music/mini-player.css']) {
    r=await get(path,{headers:{cookie}});assert.equal(r.status,200,`${path} should load on Cosmic pages`);
    assert.match(r.headers.get('content-type'),/javascript|text\/css/);
  }
  r=await get('/music/online?q=test',{headers:{cookie}});assert.equal(r.status,200);assert.match(await r.text(),/catalog-results/);
  r=await get('/music/online.html',{headers:{cookie}});assert.equal(r.status,200);assert.match(await r.text(),/catalog-results/);
  r=await get('/api/music/source',{redirect:'manual'});assert.equal(r.status,404,'source handoff is Entry gated');
  r=await get('/api/music/source',{redirect:'manual',headers:{cookie}});assert.equal(r.status,503);assert.equal(r.headers.get('location'),null);
  r=await get('/api/music/source?view=panel&track=https%3A%2F%2Fexample.com',{headers:{cookie}});assert.equal(r.status,400);
  r=await get('/api/music/catalog?q=test');assert.equal(r.status,404,'catalog is Entry gated');
  r=await get('/api/music/catalog',{headers:{cookie}});assert.equal(r.status,400,'catalog validates input');
  r=await get('/api/music/search',{method:'POST',headers:{cookie,'CF-Connecting-IP':'192.0.2.1'},body:'{}'});assert.equal(r.status,410,'signed Entry cannot reach a retired provider');
  console.log('Wrangler asset routing passed: public bundles; gated HTML, catalog, proxy and server files; signed Entry.');
}finally{
  try{process.kill(-dev.pid,'SIGTERM');}catch{}
}
