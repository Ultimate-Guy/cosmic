// Opt-in real-provider probe. No account data or credentials are sent.
// Run only where the third-party music hosts are reachable and authorized.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const worker=fs.readFileSync('worker.js','utf8');const start=worker.indexOf('const COSMIC_MUSIC_INSTANCES ='),end=worker.indexOf('\nexport default {',start);assert.ok(start>0&&end>start);
const handler=vm.runInNewContext(worker.slice(start,end)+';handleCosmicMusic',{URL,Headers,Response,Request,TextDecoder,Uint8Array,TransformStream,AbortController,setTimeout,clearTimeout,atob,JSON,Object,Set,Number,String,Error,Math,fetch,hasValidEntrySession:async()=>true});
const env={MUSIC_RATE_LIMITER:{limit:async()=>({success:true})}};
const run=(path,options={})=>{const request=new Request('https://cosmic.test'+path,{...options,headers:{'CF-Connecting-IP':'192.0.2.1',...options.headers}});return handler(request,env,new URL(request.url));};
async function main(){
// Report reachability without logging responses, URLs, track names or credentials.
const targets=['wolf.qqdl.site','maus.qqdl.site','vogel.qqdl.site','katze.qqdl.site','hund.qqdl.site','aether.squid.wtf','zeus.squid.wtf','kraken.squid.wtf','phoenix.squid.wtf','shiva.squid.wtf','chaos.squid.wtf','api.monochrome.tf','tracks.monochrome.st'];
await Promise.all(targets.map(async host=>{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),6000);try{const pathname=host==='tracks.monochrome.st'?'/search/tracks?q=Mozart':'/search/?s=Mozart';const r=await fetch('https://'+host+pathname,{redirect:'manual',signal:controller.signal});await r.body?.cancel();console.log('::notice::Music provider '+host+': HTTP '+r.status);}catch(e){const code=String(e.cause?.code||e.name||'error').replace(/[^A-Za-z0-9_-]/g,'').slice(0,40);console.log('::notice::Music provider '+host+': '+code);}finally{clearTimeout(timer);}}));
const result=await run('/api/music/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:'Mozart',type:'tracks'})});
assert.equal(result.status,200,`Third-party search unavailable (status ${result.status})`);
const data=await result.json();function find(x,seen=new Set()){if(!x||typeof x!=='object'||seen.has(x))return null;seen.add(x);if(x.tracks){const result=find(x.tracks,seen);if(result)return result;}if(Array.isArray(x.items))return x.items;for(const child of Object.values(x)){const result=find(child,seen);if(result)return result;}return null;}const track=(find(data)||[]).find(t=>/^\d{1,20}$/.test(String(t?.id||'')));assert.ok(track,'Search returned no usable track identifier');
const response=await run('/api/music/audio?id='+track.id+'&quality=HIGH',{headers:{Range:'bytes=0-4095'}});assert.equal(response.status,206,`Third-party audio unavailable or unsupported (status ${response.status})`);const reader=response.body.getReader();const first=await reader.read();assert.ok(first.value?.length>0,'No audio bytes received');await reader.cancel();console.log('Real-provider probe: search and ranged audio returned bytes; this is not proof of availability for every track or user.');

}
main().catch(error=>{console.error('::error::Music probe: '+String(error.message).replace(/[\r\n%]/g,' ').slice(0,300));process.exitCode=1;});
