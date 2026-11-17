#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const start=worker.indexOf('async function handleAI(request, env) {');
const end=worker.indexOf('\n\nconst GFILES_REPOS',start);
assert.ok(start>=0&&end>start,'the deployed /api/ai handler must exist');
const handlerSource=worker.slice(start,end);
function corsHeaders(request){
 const headers=new Headers();
 const origin=request.headers.get('Origin');
 if(origin)headers.set('Access-Control-Allow-Origin',origin);
 headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
 headers.set('Access-Control-Allow-Headers','Content-Type');
 headers.set('Vary','Origin');
 return headers;
}
function jsonResponse(request,body,status=200){
 const headers=corsHeaders(request);
 headers.set('Content-Type','application/json; charset=utf-8');
 headers.set('Cache-Control','no-store');
 return new Response(JSON.stringify(body),{status,headers});
}
const TimedAbortSignal={timeout(){const controller=new AbortController();setTimeout(()=>controller.abort(new DOMException('Timed out','TimeoutError')),10);return controller.signal;}};
const makeHandler=new Function(
 'corsHeaders','jsonResponse','AbortSignal','Request','Response','Headers','URL','fetch',
 'return '+handlerSource+';'
);
async function exercise({gate={ok:true},gateStatus=200,provider,providerError=false,providerDelay=false,envBinding=true}={}){
 let authorizationCalls=0,providerCalls=0,authorizedPayload=null,providerPayload=null;
 const registry={
  idFromName(name){assert.equal(name,'global');return 'global';},
  get(id){assert.equal(id,'global');return {async fetch(request){
   authorizationCalls++;authorizedPayload=await request.json();
   return new Response(JSON.stringify(gate),{status:gateStatus,headers:{'Content-Type':'application/json'}});
  }};}
 };
 const env={OPENROUTER_API_KEY:'test-only-key'};
 if(envBinding)env.USERNAME_REGISTRY=registry;
 const fetcher=async(_url,options)=>{
  providerCalls++;providerPayload=JSON.parse(options.body);
  if(providerDelay){
   return await new Promise((resolve,reject)=>{
    const signal=options.signal;
    const fail=()=>reject(signal.reason||new DOMException('Timed out','AbortError'));
    if(signal.aborted)return fail();
    signal.addEventListener('abort',fail,{once:true});
   });
  }
  if(providerError)throw new Error('private provider exception');
  return provider;
 };
 const handleAI=makeHandler(corsHeaders,jsonResponse,TimedAbortSignal,Request,Response,Headers,URL,fetcher);
 const request=new Request('https://cosmic.test/api/ai',{
  method:'POST',
  headers:{'Content-Type':'application/json','Origin':'https://ultimate-guy.github.io'},
  body:JSON.stringify({mode:'game_coach',username:'coach-ci',account_token:'unit-test-token',game:'2048',question:'How should I combine tiles?'})
 });
 const response=await handleAI(request,env);
 const raw=await response.text();
 let data;try{data=JSON.parse(raw)}catch(_){data={raw};}
 return {response,data,authorizationCalls,providerCalls,authorizedPayload,providerPayload};
}

{
 const valid=await exercise({provider:new Response(JSON.stringify({
  id:'provider-1',model:'nvidia/free',choices:[{index:0,finish_reason:'stop',message:{role:'assistant',content:'Combine equal tiles to build larger values.',reasoning:'internal provider details',reasoning_details:[{text:'not for players'}]}}]
 }),{status:200,headers:{'Content-Type':'application/json'}})});
 assert.equal(valid.response.status,200);
 assert.equal(valid.data.choices[0].message.content,'Combine equal tiles to build larger values.');
 assert.equal(valid.data.choices[0].message.reasoning,undefined,'private provider reasoning must not reach the game shell');
 assert.equal(valid.providerPayload.model,'openrouter/free');
 assert.equal(valid.providerPayload.max_tokens,900,'Game Coach must leave enough budget for a player-facing answer');
 assert.deepEqual(valid.providerPayload.reasoning,{effort:'low',exclude:true},'Game Coach must bound and exclude model reasoning where supported');
 assert.equal(valid.providerPayload.provider.allow_fallbacks,true,'OpenRouter provider failover must remain enabled');
 assert.equal(valid.providerPayload.stream,false);
 assert.equal(valid.authorizedPayload.action,'ai_coach_authorize');
 assert.equal(valid.authorizedPayload.account_token,'unit-test-token');
 assert.equal(valid.authorizationCalls,1);
 assert.equal(valid.providerCalls,1);
 assert.equal(valid.response.headers.get('access-control-allow-origin'),'https://ultimate-guy.github.io');
}

{
 const denied=await exercise({gate:{ok:false,error:'unauthorized'},gateStatus:401});
 assert.equal(denied.response.status,401,'invalid account tokens are rejected by the account authorization gate');
 assert.equal(denied.data.error,'unauthorized');
 assert.equal(denied.providerCalls,0,'an invalid account must never call OpenRouter');
}

{
 const missingBinding=await exercise({envBinding:false});
 assert.equal(missingBinding.response.status,503,'missing account binding fails closed');
 assert.equal(missingBinding.data.error,'account-service-unavailable');
 assert.equal(missingBinding.providerCalls,0);
}

{
 const limited=await exercise({provider:new Response('provider limit',{status:429})});
 assert.equal(limited.response.status,429);
 assert.equal(limited.data.error,'ai-provider-rate-limit');
}

{
 const providerFailure=await exercise({provider:new Response('provider unavailable',{status:503})});
 assert.equal(providerFailure.response.status,502);
 assert.equal(providerFailure.data.error,'ai-provider-unavailable');
 assert.ok(!JSON.stringify(providerFailure.data).includes('private provider exception'));
}

{
 const empty=await exercise({provider:new Response(JSON.stringify({choices:[{message:{role:'assistant',content:'  '}}]}),{status:200})});
 assert.equal(empty.response.status,502);
 assert.equal(empty.data.error,'ai-empty-response');
}

{
 const unexpected=await exercise({provider:new Response('not-json',{status:200})});
 assert.equal(unexpected.response.status,502);
 assert.equal(unexpected.data.error,'ai-invalid-provider-response');
}

{
 const delayed=await exercise({providerDelay:true});
 assert.equal(delayed.response.status,504,'provider calls have a bounded timeout');
 assert.equal(delayed.data.error,'ai-provider-timeout');
}

assert.ok(worker.includes("this.consumeRateLimit('ai-game-coach:'+user,15,60*60*1000)"),'the Worker keeps the 15-requests-per-hour account limit');
assert.ok(worker.includes('AbortSignal.timeout(25000)'),'provider fetch uses a finite timeout below the game-shell 30 second watchdog');
console.log('Game Coach API regression tests passed: valid response, invalid account, missing account binding, provider errors, rate limits, empty/unexpected responses, sanitized output, 15/hour quota, and bounded timeout.');
