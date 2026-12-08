/* Poki discovery only adds titles absent from the durable Cosmic catalog.
   Never redirect an existing game to a different version or save origin. */
(function(root){
  'use strict';
  const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  function key(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
  // Known catalog spelling/format aliases only; avoid fuzzy matching that
  // would hide sequels or unrelated titles. Add mappings only when verified.
  const originalAliases=Object.freeze({
    'gladihoppers':['gladdihoppers'],
    'roly-poly-monsters':['rolypolymonster'],
    'slime-laboratory':['slimelabratory'],
    'big-neon-tower-vs-tiny-square':['bigneontowertinysquare'],
    'idle-mining-empire':['idleminingempiremain'],
    'papas-bakeria':['papabakeria'],
    'the-final-earth-2':['finalearth2'],
    'moto-x3m-4-winter':['motox3mwinter'],
    'moto-x3m-5-pool-party':['motox3mpoolparty'],
    'chicken-merge-2':['chickensmerge2'],
    'soccer-skills-champions-league':['soccerskillsgamechampionsleague']
  });
  function title(slug){return slug.split('-').map(w=>w ? w[0].toUpperCase()+w.slice(1) : '').join(' ');}
  function merge(games,manifest){
    const original=Array.isArray(games)?games:[];
    const slugs=[...new Set((Array.isArray(manifest?.slugs)?manifest.slugs:[]).filter(s=>typeof s==='string'&&slugPattern.test(s)))];
    // Compare all names, including duplicate Cosmic entries. Do not collapse or
    // rewrite any originals: their stable URLs preserve existing game saves.
    const originalKeys=new Set(original.map(game=>key(game?.name)).filter(Boolean));
    const out=original.slice();
    for(const slug of slugs){
      if(originalKeys.has(key(slug))||(originalAliases[slug]||[]).some(alias=>originalKeys.has(alias)))continue;
      out.push({id:'poki:'+slug,name:title(slug),path:'https://poki.com/en/g/'+slug,category:'Arcade',tags:['Poki'],pokiSlug:slug});
    }
    return out;
  }
  function displayName(game){return String(game?.name||'Untitled Game')+(game?.pokiSlug?' (Unreliable)':'');}
  function launcherUrl(game,base){
    const url=new URL('poki-shell.html',base);
    url.searchParams.set('slug',game.pokiSlug);
    if(game.fallbackId)url.searchParams.set('fallback',game.fallbackId);
    return url.href;
  }
  root.CosmicPokiCatalog={merge,launcherUrl,displayName,key,slugPattern};
})(typeof window==='undefined'?globalThis:window);
