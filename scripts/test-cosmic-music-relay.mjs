import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const worker=fs.readFileSync('worker.js','utf8');
const start=worker.indexOf('const COSMIC_MUSIC_INSTANCES =');
const end=worker.indexOf('\nexport default {',start);
assert.ok(start>0&&end>start);
let calls=[],session=true,limited=false,mode='search', audioStatuses=[];
const sandbox={URL,URLSearchParams,Headers,Response,Request,TextDecoder,Uint8Array,TransformStream,AbortController,setTimeout,clearTimeout,atob,JSON,Object,Set,Number,String,Error,
 hasValidEntrySession:async()=>session,
 fetch:async(target,options)=>{calls.push({target:String(target),options});
  if(String(target).startsWith('https://lrclib.net/') && mode!=='redirect')return Response.json({plainLyrics:'hello <img src=x onerror=alert(1)>'});
  if(mode==='redirect')return new Response(null,{status:302,headers:{location:'https://evil.example/secret'}});
  if(String(target).startsWith('https://tracks.monochrome.st/track/')){
    const status=audioStatuses.shift()||206;
    if(status==='network')throw new Error('simulated network failure');
    if(status==='html')return new Response('<html>not audio</html>',{status:200,headers:{'Content-Type':'text/html'}});
    if(status==='huge')return new Response('data',{status:200,headers:{'Content-Type':'audio/flac','Content-Length':'999999999'}});
    if(status==='ignores-range')return new Response('data',{status:200,headers:{'Content-Type':'audio/flac'}});
    if(status===429)return new Response('do not expose',{status,headers:{'Retry-After':'45'}});
    if(status!==206)return new Response('provider detail must not leak',{status});
    return new Response('sound',{status:206,headers:{'Content-Type':'application/octet-stream','Content-Range':'bytes 0-4/5','Content-Length':'5'}});
  }
  if(String(target).startsWith('https://tracks.monochrome.st/search/tracks'))return Response.json({tracks:[{trackId:'1',title:'hello',artistNames:['artist'],playable:true},{trackId:'2',title:'unplayable',playable:false}]});
  return Response.json({tracks:{items:[{id:1,title:'hello'}]}});
 }};
const handler=vm.runInNewContext(worker.slice(start,end)+';handleCosmicMusic',sandbox);
const env={MUSIC_RATE_LIMITER:{limit:async()=>({success:!limited})}};
const req=(path,options={})=>new Request('https://cosmic.test'+path,{...options,headers:{'CF-Connecting-IP':'192.0.2.1',...options.headers}});
const run=r=>handler(r,env,new URL(r.url));
session=false;assert.equal((await run(req('/api/music/search',{method:'POST'}))).status,401);assert.equal(calls.length,0);session=true;
limited=true;assert.equal((await run(req('/api/music/search',{method:'POST'}))).status,429);limited=false;
assert.equal((await run(req('/api/music/search',{method:'POST',headers:{Origin:'https://evil.test'}}))).status,403);
const search=await run(req('/api/music/search',{method:'POST',body:JSON.stringify({query:'hello',type:'tracks'})}));assert.equal(search.status,200);assert.equal((await search.json()).tracks.items.length,1,'explicitly unplayable results are omitted');
assert.ok(calls.at(-1).target.includes('/search/tracks?q=hello'));
assert.equal((await run(req('/api/music/search',{method:'POST',body:JSON.stringify({query:'x',type:'__proto__'})}))).status,400);
assert.equal((await run(req('/api/music/search',{method:'POST',body:JSON.stringify({query:'x'.repeat(3000),type:'tracks'})}))).status,400);
const lyrics=await run(req('/api/music/lyrics',{method:'POST',body:JSON.stringify({track:'A & B',artist:'Artist'})}));assert.equal(lyrics.status,200);assert.equal((await lyrics.json()).lyrics,'hello <img src=x onerror=alert(1)>');assert.ok(calls.at(-1).target.startsWith('https://lrclib.net/api/get?'));assert.equal(calls.at(-1).options.redirect,'manual');
assert.equal((await run(req('/api/music/lyrics',{method:'POST',body:JSON.stringify({track:'x',artist:''})}))).status,400);
const audioReq=()=>req('/api/music/audio?id=182280561442770944&quality=LOSSLESS',{headers:{Range:'bytes=0-4'}});
calls=[];audioStatuses=[503,206];let recovered=await run(audioReq());
assert.equal(recovered.status,206);assert.equal(await recovered.text(),'sound');assert.equal(calls.length,2,'one bounded retry for transient 503');
assert.ok(calls.every(call=>call.target==='https://tracks.monochrome.st/track/182280561442770944' && call.options.redirect==='manual' && call.options.headers.get('Range')==='bytes=0-4'));
calls=[];audioStatuses=['network',206];assert.equal((await run(audioReq())).status,206);assert.equal(calls.length,2,'one bounded retry for a network failure');
calls=[];audioStatuses=[503,503,206];let unavailable=await run(audioReq());assert.equal(unavailable.status,502);assert.equal(calls.length,2,'never exceed two upstream attempts');
for(const [upstream,expected,error] of [[403,502,'music-provider-denied'],[401,502,'music-provider-denied'],[404,404,'music-track-unavailable'],[429,503,'music-provider-rate-limited'],[416,416,'range-unavailable']]){
 calls=[];audioStatuses=[upstream,206];const response=await run(audioReq());assert.equal(response.status,expected);assert.equal((await response.json()).error,error);assert.equal(calls.length,1,`${upstream} must not be retried by the relay`);
 if(upstream===429)assert.equal(response.headers.get('Retry-After'),'45');
}
for(const [fake,code] of [['html','unsupported-stream-type'],['huge','stream-too-large'],['ignores-range','range-not-supported']]){
 calls=[];audioStatuses=[fake];const response=await run(audioReq());assert.equal(response.status,502);assert.equal((await response.json()).error,code);assert.equal(calls.length,1);
}
calls=[];audioStatuses=[];assert.equal((await run(audioReq())).status,206);
assert.equal(calls.at(-1).options.redirect,'manual');assert.equal(calls.at(-1).options.headers.get('Range'),'bytes=0-4');
assert.equal((await run(req('/api/music/audio?id=123&quality=LOSSLESS',{headers:{Range:'bytes=0-1,4-5'}}))).status,416);
assert.equal((await run(req('/api/music/audio?id=%2F&quality=LOSSLESS'))).status,400);
mode='redirect';calls=[];assert.equal((await run(req('/api/music/search',{method:'POST',body:JSON.stringify({query:'hello',type:'tracks'})}))).status,502);
assert.ok(calls.every(call=>call.options.redirect==='manual' && !call.target.includes('evil.example')));
assert.ok(worker.includes("url.pathname.startsWith('/api/music/')") && worker.includes("'/music/index.html'"));
console.log('Music relay: session, origin, rate limit, fixed paths, bounds, redirect and stream tests passed (mocked providers).');
