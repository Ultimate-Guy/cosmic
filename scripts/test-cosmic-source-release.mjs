import assert from 'node:assert/strict';
import games from '../.github/source-release/games.mjs';
import music from '../.github/source-release/music.mjs';
const revision='a'.repeat(40);
const base='https://source.example';
const call=(path,opts={},source='dicestack')=>games.fetch(new Request(base+path,opts),{SOURCE:source,SOURCE_COMMIT:revision,SOURCE_PATHS:JSON.stringify(['index.html','files/ebclient.html','files/eaglercraft-26.2-r46-music.html'])});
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
await call('/',{},'geometry-dash');
assert.equal(requests[2].url,`https://raw.githubusercontent.com/Ultimate-Guy/Geometry-Dash-Webport/${revision}/index.html`);
const assets={fetch:async()=>new Response('static')};
const frontend=await music.fetch(new Request(base+'/'),{ASSETS:assets,SOURCE_COMMIT:revision});
assert.equal(await frontend.text(),'static');
assert.equal(frontend.headers.get('x-frame-options'),'DENY');
assert.equal(frontend.headers.get('x-cosmic-source-commit'),revision);
const panel=await music.fetch(new Request(base+'/track/tracks/x:Example?cosmic=panel',{method:'HEAD'}),{ASSETS:assets,SOURCE_COMMIT:revision});
assert.equal(panel.headers.get('x-frame-options'),null);
assert.match(panel.headers.get('content-security-policy'),/^frame-ancestors 'self' https:\/\/cosmicv2\.v75ultimate\.workers\.dev;/);
const notPanel=await music.fetch(new Request(base+'/anything?cosmic=panel'),{ASSETS:assets,SOURCE_COMMIT:revision});
assert.equal(notPanel.headers.get('x-frame-options'),'DENY');
console.log('Pinned assets, LFS, MIME, isolated routing and no credential forwarding passed.');
