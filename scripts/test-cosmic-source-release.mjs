import assert from 'node:assert/strict';
import vm from 'node:vm';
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
const upstreamFixture=`<!doctype html><html><head><script>navigator.getGamepads();</script></head><body>
<button id="fsBtn">Fullscreen</button><script>
if(!document.fullscreenElement){var button=document.getElementById('fsBtn');if(button)button.click();}
</script></body></html>`;
globalThis.fetch=async(url,init)=>{
  requests.push({url,init});
  return new Response(init.method==='HEAD'?null:upstreamFixture,{headers:{'Content-Length':'1234'}});
};
const geometry=await call('/',{headers:{Range:'bytes=0-32',Cookie:'entry=secret'}},'geometry-dash');
assert.equal(requests[2].url,`https://raw.githubusercontent.com/Ultimate-Guy/Geometry-Dash-Webport/${revision}/index.html`);
assert.deepEqual(requests[2].init.headers,{});
assert.equal(geometry.headers.get('x-cosmic-gd-playback'),'1');
assert.notEqual(geometry.headers.get('content-length'),'1234');
const geometryHtml=await geometry.text();
assert.match(geometryHtml,/<head><script data-cosmic-gd-playback="1">/);
assert.match(geometryHtml,/#midbar\{display:flex!important/);
assert.ok(!geometryHtml.includes('if(button)button.click();'),'first tap must not request fullscreen');
assert.match(geometryHtml,/<button id="fsBtn">Fullscreen<\/button>/);
assert.match(geometryHtml,/id="cosmic-gd-mute" data-noscramble aria-pressed="false">Mute game/);
const controls={};
const button={addEventListener:(name,fn)=>{controls[name]=fn;},setAttribute:(name,value)=>{controls[name]=value;}};
const output={gain:{value:1},connect:node=>assert.equal(node,'speakers')};
const connections=[];
const master={
  gain:{value:0.38},context:{destination:'speakers',createGain:()=>output},
  disconnect:node=>connections.push(['disconnect',node]),
  connect:node=>connections.push(['connect',node])
};
vm.runInNewContext(geometryHtml.match(/<script>(\(function geometryDashMute[\s\S]*?)<\/script>/)[1],{
  document:{getElementById:id=>{assert.equal(id,'cosmic-gd-mute');return button;}},window:{Module:{__gdAudio:{master}}}
});
controls.click();assert.equal(output.gain.value,0);assert.equal(controls['aria-pressed'],'true');
controls.click();assert.equal(output.gain.value,1);assert.equal(controls['aria-pressed'],'false');
assert.equal(master.gain.value,0.38,'the game’s own volume setting is unchanged');
assert.deepEqual(connections,[['disconnect','speakers'],['connect',output]]);

const fakeNavigator=class Navigator {
  getGamepads(){
    if(this.error)throw this.error;
    return this.pads;
  }
};
const fakeInstance=new fakeNavigator();
fakeInstance.pads=[{index:0}];
vm.runInNewContext(geometryHtml.match(/<script data-cosmic-gd-playback="1">([\s\S]*?)<\/script>/)[1],{Navigator:fakeNavigator});
assert.equal(fakeInstance.getGamepads(),fakeInstance.pads,'allowed controller polling must still use the native result');
for(const name of ['SecurityError','NotAllowedError']) {
  fakeInstance.error=Object.assign(new Error('Permissions Policy'),{name});
  assert.equal(fakeInstance.getGamepads().length,0);
}
fakeInstance.error=new TypeError('unrelated failure');
assert.throws(()=>fakeInstance.getGamepads(),fakeInstance.error);
const geometryHead=await call('/index.html',{method:'HEAD'},'geometry-dash');
assert.equal(await geometryHead.text(),'');
assert.equal(geometryHead.headers.get('x-cosmic-gd-playback'),'1');
const unchanged=await call('/files/ebclient.html');
assert.equal(await unchanged.text(),upstreamFixture,'only the Geometry Dash Webport document may be patched');
globalThis.fetch=async()=>new Response(null,{status:404});
assert.equal((await call('/',{},'geometry-dash')).status,404,'missing upstream Webport must not look like a successful patch');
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
console.log('Pinned assets, LFS, MIME, isolated routing, Geometry Dash playback, and no credential forwarding passed.');
