import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import './cosmic-poki-catalog.js';

const catalog=globalThis.CosmicPokiCatalog;
const location={origin:'https://cosmic.test',href:'https://cosmic.test/pages/lessons/lessons.html'};
const sample={name:'Drive Mad',kind:'game',pokiSlug:'drive-mad',fallbackId:'original-id',path:'pages/lessons/Drive Mad/index.html'};
const standalone={name:'Subway Surfers',kind:'game',pokiSlug:'subway-surfers',path:'https://poki.com/en/g/subway-surfers'};
const original={name:'Only Cosmic',kind:'game',path:'pages/lessons/Only/index.html'};
const hub=await readFile('scripts/cosmic-hub.js','utf8');
const hubStart=hub.indexOf('  function gameTarget(item){'),hubEnd=hub.indexOf('\n  function appTarget(',hubStart);
assert.ok(hubStart>=0&&hubEnd>hubStart);
const context={window:{CosmicPokiCatalog:catalog},location,URL,base:'/',gameSourceUrl:x=>new URL(x.path,location.origin)};
vm.runInNewContext(hub.slice(hubStart,hubEnd)+'\nglobalThis.target=gameTarget;',context);
for(const item of [sample,standalone]){
  const u=new URL(context.target(item));assert.equal(u.pathname,'/pages/lessons/poki-shell.html');assert.equal(u.searchParams.get('slug'),item.pokiSlug);assert.equal(u.searchParams.get('fallback'),item.fallbackId||null);
}
assert.equal(new URL(context.target(original)).pathname,'/pages/lessons/game-shell.html');
const enhancements=await readFile('scripts/cosmic-platform-enhancements.js','utf8');
const start=enhancements.indexOf('  const gameTarget=x=>'),end=enhancements.indexOf('\n',start);
assert.ok(start>=0&&end>start);
const ctx={window:{CosmicPokiCatalog:catalog},location,URL,BASE:'/',itemSource:x=>new URL(x.path,location.origin)};
vm.runInNewContext(enhancements.slice(start,end)+'\nglobalThis.target=gameTarget;',ctx);
for(const item of [sample,standalone]){
  const u=new URL(ctx.target(item));assert.equal(u.pathname,'/pages/lessons/poki-shell.html');assert.equal(u.searchParams.get('slug'),item.pokiSlug);assert.equal(u.searchParams.get('fallback'),item.fallbackId||null);
}
assert.equal(new URL(ctx.target(original)).pathname,'/pages/lessons/game-shell.html');
console.log('Hub and platform-enhancement Poki launch paths preserve proxy routing and original fallbacks.');
