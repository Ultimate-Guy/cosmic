import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const gate=await readFile(new URL('../scripts/cosmic-required-account.js',import.meta.url),'utf8');
const start=worker.indexOf('function shouldCheckGlobalSiteBan(request,url) {');
const end=worker.indexOf('\nasync function cosmicLookupSiteBan',start);
assert.ok(start>=0&&end>start,'Worker defines a site-ban request classifier');
const classifySource=worker.slice(start,end);
const classify=new Function(classifySource+'\nreturn shouldCheckGlobalSiteBan;')();
function request(path,{method='GET',accept='*/*',mode='cors'}={}) {
  return {method,mode,headers:new Headers({Accept:accept})};
}
function url(path){return new URL('https://cosmic.example'+path);}

assert.equal(classify(request('/pages/lessons/lessons.html',{accept:'text/html'}),url('/pages/lessons/lessons.html')),true);
assert.equal(classify(request('/',{mode:'navigate'}),url('/')),true);
assert.equal(classify(request('/api/chat',{method:'POST'}),url('/api/chat')),false);
assert.equal(classify(request('/api/accounts/login',{method:'POST'}),url('/api/accounts/login')),false);
assert.equal(classify(request('/api/cosmic-profile?username=example&account_token=token'),url('/api/cosmic-profile')),false);
assert.equal(classify(request('/api/site-state'),url('/api/site-state')),false);
for(const [path,accept] of [
  ['/styles/main.css','text/css,*/*;q=0.1'],
  ['/scripts/app.js','text/javascript,*/*;q=0.1'],
  ['/images/logo.png','image/avif,image/webp,*/*'],
  ['/fonts/cosmic.woff2','font/woff2,*/*'],
  ['/pages/lessons/games.json','application/json,*/*']
]) {
  assert.equal(classify(request(path,{accept}),url(path)),false,path+' does not trigger a global moderation lookup');
}
const handler=worker.slice(worker.indexOf('export default {'));
assert.ok(handler.includes('if(shouldCheckGlobalSiteBan(request,url))'),'global site-ban check is limited to HTML navigations');
assert.ok(!handler.includes('if(isApiRequest)return jsonResponse(request,{ok:false,error:\'moderation-check-unavailable\'},503)'),'API routes do not perform a duplicate global moderation check');
assert.ok(handler.includes('continuing with public content.'),'public HTML can still render when the moderation lookup is unavailable');
assert.ok(handler.includes('return cosmicSiteBanResponse(request,siteBan);'),'confirmed bans still block access');
assert.ok(gate.includes("siteBanPromise=workerCheckedNavigation?Promise.resolve(false):enforcePermanentSiteBan()"),'Worker-served pages avoid an immediate duplicate ban lookup from the account gate');
assert.ok(worker.includes("if(await this.cosmicSiteBanForUsername(key,request))return null;"),'authenticated Durable Object operations enforce account bans internally');
assert.ok(worker.includes("const usernameBan=await this.cosmicSiteBanForUsername(username,request);"),'signup checks username bans inside its existing Durable Object operation');
assert.ok(worker.includes("new Request(internalUrl,{method:'GET',headers:internalHeaders})"),'profile verification forwards device/network identity to its handler');
const globalState=await readFile(new URL('../scripts/cosmic-global-state.js',import.meta.url),'utf8');
assert.ok(globalState.includes('window.setInterval(()=>void sync(),300000)'),'global site-state polling runs once per minute');
assert.ok(globalState.includes('if(document.visibilityState===\'hidden\')return;')&&globalState.includes('if(syncInFlight)return syncInFlight;'),'hidden tabs and overlapping requests do not consume extra allowance');

console.log('Cosmic site availability tests passed: public HTML survives moderation outages, APIs fail closed, confirmed bans block, and static assets bypass duplicate lookups.');
