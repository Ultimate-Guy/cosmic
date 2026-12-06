#!/usr/bin/env node
// Inventory catalog name matches only. This does not fetch games, prove that
// a match is the same version, or grant rights to redistribute any assets.
import fs from 'node:fs';
import './cosmic-poki-catalog.js';
import offline from './cosmic-offline-packs.js';

const index=JSON.parse(fs.readFileSync('pages/lessons/games-search-index.json','utf8'));
const manifest=JSON.parse(fs.readFileSync('pages/lessons/poki-games.json','utf8'));
const games=globalThis.CosmicPokiCatalog.merge(index.games,manifest).filter(g=>g.pokiSlug);
const entries=games.map(game=>({
  slug:game.pokiSlug,
  originalMatch:game.fallbackId?{id:game.fallbackId,name:game.name,path:game.path,ownerRepoEntry:offline.isOwnedGameEntry(game.path)}:null,
  // A name match does not establish identity, completeness or license.
  pokiSource:'not verified',
  playable:'not verified',
  progressTransfer:'not verified',
  redistributionRights:'not verified'
}));
const report={
  schemaVersion:1,
  description:'Name-matched Cosmic alternatives, not a collection of Poki game code.',
  pokiSlugs:entries.length,
  nameMatches:entries.filter(e=>e.originalMatch).length,
  ownerRepoEntryNameMatches:entries.filter(e=>e.originalMatch?.ownerRepoEntry).length,
  noNameMatch:entries.filter(e=>!e.originalMatch).length,
  entries
};
if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));
else console.log(JSON.stringify({...report,entries:undefined},null,2));
