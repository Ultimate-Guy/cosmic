import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {build,codeSource} from './build-game-catalog-history.mjs';

const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-game-history-'));
try{
  fs.mkdirSync(path.join(cwd,'pages/lessons'),{recursive:true});
  const git=(...args)=>execFileSync('git',args,{cwd,stdio:'ignore'});
  git('init','-q');
  git('config','user.email','history@example.test');
  git('config','user.name','History fixture');
  const write=(name,data)=>fs.writeFileSync(path.join(cwd,`pages/lessons/${name}.json`),JSON.stringify(data));
  const commit=(date,message)=>{
    git('add','.');
    execFileSync('git',['commit','-qm',message],{cwd,env:{...process.env,GIT_AUTHOR_DATE:date,GIT_COMMITTER_DATE:date}});
  };
  const local={name:'Local game',path:'pages/lessons/Local%20game/index.html'};
  const imported=revision=>({name:'Imported game',path:`ugs-cdn/gh/example/publisher@${revision}/games/game.html`,source:'UGS2',source_path:'games/game.html'});
  const first='2026-09-01T16:25:31Z',second='2026-10-02T02:25:31Z';
  write('games',[local]);write('ugs-games',[imported('1'.repeat(40))]);write('poki-games',{slugs:['local-game','poki-example']});
  commit(first,'Initial games');
  write('games',[local,{name:'Another game',path:'pages/lessons/Another/index.html'}]);
  write('ugs-games',[{...imported('2'.repeat(40)),name:'Renamed imported game'}]);
  commit(second,'Refresh pin and add a game');
  write('games',[local,{name:'Another game',path:'pages/lessons/Another/index.html'},{name:'Not checked in',path:'pages/lessons/Uncommitted/index.html'}]);
  const games=build({cwd});
  assert.equal(games.length,5,'Poki entries overlapping Cosmic originals are not added twice');
  const lookup=name=>games.find(game=>game.name===name);
  assert.equal(lookup('Local game').addedAt,new Date(first).toISOString());
  assert.match(lookup('Local game').source.codeUrl,/Local%20game\/index\.html$/);
  assert.equal(lookup('Renamed imported game').addedAt,new Date(first).toISOString());
  assert.match(lookup('Renamed imported game').source.codeUrl,new RegExp('2{40}'));
  assert.equal(lookup('Another game').addedAt,new Date(second).toISOString());
  assert.equal(lookup('Not checked in').addedAt,null);
  assert.equal(lookup('Poki Example (Unreliable)').source.codeUrl,undefined);
  assert.equal(lookup('Poki Example (Unreliable)').addedAt,new Date(first).toISOString());
  assert.match(codeSource({source:'UGS',source_path:'UGS-Files/game.html',revision:'3'.repeat(40)},'imported').codeUrl,/Ultimate-Guy\/cosmicgames\/blob\//);
  // No seed snapshot, list size, or hard-coded release has to be edited when
  // another deployed registry adds a game. Refreshing a renamed item keeps
  // its earlier date; entirely new local, imported and provider rows get theirs.
  const third='2026-10-03T07:12:04Z';
  write('ugs-games',[{...imported('3'.repeat(40)),name:'Renamed again'},
    {name:'New imported game',path:'ugs-cdn/gh/example/publisher@main/games/next.html',source:'UGS2',source_path:'games/next.html'}]);
  write('poki-games',{slugs:['local-game','poki-example','new-provider-game']});
  commit(third,'Simulate the next automatic catalog release');
  const nextBuild=build({cwd});
  assert.equal(nextBuild.length,games.length+2);
  for(const name of ['Not checked in','New imported game','New Provider Game (Unreliable)']){
    assert.equal(nextBuild.find(row=>row.name===name).addedAt,new Date(third).toISOString());
  }
  assert.equal(nextBuild.find(row=>row.name==='Renamed again').addedAt,new Date(first).toISOString());
  assert.ok(nextBuild.find(row=>row.name==='New imported game').source.codeUrl.endsWith('/games/next.html'));
}finally{fs.rmSync(cwd,{recursive:true,force:true});}

const worker=fs.readFileSync(new URL('../worker.js',import.meta.url),'utf8');
const handlers=worker.slice(worker.indexOf('const GAME_CATALOG_HISTORY_ASSET'),worker.indexOf('async function handleAdminGlobal'));
let assetReads=0;
const handler=vm.runInNewContext(handlers+'\nhandleAdminGameHistory',{
  URL,Request,Date,verifyAdminSession:request=>request.headers.get('Authorization')==='Bearer owner',
  jsonResponse:(request,data,status=200)=>Response.json(data,{status}),
  handleSiteState:()=>Response.json({imported:[{name:'Old manual game',kind:'game'},{name:'Dated manual game',kind:'game',added_at:1},{name:'Not a game',kind:'app'}]})
});
const env={ASSETS:{fetch:()=>{assetReads++;return Response.json({schemaVersion:1,games:[{name:'Test game'}]});}}};
const url='https://cosmic.test/api/admin/game-history';
assert.equal((await handler(new Request(url),env)).status,401);
assert.equal((await handler(new Request(url,{headers:{Authorization:'Bearer other'}}),env)).status,401);
assert.equal(assetReads,0,'unauthorized callers must not reach the data');
const response=await handler(new Request(url,{headers:{Authorization:'Bearer owner'}}),env);
assert.equal(response.headers.get('Cache-Control'),'private, no-store');
const {games}=await response.json();
assert.deepEqual(games.map(game=>game.name),['Test game','Old manual game','Dated manual game']);
assert.equal(games[1].addedAt,null);
assert.equal(games[2].addedAt,'1970-01-01T00:00:00.001Z');
assert.equal((await handler(new Request(url,{headers:{Authorization:'Bearer owner'}}),{})).status,503);
assert.ok(worker.includes("url.pathname === '/api/admin/game-history'"));
assert.ok(worker.includes("===GAME_CATALOG_HISTORY_ASSET.slice(1))return new Response(null,{status:404})"));
console.log('Game history: first-listed timestamps, source pins, catalog coverage, and owner-only access passed.');
