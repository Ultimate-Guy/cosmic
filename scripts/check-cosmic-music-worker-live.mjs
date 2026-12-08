// Opt-in staging smoke using real local Wrangler routing, synthetic Entry
// credentials and public provider data. Does not read a Cosmic account.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs/promises';
const sock=net.createServer();await new Promise(r=>sock.listen(0,'127.0.0.1',r));const port=sock.address().port;await new Promise(r=>sock.close(r));
const state=`.cache/music-wrangler-test-${process.pid}`;
const proc=spawn('npx',['--yes','wrangler@4','dev','--local','--ip','127.0.0.1','--port',String(port),'--persist-to',state,'--var','ENTRY_ACCESS_CODE:test-entry-only','--var','COSMIC_ADMIN_PASSWORD:test-owner-only'],{stdio:['ignore','pipe','pipe'],detached:true});
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Wrangler startup timed out')),60000);for(const stream of [proc.stdout,proc.stderr])stream.on('data',chunk=>{if(chunk.toString().includes('Ready on')){clearTimeout(timer);resolve();}});proc.once('exit',()=>{clearTimeout(timer);reject(Error('Wrangler exited early'));});});
 const base=`http://127.0.0.1:${port}`;
 const auth=await fetch(base+'/api/entry-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'test-entry-only',admin_password:'test-owner-only'})});assert.equal(auth.status,200,'test Entry auth');const cookie=auth.headers.get('set-cookie').split(';')[0];const headers={cookie,'CF-Connecting-IP':'192.0.2.1'};
 const selected=String(process.env.COSMIC_MUSIC_PROBE_TRACK_ID||'').trim();if(selected&&!/^[A-Za-z0-9_-]{1,80}$/.test(selected))throw Error('Invalid optional public track ID');
 const failures=[];
 async function probe(label,track){
  const audio=await fetch(base+'/api/music/audio?id='+encodeURIComponent(track)+'&quality=LOSSLESS',{headers:{...headers,Range:'bytes=0-4095'}});
  if(audio.status!==206){let reason='';try{const data=await audio.json();if(/^[a-z-]{1,60}$/.test(data.error||''))reason=' '+data.error;}catch{}throw Error(`${label}: HTTP ${audio.status}${reason}`);}
  assert.ok((await audio.arrayBuffer()).byteLength>0,`${label}: no audio bytes`);console.log(`Local Wrangler ${label}: ranged audio returned bytes.`);
 }
 if(selected){try{await probe('specified track',selected);}catch(e){failures.push(e.message);}}
 try{
  const result=await fetch(base+'/api/music/search',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({query:'Mozart',type:'tracks'})});assert.equal(result.status,200,'real Worker search');const data=await result.json();const id=data?.tracks?.items?.find(t=>/^[A-Za-z0-9_-]{1,80}$/.test(String(t.id)))?.id;assert.ok(id,'no usable result');
  await probe('search result',id);
 }catch(e){failures.push(e.message);}
 if(failures.length)throw Error(failures.join('; '));
 console.log('Real local Wrangler Entry, rate binding, provider search and ranged audio passed.');
}catch(error){console.error('::error::Real Worker music test failed: '+String(error.message).replace(/[\r\n%]/g,' ').slice(0,250));process.exitCode=1;}
finally{try{process.kill(-proc.pid,'SIGTERM')}catch{}await fs.rm(state,{recursive:true,force:true});}
