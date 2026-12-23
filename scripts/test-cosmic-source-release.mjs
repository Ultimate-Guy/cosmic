import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const bundled=process.argv[2];
const {default:games,prepareGeometryServiceWorker}=bundled
  ? await import('data:text/javascript;base64,'+(await readFile(bundled)).toString('base64'))
  : await import('../.github/source-release/games.mjs');
import music from '../.github/source-release/music.mjs';
import {prepareMusic} from './prepare-cosmic-music.mjs';
const revision='a'.repeat(40);
const base='https://source.example';
const call=(path,opts={},source='dicestack')=>games.fetch(new Request(base+path,opts),{SOURCE:source,SOURCE_COMMIT:revision,SOURCE_PATHS:JSON.stringify(['index.html','sw.js','files/ebclient.html','files/eaglercraft-26.2-r46-music.html'])});
let requests=[];
globalThis.fetch=async (url,init)=>{
  requests.push({url,init});
  return new Response(init.method==='HEAD'?null:'<html>fixture</html>',{headers:{'Set-Cookie':'bad=1'}});
};
assert.equal((await call('/__cosmic_revision')).status,200);
for (const path of ['/files/hollowknightnormal.html','/files/hollowknightoptimised.html','/ChromiumClient/Chromium%20Native%20Ping.exe','/files/..%2f../README.md','/unknown','//arbitrary.example']) {
  assert.equal((await call(path)).status,404,path);
}
assert.equal(requests.length,0);
const response=await call('/files/ebclient.html?untrusted=dont-forward',{headers:{Cookie:'entry=secret',Authorization:'secret',Range:'bytes=0-32'}});
assert.equal(await response.text(),'<html>fixture</html>');
assert.equal(response.headers.get('x-cosmic-source-commit'),revision);
assert.equal(response.headers.get('set-cookie'),null);
assert.equal(requests[0].url,`https://raw.githubusercontent.com/Ultimate-Guy/dicestack/${revision}/files/ebclient.html`);
assert.deepEqual(requests[0].init.headers,{Range:'bytes=0-32'});
assert.equal(requests[0].init.redirect,'manual');
await call('/files/eaglercraft-26.2-r46-music.html',{method:'HEAD'});
assert.equal(requests[1].url,`https://media.githubusercontent.com/media/Ultimate-Guy/dicestack/${revision}/files/eaglercraft-26.2-r46-music.html`);
const upstreamFixture=`<!doctype html><html><head><meta charset="utf-8"><script>function gdSafeGetGamepads(){}</script><script>navigator.getGamepads();</script></head><body>
<button id="fsBtn">Fullscreen</button><script>window.__gdIsMuted = () => false; let gdMuteBtn;</script><script>
function __gdToRawUrl() {}
function manifest() { return fetch('gd_assets.json?v=' + version(), {cache: 'no-cache'})
      .then(function (r) { if (!r.ok) throw new Error('Asset manifest HTTP ' + r.status); return r.json(); }); }
var tools='settings' +
 '<button type="button" data-gd-mute-toggle>Mute game audio</button>' +
 '<span>Controls</span>';

if(!document.fullscreenElement){var button=document.getElementById('fsBtn');if(button)button.click();}
</script></body></html>`;
globalThis.fetch=async(url,init)=>{
  requests.push({url,init});
  return new Response(init.method==='HEAD'?null:upstreamFixture,{headers:{'Content-Length':'1234'}});
};
const geometry=await call('/play/v5',{headers:{Range:'bytes=0-32',Cookie:'entry=secret'}},'geometry-dash');
assert.equal(requests[2].url,`https://raw.githubusercontent.com/Ultimate-Guy/Geometry-Dash-Webport/${revision}/index.html`);
assert.deepEqual(requests[2].init.headers,{});
assert.equal(geometry.headers.get('x-cosmic-gd-playback'),'5');
assert.notEqual(geometry.headers.get('content-length'),'1234');
const geometryHtml=await geometry.text();
assert.doesNotMatch(geometryHtml.match(/<script data-cosmic-gd-playback="1">([\s\S]*?)<\/script>/)[1],/\b__name\(/,'bundled browser guard cannot call a Worker-only helper');
assert.match(geometryHtml,/<head><meta charset="utf-8"><script data-cosmic-gd-playback="1">/);
assert.doesNotMatch(geometryHtml,/gdSafeGetGamepads|__gdIsMuted|gdMuteBtn|data-gd-mute-toggle/);
assert.equal(geometry.headers.get('cache-control'),'no-store');
assert.ok(geometryHtml.includes("return cosmicGeometryManifest('gd_assets.json?v=' + version())"));
assert.ok(!geometryHtml.includes("return fetch('gd_assets.json"));
assert.match(geometryHtml,/#midbar\{display:flex!important/);
assert.match(geometryHtml,/#canvas:fullscreen\{width:100%;height:100%;object-fit:contain/);
assert.ok(!geometryHtml.includes('if(button)button.click();'),'first tap must not request fullscreen');
assert.match(geometryHtml,/<button id="fsBtn">Fullscreen<\/button>/);
assert.match(geometryHtml,/id="cosmic-gd-mute" data-noscramble aria-pressed="false" aria-label="Mute game sound" title="Mute game sound">🔊/);
const manifestReader=geometryHtml.match(/async function cosmicGeometryManifest[\s\S]*?(?=\(\(\)=>|<\/script>)/)[0];
const mirror='https://raw.example/gd_assets.json';
const manifest={wasm:{url:'wasm.gz'},loader:{url:'loader.gz'},data:{chunks:[]}};
const attempts=[];
const loadManifest=vm.runInNewContext(manifestReader+';cosmicGeometryManifest',{
  __gdToRawUrl:()=>mirror,
  AbortSignal:{timeout(ms){assert.equal(ms,8000);return 'bounded';}},
  fetch:async(url,opts)=>{
    attempts.push(url);
    assert.equal(opts.signal,'bounded');
    assert.equal(opts.cache,'no-cache');
    if(url!==mirror) throw new Error('CDN timed out');
    return Response.json(manifest);
  }
});
assert.deepEqual(await loadManifest('gd_assets.json'),manifest);
assert.deepEqual(attempts,['gd_assets.json',mirror]);
const controls={};
const button={style:{},addEventListener:(name,fn)=>{controls[name]=fn;},setAttribute:(name,value)=>{controls[name]=value;}};
const output={gain:{value:1},connect:node=>assert.equal(node,'speakers')};
const connections=[];
const master={
  gain:{value:0.38},context:{destination:'speakers',createGain:()=>output},
  disconnect:node=>connections.push(['disconnect',node]),
  connect:node=>connections.push(['connect',node])
};
const messages=[];
const audioParent={postMessage:(value,origin)=>messages.push({value,origin})};
const window={Module:{__gdAudio:{master}},addEventListener:(name,fn)=>{controls[name]=fn;}};
vm.runInNewContext(geometryHtml.match(/<script data-cosmic-gd-audio>([\s\S]*?)<\/script>/)[1],{
  document:{getElementById:id=>{assert.equal(id,'cosmic-gd-mute');return button;}},window,parent:audioParent,
  addEventListener:(name,fn)=>{controls[name]=fn;},setInterval:()=>1,clearInterval:()=>{}
});
controls.click();assert.equal(output.gain.value,0);assert.equal(controls['aria-pressed'],'true');
controls.click();assert.equal(output.gain.value,1);assert.equal(controls['aria-pressed'],'false');
assert.equal(master.gain.value,0.38,'the game’s own volume setting is unchanged');
assert.deepEqual(connections,[['disconnect','speakers'],['connect',output]]);
const origin='https://cosmicv2.v75ultimate.workers.dev';
const audioData={type:'cosmic-game-audio',muted:true};
controls.message({source:audioParent,origin:'https://untrusted.example',data:audioData});
assert.equal(output.gain.value,1);
controls.message({source:audioParent,origin,data:audioData});
assert.equal(output.gain.value,0);
assert.equal(button.style.display,'none');
assert.equal(messages[0].value.type,'cosmic-game-audio-ready');
assert.equal(messages[0].origin,origin);


const fakeNavigator=class Navigator {
  getGamepads(){
    if(this.error)throw this.error;
    return this.pads;
  }
};
const fakeInstance=new fakeNavigator();
fakeInstance.pads=[{index:0}];
vm.runInNewContext(geometryHtml.match(/<script data-cosmic-gd-playback="1">([\s\S]*?)<\/script>/)[1],{Navigator:fakeNavigator,window:{}});
assert.equal(fakeInstance.getGamepads(),fakeInstance.pads,'allowed controller polling must still use the native result');
for(const name of ['SecurityError','NotAllowedError']) {
  fakeInstance.error=Object.assign(new Error('Permissions Policy'),{name});
  assert.equal(fakeInstance.getGamepads().length,0);
}
fakeInstance.error=new TypeError('unrelated failure');
assert.throws(()=>fakeInstance.getGamepads(),fakeInstance.error);
const deniedNavigator=class Navigator { getGamepads(){throw new Error('native API must not be called when policy denies it');} };
const deniedInstance=new deniedNavigator();
vm.runInNewContext(geometryHtml.match(/<script data-cosmic-gd-playback="1">([\s\S]*?)<\/script>/)[1],{
  Navigator:deniedNavigator,navigator:deniedInstance,window:{},document:{featurePolicy:{allowsFeature:feature=>feature!=='gamepad'}}
});
assert.equal(deniedInstance.getGamepads().length,0);
assert.equal(deniedNavigator.prototype.getGamepads.call(deniedInstance).length,0);
const cosmicOrigin='https://cosmicv2.v75ultimate.workers.dev';
const posted=[],listeners={};
const parent={postMessage:(data,origin)=>posted.push({type:data.type,origin})};
vm.runInNewContext(geometryHtml.match(/<script data-cosmic-gd-playback="1">([\s\S]*?)<\/script>/)[1],{
  Navigator:fakeNavigator,window:{parent,addEventListener:(type,fn)=>{listeners[type]=fn;}}
});
assert.deepEqual(posted,[{type:'cosmic-geometry-ready',origin:cosmicOrigin}]);
const config={type:'cosmic-geometry-panic-key',key:'F8'};
let stopped=0;
const key=(extra={})=>listeners.keydown({key:'F8',isTrusted:true,preventDefault(){},stopImmediatePropagation(){stopped++;},...extra});
listeners.message({origin:'https://example.com',source:parent,data:config});key();
listeners.message({origin:cosmicOrigin,source:{},data:config});key();
assert.equal(stopped,0);
listeners.message({origin:cosmicOrigin,source:parent,data:config});
key({isTrusted:false});key({target:{tagName:'INPUT'}});key({repeat:true});
assert.equal(stopped,0);
key();
assert.equal(stopped,1);
assert.deepEqual(posted.at(-1),{type:'cosmic-geometry-panic',origin:cosmicOrigin});
const offlineFixture=`const VERSION = 'v1';
const CORE = ['/', '/index.html'];
async function shellResponse() {
  return (await caches.match('/')) ||
    (await caches.match('/index.html')) || new Response('offline');
}
async function update(url,req,res,cache) {
  if (url.pathname !== '/' && url.pathname !== '/index.html') return;
  const cached = await caches.match(req);
  if (req.mode === 'navigate') {
    if (res && res.ok) cache.put('/', res.clone()).catch(()=>{});
  }
}`;
const offline=prepareGeometryServiceWorker(offlineFixture);
assert.match(offline,/const CORE = \['\/play\/v5'\];/);
assert.match(offline,/res\.headers\.get\('X-Cosmic-GD-Playback'\) === '5'/);
assert.doesNotMatch(offline,/caches\.match\(/,'do not recover an old unguarded shell from other caches');
assert.match(offline,/gd-cosmic-pack-bridge-v1/,'cache the manager separately so a disconnected user can remove the pack');
const install=await call('/offline-install',{},'geometry-dash');
assert.equal(install.status,200);
const installerHtml=await install.text();
assert.match(installerHtml,/Install offline pack/);
const elements={};
vm.runInNewContext(installerHtml.match(/<script>([\s\S]*?)<\/script>/)[1],{document:{querySelector(selector){return elements[selector] ||= {}; }},caches:{open:async()=>({match:async()=>undefined})}});
assert.equal(typeof elements['#install'].onclick,'function','installer works after Wrangler name-preserving bundling');
assert.equal(install.headers.get('content-security-policy'),"frame-ancestors 'none'");
const embedded=await call('/offline-install?studio=1&origin=https://untrusted.example',{},'geometry-dash');
const studioOrigin='https://cosmicv2.v75ultimate.workers.dev';
assert.equal(embedded.headers.get('content-security-policy'),'frame-ancestors '+studioOrigin);
const embeddedCode=(await embedded.text()).match(/<script>([\s\S]*?)<\/script>/)[1];
let receive;
const updates=[];
const studioParent={postMessage:(data,origin)=>updates.push({state:data.state,origin})};
vm.runInNewContext(embeddedCode,{
  parent:studioParent,window:{},document:{querySelector:()=>({})},
  addEventListener:(type,handler)=>{assert.equal(type,'message');receive=handler;},
  removeEventListener:()=>{},navigator:{}
});
assert.deepEqual(updates,[{state:'ready',origin:studioOrigin}]);
const startInstall={type:'cosmic-geometry-install-start'};
receive({origin:'https://untrusted.example',source:studioParent,data:startInstall});
receive({origin:studioOrigin,source:{},data:startInstall});
assert.equal(updates.length,1,'only Studio in the parent frame may start downloads');
receive({origin:studioOrigin,source:studioParent,data:startInstall});
assert.deepEqual(updates.map(x=>x.state),['ready','progress','error'],'authorized Studio request starts the installer and relays capability errors');

assert.match(offline,/__cosmic_gd_offline_manifest/);
assert.equal((await call('/play/v5?offline=1',{},'geometry-dash')).headers.get('x-cosmic-gd-offline'),'9274beaaad27e3fbd46ebce7');
const geometryHead=await call('/index.html',{method:'HEAD'},'geometry-dash');
assert.equal(await geometryHead.text(),'');
assert.equal(geometryHead.headers.get('x-cosmic-gd-playback'),'5');
const unchanged=await call('/files/ebclient.html');
assert.equal(await unchanged.text(),upstreamFixture,'only the Geometry Dash Webport document may be patched');
globalThis.fetch=async()=>new Response(null,{status:404});
assert.equal((await call('/',{},'geometry-dash')).status,404,'missing upstream Webport must not look like a successful patch');
const approved={id:'tone-1',file:'cosmic-music/audio/tone.flac',title:'Test tone',artist:'Fixture',credit:'Cosmic test fixture',license:'CC0-1.0'};
const file={type:'blob',mode:'100644',path:approved.file,size:2048,sha:'b'.repeat(40)};
const catalog=prepareMusic({tracks:[approved]},[file]);
assert.equal(prepareMusic({tracks:[approved]},[file,{path:'other'}]).revision,catalog.revision,'unrelated changes make no new release');
assert.notEqual(prepareMusic({tracks:[approved]},[{...file,sha:'c'.repeat(40)}]).revision,catalog.revision,'replaced audio changes the revision');
assert.throws(()=>prepareMusic({tracks:[{...approved,license:'unknown'}]},[file]));
assert.throws(()=>prepareMusic({tracks:[{...approved,file:'https://example.org/tone.flac'}]},[file]));
const musicEnv={ASSETS:{fetch:async()=>Response.json(catalog)},SOURCE_COMMIT:revision};
const library=await music.fetch(new Request(base+'/library'),musicEnv);
const [publicTrack]=(await library.json()).tracks;
assert.equal(publicTrack.path,undefined);
assert.equal(publicTrack.version,file.sha);
assert.equal(publicTrack.extension,'flac');
assert.equal((await music.fetch(new Request(base+'/'),musicEnv)).status,404);
assert.equal((await music.fetch(new Request(base+`/recording/tone-1/${revision}`),musicEnv)).status,404);
globalThis.fetch=async(url,init)=>{
  assert.equal(url,`https://raw.githubusercontent.com/Ultimate-Guy/music/${revision}/${approved.file}`);
  assert.equal(init.redirect,'error');assert.equal(init.headers,undefined);
  return new Response(new Uint8Array(file.size),{headers:{'Content-Length':String(file.size)}});
};
const audio=await music.fetch(new Request(base+`/recording/tone-1/${file.sha}`,{headers:{Cookie:'must-not-forward'}}),musicEnv);
assert.equal(audio.headers.get('content-type'),'audio/flac');
assert.equal((await audio.arrayBuffer()).byteLength,file.size);
console.log('Pinned games and approved recording releases passed.');
