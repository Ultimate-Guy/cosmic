import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {captureEvidence,selectNamedGames,writeEvidenceReport} from './cosmic-game-health-evidence.mjs';

const games=[{name:'Drive Mad',path:'/original',__registry:'local'}, {name:'Drive Mad',path:'/other',__registry:'import'}, {name:'2048',path:'/2048'}];
assert.equal(selectNamedGames(games,undefined),null);
assert.deepEqual(selectNamedGames(games,'["drive mad"]'),games.slice(0,2),'keep duplicate records');
assert.deepEqual(selectNamedGames(games,'["2048"]'),[games[2]]);
assert.throws(()=>selectNamedGames(games,'[]'),/nonempty/);
assert.throws(()=>selectNamedGames(games,'oops'),/JSON array/);
assert.throws(()=>selectNamedGames(games,'["missing"]'),/No eligible/);
assert.throws(()=>selectNamedGames(games,'["2048"]',()=>true),/No eligible/);
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cosmic-health-test-'));
try{
  const page={screenshot:async({path:file})=>fs.writeFile(file,'mock screenshot')};
  const first=await captureEvidence(page,games[0],dir),second=await captureEvidence(page,games[1],dir);
  assert.match(first,/^[a-f0-9]{20}\.png$/);assert.notEqual(first,second);
  assert.equal(await captureEvidence(page,games[0],''),null);
  assert.equal(await captureEvidence({screenshot:()=>{throw new Error('blocked');}},games[0],dir),null);
  await writeEvidenceReport(dir,[{name:'Drive Mad',ok:true,screenshot:first,errors:['secret=bad'],failed:[],httpErrors:[]},
    {name:'2048',ok:true,inconclusive:true,reason:'https://example.com/?token=secret'}]);
  const raw=await fs.readFile(path.join(dir,'report.json'),'utf8'),report=JSON.parse(raw);
  assert.equal(report.games[0].status,'passed');assert.equal(report.games[1].status,'inconclusive');
  assert.equal(report.games[0].consoleErrors,1);assert.equal(report.games[1].screenshot,null);
  assert.ok(!raw.includes('secret')&&!raw.includes('https://'),'report must not store diagnostics or URLs');
  assert.match(report.notice,/not proof of gameplay/);
}finally{await fs.rm(dir,{recursive:true,force:true});}
console.log('Opt-in targeted game health evidence tests passed.');
