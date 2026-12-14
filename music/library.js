(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const byId = id => document.getElementById(id);
  const player = window.CosmicMusicPlayer;
  if (!player) return;
  const {audio} = player.state();
  const search = byId('search'), list = byId('music-packs'), status = byId('status');
  const previous = byId('previous-track'), next = byId('next-track'), toggle = byId('play');
  const seek = byId('seek'), favorite = byId('favorite'), volume = byId('volume');
  const views = [...document.querySelectorAll('[data-view]')];
  const viewNames = {library:'Saved music', favorites:'Favorites', recent:'Recently played', queue:'Queue', search:'Search results'};
  let packs = [], selected = null, ready = false, view = 'library';
  const normalize = value => String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const report = text => { status.textContent = text; };
  function read(key) {
    try {
      const value = JSON.parse(localStorage.getItem('cosmic-music-room-' + key));
      return Array.isArray(value) ? value.filter(id => typeof id === 'string').slice(0, 500) : [];
    } catch (_) { return []; }
  }
  function write(key, value) {
    try { localStorage.setItem('cosmic-music-room-' + key, JSON.stringify(value)); } catch (_) {}
  }
  let favorites = read('favorites'), recent = read('recent');
  const {keyFor} = player;
  function markCurrent() {
    for (const button of list.querySelectorAll('button[data-track]')) {
      if (selected?.key === button.dataset.track) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
    const active = !!selected && favorites.includes(selected.key);
    favorite.disabled = !selected;
    favorite.textContent = active ? '♥' : '♡';
    favorite.classList.toggle('enabled',active);
    favorite.setAttribute('aria-pressed',String(active));
  }
  function format(seconds) {
    const total = Number.isFinite(seconds) ? Math.max(0,Math.floor(seconds)) : 0;
    return Math.floor(total / 60) + ':' + String(total % 60).padStart(2,'0');
  }
  function updateTransport() {
    byId('elapsed').textContent = format(audio.currentTime);
    byId('duration').textContent = format(audio.duration);
    const seekable = Number.isFinite(audio.duration) && audio.duration > 0;
    seek.disabled = !seekable;
    seek.value = seekable ? Math.round(audio.currentTime / audio.duration * 1000) : 0;
    seek.setAttribute('aria-valuetext',format(audio.currentTime) + ' of ' + format(audio.duration));
    const playing = !!selected && !audio.paused;
    toggle.textContent = playing ? '❚❚' : '▶';
    toggle.setAttribute('aria-label',playing ? 'Pause' : 'Play');
  }
  function makeRow({pack,index,track}) {
    const row = document.createElement('div'), art = document.createElement('span');
    const text = document.createElement('div'), button = document.createElement('button'), detail = document.createElement('span');
    row.className = 'row'; art.className = 'row-art'; text.className = 'row-info';
    art.setAttribute('aria-hidden','true'); art.textContent = '♫';
    button.type = 'button'; button.className = 'track-name'; button.dataset.track = keyFor(pack,index); button.textContent = track.name;
    button.addEventListener('click', () => player.play(pack,index));
    detail.textContent = pack.name;
    text.append(button,detail); row.append(art,text);
    return row;
  }
  function render() {
    const query = normalize(search.value);
    filterCatalog(query);
    const words = query ? query.split(' ') : [];
    const activeView = words.length ? 'search' : view;
    byId('library-title').textContent = viewNames[activeView];
    let shown=0;
    if (!ready) return;
    const matches = ({pack,track}) => {
      const terms = normalize(`${track.name} ${pack.name}`);
      return words.every(word => terms.includes(word));
    };
    const rows = packs.flatMap(pack => pack.tracks.map((track,index) => ({pack,index,track}))).filter(matches);
    const byKey = new Map(rows.map(row => [keyFor(row.pack,row.index),row]));
    list.replaceChildren();

    function append(items, label) {
      if (!items.length) return;
      const results = document.createElement('div'); results.className = 'results';
      if (label) {
        const heading = document.createElement('h3'); heading.className = 'pack-title'; heading.textContent = label; list.append(heading);
      }
      results.append(...items.map(makeRow)); shown += items.length; list.append(results);
    }
    if (activeView === 'library' || activeView === 'search') {
      const groups = new Map();
      for (const row of rows) {
        if (!groups.has(row.pack)) groups.set(row.pack,[]);
        groups.get(row.pack).push(row);
      }
      for (const [pack,items] of groups) append(items,pack.name);
    } else if (activeView === 'queue') {
      append(rows.filter(row => row.pack.id === selected?.id && row.index >= selected.index));
    } else {
      append((view === 'favorites' ? favorites : recent).map(id => byKey.get(id)).filter(Boolean));
    }
    markCurrent();
    const empty = {library:'No saved music yet. Import audio from your Downloads folder.', favorites:'Use the heart on the player to save a favorite.', recent:'Tracks you play will appear here.', queue:'Play a track to see what’s next in its pack.'};
    report(shown ? `${shown} ${shown === 1 ? 'track' : 'tracks'}` : !packs.length && activeView === 'search' ? empty.library : query ? 'No matching tracks or packs.' : empty[view]);
  }
  for (const button of views) button.onclick = () => {
    view = button.dataset.view;
    search.value = '';
    scheduleProviderSearch(true);
    for (const item of views) {
      item.classList.toggle('active', item === button);
      item.setAttribute('aria-pressed',String(item === button));
    }
    render();
  };
  favorite.onclick = () => {
    if (!selected) return;
    favorites = (favorites.includes(selected.key) ? favorites.filter(key => key !== selected.key) : [selected.key,...favorites]).slice(0,500);
    write('favorites',favorites);
    if (view === 'favorites') render();
    markCurrent();
  };
  byId('glow').onclick = event => event.currentTarget.setAttribute('aria-pressed', String(document.body.classList.toggle('music-glow')));
  byId('search-form').onsubmit = event => {
    event.preventDefault();render();scheduleProviderSearch(true);
  };
  const catalogRows=byId('music-catalog-rows'), catalogStatus=byId('music-catalog-status'), catalogSave=byId('music-catalog-save');
  let recordings=[], catalogBusy=false, catalogAvailable=false;
  const sourceKey=row=>row.id+'/'+row.version;
  function filterCatalog(query){
    const terms=query.split(' ').filter(Boolean);
    let shown=0;
    for(const row of catalogRows.children){
      row.hidden=!terms.every(term=>row.dataset.search.includes(term));
      if(!row.hidden)shown++;
    }
    if(catalogAvailable&&recordings.length&&!catalogBusy){
      catalogStatus.textContent=shown?`${shown} song${shown===1?'':'s'}`:'No matching songs in the Cosmic catalog.';
    }
  }
  function savedRecordings(library){
    const saved=new Map();
    for(const pack of library)pack.tracks.forEach((track,index)=>{
      if(track.sourceKey&&!saved.has(track.sourceKey))saved.set(track.sourceKey,{pack,index});
    });
    return saved;
  }
  function renderCatalog(){
    const saved=savedRecordings(packs);
    const checked=new Set(Array.from(catalogRows.querySelectorAll('input:checked'),input=>input.value));
    catalogRows.replaceChildren(...recordings.map(row=>{
      const li=document.createElement('li'),info=document.createElement('div'),play=document.createElement('button');
      const title=document.createElement('strong'),detail=document.createElement('small'),credit=document.createElement('small');
      const label=document.createElement('label'),input=document.createElement('input');
      const key=sourceKey(row),cached=saved.has(key);
      li.className='row catalog-row';li.dataset.search=normalize(`${row.title} ${row.artist}`);
      info.className='row-info';title.textContent=row.title;detail.textContent=row.artist+(cached?' · Saved offline':'');
      credit.textContent=`${row.license} · ${row.credit}`;info.append(title,detail,credit);
      play.type='button';play.className='mix-button catalog-play';play.textContent='▶ Play';
      play.setAttribute('aria-label',`Play ${row.title} by ${row.artist}`);
      play.addEventListener('click',()=>saveRecordings([row],row));
      input.type='checkbox';input.value=key;input.disabled=cached;input.checked=!cached&&checked.has(key);
      label.className='catalog-select';input.setAttribute('aria-label',`Select ${row.title} for offline saving`);
      label.append(input,document.createTextNode(cached?' Saved':' Select'));li.append(info,play,label);return li;
    }));
    filterCatalog(normalize(search.value));
    catalogSave.hidden=!recordings.length;
  }
  async function loadCatalog(){
    try{
      const response=await fetch('/api/music/library',{credentials:'same-origin',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('unavailable');
      const data=await response.json();
      if(!Array.isArray(data.tracks))throw new Error('unavailable');
      recordings=data.tracks.filter(row=>row&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.id)&&/^[a-f0-9]{40}$/.test(row.version)&&/^(?:mp3|flac|wav|ogg|opus|m4a|aac|weba)$/.test(row.extension)&&Number.isSafeInteger(row.bytes)&&row.bytes>0&&row.bytes<=96*1024*1024);
      catalogAvailable=true;
      renderCatalog();
      byId('music-catalog').hidden=!recordings.length;
    }catch{catalogStatus.textContent='The Cosmic collection is unavailable. Your saved music still works.';}
  }
  async function saveRecordings(selection, playRow=null){
    if(catalogBusy)return;
    if(!selection.length){catalogStatus.textContent='Select at least one recording.';return;}
    if(selection.length>24||selection.reduce((n,row)=>n+row.bytes,0)>240*1024*1024){catalogStatus.textContent='Select up to 24 tracks and 240 MiB at a time.';return;}
    catalogBusy=true;
    catalogSave.disabled=true;
    catalogRows.setAttribute('aria-busy','true');
    let message;
    try{
      const saved=savedRecordings(await window.CosmicSavedMusic.readPacks());
      const pending=selection.filter(row=>!saved.has(sourceKey(row)));
      const files=[];
      for(const row of pending){
        catalogStatus.textContent=`Downloading ${files.length+1} of ${pending.length}: ${row.title}…`;
        const response=await fetch(`/api/music/recording/${row.id}/${row.version}`,{credentials:'same-origin',signal:AbortSignal.timeout(90000)});
        if(!response.ok||Number(response.headers.get('Content-Length'))!==row.bytes)throw new Error(`Could not download ${row.title}.`);
        const blob=await response.blob();
        if(blob.size!==row.bytes)throw new Error(`The download for ${row.title} was incomplete.`);
        const file=new File([blob],`${row.artist} - ${row.title}.${row.extension}`,{type:blob.type});
        Object.defineProperty(file,'cosmicSourceKey',{value:sourceKey(row)});files.push(file);
      }
      if(files.length)await window.CosmicSavedMusic.saveFiles('Cosmic catalog',files,(i,total)=>{catalogStatus.textContent=`Checking track ${i+1} of ${total}…`;},{catalog:true});
      await player.refresh();
      if(playRow){
        const recording=savedRecordings(player.state().packs).get(sourceKey(playRow));
        if(!recording)throw new Error(`Could not open ${playRow.title} from your saved music.`);
        player.play(recording.pack,recording.index);
        message=`${playRow.title} is saved for offline playback.`;
      }else message=files.length?`Saved ${files.length} track${files.length===1?'':'s'} for offline playback.`:'These tracks are already saved.';
    }catch(error){message=error.name==='QuotaExceededError'?'Not enough browser storage for these tracks.':error.message || 'Download could not be completed.';}
    finally{
      catalogBusy=false;catalogSave.disabled=false;catalogRows.removeAttribute('aria-busy');
      renderCatalog();catalogStatus.textContent=message;
    }
  }
  catalogSave.addEventListener('click',()=>{
    const selectedKeys=new Set(Array.from(catalogRows.querySelectorAll('input:checked:not(:disabled)'),input=>input.value));
    void saveRecordings(recordings.filter(row=>selectedKeys.has(sourceKey(row))));
  });
  void loadCatalog();
  const providerResults=byId('provider-results'),providerStatus=byId('provider-status');
  let providerTimer,providerRequest,providerBusy=false;
  function scheduleProviderSearch(now=false){
    clearTimeout(providerTimer);
    providerRequest?.abort();
    const q=search.value.trim();
    providerResults.replaceChildren();
    if(q.length<2){providerStatus.textContent='Search for a song, artist, or album.';return;}
    providerStatus.textContent='Searching songs…';
    providerTimer=setTimeout(()=>findProviderSongs(q),now?0:350);
  }
  async function findProviderSongs(q){
    const controller=new AbortController();providerRequest=controller;
    try{
      let data;
      try{
        const response=await fetch('/api/music/catalog?'+new URLSearchParams({q}),{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]),credentials:'same-origin'});
        if(!response.ok)throw new Error('catalog unavailable');
        data=await response.json();
      }catch(error){
        if(controller.signal.aborted)throw error;
        // Like the former catalog, try the provider's public metadata directly
        // if the Worker can't reach it. The browser still enforces CORS.
        const url=new URL('https://apiv2.monochrome.st/catalog/search/tracks');
        url.search=new URLSearchParams({q,limit:'16'});
        const response=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6000)])});
        if(!response.ok)throw new Error('public catalog unavailable');
        const raw=await response.json();
        if(!Array.isArray(raw.tracks))throw new Error('invalid public catalog');
        data={tracks:raw.tracks.slice(0,32).filter(row=>row&&row.playable!==false).map(row=>({id:row.trackId??row.id,title:row.title,artist:Array.isArray(row.artistNames)?row.artistNames.slice(0,5).filter(name=>typeof name==='string').join(', '):'',album:row.albumTitle,artwork:row.artwork}))};
      }
      if(!Array.isArray(data.tracks))throw new Error('catalog unavailable');
      if(controller.signal.aborted)return;
      const ids=new Set();
      for(const raw of data.tracks.slice(0,32)){
        if(!raw||typeof raw.id!=='string'||!/^(?:\d{1,25}|x:[A-Za-z0-9_-]{1,128})$/.test(raw.id)||ids.has(raw.id)||typeof raw.title!=='string'||!raw.title.trim())continue;
        ids.add(raw.id);
        const row={id:raw.id,title:raw.title.trim().slice(0,180),artist:typeof raw.artist==='string'?raw.artist.slice(0,240):'',album:typeof raw.album==='string'?raw.album.slice(0,180):'',artwork:typeof raw.artwork==='string'?raw.artwork:''};
        const li=document.createElement('li'),art=document.createElement('div'),info=document.createElement('div'),play=document.createElement('button');
        const title=document.createElement('strong'),detail=document.createElement('small');
        li.className='row provider-song';art.className='row-art';art.setAttribute('aria-hidden','true');art.textContent='♫';
        if(/^https:\/\/apiv2\.monochrome\.st\/default\/proxy\/mi\/[A-Za-z0-9_-]{1,1024}\.(?:jpe?g|png|webp)$/.test(row.artwork||'')){
          const image=new Image();image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.addEventListener('error',()=>image.remove(),{once:true});
          image.src=row.artwork;art.append(image);
        }
        title.textContent=row.title;detail.textContent=[row.artist,row.album].filter(Boolean).join(' · ');info.className='row-info';info.append(title,detail);
        play.type='button';play.className='mix-button';play.textContent='▶ Play';play.setAttribute('aria-label',`Play ${row.title} by ${row.artist}`);
        play.addEventListener('click',()=>playProviderSong(row,data.playbackSiteKey,play));
        li.append(art,info,play);providerResults.append(li);
        if(ids.size>=16)break;
      }
      providerStatus.textContent=ids.size?`${ids.size} results · Play downloads and saves the song automatically.`:'No songs matched your search.';
    }catch{if(!controller.signal.aborted)providerStatus.textContent='Song search is temporarily unavailable. Saved music still works.';}
  }
  async function playProviderSong(row,siteKey,button){
    if(providerBusy)return;
    providerBusy=true;button.disabled=true;
    const key=`monochrome/${row.id}`;
    try{
      let recording=savedRecordings(await window.CosmicSavedMusic.readPacks()).get(key);
      if(!recording){
        providerStatus.textContent=`Getting ${row.title}…`;
        const file=await window.CosmicMonochrome.download(row,siteKey,(bytes,total)=>{
          providerStatus.textContent=`Downloading ${row.title} · ${total?Math.min(100,Math.floor(bytes*100/total))+'%':(bytes/1048576).toFixed(1)+' MiB'}`;
        });
        await window.CosmicSavedMusic.saveFiles('Cosmic catalog',[file],undefined,{catalog:true});
        await player.refresh();
        recording=savedRecordings(player.state().packs).get(key);
      }
      if(!recording)throw new Error('The downloaded song could not be opened.');
      player.play(recording.pack,recording.index);
      providerStatus.textContent=`${row.title} is saved for offline playback.`;
    }catch(error){providerStatus.textContent=error.name==='QuotaExceededError'?'Not enough browser storage for this song.':error.name==='TypeError'?'The provider download could not be reached from this browser.':error.message;}
    finally{providerBusy=false;button.disabled=false;}
  }
  const importForm=byId('music-import-form');
  const importStatus=byId('music-import-status');
  const importSubmit=importForm.querySelector('button[type=submit]');
  importForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(importSubmit.disabled)return;
    importSubmit.disabled=true;
    try{
      await window.CosmicSavedMusic.saveFiles(importForm.elements.label.value,importForm.elements.tracks.files,(i,count)=>{
        importStatus.textContent=`Checking track ${i+1} of ${count}…`;
      });
      importForm.reset();
      const libraryView=views.find(button=>button.dataset.view==='library');
      libraryView.click();
      await player.refresh();
      importStatus.textContent='Saved on this device. Your imported tracks are ready to play offline.';
    }catch(error){
      importStatus.textContent=error.name==='QuotaExceededError'?'There is not enough browser storage for this pack.':error.message || 'Could not import the audio files.';
    }finally{importSubmit.disabled=false;}
  });
  search.addEventListener('keydown',event => { if(event.key === 'Escape' && search.value){event.preventDefault();search.value='';render();scheduleProviderSearch(true);} });
  previous.onclick = () => player.step(-1);
  next.onclick = () => player.step(1);
  toggle.onclick = player.toggle;
  seek.oninput = () => player.seek(Number(seek.value) / 1000 * audio.duration);
  volume.oninput = () => player.setVolume(Number(volume.value) / 100);
  if (!player.enabled()) volume.oninput();
  player.subscribe((state,type)=>{
    packs=state.packs;selected=state.selected;ready=state.mode==='ready';
    if (type==='library' || type==='init') {
      if (state.mode==='error') report('This browser could not open your saved music library.');
      else if (ready) {render();if(catalogAvailable&&!catalogBusy)renderCatalog();}
    }
    if (type==='track' || type==='init') {
      const {pack}=state;
      previous.disabled=!selected || selected.index===0;
      next.disabled=!selected || selected.index===pack?.tracks.length-1;
      toggle.disabled=!selected;
      byId('current-track').textContent=selected?.name || 'Nothing playing';
      byId('current-pack').textContent=selected && pack ? `${pack.name} · Track ${selected.index + 1} of ${pack.tracks.length}` : 'Choose a track to begin';
      if (view==='queue') render();
      markCurrent();
    }
    if(type==='playing' && selected && recent[0]!==selected.key) {
      recent=[selected.key,...recent.filter(id=>id!==selected.key)].slice(0,60);
      write('recent',recent);
      if(view==='recent') render();
    }
    if (state.failure) report(state.failure);
    volume.value=Math.round(audio.volume*100);
    updateTransport();
  });
  search.addEventListener('input',()=>{render();scheduleProviderSearch();});
  window.addEventListener('pageshow',player.refresh);
  window.addEventListener('focus',player.refresh);
  void player.refresh();
})();
