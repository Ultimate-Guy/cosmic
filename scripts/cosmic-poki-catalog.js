/* Poki discovery is separate from the durable Cosmic catalog. Existing game
   records remain untouched and are retained as fallback launch targets. */
(function(root){
  'use strict';
  const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  function key(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');}
  function title(slug){return slug.split('-').map(w=>w ? w[0].toUpperCase()+w.slice(1) : '').join(' ');}
  function merge(games,manifest){
    const original=Array.isArray(games)?games:[];
    const slugs=[...new Set((Array.isArray(manifest?.slugs)?manifest.slugs:[]).filter(s=>typeof s==='string'&&slugPattern.test(s)))];
    const byKey=new Map();
    for(const slug of slugs){const k=key(slug);byKey.set(k,byKey.has(k)?null:slug);}
    const found=new Set(),out=[];
    for(const game of original){
      const k=key(game?.name),slug=byKey.get(k);
      if(!slug){out.push(game);continue;}
      // Only exact normalized name matches are collapsed. Preserve the first
      // original record as the fallback (local records precede imports).
      if(found.has(slug))continue;
      found.add(slug);out.push({...game,searchText:[game.searchText||key(game.name),slug.replace(/-/g,' ')].join(' '),pokiSlug:slug,fallbackId:game.id});
    }
    for(const slug of slugs){
      if(found.has(slug))continue;
      out.push({id:'poki:'+slug,name:title(slug),path:'https://poki.com/en/g/'+slug,category:'Arcade',tags:['Poki'],pokiSlug:slug});
    }
    return out;
  }
  function launcherUrl(game,base){
    const url=new URL('poki-shell.html',base);
    url.searchParams.set('slug',game.pokiSlug);
    if(game.fallbackId)url.searchParams.set('fallback',game.fallbackId);
    return url.href;
  }
  root.CosmicPokiCatalog={merge,launcherUrl,key,slugPattern};
})(typeof window==='undefined'?globalThis:window);
