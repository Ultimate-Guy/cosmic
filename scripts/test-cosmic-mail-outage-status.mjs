import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const source=fs.readFileSync('apps/cosmic-mail/app.js','utf8');
const start=source.indexOf('  async function pollAll(manual) {');
const end=source.indexOf('\n  function startPolling()',start);
assert.ok(start>=0 && end>start);
const code=source.slice(start,end);
async function exercise(cosmicOk,externalOk,hasExternal=true){
  let statuses=[];
  const account={id:'a',api:hasExternal?{}:null};
  const context={state:{vault:{},polling:false,lastPollByAccount:{},pollAgain:false},activeAccount:()=>account,navigator:{onLine:true},Date,setRefreshing:()=>{},setStatus:(text,live)=>statuses.push({text,live}),refreshCosmicInternalMail:async()=>cosmicOk,refreshAccount:async()=>{if(!externalOk)throw new Error('offline');},saveBodies:async()=>{}};
  vm.runInNewContext(code+'\nthis.testPoll=pollAll;',context);
  await context.testPoll(true);return statuses.at(-1);
}
assert.deepEqual(await exercise(true,true),{text:'Up to date.',live:true});
assert.deepEqual(await exercise(false,true),{text:'Cosmic Mail could not sync. Local mail may be out of date.',live:false});
assert.deepEqual(await exercise(true,false),{text:'Cosmic Mail synced; the external provider could not sync.',live:false});
assert.deepEqual(await exercise(false,false),{text:'Could not sync Cosmic Mail or the external provider. Retrying soon.',live:false});
assert.equal((await exercise(false,true,false)).live,false);
const begin=source.indexOf('  function cosmicMailSyncUpdate('), finish=source.indexOf('\n  async function lookupMailDirectory(',begin);
const syncCode=source.slice(begin,finish);
async function testWrite(method,response){
  const toasts=[];
  const context={COSMIC_MAIL_API_BASE:'/api/mail',ensureCosmicSecret:()=> 'secret',fetchWithTimeout:async()=>response,showToast:text=>toasts.push(text)};
  vm.runInNewContext(syncCode+'\nthis.update=cosmicMailSyncUpdate; this.remove=cosmicMailSyncDelete;',context);
  if(method==='update')context.update({address:'a@example.com'},['m1'],{read:true});else context.remove({address:'a@example.com'},['m1']);
  await new Promise(resolve=>setImmediate(resolve));return toasts;
}
assert.match((await testWrite('update',{ok:false}))[0],/could not sync/i);
assert.match((await testWrite('delete',{ok:false}))[0],/could not confirm deletion/i);
assert.deepEqual(await testWrite('update',{ok:true}),[]);
console.log('Mail outage status tests passed: no false sync success and unconfirmed changes are surfaced.');
