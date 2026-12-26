import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import './cosmic-poki-catalog.js';

const files=['pages/lessons/games.json','pages/lessons/ugs-games.json','pages/lessons/poki-games.json'];
const github='https://github.com/';
const sha=/^[0-9a-f]{40}$/i;
const escapePath=path=>path.split('/').map(encodeURIComponent).join('/');
const decode=value=>{try{return decodeURIComponent(value)}catch{return value}};
const parsed=value=>{try{return new URL(value)}catch{return null}};
const list=value=>Array.isArray(value)?value:[];

export function identities(game,kind){
  if(game.pokiSlug)return ['provider:poki:'+game.pokiSlug];
  const url=parsed(game.path);
  const path=decode(url?.pathname||String(game.path||'').split(/[?#]/)[0]).replace(/^\/(?:cosmic\/)?/,'');
  const keys=[`${kind}:route:${url?.hostname??''}/${path}|${decode(game.entry||'')}`];
  if(kind==='imported'&&game.source&&game.source_path)keys.unshift('imported:source:'+game.source.toLowerCase()+':'+decode(game.source_path));
  // Pins move on regular source refreshes; the repo and source file do not.
  const pinned=path.match(/^(?:ugs-cdn\/)?gh\/([^/]+)\/([^/@]+)@[^/]+\/(.+)$/i);
  if(pinned)keys.push(`imported:code:${pinned[1].toLowerCase()}/${pinned[2].toLowerCase()}/${pinned[3]}`);
  return keys;
}

export function codeSource(game,kind,ref){
  const url=parsed(game.path);
  const pathname=url?.pathname||String(game.path||'').split(/[?#]/)[0];
  const pin=pathname.match(/^\/?(?:ugs-cdn\/)?gh\/([^/]+)\/([^/@]+)@([^/]+)\/(.+)$/i);
  const code=(repo,rev,path)=>({label:repo,codeUrl:`${github}${repo}/blob/${rev}/${escapePath(decode(path))}`});
  if(game.pokiSlug)return {label:'Poki · code source not recorded',providerUrl:game.path};
  if(pin&&(!url||['cdn.jsdelivr.net','cosmicv2.v75ultimate.workers.dev'].includes(url.hostname)))return code(`${pin[1]}/${pin[2]}`,pin[3],pin[4]);
  if(game.source==='UGS'&&game.source_path&&sha.test(game.revision))return code('Ultimate-Guy/cosmicgames',game.revision,game.source_path);
  if(url?.hostname==='gd-webport.pages.dev')return {label:'Ultimate-Guy/Geometry-Dash-Webport',codeUrl:github+'Ultimate-Guy/Geometry-Dash-Webport',providerUrl:url.href};
  if(url?.hostname==='dicestack88.github.io')return {label:'DiceStack · hosted game',providerUrl:url.href};
  if(kind==='local'&&!url&&pathname.startsWith('pages/lessons/')){
    const path=game.entry?pathname.slice(0,pathname.lastIndexOf('/')+1)+game.entry:pathname;
    return {...code('Ultimate-Guy/cosmic',ref,path),label:'Ultimate-Guy/cosmic · hosted copy'};
  }
  return {label:'Code source not recorded',...(url&&/^https?:$/.test(url.protocol)?{providerUrl:url.href}:{})};
}

function entries(values){
  const games=[...list(values[0]).map(game=>({...game,kind:'local'})),...list(values[1]).map(game=>({...game,kind:'imported'}))];
  return globalThis.CosmicPokiCatalog.merge(games,values[2]).map(game=>({...game,kind:game.kind||'provider'}));
}

export function build({cwd=process.cwd(),ref='HEAD'}={}){
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:20*1024*1024,stdio:['ignore','pipe','pipe']}).trim();
  if(git('rev-parse','--is-shallow-repository')==='true')throw new Error('Full Git history is required for first-listed dates.');
  const commit=git('rev-parse',ref);
  const log=git('log','--first-parent','--reverse','--format=@%H %cI','--name-only',commit,'--',...files);
  const first=new Map(),snapshots=[[],[],null];
  for(const event of log.split(/^@/m).filter(Boolean)){
    const [header,...changed]=event.trim().split('\n');
    const [evidence,stamp]=header.split(' ');
    const addedAt=new Date(stamp).toISOString();
    for(const file of changed.filter(Boolean)){
      const index=files.indexOf(file);
      if(index<0)continue;
      const record=git('ls-tree',evidence,'--',file);
      const contents=record?git('show',`${evidence}:${file}`):'null';
      try{snapshots[index]=JSON.parse(contents)}catch(error){
        if(!(error instanceof SyntaxError))throw error;
        snapshots[index]=null; // An invalid registry was not a usable listing.
      }
    }
    for(const game of entries(snapshots)){
      for(const key of identities(game,game.kind))if(!first.has(key))first.set(key,{addedAt,commit:evidence});
    }
  }
  // Use the same generated registries as the deployed Games page. A staged
  // entry absent from recorded history is unknown, not dated at build time.
  return entries(files.map(file=>JSON.parse(fs.readFileSync(new URL(file,pathToFileURL(cwd+'/')),'utf8')))).map(game=>{
    const dates=identities(game,game.kind).map(key=>first.get(key)).filter(Boolean).sort((a,b)=>a.addedAt.localeCompare(b.addedAt));
    return {name:game.pokiSlug?globalThis.CosmicPokiCatalog.displayName(game):game.name,kind:game.kind,addedAt:dates[0]?.addedAt||null,commit:dates[0]?.commit||null,source:codeSource(game,game.kind,commit)};
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const games=build({ref:process.argv[2]||'HEAD'});
  fs.writeFileSync('game-catalog-history.json',JSON.stringify({schemaVersion:1,games})+'\n');
  console.log(`Game history built: ${games.length} entries, ${games.filter(row=>row.addedAt).length} with a first-listed date.`);
}
