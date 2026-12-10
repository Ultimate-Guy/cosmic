(() => {
'use strict';
const $=id=>document.getElementById(id), audio=$('audio');
const spotifyOrigin='https://open.spotify.com';
const spotifyHits={kind:'playlist',id:'37i9dQZF1DXcBWIGoYBM5M'};
function spotifySelection(raw){
  try{
    const url=new URL(raw.trim());
    if(url.origin!==spotifyOrigin||url.username||url.password)return null;
    const match=url.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(track|album|playlist)\/([a-z0-9]{22})\/?$/i);
    return match?{kind:match[1].toLowerCase(),id:match[2]}:null;
  }catch(_){return null;}
}
function closeSpotify(){
  $('spotify-frame').replaceChildren();
  $('spotify-player').hidden=true;
  $('spotify-status').textContent='';
}
function loadSpotify({kind,id}){
  pauseCosmicStream();
  closeOriginals();
  closeYoutube();
  const frame=document.createElement('iframe');
  frame.title=kind+' link player';
  frame.allow='autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
  frame.referrerPolicy='no-referrer';
  frame.height=kind==='track'?152:352;
  frame.src=spotifyOrigin+'/embed/'+kind+'/'+id;
  $('spotify-open').href=spotifyOrigin+'/'+kind+'/'+id;
  $('spotify-frame').replaceChildren(frame);
  $('spotify-player').hidden=false;
  $('spotify-status').textContent='If the player is blocked or only offers a preview, use Open original link.';
}
$('spotify-hits').addEventListener('click',()=>loadSpotify(spotifyHits));
$('spotify-close').addEventListener('click',()=>{closeSpotify();$('spotify-hits').focus();});
$('spotify-form').addEventListener('submit',event=>{
  event.preventDefault();
  const item=spotifySelection($('spotify-url').value);
  if(!item){$('spotify-status').textContent='Use Find music links to copy a supported track, album, or playlist link.';return;}
  loadSpotify(item);
});
$('search').addEventListener('input',()=>{
  const query=$('search').value.trim();
  $('spotify-search').href=spotifyOrigin+'/search'+(query?'/'+encodeURIComponent(query):'');
});
function closeOriginals(){
  $('originals-frame').replaceChildren();
  $('originals-player').hidden=true;
}
let originalsTrigger;
$('originals-close').addEventListener('click',()=>{
  closeOriginals();
  (originalsTrigger?.isConnected?originalsTrigger:$('search')).focus();
});
function originalUrl(item, host){
  if(typeof item?.path!=='string'||!/^\/us\/album\/[^/?#\\]+\/\d{1,20}$/.test(item.path)||typeof item.trackId!=='string'||!/^\d{1,20}$/.test(item.trackId))return null;
  return `https://${host}${item.path}?i=${item.trackId}`;
}
function loadOriginal(item, trigger){
  const url=originalUrl(item,'embed.music.apple.com');
  if(!url)return;
  pauseCosmicStream();closeSpotify();closeYoutube();originalsTrigger=trigger;
  const frame=document.createElement('iframe');
  frame.title='Apple Music: '+item.title;
  frame.allow='autoplay; encrypted-media';
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.height=180;
  frame.src=url;
  $('originals-open').href=originalUrl(item,'music.apple.com');
  $('originals-playing').textContent=item.title+' — '+item.artist+'. If embedded playback is limited, open it in Apple Music.';
  $('originals-frame').replaceChildren(frame);
  $('originals-player').hidden=false;
  $('originals-open').focus();
}
async function fetchOriginalReleases(query, signal){
  // The public catalog supports CORS. Direct search avoids sending the query
  // through Cosmic, and avoids dependence on the Worker's upstream connection.
  const {normalizeOriginalReleases}=await import('./original-releases.mjs?v=3');
  const params=new URLSearchParams({term:query,country:'US',media:'music',entity:'song',limit:'50'});
  const response=await fetch('https://itunes.apple.com/search?'+params,{
    credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal
  });
  if(response.status===429)return {status:429};
  if(!response.ok||Number(response.headers.get('content-length'))>524288)throw Error();
  const body=await response.text();
  if(body.length>524288)throw Error();
  const results=JSON.parse(body)?.results;
  if(!Array.isArray(results))throw Error();
  return {tracks:normalizeOriginalReleases(results,query,{includeAlternates:true})};
}
const youtubeSearchEndpoint='https://ytsearch.leelive2021.workers.dev/';
const youtubeId=/^[A-Za-z0-9_-]{11}$/;
let youtubeTrigger;
function closeYoutube(){
  $('youtube-music-frame').replaceChildren();
  $('youtube-music-player').hidden=true;
}
$('youtube-music-close').addEventListener('click',()=>{
  closeYoutube();
  (youtubeTrigger?.isConnected?youtubeTrigger:$('search')).focus();
});
function loadYoutube(item,trigger){
  if(!youtubeId.test(item.videoId))return;
  pauseCosmicStream();closeSpotify();closeOriginals();youtubeTrigger=trigger;
  const frame=document.createElement('iframe');
  frame.title='YouTube: '+item.title;
  frame.allow='encrypted-media; fullscreen; picture-in-picture';
  frame.allowFullscreen=true;
  // YouTube embeds require a referrer for client identification. Send only
  // the site origin, even though the rest of the page uses no-referrer.
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src='https://www.youtube-nocookie.com/embed/'+item.videoId+'?playsinline=1';
  $('youtube-music-open').href='https://www.youtube.com/watch?v='+item.videoId;
  $('youtube-music-frame').replaceChildren(frame);
  $('youtube-music-player').hidden=false;
  $('youtube-music-open').focus();
}
async function fetchYoutubeMusic(term,signal){
  const response=await fetch(youtubeSearchEndpoint+'?'+new URLSearchParams({q:term+' music'}),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal});
  if(!response.ok||Number(response.headers.get('content-length'))>524288)throw Error();
  const body=await response.text();
  if(body.length>524288)throw Error();
  const data=JSON.parse(body), rows=data?.data?.items??data?.items;
  if(!Array.isArray(rows))throw Error();
  const items=rows.slice(0,20).flatMap(row=>{
    const videoId=row?.id?.videoId??row?.id;
    const title=row?.snippet?.title,artist=row?.snippet?.channelTitle;
    return typeof videoId==='string'&&youtubeId.test(videoId)&&typeof title==='string'&&title.trim()
      ? [{id:'youtube:'+videoId,provider:'youtube',videoId,title:title.slice(0,300),artist:typeof artist==='string'?artist.slice(0,300):''}]:[];
  });
  return items.filter((item,i)=>items.findIndex(other=>other.id===item.id)===i).slice(0,12);
}
function pauseCosmicStream(){clearPlaybackTimers();++playbackGeneration;audio.pause();}
audio.addEventListener('play',()=>{if(!$('spotify-player').hidden)closeSpotify();if(!$('originals-player').hidden)closeOriginals();if(!$('youtube-music-player').hidden)closeYoutube();});

const audiusApi='https://api.audius.co/v1';
const audiusTrackId=/^audius:([A-Za-z0-9]{1,24})$/;
function normalizeAudius(t){
  if(!t||!audiusTrackId.test('audius:'+t.id)||typeof t.id!=='string'||t.is_streamable!==true||t.is_stream_gated!==false||t.is_available===false||t.access?.stream===false)return null;
  return {id:'audius:'+t.id,title:String(t.title||'Untitled track').slice(0,300),artist:String(t.user?.name||'Unknown artist').slice(0,300)};
}
async function fetchAudius(term,signal){
  const path=term?'/tracks/search?'+new URLSearchParams({query:term,limit:'20'}):'/tracks/trending?limit=20';
  const response=await fetch(audiusApi+path,{credentials:'omit',referrerPolicy:'no-referrer',signal});
  if(!response.ok)throw Error();
  const data=await response.json();
  if(!Array.isArray(data.data))throw Error();
  const items=data.data.slice(0,20).map(normalizeAudius).filter(Boolean);
  return [...new Map(items.map(track=>[track.id,track])).values()];
}
async function searchAll(term){
  if(!term)return;
  const seq=++requestNumber;
  lastResults=[];lastKind='tracks';
  status('Searching…');$('results').replaceChildren();
  const signal=AbortSignal.timeout(8500);
  const sources=['YouTube','Discover','Apple Music'];
  const responses=await Promise.allSettled([
    fetchYoutubeMusic(term,signal),fetchAudius(term,signal),
    fetchOriginalReleases(term,signal).then(data=>{
      if(!data.tracks)throw Error();
      return data.tracks.slice(0,12).filter(item=>originalUrl(item,'music.apple.com')).map(item=>({...item,id:'apple:'+item.trackId,provider:'apple'}));
    })
  ]);
  if(seq!==requestNumber||source!=='discover'||view!=='search')return;
  const lists=responses.map(result=>result.status==='fulfilled'?result.value:[]);
  const unavailable=sources.filter((_,i)=>responses[i].status==='rejected');
  // Interleave so native tracks and original releases are not buried below
  // all of the YouTube results. Preserve the provider's relative ranking.
  for(let i=0;i<Math.max(...lists.map(list=>list.length));i++)for(const list of lists)if(list[i])lastResults.push(list[i]);
  renderRows(lastResults,lastKind);
  status((lastResults.length?`${lastResults.length} results.`:'No results found.')+(unavailable.length?' Unavailable: '+unavailable.join(', ')+'.':''));
}
async function searchAudius(term){
  const seq=++requestNumber;
  status(term?'Searching tracks…':'Loading trending tracks…');$('results').replaceChildren();
  try {
    const items=await fetchAudius(term,AbortSignal.timeout(12000));
    if(seq!==requestNumber||source!=='discover'||view!=='discover')return;
    lastResults=items;lastKind='tracks';
    renderRows(lastResults,lastKind);
    status(lastResults.length?`${lastResults.length} tracks available to play`:'No playable tracks found. Try another search.');
  } catch(e){if(seq===requestNumber)status(e.name==='TimeoutError'?'Search took too long. Try again.':e.message==='Failed to fetch'?'Search could not connect. Check your connection.':'Search is unavailable. Try again in a moment.');}
}

const key='cosmicMusicLibraryV1';
let library=[];try{const value=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(value))library=value.filter(validTrack).slice(0,500);}catch(_){}
let playlists=[];try{const value=JSON.parse(localStorage.getItem('cosmicMusicPlaylistsV1')||'[]');if(Array.isArray(value))playlists=value.filter(p=>p&&typeof p.name==='string'&&Array.isArray(p.tracks)).slice(0,50).map(p=>({name:p.name.slice(0,80),tracks:p.tracks.filter(validTrack).slice(0,500)}));}catch(_){}
let recent=[];try{const value=JSON.parse(localStorage.getItem('cosmicMusicRecentV1')||'[]');if(Array.isArray(value))recent=value.filter(validTrack).slice(0,50);}catch(_){}
let source=$('music-source').value;
let queue=[],index=-1,view='browse',type='tracks',query='',shuffle=false,repeat=false,requestNumber=0,openPlaylist=-1,lyricsRequest=0;
function saveRecent(track){if(!validTrack(track))return;recent=[track,...recent.filter(item=>item.id!==track.id)].slice(0,50);try{localStorage.setItem('cosmicMusicRecentV1',JSON.stringify(recent));}catch(_){}if(view==='recent'||view==='browse')setView(view);}

function savePlaylists(){try{localStorage.setItem('cosmicMusicPlaylistsV1',JSON.stringify(playlists));}catch(_){status('Could not save playlists on this device.');}}
function validId(id){return /^[A-Za-z0-9_-]{1,80}$/.test(String(id||''));}
function validTrack(t){return t && (validId(t.id)||audiusTrackId.test(t.id)) && typeof t.title==='string' && t.title.length<=300 && typeof t.artist==='string' && t.artist.length<=300;}
function save(){try{localStorage.setItem(key,JSON.stringify(library));}catch(_){status('Could not save your library on this device.');}}
function status(text){$('status').textContent=text;}
function normalizeTrack(t){if(!t||!validId(t.id))return null;return {id:String(t.id),title:String(t.title||'Untitled track').slice(0,300),artist:String(t.artist?.name||t.artists?.map(a=>a?.name).filter(Boolean).join(', ')||'Unknown artist').slice(0,300)};}
function section(source,field,seen=new Set()){if(!source||typeof source!=='object'||seen.has(source))return null;seen.add(source);if(source[field]){const found=section(source[field],field,seen);if(found)return found;}if(Array.isArray(source.items))return source.items;if(Array.isArray(source)){for(const item of source){const found=section(item,field,seen);if(found)return found;}}else{for(const child of Object.values(source)){const found=section(child,field,seen);if(found)return found;}}return null;}
function makeButton(text,label,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.setAttribute('aria-label',label);b.addEventListener('click',fn);return b;}
function renderRows(items,kind){const root=$('results');root.replaceChildren();for(const item of items.slice(0,100)){
  const row=document.createElement('article');row.className='row';const art=document.createElement('div');art.className='row-art';art.textContent=kind==='artists'?'✦':kind==='albums'?'▣':'♫';
  const info=document.createElement('div');info.className='row-info';const title=document.createElement('strong'),sub=document.createElement('span');title.textContent=kind==='tracks'?item.title:String((kind==='artists'?item.name||item.title:item.title||item.name)||'Untitled').slice(0,300);sub.textContent=kind==='tracks'?[item.artist,item.album,item.provider==='youtube'?'YouTube':item.provider==='apple'?'Apple Music':audiusTrackId.test(item.id)?'Discover':'Classic'].filter(Boolean).join(' · '):kind==='albums'?String(item.artist?.name||'Album').slice(0,300):'Artist';info.append(title,sub);row.append(art,info);
  if(kind==='tracks'&&item.provider==='youtube'){
    const play=makeButton('Watch','Watch on YouTube: '+item.title,()=>loadYoutube(item,play));row.append(play);
  }else if(kind==='tracks'&&item.provider==='apple'){
    const play=makeButton('Listen','Listen on Apple Music: '+item.title+' by '+item.artist,()=>loadOriginal(item,play));row.append(play);
  }else if(kind==='tracks'){
    row.append(makeButton('▶','Play '+item.title,()=>{queue=items.filter(validTrack).slice(0,100);index=queue.findIndex(t=>t.id===item.id);playCurrent();}),makeButton('+','Add '+item.title+' to queue',()=>{if(queue.length<500)queue.push(item);status('Added to queue.');}),makeButton(library.some(t=>t.id===item.id)?'♥':'♡','Save or remove '+item.title,()=>toggleFavorite(item)),makeButton('⋯','Add '+item.title+' to playlist',()=>addToPlaylist(item)));if(view==='playlists'&&openPlaylist>=0)row.append(makeButton('×','Remove from playlist',()=>{playlists[openPlaylist].tracks=playlists[openPlaylist].tracks.filter(t=>t.id!==item.id);savePlaylists();renderPlaylists();}));
  }else if(kind==='albums'&&validId(item.id)){row.append(makeButton('Explore','Explore album',()=>loadAlbum(String(item.id),title.textContent)));}
  else if(kind==='artists'){row.append(makeButton('Explore','Search artist',()=>{query=title.textContent;$('search').value=query;type='tracks';document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('selected',b.dataset.type===type));setView('discover');search();}));}
  root.append(row);
}}
function addToPlaylist(track){if(!playlists.length){status('Create a playlist first from Playlists.');return;}const name=prompt('Add to which playlist?\n'+playlists.map(p=>p.name).join('\n'));if(name===null)return;const playlist=playlists.find(p=>p.name.toLowerCase()===name.trim().toLowerCase());if(!playlist){status('Playlist not found.');return;}if(playlist.tracks.some(t=>t.id===track.id)){status('Already in playlist.');return;}if(playlist.tracks.length>=500){status('Playlist is full.');return;}playlist.tracks.push(track);savePlaylists();status('Added to '+playlist.name+'.');}
function toggleFavorite(t){if(!t)return;const i=library.findIndex(x=>x.id===t.id);if(i>=0)library.splice(i,1);else if(library.length<500)library.push(t);else return status('Library is full.');save();updateFavorite();if(view==='library')renderLibrary();else if(view==='playlists')renderPlaylists();else if(view==='queue')renderQueue();else if(view==='recent'||view==='browse')setView(view);else if(lastResults.length)renderRows(lastResults,lastKind);}
function updateFavorite(){const t=queue[index];$('favorite').textContent=t&&library.some(x=>x.id===t.id)?'♥':'♡';}
let lastResults=[],lastKind='tracks';
function setView(next){
  view=next;document.querySelectorAll('.side').forEach(b=>{const active=b.dataset.view===view;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const searching=view==='discover'||view==='search';document.querySelector('.hero').hidden=searching;document.querySelector('.workspace').classList.toggle('searching',searching&&source==='discover');$('tabs').hidden=!searching||source==='discover';
  const details={browse:['Your music','MADE FOR YOUR ORBIT','Your recent and saved music, all in one place.'],discover:['Discover music','EXPLORE YOUR UNIVERSE','Find a track or artist by name.'],search:['Search music','EXPLORE YOUR UNIVERSE','Originals, remixes and more.'],library:['Your library','SAVED ON THIS DEVICE','Your favorite tracks, kept on this browser.'],recent:['Recently played','SAVED ON THIS DEVICE','Your listening history stays on this browser.'],playlists:['Your playlists','YOUR COLLECTIONS','Create collections saved on this browser.'],queue:['Up next','YOUR LISTENING SESSION','Tracks waiting for their turn.']};
  const [title,eyebrow,description]=details[view]||details.browse;$('section-title').textContent=title;$('section-eyebrow').textContent=eyebrow;$('section-desc').textContent=description;
  if(view==='library')renderLibrary();else if(view==='playlists')renderPlaylists();else if(view==='queue')renderQueue();else if(view==='recent'){renderRows(recent,'tracks');status(recent.length?`${recent.length} recently played tracks`:'Play a track to see it here.');}else if(view==='browse'){const items=[...recent,...library.filter(t=>!recent.some(r=>r.id===t.id))];renderRows(items,'tracks');status(items.length?`${items.length} recent and saved tracks`:'Search for something you love to get started.');}else {renderRows(lastResults,lastKind);status(lastResults.length?`${lastResults.length} results`:'Search for something you love.');}
}

function renderPlaylists(){const root=$('results');root.replaceChildren();if(openPlaylist>=0&&!playlists[openPlaylist])openPlaylist=-1;if(openPlaylist>=0){const p=playlists[openPlaylist];$('section-title').textContent=p.name;renderRows(p.tracks,'tracks');const bar=document.createElement('div');bar.className='playlist-actions';bar.append(makeButton('← All playlists','Back to playlists',()=>{openPlaylist=-1;renderPlaylists();}),makeButton('Delete playlist','Delete playlist',()=>{if(confirm('Delete this playlist from this browser?')){playlists.splice(openPlaylist,1);openPlaylist=-1;savePlaylists();renderPlaylists();}}));root.prepend(bar);status(p.tracks.length?`${p.tracks.length} tracks`:'Add tracks using the ⋯ button in search.');return;}const bar=document.createElement('div');bar.className='playlist-actions';bar.append(makeButton('+ New playlist','Create playlist',()=>{if(playlists.length>=50)return status('Playlist limit reached.');const name=prompt('Playlist name (up to 80 characters)');if(name===null)return;const clean=name.trim().slice(0,80);if(!clean||playlists.some(p=>p.name.toLowerCase()===clean.toLowerCase()))return status('Choose a new, unique playlist name.');playlists.push({name:clean,tracks:[]});savePlaylists();renderPlaylists();}));root.append(bar);playlists.forEach((p,i)=>{const row=document.createElement('article');row.className='row';const info=document.createElement('div');info.className='row-info';const title=document.createElement('strong');title.textContent=p.name;const detail=document.createElement('span');detail.textContent=`${p.tracks.length} tracks`;info.append(title,detail);row.append(info,makeButton('Open','Open '+p.name,()=>{openPlaylist=i;renderPlaylists();}));root.append(row);});$('section-title').textContent='Your playlists';status(playlists.length?`${playlists.length} playlists`:'Create a playlist to collect your favorites.');}
function renderLibrary(){renderRows(library,'tracks');status(library.length?`${library.length} saved tracks`:'No saved tracks yet. Use ♡ to save one.');}
function renderQueue(){renderRows(queue,'tracks');status(queue.length?`${queue.length} tracks in queue`:'Your queue is empty. Add tracks from search.');}
async function search(){if(!query)return;const seq=++requestNumber;status('Searching the music universe…');$('results').replaceChildren();try{const response=await fetch('/api/music/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({query,type})});if(!response.ok)throw new Error('Search service is unavailable. Try again later.');const data=await response.json();if(seq!==requestNumber||(view!=='discover'&&view!=='search'))return;let items=section(data,type)||[];if(type==='tracks')items=items.map(x=>normalizeTrack(x.item||x)).filter(Boolean);else items=items.map(x=>x.item||x).filter(x=>x&&typeof x==='object');lastResults=items.slice(0,100);lastKind=type;renderRows(lastResults,lastKind);status(lastResults.length?`${lastResults.length} results`:'No results found. Try another search.');}catch(e){if(seq===requestNumber)status(e.message||'Search failed.');}}
async function loadAlbum(id,title){const seq=++requestNumber;status('Loading album…');$('results').replaceChildren();try{const res=await fetch('/api/music/album?id='+encodeURIComponent(id));if(!res.ok)throw Error('Album service is unavailable.');const data=await res.json();const entries=Array.isArray(data)?data:[data];const list=entries.find(x=>Array.isArray(x?.items))?.items||[];const tracks=list.map(x=>normalizeTrack(x.item||x)).filter(Boolean);if(seq!==requestNumber)return;lastResults=tracks;lastKind='tracks';$('section-title').textContent=title;renderRows(tracks,'tracks');status(tracks.length?`${tracks.length} tracks`:'No tracks found for this album.');}catch(e){if(seq===requestNumber)status(e.message||'Album unavailable.');}}
let playbackGeneration=0, playbackAttempt=0, playbackTimer=null, playbackRetry=null, playbackStarted=false;
function clearPlaybackTimers(){clearTimeout(playbackTimer);clearTimeout(playbackRetry);playbackTimer=playbackRetry=null;}
function playbackFailure(generation,attempt,error){
  if(generation!==playbackGeneration||attempt!==playbackAttempt||playbackRetry!==null)return;
  clearTimeout(playbackTimer);playbackTimer=null;
  if(error?.name==='NotAllowedError'){status('Your browser blocked playback. Press Play to try again.');return;}
  if(!playbackStarted&&attempt===1){
    status('Stream is slow or unavailable. Retrying once…');
    playbackRetry=setTimeout(()=>{playbackRetry=null;if(generation===playbackGeneration)startPlayback(generation,2);},900);
  }else status('Playback could not start. Try another track or open the link player.');
}
function startPlayback(generation,attempt){
  if(generation!==playbackGeneration)return;
  const t=queue[index];if(!t)return;
  playbackAttempt=attempt;playbackStarted=false;
  const audiusId=t.id.match(audiusTrackId)?.[1];
  audio.src=audiusId?audiusApi+'/tracks/'+audiusId+'/stream':'/api/music/audio?id='+encodeURIComponent(t.id)+'&quality=LOSSLESS';
  status(attempt===1?'Connecting to the music service…':'Retrying the stream…');
  playbackTimer=setTimeout(()=>playbackFailure(generation,attempt),25000);
  audio.play().catch(error=>{if(error?.name!=='AbortError')playbackFailure(generation,attempt,error);});
}
function playCurrent(){const t=queue[index];if(!t)return;lyricsRequest++;$('lyrics-panel').hidden=true;clearPlaybackTimers();const generation=++playbackGeneration;audio.pause();$('current-title').textContent=t.title;$('current-artist').textContent=t.artist;$('player-source').textContent=audiusTrackId.test(t.id)?'Discover':'Classic';
  if('mediaSession' in navigator&&typeof MediaMetadata==='function')navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist});
  updateFavorite();startPlayback(generation,1);}
function step(direction){if(!queue.length)return;if(shuffle&&queue.length>1&&direction>0){let next;do{next=Math.floor(Math.random()*queue.length);}while(next===index);index=next;}else index=(index+direction+queue.length)%queue.length;playCurrent();}
function time(seconds){if(!Number.isFinite(seconds))return '0:00';return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');}
$('search-form').addEventListener('submit',e=>{e.preventDefault();query=$('search').value.trim();type='tracks';document.querySelectorAll('[data-type]').forEach(b=>b.classList.toggle('selected',b.dataset.type===type));setView('search');if(source==='discover')void searchAll(query);else void search();});
$('music-source').addEventListener('change',()=>{source=$('music-source').value;requestNumber++;lastResults=[];lastKind='tracks';$('search').placeholder=source==='discover'?'Search songs, artists or remixes':'Search the Classic catalog';if(view==='search'||view==='discover')setView(view);});
$('trending-tracks').addEventListener('click',()=>{$('music-source').value='discover';$('music-source').dispatchEvent(new Event('change'));setView('discover');void searchAudius('');});
document.querySelectorAll('[data-type]').forEach(b=>b.addEventListener('click',()=>{type=b.dataset.type;document.querySelectorAll('[data-type]').forEach(x=>x.classList.toggle('selected',x===b));if(query&&source==='legacy')search();}));
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{requestNumber++;setView(b.dataset.view);if(b.dataset.view==='search')$('search').focus();}));
$('cosmic-mix').addEventListener('click',()=>{let pool=view==='queue'?queue:view==='library'?library:view==='recent'?recent:(view==='discover'||view==='search')&&lastKind==='tracks'?lastResults:[...recent,...library];pool=pool.filter(validTrack).filter((item,i,all)=>all.findIndex(t=>t.id===item.id)===i).slice(0,100);if(!pool.length){status('Search for tracks or save favorites to start a mix.');return;}for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}queue=pool;index=0;playCurrent();});
let glow=false;try{glow=localStorage.getItem('cosmicMusicGlowV1')==='1';}catch(_){}function renderGlow(){document.body.classList.toggle('music-glow',glow);$('glow').setAttribute('aria-pressed',String(glow));}renderGlow();$('glow').addEventListener('click',()=>{glow=!glow;try{localStorage.setItem('cosmicMusicGlowV1',glow?'1':'0');}catch(_){}renderGlow();});
$('play').addEventListener('click',()=>{if(!audio.src){if(queue.length){if(index<0)index=0;playCurrent();}else status('Choose a track first.');}else if(audio.paused){if(playbackRetry!==null||audio.error){clearPlaybackTimers();startPlayback(++playbackGeneration,1);}else audio.play().catch(()=>status('Playback could not start.'));}else {clearPlaybackTimers();playbackGeneration++;audio.pause();}});
if('mediaSession' in navigator){
  for(const [action,fn] of [['play',()=>{if(queue[index])audio.play().catch(()=>{});}],['pause',pauseCosmicStream],['previoustrack',()=>step(-1)],['nexttrack',()=>step(1)]]){
    try{navigator.mediaSession.setActionHandler(action,fn);}catch(_){}
  }
}
$('previous').addEventListener('click',()=>step(-1));$('next').addEventListener('click',()=>step(1));$('favorite').addEventListener('click',()=>toggleFavorite(queue[index]));
$('shuffle').addEventListener('click',()=>{shuffle=!shuffle;$('shuffle').classList.toggle('enabled',shuffle);$('shuffle').setAttribute('aria-pressed',String(shuffle));});$('repeat').addEventListener('click',()=>{repeat=!repeat;$('repeat').classList.toggle('enabled',repeat);$('repeat').setAttribute('aria-pressed',String(repeat));});
$('lyrics-close').addEventListener('click',()=>{lyricsRequest++;$('lyrics-panel').hidden=true;});
$('lyrics').addEventListener('click',async()=>{const track=queue[index];if(!track)return status('Choose a track first.');const seq=++lyricsRequest;$('lyrics-panel').hidden=false;$('lyrics-text').textContent='Looking for lyrics…';try{const res=await fetch('/api/music/lyrics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({track:track.title.slice(0,200),artist:track.artist.slice(0,200)})});if(!res.ok)throw Error('Lyrics are unavailable for this track.');const data=await res.json();if(seq===lyricsRequest)$('lyrics-text').textContent=data.lyrics||'No lyrics found for this track.';}catch(e){if(seq===lyricsRequest)$('lyrics-text').textContent=e.message||'Lyrics are unavailable.';}});
$('volume').addEventListener('input',()=>audio.volume=Number($('volume').value)/100);audio.volume=.8;
$('seek').addEventListener('input',()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($('seek').value)/1000*audio.duration;});
audio.addEventListener('timeupdate',()=>{$('elapsed').textContent=time(audio.currentTime);$('duration').textContent=time(audio.duration);if(Number.isFinite(audio.duration)&&audio.duration>0)$('seek').value=String(Math.round(audio.currentTime/audio.duration*1000));});
audio.addEventListener('play',()=>{$('play').textContent='❚❚';$('play').setAttribute('aria-label','Pause');});audio.addEventListener('playing',()=>{playbackStarted=true;clearPlaybackTimers();saveRecent(queue[index]);status('Now playing.');});audio.addEventListener('pause',()=>{$('play').textContent='▶';$('play').setAttribute('aria-label','Play');});audio.addEventListener('ended',()=>{if(repeat){audio.currentTime=0;audio.play().catch(()=>{});}else if(index<queue.length-1||shuffle)step(1);});audio.addEventListener('error',()=>playbackFailure(playbackGeneration,playbackAttempt));
setView('browse');
})();
