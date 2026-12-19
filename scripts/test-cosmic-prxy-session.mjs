import assert from 'node:assert/strict';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const read = path => readFile(new URL('../'+path, import.meta.url), 'utf8');
const [registry, shell, accountScript, bridge, workerSource] = await Promise.all([
  'apps/apps.json', 'apps/app.html', 'scripts/cosmic-required-account.js', 'scripts/cosmic-prxy-session.js', 'worker.js'
].map(read));
const [app, ...duplicates] = JSON.parse(registry).filter(row => row.name === 'Cosmic Pr-xy');
assert.equal(duplicates.length, 0);
assert.equal(app.path, 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg');
assert.match(shell, /bindCosmicPrxySession\?\.\(frame,target\)/);
const relayOrigin = 'https://cosmicpr0xy.p-5778.workers.dev';
const origin = 'https://cosmic.test';
const issuer = 'https://cosmic.test/prxy-issuer';
const testKey = () => randomBytes(32).toString('hex');
const signingSecret = testKey(), entrySecret = testKey();
const username = 'Tést Cosmic ☄';
const sessionToken = testKey(), otherSessionToken = testKey();
const hash = raw => createHash('sha256').update(raw).digest('hex');
const signatures = (key, data) => createHmac('sha256', key).update(data).digest('base64url');
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const entry = b64({v:2,exp:Date.now()+60_000});
const cookie = 'study_session='+entry+'.'+signatures('cosmic-entry-session-v2:'+entrySecret,entry);

// Use the real Worker router, DO route, account lookup and JWT signing, with
// only the storage and binding mocked. No production credentials or network.
const {default: worker, UsernameRegistry} = await import('data:text/javascript;base64,'+Buffer.from(workerSource).toString('base64'));
const object = Object.create(UsernameRegistry.prototype);
const account = {username:username.toLowerCase(),created_at:123456789,account_token:testKey()};
let revoked = false, limited = false, forwarded = 0;
object.state={storage:{sql:{exec(query,...args) {
  if (query.includes('FROM accounts WHERE')) assert.equal(args[0],account.username);
  const rows = query.includes('FROM accounts WHERE') ? [account]
    : query.includes('FROM account_sessions WHERE') && [sessionToken,otherSessionToken].some(token => args[1]===hash(token))
      ? [{id:args[1],last_seen_at:Date.now(),revoked_at:revoked ? Date.now() : null}]
    : query.includes('SELECT count FROM api_rate_limits') ? [{count:limited ? 31 : 1}]
    : [];
  return {toArray:()=>rows};
}}}};
const env = {
  COSMIC_PRXY_EMBED_ENABLED:'enabled', COSMIC_SESSION_HMAC_SECRET:signingSecret, COSMIC_SESSION_ISSUER:issuer, COSMIC_ADMIN_PASSWORD:entrySecret,
  USERNAME_REGISTRY:{idFromName:name=>name,get:()=>({fetch(req){ forwarded++; return object.fetch(req); }})}
};
object.env=env;
const send = ({nonce='good_nonce-001', token=sessionToken, headers={}, route='/api/cosmic-pr-xy/session', method='POST'} = {}) =>
  worker.fetch(new Request(origin+route,{method, headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',
    'Sec-Fetch-Site':'same-origin',...(token ? {Authorization:'Bearer '+token} : {}),...headers},
    ...(method==='POST' ? {body:JSON.stringify({username,nonce})} : {})}),env);

assert.equal((await send({method:'OPTIONS'})).status,405);
assert.equal((await send({headers:{Origin:relayOrigin}})).status,403);
assert.equal((await send({headers:{'Sec-Fetch-Site':'same-site'}})).status,403);
assert.equal((await send({route:'/api/cosmic-pr-xy/session?nonce=ignored'})).status,400);
assert.equal((await send({headers:{Cookie:''}})).status,401);
assert.equal(forwarded,0);
const config=async (headers={Cookie:cookie})=>worker.fetch(new Request(origin+'/api/cosmic-pr-xy/session-config',{headers}),env);
assert.equal((await config({})).status,401);
assert.deepEqual(await (await config()).json(),{ready:true,signingSecretConfigured:true});
env.COSMIC_PRXY_EMBED_ENABLED='disabled';
assert.deepEqual(await (await config()).json(),{ready:false,signingSecretConfigured:true});
assert.equal((await send()).status,503,'a disabled rollout must not issue tickets even to a valid account');
env.COSMIC_PRXY_EMBED_ENABLED='enabled';
for (const token of ['', testKey()]) {
  const response=await send({token});
  assert.equal(response.status,401,'entry alone or an invalid account token cannot mint a ticket');
  assert.equal((await response.json()).ticket,undefined);
}
revoked=true;
assert.equal((await send()).status,401);
revoked=false;
assert.equal((await send({nonce:'bad nonce'})).status,400);
limited=true;
assert.equal((await send()).status,429);
limited=false;
object.env={...env,COSMIC_SESSION_HMAC_SECRET:''};
assert.equal((await send()).status,503);
object.env={...env,COSMIC_SESSION_ISSUER:''};
assert.equal((await send()).status,503);
object.env=env;

async function verifyTicket(response,nonce) {
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),null);
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  const result=await response.text();
  for (const sensitive of [sessionToken, otherSessionToken, signingSecret, entrySecret]) assert.ok(!result.includes(sensitive));
  const reply=JSON.parse(result);
  assert.deepEqual(Object.keys(reply).sort(),['nonce','ticket']);
  assert.equal(reply.nonce,nonce);
  const [header,payload,signature,extra]=reply.ticket.split('.');
  assert.equal(extra,undefined);
  assert.deepEqual(JSON.parse(Buffer.from(header,'base64url')),{alg:'HS256',typ:'JWT'});
  assert.equal(signature,signatures(signingSecret,header+'.'+payload));
  const claims=JSON.parse(Buffer.from(payload,'base64url'));
  assert.deepEqual(Object.keys(claims).sort(),['aud','exp','iat','iss','jti','sub']);
  assert.equal(claims.iss,issuer);
  assert.equal(claims.aud,'cosmic-pr-xy-relay');
  assert.match(claims.sub,/^[A-Za-z0-9:_-]{1,128}$/);
  assert.match(claims.jti,/^[A-Za-z0-9:_-]{8,128}$/);
  assert.ok(Number.isInteger(claims.iat) && Number.isInteger(claims.exp));
  assert.ok(Math.abs(claims.iat-Math.floor(Date.now()/1000))<=5);
  assert.ok(claims.exp>claims.iat && claims.exp-claims.iat<=180);
  return {claims,ticket:reply.ticket};
}
const first=await verifyTicket(await send(),'good_nonce-001');
const second=await verifyTicket(await send({token:otherSessionToken,nonce:'good_nonce-002'}),'good_nonce-002');
assert.equal(first.claims.sub,second.claims.sub,'subject must be stable across sessions');
assert.notEqual(first.claims.jti,second.claims.jti);
account.created_at++;
const recreated=await verifyTicket(await send(),'good_nonce-001');
assert.notEqual(first.claims.sub,recreated.claims.sub,'a recreated account is a different subject');

// Execute the bridge and the actual account ticket helper with simulated
// browsing contexts. Requests never real-network and replies stay in memory.
const listeners=new Map(), calls=[], messages=[];
const source={postMessage:(data,target)=>messages.push({data,target})};
const frame={contentWindow:source};
const window={addEventListener:(type,fn)=>listeners.set(type,fn)};
let saved = null, fetchReply, nextReply;
const mint = async (path,options) => {
  calls.push({path,options});
  const nonce=JSON.parse(options.body).nonce;
  return nextReply ? await nextReply : fetchReply ?? Response.json({nonce,ticket:first.ticket});
};
const helper = accountScript.slice(accountScript.indexOf('  async function requestPrxyTicket('), accountScript.indexOf('  window.CosmicAccount ='));
assert.match(helper,/^  async function requestPrxyTicket/);
vm.runInNewContext(helper+'\nwindow.CosmicAccount={requestPrxyTicket};\n'+bridge,{
  window, document:{addEventListener() {}}, URL, AbortController, setTimeout, clearTimeout,
  ACCOUNT_KEY:'cosmicCloudAccountV1',read:()=>saved,savedAccountToken:a=>a?.account_token || '',
  cosmicDeviceHeaders:value=>new Headers(value),fetch:mint
});
for (const url of ['https://other.test/',relayOrigin+'/other',relayOrigin+'/?other=1']) {
  assert.equal(window.bindCosmicPrxySession(frame,new URL(url)),false);
}
assert.equal(window.bindCosmicPrxySession(frame,new URL(relayOrigin+'/')),true);
const message=(nonce,data={},event={})=>({source,origin:relayOrigin,data:{type:'cosmic-pr-xy:session-request',app:'cosmic-pr-xy',audience:'cosmic-pr-xy-relay',nonce,...data},...event});
const dispatch=event=>listeners.get('message')(event);
await dispatch(message('signed_out'));
assert.equal(calls.length,0);
saved={username,account_token:sessionToken};
for (const attempt of [message('wrong_src',{}, {source:{}}),message('wrong_origin',{}, {origin:'https://cosmicpr0xy.p-5778.workers.dev.example.test'}),
  message('wrong_app',{app:'unknown'}),message('wrong_aud',{audience:'unknown'}),message('bad nonce')]) await dispatch(attempt);
assert.equal(calls.length,0);
assert.equal(messages.length,0);

let finish;
nextReply=new Promise(resolve=>{finish=resolve;});
const outstanding=dispatch(message('outstanding-001',{url:'https://untrusted.test/'}));
await dispatch(message('outstanding-001'));
assert.equal(calls.length,1,'replay while outstanding must not re-fetch');
assert.equal(calls[0].path,'/api/cosmic-pr-xy/session');
assert.equal(calls[0].options.headers.get('Authorization'),'Bearer '+sessionToken);
assert.equal(calls[0].options.redirect,'error');
assert.equal(calls[0].options.mode,'same-origin');
assert.equal(calls[0].options.cache,'no-store');
assert.deepEqual(JSON.parse(calls[0].options.body),{username,nonce:'outstanding-001'});
finish(Response.json({nonce:'outstanding-001',ticket:first.ticket}));
await outstanding;
await dispatch(message('outstanding-001'));
assert.equal(calls.length,1,'completed nonce cannot be replayed');
assert.equal(messages.length,1);
assert.equal(messages[0].target,relayOrigin);
assert.deepEqual(JSON.parse(JSON.stringify(messages[0].data)),{type:'cosmic-pr-xy:session-response',nonce:'outstanding-001',ticket:first.ticket});
nextReply=null;
fetchReply=Response.json({nonce:'unrelated-nonce',ticket:first.ticket});
await dispatch(message('nonce-mismatch'));
assert.equal(messages.length,1,'mismatched replies must be dropped');

for (const invalidate of [() => { frame.contentWindow={}; }, () => { saved=null; listeners.get('cosmic-account-logged-out')(); }]) {
  nextReply=new Promise(resolve=>{finish=resolve;});
  const nonce='cancel-request-'+calls.length;
  const request=dispatch(message(nonce));
  invalidate();
  finish(Response.json({nonce,ticket:first.ticket}));
  await request;
  frame.contentWindow=source;
  assert.equal(messages.length,1,'never forward after account logout or when the requesting iframe changes');
}
console.log('Cosmic Pr-xy account, iframe handshake, replay protection and JWT signing checks passed.');
