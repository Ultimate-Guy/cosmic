// Collapse the consecutive deferred Platform scripts on the deployed Games page.
// Keep the source HTML and individual files for other surfaces and offline packs.
import fs from 'node:fs';
import path from 'node:path';
const site=process.argv[2], build=process.argv[3];
if (!site || !/^[a-zA-Z0-9._-]+$/.test(build||'')) throw new Error('Usage: bundle-games-platform.mjs <site> <build>');
const names=['cosmic-runtime.js','cosmic-spaces.js','cosmic-runtime-manifest.js','cosmic-cloud-profile.js','cosmic-foundry.js','cosmic-compatibility.js','cosmic-deployment-shield.js','cosmic-events.js','cosmic-rooms.js','cosmic-platform.js'];
const page=path.join(site,'pages/lessons/lessons.html');
let html=fs.readFileSync(page,'utf8');
const tags=names.map(name=>`<script defer src="../../scripts/${name}?build=${build}"></script>`);
// Require the exact adjacent, ordered run. Never reorder scripts or silently
// bundle an unexpected deployment layout.
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const pattern=new RegExp(tags.map(escape).join('\\s*'),'g');
if ((html.match(pattern)||[]).length!==1) throw new Error('Expected one ordered Games platform script run');
const bundle=names.map(name=>{
 const src=fs.readFileSync(path.join(site,'scripts',name),'utf8');
 // Separate script elements do not stop later scripts when one throws.
 return `\n;try {\n${src}\n} catch (error) { console.error(${JSON.stringify(name)}, error); }\n`;
}).join('');
fs.writeFileSync(path.join(site,'scripts/cosmic-games-platform-bundle.js'),bundle);
html=html.replace(pattern,`<script defer src="../../scripts/cosmic-games-platform-bundle.js?build=${build}"></script>`);
fs.writeFileSync(page,html);
console.log(`Bundled ${names.length} Games platform scripts into one request.`);
