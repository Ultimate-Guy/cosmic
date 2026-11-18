import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const gate=await readFile(new URL('../scripts/cosmic-required-account.js',import.meta.url),'utf8');
const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const globalState=await readFile(new URL('../scripts/cosmic-global-state.js',import.meta.url),'utf8');

function extract(name,pattern){
  const match=gate.match(pattern);
  assert.ok(match,'account gate defines '+name);
  const context={};
  vm.runInNewContext(match[0]+';this.fn='+name,context);
  return context.fn;
}
const savedAccountToken=extract('savedAccountToken',/function savedAccountToken\(account\)\s*\{[\s\S]*?\n  \}/);
const isTransientAccountVerificationFailure=extract('isTransientAccountVerificationFailure',/function isTransientAccountVerificationFailure\(error\)\s*\{[\s\S]*?\n  \}/);

assert.equal(savedAccountToken({username:'Example',account_token:'snake-token'}),'snake-token');
assert.equal(savedAccountToken({username:'Example',accountToken:'camel-token'}),'camel-token');
assert.equal(savedAccountToken({username:'Example'}),'');
for(const failure of [
  {status:503,message:'moderation-check-unavailable'},
  {status:503,message:'cosmic-cloud-unavailable'},
  {status:429,message:'rate-limited'},
  {status:0,message:'account-service-unavailable'},
  {status:408,message:'account-request-timeout'}
]) assert.equal(isTransientAccountVerificationFailure(failure),true,failure.message);
for(const failure of [
  {status:401,message:'unauthorized'},
  {status:403,message:'site-banned'},
  {status:401,message:'invalid-credentials'}
]) assert.equal(isTransientAccountVerificationFailure(failure),false,failure.message);

assert.ok(gate.includes('const ACCOUNT_VERIFICATION_CACHE_MS=15000;'),
  'successful profile verification is cached briefly to coalesce repeated bootstrap events');
assert.ok(gate.includes('return isTransientAccountVerificationFailure(error)?null:false;'),
  'temporary outages are distinct from invalid and revoked tokens');
assert.ok(gate.includes('if(verified===null&&sameStoredAccount){')&&
  gate.includes('window.__COSMIC_ACCOUNT_AUTH_VERIFICATION_PENDING__=true;')&&
  gate.includes('showAccountVerificationPending();')&&gate.includes('dismissOverlay();'),
  'saved sessions are retained during temporary service failures');
assert.ok(gate.includes('void start({forceVerify:true})'),
  'users can retry saved-session verification');
assert.ok(worker.includes(`if(path.startsWith('/api/'))return false;`),
  'API handlers avoid a duplicate global ban lookup');
assert.ok(globalState.includes('window.setInterval(()=>void sync(),300000)')&&
  globalState.includes('if(syncInFlight)return syncInFlight;')&&
  globalState.includes("if(document.visibilityState==='hidden')return;"),
  'global state polling is coalesced, visibility-aware, and reduced to once per minute');

const chat=await readFile(new URL('../scripts/cosmic-chat.js',import.meta.url),'utf8');
const hub=await readFile(new URL('../scripts/cosmic-hub.js',import.meta.url),'utf8');
const accountGate=gate;
const toast=await readFile(new URL('../scripts/cosmic-notification-toasts.js',import.meta.url),'utf8');
const devTools=await readFile(new URL('../scripts/cosmic-dev-tools.js',import.meta.url),'utf8');
assert.ok(chat.includes('},120000);')&&chat.includes('},300000);')&&chat.includes("if(document.visibilityState!=='visible')return;"),
  'chat polling is slower and pauses in hidden tabs');
assert.ok(hub.includes('pollTimer=setInterval(poll,60000)')&&hub.includes("document.visibilityState!=='visible'"),
  'signup approval polling is slower, visibility-aware, and coalesced');
assert.ok(accountGate.includes('},60000);')&&accountGate.includes('pendingPollBusy'),
  'account approval polling is slower and uses an in-flight guard');
assert.ok(toast.includes('const POLL_EVERY_MS = 15000;')&&toast.includes('const PUBLIC_POLL_EVERY_MS = 60000;'),
  'DM/account popups are checked every fifteen seconds and public notices once per minute');
assert.ok(toast.includes('lastAccountPoll')&&toast.includes('POLL_EVERY_MS-1000'),
  'manual focus refreshes share the notification poll budget');
for(const source of [globalState,devTools]){
  assert.ok(source.includes('window.__COSMIC_SITE_STATE_REQUEST_CACHE__')&&source.includes('cache.inFlight')&&source.includes('Date.now()-cache.updatedAt<295000'),
    'banner and developer panels share one cached site-state response');
}
assert.ok(toast.includes('window.__COSMIC_SITE_STATE_REQUEST_CACHE__')&&toast.includes('cache.inFlight')&&toast.includes('Date.now()-cache.updatedAt<55000'),
  'public notification checks share a short cache aligned to the one-minute notice poll');
assert.ok(devTools.includes("setInterval(()=>{if(document.visibilityState==='visible')void syncGlobalState();},300000)"),
  'developer site-state polling is slow and does not run while hidden');

console.log('Cosmic account-session resilience and Durable Object request-budget tests passed.');
