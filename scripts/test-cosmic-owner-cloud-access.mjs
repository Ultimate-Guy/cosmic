import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const worker=await readFile('worker.js','utf8');
const start=worker.indexOf('  async cosmicFeatures(request)');
const end=worker.indexOf('\n  async ',start+12);
const method=new Function('return ({'+worker.slice(start,end).trim()+'})')().cosmicFeatures;
const call=async(auth)=>{
  const fixture={
    readLimitedJson:async()=>({ok:true,value:{action:'owner_cloud_gaming',username:'TheDevilAngel',account_token:'test'}}),
    authenticatedAccount:async()=>auth,
    json:(body,status=200)=>({body,status})
  };
  return method.call(fixture,{});
};
assert.equal((await call(null)).status,401,'a forged owner name must not authenticate');
assert.equal((await call({key:'anotheruser'})).status,403,'other accounts cannot retrieve owner app');
const owner=await call({key:'thedevilangel'});
assert.equal(owner.status,200);
assert.equal(owner.body.app.path,'cosmic-cloud-gaming/index.html');
const apps=JSON.parse(await readFile('apps/apps.json','utf8'));
assert.ok(!apps.some(a=>a.path==='cosmic-cloud-gaming/index.html'),'public app registry omits owner app');

const script=await readFile('scripts/cosmic-owner-apps.js','utf8');
let saved=null,resolveFetch,calls=0;
const sandbox={window:{},localStorage:{getItem:()=>saved},AbortController,setTimeout,clearTimeout,fetch:async(url,opts)=>{
  calls++;assert.equal(url,'/api/cosmic-features');
  assert.equal(JSON.parse(opts.body).action,'owner_cloud_gaming');
  return new Promise(resolve=>{resolveFetch=resolve});
}};
vm.runInNewContext(script,sandbox);
const get=()=>sandbox.window.CosmicOwnerApps.getCloudGaming();
assert.equal(await get(),null);assert.equal(calls,0);
saved=JSON.stringify({username:'AnotherUser',account_token:'x'});
assert.equal(await get(),null);assert.equal(calls,0);
saved=JSON.stringify({username:'TheDevilAngel',account_token:'bad'});
let pending=get();resolveFetch({ok:false});assert.equal(await pending,null,'invalid owner token fails closed');
saved=JSON.stringify({username:'TheDevilAngel',account_token:'good'});
pending=get();resolveFetch({ok:true,json:async()=>({ok:true,app:{path:'cosmic-cloud-gaming/index.html'}})});
assert.equal((await pending).path,'cosmic-cloud-gaming/index.html');
pending=get();saved=null;resolveFetch({ok:true,json:async()=>({ok:true,app:{path:'cosmic-cloud-gaming/index.html'}})});
assert.equal(await pending,null,'logout during verification cannot expose the app');
console.log('Owner app discovery tests passed: valid owner, other account, spoofed and stale sessions.');
