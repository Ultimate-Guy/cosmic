#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const hub=await readFile(new URL('./cosmic-hub.js',import.meta.url),'utf8');
const start=hub.indexOf('  function readActivityIndex(){');
const end=hub.indexOf('  const profile = () => {',start);
assert.ok(start>=0&&end>start,'Hub journal migration helpers must exist');
const helpers=hub.slice(start,end);

function storage(initial={},failPrefix=''){
 const values=new Map(Object.entries(initial)),reads=[],writes=[];
 return {
  values,reads,writes,
  getItem(key){reads.push(String(key));return values.has(String(key))?values.get(String(key)):null;},
  setItem(key,value){key=String(key);writes.push(key);if(failPrefix&&key.startsWith(failPrefix))throw new Error('quota-exceeded');values.set(key,String(value));},
  removeItem(key){values.delete(String(key));}
 };
}
function makeApi(username,localStorage){
 const source=`
  const ACTIVITY_JOURNAL_THRESHOLD=80;
  let activityIndexCacheKey='',activityIndexCache=[];
  const activityStatsProxies=new WeakSet();
  const currentUser=()=>${JSON.stringify(username)};
  const profileKey=()=> 'cosmicProfile:'+currentUser();
  const activityScope=()=>encodeURIComponent(String(currentUser()).normalize('NFC').trim().toLowerCase());
  const activityIndexKey=()=> 'cosmicHubActivityIndexV1:'+activityScope();
  const activityRecentKey=()=> 'cosmicHubRecentV1:'+activityScope();
  const activityStatKey=id=>'cosmicHubActivityV1:'+activityScope()+':'+encodeURIComponent(String(id));
  const activityMigrationKey=()=> 'cosmicHubActivityMigrationV2:'+activityScope();
  const activityStatPrefix=()=> 'cosmicHubActivityV1:'+activityScope()+':';
  const load=(key,fallback)=>{try{const value=JSON.parse(localStorage.getItem(key));return value??fallback}catch(_){return fallback}};
  const isAranProfile=()=>String(currentUser()).normalize('NFC').trim().toLowerCase()==='aran'||load(activityMigrationKey(),0)===2;
  ${helpers}
  globalThis.api={migrateAranActivity,activityMigrationKey,activityStatKey,readActivityIndex,readActivitySummary};
 `;
 const context={localStorage,encodeURIComponent,JSON,Set,WeakSet,Proxy,Reflect,Object,Array,String,Number,Error};
 vm.runInNewContext(source,context);return context.api;
}
const makeProfile=(count)=>({favorites:['game:favorite'],recent:['game:79','game:78'],notes:{keep:'yes'},stats:Object.fromEntries(Array.from({length:count},(_,i)=>['game:'+i,{opens:i+1,lastOpened:i*10,lastScore:String(500+i),highScore:String(1000+i)}])),theme:'nebula'});
const below=storage({'cosmicProfile:small':JSON.stringify(makeProfile(79))});
const smallApi=makeApi('small',below),smallProfile=JSON.parse(below.values.get('cosmicProfile:small'));
const untouched=smallApi.migrateAranActivity(smallProfile,'cosmicProfile:small');
assert.deepEqual(Object.keys(untouched.stats).length,79);
assert.equal(below.values.has('cosmicHubActivityMigrationV2:small'),'false'==='true' ? true : false);
assert.equal(below.writes.length,0,'profiles below threshold remain unchanged');

const original=makeProfile(80),serialized=JSON.stringify(original);
const store=storage({'cosmicProfile:large':serialized});
const api=makeApi('large',store),migrated=api.migrateAranActivity(JSON.parse(serialized),'cosmicProfile:large');
const compact=JSON.parse(store.values.get('cosmicProfile:large'));
assert.deepEqual(compact.favorites,['game:favorite']);
assert.equal(compact.notes.keep,'yes');
assert.deepEqual(compact.stats,{});
assert.deepEqual(compact.recent,[]);
assert.equal(store.values.get('cosmicHubActivityMigrationV2:large'),'2');
assert.equal(api.readActivitySummary().totalOpens,3240,'summary includes all 80 migrated game records');
assert.equal(migrated.stats['game:42'].highScore,'1042','high scores survive lazy migration');
assert.deepEqual(migrated.recent,['game:79','game:78'],'recent activity survives lazy migration');
store.reads.length=0;
assert.equal(migrated.stats['game:42'].opens,43);
assert.deepEqual(store.reads,['cosmicHubActivityV1:large:game%3A42'],'an individual stat loads lazily');

const failing=storage({'cosmicProfile:largefail':JSON.stringify(makeProfile(80))},'cosmicHubActivityV1:largefail:');
const failureApi=makeApi('largefail',failing),raw=failing.values.get('cosmicProfile:largefail');
const failed=failureApi.migrateAranActivity(JSON.parse(raw),'cosmicProfile:largefail');
assert.equal(failed.__cosmicAranMigrationFailed,true);
assert.equal(failing.values.get('cosmicProfile:largefail'),raw,'quota failure keeps the original profile intact');
assert.equal(failing.values.has('cosmicHubActivityMigrationV2:largefail'),false,'quota failure must not stamp migration complete');

console.log('Activity journal threshold regression passed: 79 stays inline, 80 migrates lazily, existing stats/high scores/recent data survive, and quota failures remain recoverable.');
