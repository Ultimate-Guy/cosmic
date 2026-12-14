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
    event.preventDefault();render();
  };
  const catalogRows=byId('music-catalog-rows'), catalogStatus=byId('music-catalog-status'), catalogSave=byId('music-catalog-save');
  let recordings=[];
  function filterCatalog(query){
    const terms=query.split(' ').filter(Boolean);
    for(const row of catalogRows.children)row.hidden=!terms.every(term=>row.dataset.search.includes(term));
  }
  async function loadCatalog(){
    try{
      const response=await fetch('/api/music/library',{credentials:'same-origin',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('unavailable');
      const data=await response.json();
      if(!Array.isArray(data.tracks))throw new Error('unavailable');
      recordings=data.tracks.filter(row=>/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.id)&&/^[a-f0-9]{40}$/.test(row.version)&&/^(?:mp3|flac|wav|ogg|opus|m4a|aac|weba)$/.test(row.extension)&&Number.isSafeInteger(row.bytes)&&row.bytes>0&&row.bytes<=96*1024*1024);
      const saved=new Set((await window.CosmicSavedMusic.readPacks()).flatMap(pack=>pack.tracks.map(track=>track.sourceKey).filter(Boolean)));
      catalogRows.replaceChildren(...recordings.map(row=>{
        const li=document.createElement('li'),label=document.createElement('label'),input=document.createElement('input');
        li.className='row';li.dataset.search=normalize(`${row.title} ${row.artist}`);
        input.type='checkbox';input.value=row.id;
        input.disabled=saved.has(row.id+'/'+row.version);
        label.append(input,document.createTextNode(` ${row.title} — ${row.artist}${input.disabled?' (saved)':''}`));
        const credit=document.createElement('small');credit.textContent=`${row.license} · ${row.credit}`;
        li.append(label,credit);return li;
      }));
      filterCatalog(normalize(search.value));
      catalogSave.hidden=!recordings.length;
      catalogStatus.textContent=recordings.length?`${recordings.length} recording${recordings.length===1?'':'s'} available.`:'No recordings have been published yet. You can still import audio files below.';
    }catch{catalogStatus.textContent='The catalog is unavailable. Your saved music still works.';}
  }
  catalogSave.addEventListener('click',async()=>{
    if(catalogSave.disabled)return;
    const selectedIds=new Set(Array.from(catalogRows.querySelectorAll('input:checked:not(:disabled)'),input=>input.value));
    const selection=recordings.filter(row=>selectedIds.has(row.id));
    if(!selection.length){catalogStatus.textContent='Select at least one recording.';return;}
    if(selection.length>24||selection.reduce((n,row)=>n+row.bytes,0)>240*1024*1024){catalogStatus.textContent='Select up to 24 tracks and 240 MiB per pack.';return;}
    catalogSave.disabled=true;
    try{
      const files=[];
      for(const row of selection){
        catalogStatus.textContent=`Downloading ${files.length+1} of ${selection.length}: ${row.title}…`;
        const response=await fetch(`/api/music/recording/${row.id}/${row.version}`,{credentials:'same-origin',signal:AbortSignal.timeout(90000)});
        if(!response.ok||Number(response.headers.get('Content-Length'))!==row.bytes)throw new Error(`Could not download ${row.title}.`);
        const blob=await response.blob();
        if(blob.size!==row.bytes)throw new Error(`The download for ${row.title} was incomplete.`);
        const file=new File([blob],`${row.artist} - ${row.title}.${row.extension}`,{type:blob.type});
        Object.defineProperty(file,'cosmicSourceKey',{value:row.id+'/'+row.version});files.push(file);
      }
      await window.CosmicSavedMusic.saveFiles('Cosmic catalog',files,(i,total)=>{catalogStatus.textContent=`Checking track ${i+1} of ${total}…`;});
      await player.refresh();
      await loadCatalog();
      catalogStatus.textContent=`Saved ${files.length} track${files.length===1?'':'s'} for offline playback.`;
    }catch(error){catalogStatus.textContent=error.name==='QuotaExceededError'?'Not enough browser storage for these tracks.':error.message || 'Download could not be completed.';}
    finally{catalogSave.disabled=false;}
  });
  void loadCatalog();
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
  search.addEventListener('keydown',event => { if(event.key === 'Escape' && search.value){event.preventDefault();search.value='';render();} });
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
      else if (ready) render();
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
  search.addEventListener('input',render);
  window.addEventListener('pageshow',player.refresh);
  window.addEventListener('focus',player.refresh);
  void player.refresh();
})();
