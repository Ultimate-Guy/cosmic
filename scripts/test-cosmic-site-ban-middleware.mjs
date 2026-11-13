import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const helperStart=worker.indexOf('function shouldCheckGlobalSiteBan(request,url) {');
assert.ok(helperStart>=0,'Worker defines the global site-ban request classifier');
const helperEnd=worker.indexOf('\nasync function cosmicLookupSiteBan',helperStart);
assert.ok(helperEnd>helperStart,'request classifier ends before the Durable Object lookup helper');
const helperSource=worker.slice(helperStart,helperEnd);
const shouldCheckGlobalSiteBan=new Function(helperSource+'\nreturn shouldCheckGlobalSiteBan;')();

function request(path,{method='GET',accept='*/*',mode='cors'}={}) {
  return {
    method,
    mode,
    headers:new Headers({Accept:accept}),
    url:'https://cosmic.example'+path
  };
}
function url(path){return new URL('https://cosmic.example'+path);}

// Every API call still passes through server-side moderation enforcement,
// regardless of its Accept header or HTTP method.
assert.equal(shouldCheckGlobalSiteBan(request('/api/cosmic-profile'),url('/api/cosmic-profile')),true);
assert.equal(shouldCheckGlobalSiteBan(request('/api/chat',{method:'POST'}),url('/api/chat')),true);
assert.equal(shouldCheckGlobalSiteBan(request('/api/site-state',{accept:'application/json'}),url('/api/site-state')),true);

// Full HTML page navigations are checked when the registry is healthy.
assert.equal(shouldCheckGlobalSiteBan(request('/pages/lessons/lessons.html',{accept:'text/html,application/xhtml+xml'}),url('/pages/lessons/lessons.html')),true);
assert.equal(shouldCheckGlobalSiteBan(request('/',{mode:'navigate'}),url('/')),true);

// Static resources must not fan out to the Durable Object moderation check.
for(const [path,accept] of [
  ['/css/otherpages.css','text/css,*/*;q=0.1'],
  ['/scripts/cosmic-global-state.js','text/javascript,*/*;q=0.1'],
  ['/imgs/cosmic.png','image/avif,image/webp,*/*'],
  ['/favicon.ico','image/avif,image/webp,*/*'],
  ['/pages/lessons/games.json','application/json,*/*']
]) {
  assert.equal(shouldCheckGlobalSiteBan(request(path,{accept}),url(path)),false,path+' skips the global moderation lookup');
}
assert.equal(shouldCheckGlobalSiteBan(request('/api/site-ban-check'),url('/api/site-ban-check')),true,
  'the dedicated site-ban endpoint is classified as an API and is separately exempted by the Worker handler');

// Verify the live request handler retains fail-closed API behavior while
// allowing public document delivery during a moderation-service outage.
const handlerStart=worker.indexOf('export default {');
const handler=worker.slice(handlerStart);
assert.ok(handler.includes('if(!isSiteBanCheck&&!isSiteBanAppeal&&shouldCheckGlobalSiteBan(request,url))'),
  'the Worker only checks actual navigations and API requests');
assert.ok(handler.includes("if(isApiRequest)return jsonResponse(request,{ok:false,error:'moderation-check-unavailable'},503)"),
  'API requests remain blocked when moderation cannot be verified');
assert.ok(handler.includes('continuing with public content.'),
  'a moderation outage no longer replaces public page responses with JSON errors');
assert.ok(handler.includes('if(siteBan){\n        return cosmicSiteBanResponse(request,siteBan);')||
  handler.includes('}else if(siteBan){'),
  'confirmed site bans still block page navigations and API requests');

console.log('Cosmic site-ban middleware tests passed: document checks retained, static assets bypass the Durable Object, public pages survive lookup outages, and APIs fail closed.');
