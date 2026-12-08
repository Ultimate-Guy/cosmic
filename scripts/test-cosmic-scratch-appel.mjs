import assert from 'node:assert/strict';
import fs from 'node:fs';
import offlinePacks from './cosmic-offline-packs.js';

// User-supplied Scratch projects are embedded directly; no proxy or copied game assets.
export const projects = [
  ['Appel Original','60917032'],
  ['Appel Desert','489697593'],
  ['Appel Hacked','466908943'],
  ['Appel War','554447122'],
  ['Appel Multiplayer','466980603'],
  ['Appel+ v1.8.1','720049447'],
  ['Appel Heat','511913555'],
  ['Underwater Appel','478669896'],
  ['Volcanic Appel','472031225']
];
const local=JSON.parse(fs.readFileSync('pages/lessons/games.json','utf8'));
const index=JSON.parse(fs.readFileSync('pages/lessons/games-search-index.json','utf8'));
for (const [name,id] of projects) {
  const hits=local.filter(row=>row.name===name);
  assert.equal(hits.length,1,`${name} must have one local entry`);
  const game=hits[0];
  assert.ok(game.tags.includes('Scratch') && game.tags.includes('Online-only'));
  assert.equal(game.category,name==='Appel Multiplayer'?'Multiplayer':'Arcade');
  assert.equal(offlinePacks.isOfflinePackSupported(game),false,`${name} requires Scratch online`);
  assert.ok(index.games.some(row=>row.name===name&&row.path===game.path),`${name} must be in the search index`);
  const html=fs.readFileSync(decodeURIComponent(game.path),'utf8');
  const iframeTags=html.match(/<iframe\b[^>]*>/gi)||[];
  assert.equal(iframeTags.length,1,`${name} must have exactly one iframe`);
  assert.match(iframeTags[0],new RegExp(`src="https://scratch\\.mit\\.edu/projects/${id}/embed"`));
  assert.match(iframeTags[0],/allowfullscreen\b/);
  assert.doesNotMatch(html,/cosmic-pr-xy|\/service\/|\/proxy\//i);
}
// Generic marker applies to later external-only games as well.
assert.equal(offlinePacks.isOfflinePackSupported({name:'External fixture',path:'pages/lessons/External/index.html',category:'Arcade',tags:['ONLINE-ONLY']}),false);
console.log('Scratch Appel catalog: nine exact direct iframe URLs; no proxy; online-only packs excluded.');
