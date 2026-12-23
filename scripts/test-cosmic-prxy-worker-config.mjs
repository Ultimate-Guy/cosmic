import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {reviewedPrxyCdnUrl} from './cosmic-prxy-reviewed-cdn.mjs';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'));
const origin='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@';
const main=cdn+'main/index.svg';
const retired='https://cosmicpr0xy.p-5778.workers.dev/';
const retiredGameHost='https://cosmicpr0xy.v75ultimate.workers.dev/';
const pin=cdn+'ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const rollback=cdn+'86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg';
const launch=(path,url)=>origin+path+'?'+new URLSearchParams({url,name:'Cosmic Pr-xy'});
const url='https://wrapper.test/launch?one=a&two=b';
const versioned=main+'?'+new URLSearchParams({cosmic_release:'a'.repeat(40),cosmic_wrapper_return:url});
assert.ok(reviewedPrxyCdnUrl(main,main,url));
assert.ok(reviewedPrxyCdnUrl(versioned,main,url));
for(const bad of [versioned+'&cosmic_release='+('b'.repeat(40)),versioned+'&extra=1',versioned+'#fragment',
  main+'?cosmic_release=main',main+'?cosmic_wrapper_return=https://example.org/',rollback]){
  assert.equal(reviewedPrxyCdnUrl(bad,main,url),false);
}
const env={COSMIC_PRXY_WORKER_URL:url};
const get=(endpoint,settings=env,method='GET')=>worker.fetch(new Request(endpoint,{method}),settings);
for(const path of ['/apps/app','/apps/app.html']){
  for(const target of [main,pin,retired,retiredGameHost]){
    const res=await get(launch(path,target));
    assert.equal(res.status,200);
    const html=await res.text();
    assert.ok(html.includes('src="https://wrapper.test/launch?one=a&amp;two=b"'));
    assert.match(html,/sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"/);
    assert.match(res.headers.get('content-security-policy'),/; frame-src https:\/\/wrapper\.test; frame-ancestors 'self';/);
    assert.equal((await get(launch(path,target),env,'HEAD')).body,null);
  }
  for(const saved of [launch(path,retired+'other'),launch(path,retired)+'&extra=1',
    launch(path,main)+'&name=DogeHub',origin+path+'?'+new URLSearchParams({url:main}),
    origin+path+'?'+new URLSearchParams({url:pin,name:'DogeHub'})]){
    const res=await get(saved);
    assert.equal(res.status,200);
    assert.ok((await res.text()).includes('src="https://wrapper.test/launch?one=a&amp;two=b"'));
  }
  const prior=await get(launch(path,rollback));
  assert.ok((await prior.text()).includes(`src="${rollback}"`));
  assert.match(prior.headers.get('content-security-policy'),/; frame-src https:\/\/cdn\.jsdelivr\.net;/);
}
for(const suffix of ['', '/', '/index', '/index.html', '/embed', '/launch']){
  const tilePath=origin+'/apps/cosmic-pr-xy'+suffix;
  const tile=await get(tilePath);
  assert.equal(tile.status,200);
  assert.equal(tile.headers.get('cache-control'),'no-store');
  assert.equal(tile.headers.get('cdn-cache-control'),'no-store');
  assert.equal(tile.headers.get('referrer-policy'),'no-referrer');
  assert.match(tile.headers.get('content-security-policy'),/frame-src https:\/\/wrapper\.test; frame-ancestors 'self';/);
  const tileHtml=await tile.text();
  assert.ok(tileHtml.includes('id="appframe" title="Cosmic Pr-xy" src="https://wrapper.test/launch?one=a&amp;two=b"'));
  assert.match(tileHtml,/aria-label="Return to Cosmic Apps"/);
  assert.doesNotMatch(tileHtml,/data-proxy-option|notes-proxy-contract|cosmicpr0xy/);
  assert.ok(tileHtml.includes(JSON.stringify(launch('/apps/app.html',main))), 'Sign-in keeps the exact reviewed remembered launcher');
  assert.equal((await get(tilePath+'?url='+encodeURIComponent(rollback))).status,400);
  assert.equal((await get(tilePath,{})).status,503);
  assert.equal((await get(tilePath,env,'HEAD')).body,null);
}
const status=await get(origin+'/apps/cosmic-pr-xy/session-check.html');
assert.match(status.headers.get('content-security-policy'),/frame-ancestors https:\/\/ultimate-guy\.github\.io https:\/\/cdn\.jsdelivr\.net https:\/\/cosmicv2\.v75ultimate\.workers\.dev https:\/\/wrapper\.test$/);
const body=await status.text();
assert.ok(body.includes('["https://ultimate-guy.github.io"].includes(event.origin)'));
assert.match(body,/signedIn:false, entry:false/);
for(const setting of [undefined,origin,'http://wrapper.test/','https://user:password@wrapper.test/','https://wrapper.test/#hash','https://wrapper.test:5000/','https://cdn.jsdelivr.net/foo',retired,retiredGameHost]){
  for(const target of [main,pin,retired,retiredGameHost]){
    const res=await get(launch('/apps/app.html',target),{COSMIC_PRXY_WORKER_URL:setting});
    assert.equal(res.status,503);
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.doesNotMatch(await res.text(),/iframe|https:/);
  }
}
const ambiguous=await get(launch('/apps/app.html',pin)+'&url='+encodeURIComponent(rollback));
assert.equal(ambiguous.status,400);
for(const invalid of [launch('/apps/app.html',url),launch('/apps/app.html',pin+'?other=1')]){
  const response=await get(invalid);
  assert.doesNotMatch(response.headers.get('content-security-policy')||'',/frame-src https:\/\/wrapper\.test/);
}
console.log('Configured iframe, exact launcher allowlist, rollback, and nested status origin tests passed.');
