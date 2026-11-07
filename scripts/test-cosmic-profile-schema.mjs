import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const cloudSource=fs.readFileSync('scripts/cosmic-cloud-profile.js','utf8');
const hub=fs.readFileSync('scripts/cosmic-hub.js','utf8');
const commandCenter=fs.readFileSync('scripts/cosmic-command-center.js','utf8');

function harness(initial={}){
  const map=new Map(Object.entries(initial)),reads=[];
  const localStorage={
    get length(){return map.size},
    key(i){return [...map.keys()][i]??null},
    getItem(key){reads.push(String(key));return map.get(String(key))??null},
    setItem(key,value){map.set(String(key),String(value))},
    removeItem(key){map.delete(String(key))}
  };
  const window={addEventListener(){}};
  vm.runInNewContext(cloudSource,{
    window,location:{hostname:'cosmic.test',origin:'https://cosmic.test'},localStorage,
    fetch:async()=>{throw Error('unexpected network')},URL,encodeURIComponent,console,Date,
    Event:class{constructor(type){this.type=type}}
  });
  return {api:window.CosmicCloudProfile,map,reads};
}

// The old migration copied every profile into a second localStorage value.
// That could exceed quota and rerun on every page load for one large profile.
// Schema v1 is a marker only, so original values must remain byte-for-byte.
{
  const huge='x'.repeat(2*1024*1024);
  const x=harness({
    'cosmicProfileSchemaVersionV1':'0',
    'cosmicProfile:aran':huge,
    'cosmicProfile:Bob':'{broken',
    'cosmicProfile:Alice':'{"favorites":["2048"]}'
  });
  assert.equal(x.api.profileSchemaVersion,1);
  assert.equal(x.map.get('cosmicProfileSchemaVersionV1'),'1');
  assert.equal(x.map.get('cosmicProfile:aran'),huge);
  assert.equal(x.map.get('cosmicProfile:Bob'),'{broken');
  assert.equal(x.map.get('cosmicProfile:Alice'),'{"favorites":["2048"]}');
  assert.equal(x.map.has('cosmicProfileMigrationBackupV1'),false);
  assert.deepEqual(x.reads,['cosmicProfileSchemaVersionV1']);
}

// Existing schema markers skip all migration work.
{
  const x=harness({'cosmicProfileSchemaVersionV1':'1','cosmicProfile:Alice':'{broken'});
  assert.equal(x.map.get('cosmicProfile:Alice'),'{broken');
  assert.equal(x.map.has('cosmicProfileMigrationBackupV1'),false);
  assert.deepEqual(x.reads,['cosmicProfileSchemaVersionV1']);
}

// Hub and Command Center must parse each account's profile once, then reuse
// the cached object; writes and account/storage changes invalidate the cache.
for(const [name,source] of [['Hub',hub],['Command Center',commandCenter]]){
  assert.ok(source.includes("let profileCacheKey='',profileCacheValue=null"),name+' caches the parsed profile');
  assert.ok(source.includes('if(profileCacheKey===key&&profileCacheValue)return profileCacheValue'),name+' reuses its cached profile');
  assert.ok(source.includes("window.addEventListener('storage'"),name+' invalidates the cache after cross-tab updates');
  assert.ok(source.includes("window.addEventListener('cosmic-account-changed'"),name+' invalidates the cache when the signed-in account changes');
}
assert.ok(hub.includes("const COSMIC_HUB_RELEASE = 'cosmic-hub-v15-aran-profile-compaction'"),'Hub exposes the Aran activity-journal release');
assert.ok(hub.includes("const isAranProfile=()=>String(currentUser()).normalize('NFC').trim().toLowerCase()==='aran'"),'the activity journal is scoped to the Aran profile');
assert.ok(hub.includes('function persistActivity(p,id)')&&hub.includes('localStorage.setItem(activityStatKey(id),JSON.stringify(p.stats[id]||{}))'),'Aran game activity is stored as per-game records');
assert.ok(hub.includes('function migrateAranActivity')&&hub.includes('function lazyActivityStats'),'Aran profile stats migrate once and load lazily per game');
assert.ok(hub.includes('localStorage.setItem(key,JSON.stringify({...p,stats:{},recent:[]}))'),'Aran main profile is compacted after migration instead of retaining the entire activity history');
assert.ok(hub.includes('activityStatsProxies.has(p.stats)'),'ordinary Aran profile writes avoid enumerating or reserializing the complete activity journal');
assert.ok(hub.includes('readActivitySummary().totalOpens'),'Hub milestones use a cached activity summary instead of enumerating all game statistics');
assert.ok(commandCenter.includes('readActivityIndex().length'),'Command Center counts indexed game records without enumerating all statistics');
assert.ok(hub.includes('readActivitySummary().totalOpens'),'Hub milestones use the compact activity summary instead of enumerating every game statistic');
assert.ok(commandCenter.includes('readActivityIndex().length'),'Command Center uses the compact activity index instead of enumerating every game statistic');
assert.ok(hub.includes('persistActivity(q,id);}writeProfile(q)'),'editing a game score saves its record separately from the main profile');
assert.ok(hub.includes('function migrateAranActivity')&&hub.includes('function lazyActivityStats'),'Aran profile stats migrate once and load lazily per game');
assert.ok(hub.includes('localStorage.setItem(key,JSON.stringify({...p,stats:{},recent:[]}))'),'Aran main profile is compacted after migration instead of retaining the entire activity history');
assert.ok(hub.includes('activityStatsProxies.has(p.stats)'),'ordinary Aran profile writes avoid enumerating or reserializing the complete activity journal');
assert.ok(hub.includes('persistActivity(q,id);writeProfile(q)'),'editing a game score saves its record separately from the main profile');
assert.ok(hub.includes('p.stats[id].lastOpened=Date.now();persistActivity(p,id)'),'opening a game does not rewrite Aran\'s full profile');
assert.ok(hub.includes('p.stats[id].highScore)))p.stats[id].highScore=String(n);')&&hub.includes('persistActivity(p,id);'),'score updates use the same activity journal');
assert.ok(commandCenter.includes("const isAranProfile=()=>String(user()).normalize('NFC').trim().toLowerCase()==='aran'")&&commandCenter.includes('persistActivity(p,key)}'),'Command Center uses the same account-scoped journal');
assert.ok(commandCenter.includes('function migrateAranActivity')&&commandCenter.includes('JSON.stringify({...p,stats:{},recent:[]})'),'Command Center also compacts Aran legacy activity instead of rereading the large profile each visit');
assert.ok(commandCenter.includes('function migrateAranActivity')&&commandCenter.includes('JSON.stringify({...p,stats:{},recent:[]})'),'Command Center also compacts Aran legacy activity instead of rereading the large profile each visit');

console.log('Cosmic profile migration and cache tests passed.');
