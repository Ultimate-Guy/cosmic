import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';

const formats={flac:'audio/flac',mp3:'audio/mpeg',m4a:'audio/mp4',wav:'audio/wav',ogg:'audio/ogg',opus:'audio/ogg',aac:'audio/aac',weba:'audio/webm'};
export function prepareMusic(manifest,tree) {
  if(!Array.isArray(manifest?.tracks)||manifest.tracks.length>256)throw new Error('Expected at most 256 approved recordings');
  const blobs=new Map(tree.filter(entry=>entry.type==='blob'&&entry.mode==='100644').map(entry=>[entry.path,entry]));
  const ids=new Set(),paths=new Set();
  const text=(value,max)=>{
    if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x1f\x7f]/.test(value)) throw new Error('Invalid recording metadata');
    return value.trim();
  };
  const tracks=manifest.tracks.map(row=>{
    const id=row?.id, path=row?.file, blob=blobs.get(path), format=typeof path==='string'&&path.split('.').at(-1);
    if(typeof id!=='string'||!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)||ids.has(id)||typeof path!=='string'||!/^cosmic-music\/audio\/[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(path)||paths.has(path)||!Object.hasOwn(formats,format)||!blob||!/^[a-f0-9]{40}$/.test(blob.sha)||!Number.isSafeInteger(blob.size)||blob.size<1024||blob.size>96*1024*1024) throw new Error(`Invalid or missing approved recording: ${id}`);
    if(!['original-with-permission','CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','public-domain'].includes(row.license))throw new Error(`Missing supported redistribution license: ${id}`);
    ids.add(id);paths.add(path);
    return {id,path,sha:blob.sha,bytes:blob.size,mime:formats[format],title:text(row.title,150),artist:text(row.artist,120),credit:text(row.credit,240),license:row.license};
  }).sort((a,b)=>a.id.localeCompare(b.id,'en'));
  return {revision:createHash('sha256').update(JSON.stringify(tracks)).digest('hex'),tracks};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [manifest,tree,out]=process.argv.slice(2);
  const source=JSON.parse(readFileSync(tree,'utf8'));
  if(source.truncated||!Array.isArray(source.tree))throw new Error('Incomplete upstream tree');
  const data=prepareMusic(JSON.parse(readFileSync(manifest,'utf8')),source.tree);
  mkdirSync(dirname(out),{recursive:true});writeFileSync(out,JSON.stringify(data));
}
