import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const source = fs.readFileSync(new URL('./cosmic-cloud-profile.js', import.meta.url), 'utf8');

function harness({username='Alice', accountToken='token', initial={}, remote={}, postResponse, onFetch, documentMock, navigatorMock, DateClass=Date}={}) {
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
  const context = {window,navigator:navigatorMock,document:documentMock,setInterval:(fn,ms)=>intervals.push({fn,ms}),location:{hostname:'cosmic.test',origin:'https://cosmic.test'},localStorage:storage,fetch:fetchMock,URL,Headers,encodeURIComponent,console,AbortController,crypto:webcrypto,TextEncoder,setTimeout,clearTimeout,Date:DateClass};
  vm.runInNewContext(source, context, {filename:'cosmic-cloud-profile.js'});
  return {api:window.CosmicCloudProfile,window,values,calls,intervals,getRemote:()=>remoteProfile,setRemote:value=>{remoteProfile=value;}};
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
  assert.equal(h.intervals[0].ms,60000,'foreground polls stay bounded');
  h.intervals[0].fn();await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(h.calls.length,1,'an idle visible device checks for remote changes');
  assert.equal(h.calls[0].method,'GET','an unchanged device never uploads its old snapshot');
  h.calls.length=0;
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
{
  // Each harness represents a separate browser with the same existing account
  // and independently issued test tokens. Copy the shared service state after
  // each write, then exercise the actual foreground pull scheduler.
  const visible={visibilityState:'visible',addEventListener(){}};
  const saveKey='cosmicNoKrillionV1';
  const a=harness({accountToken:'approved-a',documentMock:visible,initial:{[saveKey]:'{"runs":{"daily":{"score":100}}}'}});
  await a.api.syncAfterAuthentication();
  const b=harness({accountToken:'approved-b',documentMock:visible,initial:{theme:'light'},remote:a.getRemote()});
  const c=harness({accountToken:'approved-c',documentMock:visible,remote:a.getRemote()});
  await b.api.syncAfterAuthentication();
  await c.api.syncAfterAuthentication();
  assert.equal(b.values.get(saveKey),a.values.get(saveKey),'new device with preferences restores a game-only Cloud snapshot');
  assert.equal(c.values.get(saveKey),a.values.get(saveKey),'third device restores the same save');
  for(const [from,receivers,score] of [[b,[a,c],200],[c,[a,b],300],[a,[b,c],400]]){
    const value=JSON.stringify({runs:{daily:{score}}});
    from.values.set(saveKey,value);
    assert.equal((await from.api.sync()).direction,'upload');
    for(const device of receivers){
      device.setRemote(from.getRemote());
      device.intervals[0].fn();
    }
    await new Promise(resolve=>setTimeout(resolve,30));
    for(const device of receivers)assert.equal(device.values.get(saveKey),value,'updates propagate to every visible approved device');
  }
}
{
  let release, requested;
  const pending=new Promise(resolve=>{release=resolve;});
  const readStarted=new Promise(resolve=>{requested=resolve;});
  const h=harness({remote:{syncUpdatedAt:500,syncBundle:{'krillion.v1':'old account save'}},onFetch:async call=>{
    if(call.method==='GET'){requested();await pending;}
  }});
  const sync=h.api.sync();
  await readStarted;
  h.values.set('cosmicCloudAccountV1',JSON.stringify({username:'Bob',account_token:'different-token'}));
  release();
  assert.equal((await sync).direction,'skipped');
  assert.equal(h.values.has('krillion.v1'),false,'a response from an old account must not apply after switching accounts');
  assert.ok(!h.calls.some(call=>call.method==='POST'));
}
{
  const saveKey='krillion.v1';
  const h=harness({initial:{[saveKey]:'existing browser game data'},remote:{syncUpdatedAt:500,syncBundle:{[saveKey]:'different cloud game data'}}});
  assert.equal((await h.api.syncAfterAuthentication()).direction,'conflict');
  assert.equal(h.values.get(saveKey),'existing browser game data','a game-only local save is not mistaken for preferences');
}
{
  const key='krillion.v1';
  const v1=JSON.stringify({daily:{today:{results:[1]}}});
  const v2=JSON.stringify({daily:{today:{results:[1,2]}}});
  const h=harness({initial:{[key]:v1,'cosmicProfile:Guest':'not account data'}});
  assert.equal((await h.api.sync()).direction,'upload');
  assert.equal(h.getRemote().syncBundle['cosmicProfile:Guest'],undefined,'Guest data is not uploaded with an authenticated account');
  const v1Cloud=h.getRemote();
  h.setRemote({syncUpdatedAt:v1Cloud.syncUpdatedAt+1,syncBundle:{[key]:v2,'cosmicProfile:Bob':'not this account'}});
  h.window.__COSMIC_SAVE_SURFACE_MOUNTED__=true;
  assert.equal((await h.api.sync()).direction,'deferred');
  assert.equal(h.values.get(key),v1,'do not replace the persisted copy under a running game');
  delete h.window.__COSMIC_SAVE_SURFACE_MOUNTED__;
  assert.equal((await h.api.sync()).direction,'download');
  assert.equal(h.values.get(key),v2,'the next launch can restore the newer save');
  assert.equal(h.values.has('cosmicProfile:Bob'),false,'Cloud apply must not touch another user’s scoped data');
}
{
  const key='cosmicNoKrillionV1';
  const remote={syncUpdatedAt:500,syncBundle:{[key]:'{"runs":{"today":{"score":10}}}'}};
  const h=harness({initial:{[key]:'{"runs":{"today":{"score":20}}}'},remote});
  h.api.markOfflineProgressDirty();
  const result=await h.api.flushOfflineSync();
  assert.equal(result.direction,'conflict');
  assert.equal(result.gameSaveConflict,true);
  assert.equal(h.api.hasOfflinePendingSync(),true);
  assert.equal(h.getRemote(),remote,'reconnect does not blindly merge divergent game saves over the Cloud copy');
}
{
  const h=harness({initial:{cosmicTheme:'aurora'},remote:{syncUpdatedAt:500,syncBundle:{unfamiliarAppSave:'existing project',unfamiliarGameSave:'level 12'}}});
  assert.equal(await h.api.hydrateForLaunch(),true);
  assert.equal(h.values.get('unfamiliarAppSave'),'existing project');
  assert.equal(h.values.get('unfamiliarGameSave'),'level 12');
  assert.equal(h.values.get('cosmicTheme'),'aurora','a fresh device can restore disjoint data without losing its existing settings');
}
{
  const preferences='cosmicSaveSlotV1:alice:workbench:preferences';
  const projects='cosmicSaveSlotV1:alice:workbench:projects';
  const first=harness({initial:{'nullmail.vault.v1':'do not upload','cosmicPrxySessionV1':'private tabs'}});
  const prefs=first.api.openSaveSlot('workbench','preferences');
  assert.throws(()=>prefs.write({}),/read-save-before-writing/);
  assert.equal(prefs.read(),null);
  assert.equal(prefs.write({theme:'dark'}),true);
  assert.equal(prefs.write({theme:'dark'}),false);
  assert.throws(()=>prefs.write('x'.repeat(256*1024)),/slot limit/);
  const firstProjects=first.api.openSaveSlot('workbench','projects');
  firstProjects.read();
  firstProjects.write({count:1});
  await first.api.sync();
  const oldCloud=first.getRemote();
  assert.deepEqual(Object.keys(oldCloud.syncBundle).sort(),[preferences,projects]);

  const network={onLine:true};
  const second=harness({remote:oldCloud,accountToken:'device-2',navigatorMock:network});
  assert.equal(await second.api.hydrateForLaunch(),true);
  const secondPrefs=second.api.openSaveSlot('workbench','preferences');
  const secondProjects=second.api.openSaveSlot('workbench','projects');
  assert.equal(secondPrefs.read().theme,'dark');
  assert.equal(secondProjects.read().count,1);
  network.onLine=false;
  secondProjects.write({count:2});
  assert.ok(second.api.hasOfflinePendingSync());
  prefs.write({theme:'light'});
  await first.api.sync();
  second.setRemote(first.getRemote());
  network.onLine=true;
  assert.equal((await second.api.flushOfflineSync()).direction,'upload');
  assert.equal(second.api.hasOfflinePendingSync(),false);
  assert.throws(()=>secondPrefs.write({theme:'stale runtime state'}),/save-changed-since-read/);
  assert.equal(secondPrefs.read().theme,'light');
  assert.equal(JSON.parse(second.getRemote().syncBundle[projects]).data.count,2);

  first.setRemote(second.getRemote());
  assert.equal((await first.api.sync()).direction,'download');
  firstProjects.read();
  firstProjects.write({count:3});
  secondProjects.write({count:4});
  await second.api.sync();
  first.setRemote(second.getRemote());
  assert.equal((await first.api.sync()).direction,'conflict');
  assert.equal(firstProjects.read().count,3);
  assert.equal(JSON.parse(first.getRemote().syncBundle[projects]).data.count,4);
  assert.throws(()=>first.api.openSaveSlot('workbench','projects',{schema:2}).read(),/unsupported-save-schema/);

  first.values.set('cosmicCloudAccountV1',JSON.stringify({username:'Bob',account_token:'bob-device'}));
  assert.throws(()=>firstProjects.read(),/account-changed/);
  assert.throws(()=>firstProjects.write({count:7}),/account-changed/);
  const bob=first.api.openSaveSlot('workbench','projects');
  assert.equal(bob.read(),null);
  bob.write({count:8});
  assert.deepEqual(Object.keys(first.api.snapshotLocal()),['cosmicSaveSlotV1:bob:workbench:projects']);
  first.values.delete('cosmicCloudAccountV1');
  // A stale cosmetic username indicator does not authorize saving.
  assert.equal(first.api.openSaveSlot('workbench'),null);
}
{
  const slotKey='cosmicSaveSlotV1:alice:future-tool:main';
  const otherKey='cosmicSaveSlotV1:bob:future-tool:main';
  const h=harness({remote:{syncUpdatedAt:50,syncBundle:{[otherKey]:'wrong-account','nullmail.vault.v1':'old vault', [slotKey]:'{"schema":1,"data":42}'}}});
  assert.equal((await h.api.sync()).direction,'download');
  assert.equal(h.api.openSaveSlot('future-tool').read(),42);
  assert.equal(h.values.has(otherKey),false);
  assert.equal(h.values.has('nullmail.vault.v1'),false);
}
console.log('Cosmic Cloud sync tests passed: newer server data, local changes, conflict preservation, baseline tracking, offline-queue upload, and empty-data protection.');
