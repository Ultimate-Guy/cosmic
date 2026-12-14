(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const form = document.getElementById('catalog-form');
  const search = document.getElementById('search');
  const results = document.getElementById('catalog-results');
  const status = document.getElementById('catalog-status');
  const alternate = document.getElementById('catalog-alternate');
  const direct = document.getElementById('catalog-direct');
  const screenTitle = document.getElementById('screen-title');
  const screenMeta = document.getElementById('screen-meta');
  const screenOpen = document.getElementById('screen-open');
  const screenArt = document.getElementById('screen-art');
  const initialStatus = status.textContent;
  let active, selected, selectedTrack, panelTrigger;
  const sourcePanel=document.getElementById('source-panel');
  const sourceFrame=document.getElementById('source-frame');
  const sourceClose=document.getElementById('source-close');
  const sourceStandalone=document.getElementById('source-standalone');
  function openSource(button, params={}) {
    const path=new URL('/api/music/source',location.origin);
    path.search=new URLSearchParams({view:'panel',...params});
    const frame=document.createElement('iframe');
    frame.title='Synced music client';
    frame.setAttribute('sandbox','allow-scripts allow-same-origin');
    // The signed entry URL redirects to a different origin. A bare allow
    // directive defaults to the initial src origin and won't cover it.
    const musicOrigin='https://cosmic-source-music.v75ultimate.workers.dev';
    frame.allow=`autoplay ${musicOrigin}; encrypted-media ${musicOrigin}`;
    frame.referrerPolicy='no-referrer';
    frame.src=path.href;
    const standalone=new URL(path);
    standalone.searchParams.delete('view');
    sourceStandalone.href=standalone.href;
    panelTrigger=button;
    sourceFrame.replaceChildren(frame);
    sourcePanel.hidden=false;
    sourceClose.focus();
  }
  sourceClose.addEventListener('click',()=>{
    sourceFrame.replaceChildren();sourcePanel.hidden=true;
    if (panelTrigger?.offsetParent) panelTrigger.focus(); else search.focus();
  });
  const browse=document.getElementById('source-browse');
  browse.addEventListener('click',()=>openSource(browse));
  direct.addEventListener('click',()=>{const q=search.value.trim();if(q && !/^\.{1,2}$/.test(q))openSource(direct,{q});});
  screenOpen.addEventListener('click',()=>{if(selectedTrack)openSource(screenOpen,{track:selectedTrack.id});});
  function showTrack(row, button) {
    selected?.removeAttribute('aria-current');
    selected = button;
    selected?.setAttribute('aria-current','true');
    screenTitle.textContent = row?.title || 'Choose a track';
    const duration = row?.duration ? `${Math.floor(row.duration / 60000)}:${String(Math.floor(row.duration / 1000) % 60).padStart(2,'0')}` : '';
    screenMeta.textContent = row ? [row.artist,row.album,duration,row.explicit ? 'Explicit' : ''].filter(Boolean).join(' · ') || 'Track details unavailable.' : 'Select a search result to see it on this screen.';
    screenArt.querySelector('img')?.remove();
    appendCover(screenArt,row?.artwork);
    selectedTrack=row;
    screenOpen.hidden = !row;
    if (row) screenOpen.setAttribute('aria-label',`Open ${row.title} in the music panel`);
  }
  const videoForm=document.getElementById('supported-video-form');
  const videoInput=document.getElementById('supported-video-url');
  const videoStatus=document.getElementById('supported-video-status');
  const videoPlayer=document.getElementById('supported-video-player');
  const videoFrame=document.getElementById('supported-video-frame');
  const videoWatch=document.getElementById('supported-video-watch');
  function readYouTubeId(value) {
    try {
      const url=new URL(value);
      if (url.protocol!=='https:' || url.username || url.password || url.port) return null;
      let id;
      if (url.hostname==='youtu.be') id=/^\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      if (['www.youtube.com','youtube.com','m.youtube.com','music.youtube.com'].includes(url.hostname)) {
        id=url.pathname==='/watch' ? url.searchParams.get('v') : /^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/.exec(url.pathname)?.[1];
      }
      return /^[A-Za-z0-9_-]{11}$/.test(id||'') ? id : null;
    } catch {return null;}
  }
  videoForm.addEventListener('submit',event=>{
    event.preventDefault();
    const id=readYouTubeId(videoInput.value.trim());
    if (!id) {videoStatus.textContent='Enter a valid HTTPS YouTube video link.';return;}
    const frame=document.createElement('iframe');
    frame.title='YouTube music video';
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.allow='encrypted-media; picture-in-picture';
    frame.src='https://www.youtube-nocookie.com/embed/'+id;
    videoFrame.replaceChildren(frame);
    videoWatch.href='https://www.youtube.com/watch?v='+id;
    videoPlayer.hidden=false;
    videoStatus.textContent='If YouTube blocks playback here, use Watch on YouTube.';
  });
  document.getElementById('supported-video-close').addEventListener('click',()=>{
    videoFrame.replaceChildren();videoPlayer.hidden=true;videoStatus.textContent='Video closed.';videoInput.focus();
  });
  function appendCover(container, artwork, lazy=false) {
    if (!artwork) return;
    const image = new Image();
    image.alt=''; image.crossOrigin='anonymous'; image.referrerPolicy='no-referrer';
    image.loading=lazy?'lazy':'eager'; image.decoding='async';
    image.className='catalog-cover';
    image.addEventListener('error',()=>image.remove(),{once:true});
    image.src=artwork;container.append(image);
  }
  function record(row) {
    const item = document.createElement('li');
    item.className = 'row';
    const icon = document.createElement('span');
    icon.className = 'row-art';
    icon.setAttribute('aria-hidden','true');
    icon.textContent = '♫';
    appendCover(icon,row.artwork,true);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'track-choice';
    button.setAttribute('aria-controls','screen-title screen-meta screen-open');
    const label = document.createElement('span');
    label.className = 'track-meta';
    const title = document.createElement('strong');
    title.textContent = row.title;
    const artist = document.createElement('span');
    artist.textContent = [row.artist,row.explicit ? 'Explicit' : ''].filter(Boolean).join(' · ');
    label.append(title,artist);
    button.append(icon,label);
    button.addEventListener('click',()=>{
      showTrack(row,button);
      if (matchMedia('(max-width:650px)').matches) screenTitle.focus();
    });
    item.append(button);
    return item;
  }
  function normalize(rows, publicResponse = false) {
    if (!Array.isArray(rows)) throw new Error('catalog-response-invalid');
    const ids = new Set(), output = [];
    for (const row of rows.slice(0,32)) {
      const id = publicResponse ? row?.trackId ?? row?.id : row?.id;
      if (typeof id!=='string' || !/^(?:\d{1,25}|x:[A-Za-z0-9_-]{1,128})$/.test(id) || ids.has(id) || row.playable===false) continue;
      const title = typeof row.title==='string' ? row.title.trim().slice(0,180) : '';
      if (!title) continue;
      const artist = publicResponse && Array.isArray(row.artistNames)
        ? row.artistNames.slice(0,5).filter(name=>typeof name==='string').map(name=>name.slice(0,80)).join(', ')
        : typeof row.artist==='string' ? row.artist : '';
      const album = publicResponse ? row.albumTitle : row.album;
      const duration = Number.isSafeInteger(row.duration) && row.duration > 0 && row.duration <= 86400000 ? row.duration : 0;
      const artwork = typeof row.artwork==='string' && /^https:\/\/apiv2\.monochrome\.st\/default\/proxy\/mi\/[A-Za-z0-9_-]{1,1024}\.(?:jpe?g|png|webp)$/.test(row.artwork) ? row.artwork : '';
      ids.add(id);output.push({id,title,artist:artist.slice(0,240),album:typeof album==='string'?album.trim().slice(0,180):'',duration,artwork,explicit:row.explicit===true});
      if(output.length===16)break;
    }
    return output;
  }
  async function findTracks(q, signal) {
    const url = new URL('../api/music/catalog',location.href);
    url.searchParams.set('q',q);
    try {
      const response = await fetch(url,{signal,credentials:'same-origin'});
      if (!response.ok) throw new Error('catalog-unavailable');
      return normalize((await response.json()).tracks);
    } catch (error) {
      if (signal.aborted) throw error;
      // Public metadata only. The provider's browser CORS policy still applies.
      const publicUrl = new URL('https://apiv2.monochrome.st/catalog/search/tracks');
      publicUrl.search = new URLSearchParams({q,limit:'16'});
      const response = await fetch(publicUrl,{signal:AbortSignal.any([signal,AbortSignal.timeout(5500)]),credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('public-catalog-unavailable');
      return normalize((await response.json()).tracks,true);
    }
  }
  async function lookup() {
    const q = search.value.trim();
    if (!q || /^\.{1,2}$/.test(q)) {
      search.setCustomValidity('Enter a song, artist, or album.');
      search.reportValidity();
      return;
    }
    active?.abort();
    const controller = new AbortController();
    active = controller;
    alternate.hidden = false;
    showTrack();
    results.replaceChildren();
    results.setAttribute('aria-busy','true');
    status.textContent = 'Searching Monochrome…';
    const current = new URL(location.href);
    current.searchParams.set('q',q);
    history.replaceState(null,'',current);
    try {
      const tracks = await findTracks(q,controller.signal);
      if (active !== controller) return;
      results.replaceChildren(...tracks.map(record));
      status.textContent = tracks.length ? `${tracks.length} ${tracks.length===1?'track':'tracks'} found.` : 'No matching tracks. Try a different title or artist.';
    } catch {
      if (active === controller) status.textContent = 'The catalog could not be reached. You can try searching in the music panel.';
    } finally {
      if (active === controller) { results.removeAttribute('aria-busy');active = null; }
    }
  }
  search.addEventListener('input',()=>{
    search.setCustomValidity('');
    if (search.value.trim()) return;
    active?.abort();active = null;
    showTrack();
    results.replaceChildren();results.removeAttribute('aria-busy');
    status.textContent = initialStatus;
    alternate.hidden = true;
    const url = new URL(location.href);url.searchParams.delete('q');history.replaceState(null,'',url);
  });
  form.addEventListener('submit',event=>{ event.preventDefault();void lookup(); });
  form.hidden = false;
  const initial = new URL(location.href).searchParams.get('q')?.trim().slice(0,120);
  if (initial) { search.value = initial;void lookup(); }
})();
