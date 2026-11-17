#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const chat=await readFile(new URL('./cosmic-chat.js',import.meta.url),'utf8');
const methodStart=worker.indexOf('  async chatVoiceCallAction(auth,body,action) {');
const methodEnd=worker.indexOf('\n  async chatCommunityAction',methodStart);
assert.ok(methodStart>=0&&methodEnd>methodStart,'Worker voice-call handler must exist');
const makeHandler=new Function('fetch','AbortSignal','return ({'+worker.slice(methodStart,methodEnd)+'}).chatVoiceCallAction;');

function fixture({user='caller',callStatus='accepted',env={},fetcher=async()=>({ok:false,status:503})}={}){
  const call={id:'call_ci_fixture',caller:'caller',callee:'callee',status:callStatus,created_at:1,updated_at:2,expires_at:Date.now()+3600000};
  const instance={
    env,
    state:{storage:{sql:{exec(query){if(query.includes('FROM cosmic_voice_calls WHERE id=?'))return {toArray:()=>[{...call}]};throw new Error('Unexpected SQL: '+query);}}}},
    json:(body,status=200)=>({body,status}),
    consumeRateLimit:async()=>true,
    chatBlocked:async()=>false,
    chatIsFriend:async()=>true,
    chatAllowedDm:async()=>true
  };
  return {call,instance,handler:makeHandler(fetcher,{timeout:()=>undefined})};
}

{
  const {call,instance,handler}=fixture();
  const result=await handler.call(instance,{key:'caller'},{call_id:call.id},'voice-call-ice-servers');
  assert.equal(result.status,200);
  assert.equal(result.body.relayAvailable,false);
  assert.equal(result.body.relayReason,'turn-not-configured');
  assert.deepEqual(result.body.iceServers,[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}]);
}
{
  let requestUrl='',requestOptions=null;
  const {call,instance,handler}=fixture({
    env:{CLOUDFLARE_TURN_KEY_ID:'turn-key-ci',CLOUDFLARE_TURN_KEY_API_TOKEN:'server-only-token'},
    fetcher:async(url,options)=>{
      requestUrl=url;requestOptions=options;
      return {ok:true,status:201,json:async()=>({iceServers:[
        {urls:['stun:stun.cloudflare.com:3478']},
        {urls:['turn:turn.cloudflare.com:3478?transport=udp','turn:turn.cloudflare.com:443?transport=udp','turn:turn.cloudflare.com:80?transport=tcp','turns:turn.cloudflare.com:443?transport=tcp','turn:turn.cloudflare.com:53?transport=udp','turn:attacker.invalid:3478?transport=udp'],username:'short-lived-user',credential:'short-lived-password'}
      ]})};
    }
  });
  const result=await handler.call(instance,{key:'caller'},{call_id:call.id},'voice-call-ice-servers');
  assert.equal(result.status,200);
  assert.equal(result.body.relayAvailable,true);
  assert.equal(requestUrl,'https://rtc.live.cloudflare.com/v1/turn/keys/turn-key-ci/credentials/generate-ice-servers');
  assert.equal(requestOptions.method,'POST');
  assert.equal(requestOptions.headers.Authorization,'Bearer server-only-token');
  assert.deepEqual(JSON.parse(requestOptions.body),{ttl:7200});
  const returned=JSON.stringify(result.body);
  assert.ok(!returned.includes('server-only-token'));
  assert.ok(returned.includes('short-lived-password'));
  assert.ok(returned.includes('turn:turn.cloudflare.com:443?transport=udp'),'documented Cloudflare TURN-over-UDP port 443 must remain available');
  assert.ok(returned.includes('turn:turn.cloudflare.com:80?transport=tcp'),'documented Cloudflare TURN-over-TCP port 80 must remain available');
  assert.ok(!returned.includes('attacker.invalid'));
  assert.ok(!returned.includes(':53?'));
}
{
  const {call,instance,handler}=fixture({user:'outsider'});
  const result=await handler.call(instance,{key:'outsider'},{call_id:call.id},'voice-call-ice-servers');
  assert.equal(result.status,403);
}
{
  const {call,instance,handler}=fixture({callStatus:'pending',env:{CLOUDFLARE_TURN_KEY_ID:'key',CLOUDFLARE_TURN_KEY_API_TOKEN:'token'}});
  const result=await handler.call(instance,{key:'caller'},{call_id:call.id},'voice-call-ice-servers');
  assert.equal(result.status,409);
}
{
  const {call,instance,handler}=fixture({
    env:{CLOUDFLARE_TURN_KEY_ID:'turn-key-ci',CLOUDFLARE_TURN_KEY_API_TOKEN:'server-only-token'},
    fetcher:async()=>({ok:false,status:503})
  });
  const result=await handler.call(instance,{key:'caller'},{call_id:call.id},'voice-call-ice-servers');
  assert.equal(result.status,200);
  assert.equal(result.body.relayAvailable,false);
  assert.equal(result.body.relayReason,'turn-credentials-unavailable');
}
assert.ok(chat.includes('pc.onicecandidate='));
assert.ok(chat.includes('async function flushRemoteVoiceCandidates('));
assert.ok(chat.includes("request('voice-call-ice-servers'"));
assert.ok(!chat.includes('waitForIceGathering(pc)'));
console.log('Cosmic Audio Calls tests passed: TURN credential generation, participant authorization, secret isolation, fallback, URL filtering, and trickle-ICE.');
