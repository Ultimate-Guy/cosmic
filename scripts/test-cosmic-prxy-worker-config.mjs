import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'));
const origin='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@';
const main=cdn+'main/index.svg';
const retired='https://cosmicpr0xy.p-5778.workers.dev/';
const pin=cdn+'ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const rollback=cdn+'86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg';
const launch=(path,url)=>origin+path+'?'+new URLSearchParams({url,name:'Cosmic Pr-xy'});
const url='https://wrapper.test/launch?one=a&two=b';
const env={COSMIC_PRXY_WORKER_URL:url};
const get=(endpoint,settings=env,method='GET')=>worker.fetch(new Request(endpoint,{method}),settings);
for(const path of ['/apps/app','/apps/app.html']){
  for(const target of [main,pin,retired]){
    const res=await get(launch(path,target));
    assert.equal(res.status,200);
    const html=await res.text();
    assert.ok(html.includes('src="https://wrapper.test/launch?one=a&amp;two=b"'));
    assert.match(html,/sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"/);
    assert.match(res.headers.get('content-security-policy'),/; frame-src https:\/\/wrapper\.test; frame-ancestors 'self';/);
    assert.equal((await get(launch(path,target),env,'HEAD')).body,null);
  }
  for(const legacy of [launch(path,retired+'other'),launch(path,retired)+'&extra=1',launch(path,retired)+'&name=Cosmic+Pr-xy']){
    const prior=await get(legacy);
    assert.ok((await prior.text()).includes(`src="${pin}"`));
    assert.doesNotMatch(prior.headers.get('content-security-policy'),/frame-src https:\/\/wrapper\.test/);
  }
  const prior=await get(launch(path,rollback));
  assert.ok((await prior.text()).includes(`src="${rollback}"`));
  assert.match(prior.headers.get('content-security-policy'),/; frame-src https:\/\/cdn\.jsdelivr\.net;/);
}
const status=await get(origin+'/apps/cosmic-pr-xy/session-check.html');
assert.match(status.headers.get('content-security-policy'),/frame-ancestors https:\/\/ultimate-guy\.github\.io https:\/\/cdn\.jsdelivr\.net https:\/\/cosmicv2\.v75ultimate\.workers\.dev https:\/\/wrapper\.test$/);
const body=await status.text();
assert.ok(body.includes('["https://ultimate-guy.github.io"].includes(event.origin)'));
assert.match(body,/signedIn:false, entry:false/);
for(const setting of [undefined,origin,'http://wrapper.test/','https://user:password@wrapper.test/','https://wrapper.test/#hash','https://wrapper.test:5000/','https://cdn.jsdelivr.net/foo','https://cosmicpr0xy.p-5778.workers.dev/']){
  const res=await get(launch('/apps/app.html',pin),{COSMIC_PRXY_WORKER_URL:setting});
  assert.ok((await res.text()).includes(`src="${pin}"`));
  const fallback=await get(launch('/apps/app.html',retired),{COSMIC_PRXY_WORKER_URL:setting});
  assert.ok((await fallback.text()).includes(`src="${main}"`));
}
for(const invalid of [launch('/apps/app.html',url),launch('/apps/app.html',pin+'?other=1'),launch('/apps/app.html',pin)+'&url='+encodeURIComponent(rollback)]){
  const response=await get(invalid);
  assert.doesNotMatch(response.headers.get('content-security-policy')||'',/frame-src https:\/\/wrapper\.test/);
}
console.log('Configured iframe, exact launcher allowlist, rollback, and nested status origin tests passed.');
