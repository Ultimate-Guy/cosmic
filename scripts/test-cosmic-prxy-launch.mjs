import assert from 'node:assert/strict';
import {parseLaunchDestination,readLaunchRequest} from '../apps/cosmic-pr-xy/launch-url.mjs';
const page=new URL('https://cosmic.example/apps/cosmic-pr-xy/index.html');
assert.deepEqual(readLaunchRequest(page),{present:false,destination:null});
const target='https://httpbin.org/日本 語?next=https%3A%2F%2Fneverssl.com%2F%3Fa%3D1%26b%3D2&plus=%2B#跳 ぶ';
page.searchParams.set('url',target);
assert.deepEqual(readLaunchRequest(page),{present:true,destination:new URL(target).href});
page.searchParams.append('url','https://neverssl.com/');
assert.deepEqual(readLaunchRequest(page),{present:true,destination:null});
assert.equal(parseLaunchDestination('http://neverssl.com'),'http://neverssl.com/');
for (const bad of ['', 'search words', 'httpbin.org', '//httpbin.org', 'https:/httpbin.org',
  'https:///httpbin.org', 'https://httpbin.org:65536', 'https://example.com/bad%ZZ',
  'https://example.com\\path','https://@example.com/','https://x:secret@httpbin.org/',
  'javascript:alert(1)','data:text/html,hello','file:///tmp/test','ftp://neverssl.com','https://exa\tmple.com']) {
  assert.equal(parseLaunchDestination(bad),null,bad);
}
console.log('Pr-xy launch parsing: strict schemes/credentials, ambiguity, nested URLs, Unicode, and fragments passed.');
