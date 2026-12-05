import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const names=['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js'];
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-bundle-'));
try {
 fs.mkdirSync(path.join(dir,'pages/lessons'),{recursive:true});fs.mkdirSync(path.join(dir,'scripts'));
 for (const name of names) fs.copyFileSync(path.join('scripts',name),path.join(dir,'scripts',name));
 const tags=names.map(n=>`<script defer src="../../scripts/${n}?build=abc123"></script>`).join('\n');
 const html=`<head></head><body><div id="password-gate"></div>${tags}</body>`;
 const page=path.join(dir,'pages/lessons/lessons.html');fs.writeFileSync(page,html);
 execFileSync(process.execPath,['scripts/bundle-games-platform.mjs',dir,'abc123']);
 const result=fs.readFileSync(page,'utf8');
 assert.equal(result,html.replace(tags,'<script defer src="../../scripts/cosmic-games-platform-bundle.js?build=abc123"></script>'));
 const bundle=path.join(dir,'scripts/cosmic-games-platform-bundle.js');
 execFileSync(process.execPath,['--check',bundle]);
 // Exercise the deployment shield with a bundled layout as well as its
 // normal unbundled PR check, without needing to stage the whole repository.
 for (const file of ['index.html','pages/lessons/game-shell.html','apps/apps.html','youtube/youtube.html','settings/settings.html','worker.js','scripts/cosmic-expanded-community.js']) {
   const target=path.join(dir,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(file,target);
 }
 for (const [file,data] of [['games.json',[{name:'Local Game',path:'local'}]],['ugs-games.json',[{name:'Other Game',path:'other'}]]]) fs.writeFileSync(path.join(dir,'pages/lessons',file),JSON.stringify(data));
 fs.appendFileSync(page,'\n<script src="../../scripts/cosmic-expanded-community.js"></script>');
 execFileSync('python3',['scripts/deployment-shield.py',dir]);
 fs.renameSync(bundle,bundle+'.missing');
 assert.notEqual(spawnSync('python3',['scripts/deployment-shield.py',dir]).status,0,'shield rejects a missing bundle');
 fs.renameSync(bundle+'.missing',bundle);
 const source=fs.readFileSync(bundle,'utf8');
 let pos=-1;for(const name of names){let next=source.indexOf(fs.readFileSync(path.join('scripts',name),'utf8'));assert.ok(next>pos,`${name} is included in order`);pos=next;}
 assert.notEqual(spawnSync(process.execPath,['scripts/bundle-games-platform.mjs',dir,'abc123']).status,0,'unexpected layouts must fail closed');
 console.log('Games platform bundle order, content, syntax and gate preservation passed.');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
