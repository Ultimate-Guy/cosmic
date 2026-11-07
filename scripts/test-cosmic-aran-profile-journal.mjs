#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const hub=await readFile(new URL('./cosmic-hub.js',import.meta.url),'utf8');
const start=hub.indexOf('  function readActivityIndex(){');
const end=hub.indexOf('  const profile = () => {',start);
assert.ok(start>=0&&end>start,'Hub activity migration helpers must exist');
const helpers=hub.slice(start,end);

function storage(initial={},failPrefix=''){
 const values=new Map(Object.entries(initial)),reads=[],writes=[];
 return {
  values,reads,writes,
  getItem(key){reads.push(String(key));return values.has(String(key))?values.get(String(key)):null;},
  setItem(key,value){
   key=String(key);writes.push(key);
   if(failPrefix&&key.startsWith(failPrefix))throw new Error('quota-exceeded');
   values.set(key,String(value));
  },
  removeItem(key){values.delete(String(key));}
 };
}
function makeApi(localStorage){
 const source=`
  let activityIndexCacheKey='',activityIndexCache=[];
  const activityStatsProxies=new WeakSet();
  const load=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return value??fallback}catch(_){return fallback}};
  const isAranProfile=()=>true;
  const profileKey=()=> 'cosmicProfile:aran';
  const activityScope=()=> 'aran';
  const activityIndexKey=()=> 'cosmicHubActivityIndexV1:aran';
  const activityRecentKey=()=> 'cosmicHubRecentV1:aran';
  const activityStatKey=id=>'cosmicHubActivityV1:aran:'+encodeURIComponent(String(id));
  const activityMigrationKey=()=> 'cosmicHubActivityMigrationV2:aran';
  ${helpers}
  globalThis.api={migrateAranActivity,lazyActivityStats,readActivityIndex,readActivitySummary};
 `;
 const context={localStorage,encodeURIComponent,JSON,Set,WeakSet,Proxy,Reflect,Object,Array,String,Number,Error};
 vm.runInNewContext(source,context);
 return context.api;
}
const oldProfile={
 favorites:['game:2048'],
 recent:['game:legacy'],
 notes:{'game:2048':'keep this note'},
 stats:{
  'game:legacy':{opens:12,lastOpened:100,lastScore:'800',highScore:'1200'},
  'game:2048':{opens:4,lastOpened:90}
 },
 theme:'nebula',
 motion:1
};
const existingStat={opens:99,lastOpened:999,lastScore:'new'};
const original=JSON.stringify(oldProfile);
const store=storage({
 'cosmicProfile:aran':original,
 'cosmicHubActivityIndexV1:aran':JSON.stringify(['game:new']),
 'cosmicHubActivityV1:aran:game%3Anew':JSON.stringify(existingStat)
});
const api=makeApi(store);
const migrated=api.migrateAranActivity(JSON.parse(store.values.get('cosmicProfile:aran')),'cosmicProfile:aran');
const compact=JSON.parse(store.values.get('cosmicProfile:aran'));
assert.deepEqual(compact.favorites,['game:2048']);
assert.equal(compact.notes['game:2048'],'keep this note');
assert.deepEqual(compact.stats,{});
assert.deepEqual(compact.recent,[]);
assert.equal(store.values.get('cosmicHubActivityMigrationV2:aran'),'2');
assert.equal(api.readActivitySummary().totalOpens,115,'migration summary includes legacy records and newer journal records');
assert.deepEqual(JSON.parse(store.values.get('cosmicHubRecentV1:aran')),['game:legacy']);
assert.deepEqual(JSON.parse(store.values.get('cosmicHubActivityV1:aran:game%3Alegacy')),oldProfile.stats['game:legacy']);
assert.deepEqual(JSON.parse(store.values.get('cosmicHubActivityV1:aran:game%3Anew')),existingStat,'newer journal records must win over old profile copies');

// Stats are lazy: reading one game fetches one row, while enumeration remains compatible.
store.reads.length=0;
assert.equal(migrated.stats['game:legacy'].opens,12);
assert.deepEqual(store.reads,['cosmicHubActivityV1:aran:game%3Alegacy']);
store.reads.length=0;
const all=Object.values(migrated.stats);
assert.equal(all.length,3);
assert.ok(store.reads.includes('cosmicHubActivityV1:aran:game%3Anew'));
assert.ok(store.reads.includes('cosmicHubActivityV1:aran:game%3A2048'));
assert.ok(!store.reads.includes('cosmicHubActivityV1:aran:game%3Alegacy'),'a previously loaded record remains in the in-memory cache');

// Reopening the page uses the compact profile and existing journal without recopying legacy data.
store.writes.length=0;
const second=api.migrateAranActivity(compact,'cosmicProfile:aran');
assert.equal(second.stats['game:new'].opens,99);
assert.deepEqual(store.writes,[]);

// A quota failure must leave the original profile intact and must not set the migration marker.
const failing=storage({'cosmicProfile:aran':original},'cosmicHubActivityV1:aran:');
const failedApi=makeApi(failing);
const failed=failedApi.migrateAranActivity(JSON.parse(original),'cosmicProfile:aran');
assert.equal(failed.__cosmicAranMigrationFailed,true);
assert.equal(failing.values.get('cosmicProfile:aran'),original);
assert.equal(failing.values.has('cosmicHubActivityMigrationV2:aran'),false);
assert.ok(failing.writes.every(key=>!key.startsWith('cosmicHubActivityMigrationV2:')),'failed migration never stamps its completion marker');

console.log('Aran profile migration regression passed: legacy data preserved, main profile compacted, stats lazy-loaded, and quota failure remains recoverable.');
