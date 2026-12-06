// Opt-in real-provider probe. No account data or credentials are sent.
// Run only where the third-party music hosts are reachable and authorized.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const worker=fs.readFileSync('worker.js','utf8');const start=worker.indexOf('const COSMIC_MUSIC_INSTANCES ='),end=worker.indexOf('\nexport default {',start);assert.ok(start>0&&end>start);
const trackedFetch=async (target,options)=>{const host=new URL(target).hostname;try{const response=await fetch(target,options);console.log('::notice::Relay upstream '+host+': HTTP '+response.status+(String(target).includes('/track/')?' length='+(response.headers.get('content-length')||'unknown')+' range='+(response.headers.get('content-range')||'none')+' type='+(response.headers.get('content-type')||'none'):''));return response;}catch(e){console.log('::notice::Relay upstream '+host+': '+String(e.cause?.code||e.name).replace(/[^A-Za-z0-9_-]/g,'').slice(0,40));throw e;}};
const handler=vm.runInNewContext(worker.slice(start,end)+';handleCosmicMusic',{URL,Headers,Response,Request,TextDecoder,Uint8Array,TransformStream,AbortController,setTimeout,clearTimeout,atob,JSON,Object,Set,Number,String,Error,Math,fetch:trackedFetch,hasValidEntrySession:async()=>true});
const env={MUSIC_RATE_LIMITER:{limit:async()=>({success:true})}};
const run=(path,options={})=>{const request=new Request('https://cosmic.test'+path,{...options,headers:{'CF-Connecting-IP':'192.0.2.1',...options.headers}});return handler(request,env,new URL(request.url));};
async function main(){
const result=await run('/api/music/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'Mozart',type:'tracks'})});
assert.equal(result.status,200,`Third-party search unavailable (status ${result.status})`);
const data=await result.json();function find(x,seen=new Set()){if(!x||typeof x!=='object'||seen.has(x))return null;seen.add(x);if(x.tracks){const result=find(x.tracks,seen);if(result)return result;}if(Array.isArray(x.items))return x.items;for(const child of Object.values(x)){const result=find(child,seen);if(result)return result;}return null;}const track=(find(data)||[]).find(t=>/^\d{1,20}$/.test(String(t?.id||'')));assert.ok(track,'Search returned no usable track identifier');
const response=await run('/api/music/audio?id='+track.id+'&quality=LOSSLESS',{headers:{Range:'bytes=0-4095'}});assert.equal(response.status,206,`Third-party audio unavailable or unsupported (status ${response.status})`);const reader=response.body.getReader();let first;try{first=await reader.read();}catch(e){const code=String(e.cause?.code||e.name||'error').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40);throw Error('Audio stream read failed ('+code+')');}assert.ok(first.value?.length>0,'No audio bytes received');void reader.cancel();console.log('Real-provider probe: search and ranged audio returned bytes; this is not proof of availability for every track or user.');

}
main().catch(error=>{console.error('::error::Music probe: '+String(error.message).replace(/[\r\n%]/g,' ').slice(0,300));process.exitCode=1;});
