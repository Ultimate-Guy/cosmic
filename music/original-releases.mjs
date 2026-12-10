// Catalog metadata only: Apple's own player controls preview and subscription access.
export function normalizeOriginalReleases(results, query, {includeAlternates=false}={}) {
  const variants = /\b(remix(?:ed|es)?|live|cover|sped[ -]up|slowed|nightcore|instrumental|a\s?cappella|karaoke|demo|remaster(?:ed)?)\b/gi;
  const tags = text => new Set((text.toLowerCase().match(variants)||[]).map(tag => tag.replace(/\W/g,'').replace(/^remix.*/, 'remix').replace(/^remaster.*/, 'remaster')));
  const requested = tags(query);
  const found = new Map();
  for(const item of results.slice(0,50)){
    if(item?.kind!=='song'||typeof item.trackName!=='string'||typeof item.artistName!=='string'||typeof item.trackViewUrl!=='string'||item.trackViewUrl.length>500)continue;
    const title=item.trackName.trim().slice(0,200),artist=item.artistName.trim().slice(0,200);
    const album=typeof item.collectionName==='string'?item.collectionName.trim().slice(0,200):'';
    if(!title||!artist)continue;
    // Look at edition markers, not arbitrary words inside a song title (e.g. "Live Forever").
    const qualifiers=text=>Array.from(text.matchAll(/\(([^)]+)\)|\[([^\]]+)\]|\s[-–—]\s(.+)/g),m=>m[1]||m[2]||m[3]).join(' ');
    const edition=qualifiers(title)+' '+qualifiers(album);
    const plainMarker=/(?:^|\s)(?:remix|remastered|karaoke|nightcore|sped[ -]up|slowed|instrumental|a\s?cappella)$|\b(?:live|cover)\s+(?:at|from|in|version)\b/i;
    const markers=tags(edition+' '+(plainMarker.test(title)?title:'')+' '+(plainMarker.test(album)?album:''));
    if(!includeAlternates&&[...markers].some(tag=>!requested.has(tag)))continue;
    let url;
    try{url=new URL(item.trackViewUrl);}catch(_){continue;}
    const trackId=String(item.trackId);
    if(url.origin!=='https://music.apple.com'||url.username||url.password||!/^\/us\/album\/[^/]+\/\d{1,20}$/.test(url.pathname)||!/^\d{1,20}$/.test(trackId)||url.searchParams.get('i')!==trackId)continue;
    const releaseDate=typeof item.releaseDate==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(item.releaseDate)?item.releaseDate.slice(0,10):'';
    // Preserve provider relevance between different songs. Only use date as a
    // tie-breaker for the same title and artist; dates do not prove originality.
    const key=JSON.stringify([title.toLowerCase(),artist.toLowerCase()]);
    const prior=found.get(key);
    if(!prior||(releaseDate&&(!prior.releaseDate||releaseDate<prior.releaseDate)))found.set(key,{title,artist,album,releaseDate,path:url.pathname,trackId});
  }
  const words=text=>text.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const requestedWords=words(query).split(' ').filter(Boolean);
  const score=track=>{
    const names=(words(track.title)+' '+words(track.artist)).split(' ');
    const titleArtist=names.join(' '),artistTitle=words(track.artist)+' '+words(track.title);
    const phrase=requestedWords.join(' ');
    if(phrase&&(phrase===titleArtist||phrase===artistTitle))return 2;
    return requestedWords.length&&requestedWords.every(word=>names.includes(word))?1:0;
  };
  return [...found.values()].sort((a,b)=>score(b)-score(a)).slice(0,16);
}
