// Opt-in evidence for the existing live game validator. This does not perform
// network requests or decide whether a game is playable.
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';

export function selectNamedGames(games, raw, isExcluded=()=>false){
  if(!raw)return null;
  let names;
  try{names=JSON.parse(raw);}catch{throw new Error('COSMIC_GAME_NAMES must be a JSON array of exact game names');}
  if(!Array.isArray(names)||!names.length||names.some(name=>typeof name!=='string'||!name.trim())){
    throw new Error('COSMIC_GAME_NAMES must be a nonempty JSON array of exact game names');
  }
  const wanted=new Set(names.map(name=>name.trim().toLowerCase()));
  const selected=games.filter(game=>wanted.has(String(game.name||'').trim().toLowerCase())&&!isExcluded(game));
  const found=new Set(selected.map(game=>String(game.name||'').trim().toLowerCase()));
  const missing=[...wanted].filter(name=>!found.has(name));
  if(missing.length)throw new Error('No eligible catalog entry found for: '+missing.join(', '));
  return selected;
}

export async function captureEvidence(page,game,directory){
  if(!directory)return null;
  // Hash identity rather than trusting game names or paths as filenames.
  const id=createHash('sha256').update(JSON.stringify([game.__registry,game.name,game.path,game.entry])).digest('hex').slice(0,20);
  const filename=id+'.png';
  try{
    await fs.mkdir(directory,{recursive:true,mode:0o700});
    const file=path.join(directory,filename);
    await page.screenshot({path:file,type:'png',timeout:3000});
    await fs.chmod(file,0o600);
    return filename;
  }catch{return null;}
}

export async function writeEvidenceReport(directory,results){
  if(!directory)return;
  await fs.mkdir(directory,{recursive:true,mode:0o700});
  // Do not persist URLs, errors, account data or query strings: they can contain
  // credentials. Detailed diagnostics remain in the existing validator output.
  const report={format:'cosmic-game-health',version:1,generatedAt:new Date().toISOString(),
    notice:'Visual and network smoke checks only; not proof of gameplay or save compatibility. Screenshots may contain game content.',
    games:results.map(result=>({name:result.name,status:result.inconclusive?'inconclusive':result.ok?'passed':'failed',
      screenshot:result.screenshot||null,consoleErrors:result.errors?.length||0,failedRequests:result.failed?.length||0,httpErrors:result.httpErrors?.length||0}))};
  const file=path.join(directory,'report.json');
  await fs.writeFile(file,JSON.stringify(report,null,2)+'\n',{mode:0o600});
  await fs.chmod(file,0o600);
}
