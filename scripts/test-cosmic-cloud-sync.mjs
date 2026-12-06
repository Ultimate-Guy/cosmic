import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const source = fs.readFileSync(new URL('./cosmic-cloud-profile.js', import.meta.url), 'utf8');

function harness({username='Alice', accountToken='token', initial={}, remote={}, postResponse, onFetch, documentMock, DateClass=Date}={}) {
  const values = new Map(Object.entries({
    cosmicCloudAccountV1: JSON.stringify({username, account_token:accountToken}),
    cosmicCurrentUserV1: username,
    ...initial
  }));
  const calls = [];
  let remoteProfile = remote;
  const storage = {
    get length(){ return values.size; },
    key(i){ return Array.from(values.keys())[i] ?? null; },
    getItem(k){ return values.has(k) ? values.get(k) : null; },
    setItem(k,v){ values.set(String(k), String(v)); },
    removeItem(k){ values.delete(k); },
    clear(){ values.clear(); }
  };
  const jsonResponse = data => ({
    ok:true, status:200,
    headers:{get: name => name.toLowerCase()==='content-type'?'application/json; charset=utf-8':null},
    text:async()=>JSON.stringify(data)
  });
  const fetchMock = async (url, options={}) => {
    const method = String(options.method || 'GET').toUpperCase();
    calls.push({url:String(url),method,headers:new Headers(options.headers||{}),body:options.body ? JSON.parse(options.body) : null});
    if(onFetch)await onFetch(calls.at(-1));
    if(method==='GET') return jsonResponse({ok:true,profile:remoteProfile});
    assert.equal(method,'POST');
    if(String(url).includes('/api/cosmic-features'))return jsonResponse({ok:true,newly_unlocked:[]});
    const incoming = calls.at(-1).body.profile;
    const result = postResponse ? postResponse(incoming, remoteProfile) : {ok:true,profile:incoming,syncConflict:false};
    remoteProfile = result.profile;
    return jsonResponse(result);
  };
  // Model the browser APIs now used to bound Cloud requests. The sync test
  // doesn't wait for these timers; it only needs a real AbortController object
  // and window timeout functions to exist in the VM sandbox.
  const window = {setTimeout,clearTimeout,addEventListener(){},dispatchEvent(){}};
  const intervals=[];
  const context = {window,document:documentMock,setInterval:(fn,ms)=>intervals.push({fn,ms}),location:{hostname:'cosmic.test',origin:'https://cosmic.test'},localStorage:storage,fetch:fetchMock,URL,Headers,encodeURIComponent,console,AbortController,crypto:webcrypto,TextEncoder,setTimeout,clearTimeout,Date:DateClass};
  vm.runInNewContext(source, context, {filename:'cosmic-cloud-profile.js'});
  return {api:window.CosmicCloudProfile,values,calls,intervals,getRemote:()=>remoteProfile,setRemote:value=>{remoteProfile=value;}};
}

{
  const h=harness();
  await h.api.load();
  await h.api.sync();
  for (const call of h.calls.filter(c=>c.method==='GET'&&c.url.includes('/api/cosmic-profile'))) {
    assert.equal(call.headers.get('Authorization'),'Bearer token');
    assert.equal(new URL(call.url).searchParams.has('account_token'),false);
  }
}

{
  const h1=harness();
  const h2=harness();
  assert.equal(
    await h1.api.hashSnapshot({'b':'two','a':'one'}),
    await h2.api.hashSnapshot({'a':'one','b':'two'}),
    'snapshot hashes must not depend on localStorage key iteration order'
  );
}

{
  let releasePost, notifyPost;
  const postBlocked=new Promise(resolve=>{releasePost=resolve;});
  const postStarted=new Promise(resolve=>{notifyPost=resolve;});
  let first=true;
  const h=harness({initial:{'cosmicProfile:Alice':'first'},onFetch:async call=>{
    if(first&&call.method==='POST'&&call.url.includes('/api/cosmic-profile')){
      first=false;notifyPost();await postBlocked;
    }
  }});
  const initial=h.api.sync();
  await postStarted;
  h.values.set('cosmicProfile:Alice','changed during upload');
  const burst=Array.from({length:8},()=>h.api.sync());
  releasePost();
  await Promise.all([initial,...burst]);
  assert.equal(h.calls.filter(c=>c.method==='GET'&&c.url.includes('/api/cosmic-profile')).length,2,'overlapping calls coalesce into one trailing pass');
  assert.equal(h.getRemote().syncBundle['cosmicProfile:Alice'],'changed during upload','the trailing pass uploads changes made in flight');
}

{
  const listeners={};
  const doc={visibilityState:'visible',addEventListener(name,fn){(listeners[name] ||= []).push(fn);}};
  const h=harness({documentMock:doc,initial:{'cosmicProfile:Alice':'local save'}});
  await h.api.sync();
  h.calls.length=0;
  assert.equal(h.intervals.length,1);
  assert.equal(h.intervals[0].ms,300000,'local dirty checks stay bounded');
  h.intervals[0].fn();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.calls.length,0,'unchanged idle state must not poll the server');
  h.values.set('cosmicProfile:Alice','changed by a game');
  doc.visibilityState='hidden';h.intervals[0].fn();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.calls.length,0,'hidden tabs do not issue periodic checks');
  doc.visibilityState='visible';h.intervals[0].fn();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.getRemote().syncBundle['cosmicProfile:Alice'],'changed by a game','untracked local writes still sync');
  assert.equal(h.calls.filter(c=>c.method==='GET'&&c.url.includes('/api/cosmic-profile')).length,1);
}
{
  const doc={visibilityState:'visible',addEventListener(){}};
  const h=harness({username:'',accountToken:'',documentMock:doc});
  h.intervals[0].fn();h.api.scheduleSync();
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.calls.length,0,'guests do not issue automatic sync or account requests');
}

{
  let now=Date.now();class Clock extends Date {static now(){return now;}}
  const listeners={};const doc={visibilityState:'visible',addEventListener(n,fn){(listeners[n] ||= []).push(fn)}};
  const h=harness({documentMock:doc,DateClass:Clock,initial:{'cosmicProfile:Alice':'same'}});
  await h.api.sync();h.calls.length=0;
  const remote=h.getRemote();h.setRemote({...remote,syncUpdatedAt:Number(remote.syncUpdatedAt)+1,syncBundle:{...remote.syncBundle,'cosmicProfile:Alice':'from another device'}});
  now+=301000;listeners.visibilitychange.forEach(fn=>fn());
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.values.get('cosmicProfile:Alice'),'from another device','returning to a tab can safely pull a newer remote snapshot');
}

const metaKey = 'cosmicCloudSyncMetaV1:alice';
{
  const h = harness({initial:{'cosmicProfile:Alice':'local save'},remote:{syncUpdatedAt:500,syncBundle:{}}});
  const result=await h.api.syncAfterAuthentication();
  assert.equal(result.direction,'upload','successful account authentication automatically uploads the local save snapshot when Cloud is empty');
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-profile')).length,1);
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-features')&&c.body.action==='record_sync').length,1,
    'a successful upload records one Cloud-sync achievement event');
  assert.match(h.values.get('cosmicDeviceIdV1')||'',/^[a-f0-9]{32}$/);
  const uploaded=h.calls.find(c=>c.method==='POST'&&c.url.includes('/api/cosmic-profile')).body.profile.syncBundle;
  assert.equal(Object.hasOwn(uploaded,'cosmicDeviceIdV1'),false,'private browser trust identifiers are never uploaded to Cloud Sync');
}
{
  const h = harness({remote:{syncUpdatedAt:500,syncBundle:{'cosmicProfile:Alice':'Cloud save','cosmicDeviceIdV1':'attacker-device-id'}}});
  const result=await h.api.syncAfterAuthentication();
  assert.equal(result.direction,'download','successful account authentication restores a Cloud save when the browser has no local save data');
  assert.equal(h.values.get('cosmicProfile:Alice'),'Cloud save');
  assert.match(h.values.get('cosmicDeviceIdV1')||'',/^[a-f0-9]{32}$/);
  assert.notEqual(h.values.get('cosmicDeviceIdV1'),'attacker-device-id','downloaded Cloud snapshots cannot replace the current browser trust identifier');
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-features')&&c.body.action==='record_sync').length,1,
    'a successful download records one Cloud-sync achievement event');
}
{
  const cloudCopy={'cosmicProfile:Alice':'Previous save'};
  const localHash=await harness().api.hashSnapshot(cloudCopy);
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:100,localHash}),'cosmicProfile:Alice':'Changed local save'},remote:{syncUpdatedAt:300,syncBundle:{'cosmicProfile:Alice':'Changed Cloud save'}}});
  const result=await h.api.syncAfterAuthentication();
  assert.equal(result.direction,'conflict','automatic login sync must not overwrite either changed copy');
  assert.equal(h.values.get('cosmicProfile:Alice'),'Changed local save');
  assert.equal(h.getRemote().syncBundle['cosmicProfile:Alice'],'Changed Cloud save');
}
assert.ok(source.includes("window.addEventListener('cosmic-account-authenticated',()=>{void syncAfterAuthentication()})"),
  'successful account authentication automatically starts the safe Cloud snapshot sync');

{
  const h = harness({initial:{cosmicCloudSyncMetaV1:JSON.stringify({syncedAt:9999999999999}),'cosmicProfile:Alice':'old local value'},remote:{syncUpdatedAt:500,syncBundle:{'cosmicProfile:Alice':'Cloud backup'}}});
  const result = await h.api.sync();
  assert.equal(result.direction,'conflict','legacy local data without a baseline is preserved rather than overwritten by Cloud');
  assert.equal(result.localPreserved,true);
  assert.equal(h.values.get('cosmicProfile:Alice'),'old local value');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
}
{
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:9999})},remote:{syncUpdatedAt:500,syncBundle:{'cosmicProfile:Alice':'Cloud backup'}}});
  const result = await h.api.sync();
  assert.equal(result.direction,'download');
  assert.equal(h.values.get('cosmicProfile:Alice'),'Cloud backup');
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-profile')).length,0);
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-features')&&c.body.action==='record_sync').length,1,
    'a successful download records Cloud-sync progress without posting a replacement profile snapshot');
}
{
  const cloudCopy={'cosmicProfile:Alice':'Previous snapshot'};
  const localHash=await harness().api.hashSnapshot(cloudCopy);
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:100,localHash}),'cosmicProfile:Alice':'Previous snapshot'},remote:{syncUpdatedAt:300,syncBundle:{'cosmicProfile:Alice':'Newer Cloud copy'}}});
  const result=await h.api.sync();
  assert.equal(result.direction,'download','a newer Cloud snapshot downloads when local data still matches its sync baseline');
  assert.equal(h.values.get('cosmicProfile:Alice'),'Newer Cloud copy');
  assert.equal(h.calls.filter(c=>c.method==='POST'&&c.url.includes('/api/cosmic-features')&&c.body.action==='record_sync').length,1,
    'the second successful download also records exactly one sync achievement');
}
{
  const cloudCopy={'cosmicProfile:Alice':'Previous snapshot'};
  const localHash=await harness().api.hashSnapshot(cloudCopy);
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:100,localHash}),'cosmicProfile:Alice':'New local progress'},remote:{syncUpdatedAt:300,syncBundle:{'cosmicProfile:Alice':'Newer Cloud progress'}}});
  const result=await h.api.sync();
  assert.equal(result.direction,'conflict');
  assert.equal(h.values.get('cosmicProfile:Alice'),'New local progress','local game data must remain untouched when both copies changed');
  assert.equal(h.getRemote().syncBundle['cosmicProfile:Alice'],'Newer Cloud progress','Cloud game data must remain untouched too');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
}
{
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:100}),'cosmicProfile:Alice':'Local change'},remote:{syncUpdatedAt:100,syncBundle:{'cosmicProfile:Alice':'Previous snapshot'}}});
  const result = await h.api.sync();
  assert.equal(result.direction,'upload');
  const post = h.calls.find(c=>c.method==='POST'&&c.url.includes('/api/cosmic-profile'));
  assert.ok(post);
  assert.equal(post.body.profile.syncBundle['cosmicProfile:Alice'],'Local change');
  assert.ok(post.body.profile.syncUpdatedAt>100);
  assert.equal(post.body.profile.syncBaseUpdatedAt,100);
  assert.ok(JSON.parse(h.values.get(metaKey)).localHash,'successful uploads save a compact baseline hash');
}
{
  const h = harness({initial:{[metaKey]:JSON.stringify({syncedAt:100}),'cosmicProfile:Alice':'Local change'},remote:{syncUpdatedAt:100,syncBundle:{'cosmicProfile:Alice':'Old Cloud data'}},postResponse:()=>({ok:true,syncConflict:true,profile:{syncUpdatedAt:300,syncBundle:{'cosmicProfile:Alice':'Newer server data'}}})});
  const result = await h.api.sync();
  assert.equal(result.direction,'conflict');
  assert.equal(h.values.get('cosmicProfile:Alice'),'Local change','a concurrent server conflict must not overwrite the current browser');
}
{
  const h = harness({remote:{}});
  const result = await h.api.sync();
  assert.equal(result.direction,'noop');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0,
    'a no-op sync does not record a Cloud-sync achievement');
}
{
  const baselineCopy={'cosmicProfile:Alice':'Online save',game_save_2048:'2048'};
  const localHash=await harness().api.hashSnapshot(baselineCopy);
  const h = harness({
    initial:{
      [metaKey]:JSON.stringify({syncedAt:100,localHash}),
      'cosmicProfile:Alice':'Offline play save',
      game_save_2048:'4096'
    },
    remote:{syncUpdatedAt:100,syncBundle:baselineCopy}
  });
  h.api.markOfflineProgressDirty('Alice');
  assert.equal(h.api.hasOfflinePendingSync('Alice'),true,'offline play flags pending sync');
  const flushed=await h.api.flushOfflineSync();
  assert.equal(flushed.direction,'upload','offline progress automatically uploads once online');
  assert.equal(h.api.hasOfflinePendingSync('Alice'),false,'pending offline sync flag clears after upload');
  assert.equal(h.getRemote().syncBundle.game_save_2048,'4096','game save made offline reaches Cosmic Cloud');
}
console.log('Cosmic Cloud sync tests passed: newer server data, local changes, conflict preservation, baseline tracking, offline-queue upload, and empty-data protection.');
