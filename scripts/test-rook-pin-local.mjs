import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=await readFile('worker.js','utf8');
const { default: worker }=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const base='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@';
for(const pin of ['ed711ffd25eac12377e9b64b7a4d463291600981','86a8d8fb2872460e0cc9f6d89c31833dbd783fbb']) {
  const target=base+pin+'/index.svg';
  const path='/apps/app.html?'+new URLSearchParams({url:target,name:'Cosmic Pr-xy'});
  const response=await worker.fetch(new Request('https://cosmic.test'+path),{});
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes(`src="${target}"`));
  assert.match(html,/sandbox="allow-scripts allow-same-origin allow-top-navigation-by-user-activation"/);
}
const login=await readFile('apps/cosmic-pr-xy/login.js','utf8');
assert.ok(login.includes('@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg'));
assert.ok(login.includes('@86a8d8fb2872460e0cc9f6d89c31833dbd783fbb/index.svg'));
console.log('Current and rollback worker launcher checks passed; both pins in login script.');
