#!/usr/bin/env node
// Inventory catalog name matches only. This does not fetch games, prove that
// a match is the same version, or grant rights to redistribute any assets.
import fs from 'node:fs';
import './cosmic-poki-catalog.js';
import offline from './cosmic-offline-packs.js';

const index=JSON.parse(fs.readFileSync('pages/lessons/games-search-index.json','utf8'));
const manifest=JSON.parse(fs.readFileSync('pages/lessons/poki-games.json','utf8'));
const {key,slugPattern,merge}=globalThis.CosmicPokiCatalog;
const byName=new Map();
for(const game of index.games){const k=key(game.name);if(k&&!byName.has(k))byName.set(k,game);}
const slugs=[...new Set((manifest.slugs||[]).filter(s=>typeof s==='string'&&slugPattern.test(s)))];
const addedSlugs=new Set(merge(index.games,manifest).slice(index.games.length).map(game=>game.pokiSlug));
const entries=slugs.map(slug=>{
  const match=byName.get(key(slug));
  return {
    slug,
    addedToCatalog:addedSlugs.has(slug),
    originalMatch:match?{id:match.id,name:match.name,path:match.path,ownerRepoEntry:offline.isOwnedGameEntry(match.path)}:null,
    // A name match does not establish identity, completeness or license.
    pokiSource:'not verified',playable:'not verified',progressTransfer:'not verified',redistributionRights:'not verified'
  };
});
const report={
  schemaVersion:1,
  description:'Name-matched Cosmic alternatives, not a collection of Poki game code.',
  pokiSlugs:entries.length,
  nameMatches:entries.filter(e=>e.originalMatch).length,
  ownerRepoEntryNameMatches:entries.filter(e=>e.originalMatch?.ownerRepoEntry).length,
  noNameMatch:entries.filter(e=>!e.originalMatch).length,
  excludedByVerifiedAlias:entries.filter(e=>!e.originalMatch&&!e.addedToCatalog).length,
  addedToCatalog:entries.filter(e=>e.addedToCatalog).length,
  entries
};
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else console.log(JSON.stringify({...report,entries:undefined},null,2));
