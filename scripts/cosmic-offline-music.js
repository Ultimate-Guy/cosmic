(() => {
  'use strict';
  const DB_NAME = 'cosmic-offline-music-v1';
  const MiB = 1024 * 1024;
  const MAX_TRACKS = 24, MAX_FILE = 40 * MiB, MAX_PACK = 160 * MiB, MAX_PACKS = 50;
  const formats = {mp3:'audio/mpeg',m4a:'audio/mp4',aac:'audio/aac',wav:'audio/wav',ogg:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',weba:'audio/webm'};
  let dbPromise;
  function openDatabase() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('packs', {keyPath:'id'});
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => { dbPromise = null; throw error; });
    return dbPromise;
  }
  async function databaseAction(mode, action) {
    const db = await openDatabase();
    return new Promise((resolve,reject) => {
      const tx = db.transaction('packs', mode);
      const request = action(tx.objectStore('packs'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || request.error);
    });
  }
  function playableBlob(file, type) {
    const blob = new Blob([file], {type});
    return new Promise((resolve, reject) => {
      const sample = document.createElement('audio');
      const url = URL.createObjectURL(blob);
      const timer = setTimeout(() => finish(false), 5000);
      function finish(ok) {
        clearTimeout(timer);
        sample.onloadedmetadata = sample.onerror = null;
        sample.removeAttribute('src');
        sample.load();
        URL.revokeObjectURL(url);
        if (ok) resolve(blob); else reject(new Error(`This browser could not read “${file.name}”.`));
      }
      sample.preload = 'metadata';
      sample.onloadedmetadata = () => finish(Number.isFinite(sample.duration) && sample.duration > 0);
      sample.onerror = () => finish(false);
      sample.src = url;
    });
  }
  const bytes = size => `${(size/MiB).toFixed(1)} MB`;
  const button = (text, fn, primary=false) => {
    const el=document.createElement('button');
    el.type='button';el.className='cc-btn'+(primary?' primary':'');el.textContent=text;
    el.addEventListener('click',fn);
    return el;
  };
  function mount() {
    const root = document.getElementById('cc-music-packs-body');
    if (!root || root.dataset.ready) return;
    root.dataset.ready = '1';
    root.innerHTML = `<p>Save audio files you own or have permission to store. Packs stay in this browser and play without an internet connection. Apple Music and other streaming catalogs cannot be saved here.</p>
      <form class="cc-music-import"><label>Pack name <input class="cc-pack-search" name="label" maxlength="80" placeholder="My offline album" required></label><label>Audio files <input name="tracks" type="file" multiple accept=".mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.weba" required></label><button class="cc-btn primary" type="submit">Save Music Pack</button></form>
      <p role="status" class="cc-music-status"></p><div class="cc-music-player" hidden><strong></strong><label>Track <select aria-label="Track"></select></label><audio controls preload="metadata" aria-label="Offline music player"></audio></div><div class="cc-row cc-music-rows"></div>`;
    const form = root.querySelector('form'), status = root.querySelector('[role=status]'), rows = root.querySelector('.cc-music-rows');
    const player = root.querySelector('.cc-music-player'), audio = player.querySelector('audio'), select = player.querySelector('select');
    let packs=[], active=null, audioUrl='', loading=false;
    const report = message => { status.textContent = message; };
    function closePlayer() {
      active=null;audio.pause();audio.removeAttribute('src');audio.load();
      if(audioUrl)URL.revokeObjectURL(audioUrl);
      audioUrl='';player.hidden=true;
    }
    function play(index) {
      const track=active?.tracks[index];
      if(!track)return;
      audio.pause();
      if(audioUrl)URL.revokeObjectURL(audioUrl);
      audioUrl=URL.createObjectURL(track.blob);
      select.selectedIndex=index;
      audio.src=audioUrl;
      audio.play().catch(error=>{
        if(error.name==='NotAllowedError')report('Press Play in the audio controls to start.');
        else if(error.name!=='AbortError')report('This track could not play in this browser.');
      });
    }
    select.onchange = () => play(select.selectedIndex);
    audio.onended = () => { if(active && select.selectedIndex+1<active.tracks.length)play(select.selectedIndex+1); };
    audio.onerror = () => { if(active)report('This audio file could not be played.'); };
    window.addEventListener('pagehide', () => { if(active)closePlayer(); });
    window.addEventListener('cosmic-offline-game-opened', () => audio.pause());
    player.append(button('Close player',closePlayer));
    function showPack(pack) {
      active=pack;player.hidden=false;player.querySelector('strong').textContent=pack.name;
      select.replaceChildren(...pack.tracks.map(track=>{
        const option=document.createElement('option');option.textContent=track.name;return option;
      }));
      play(0);
    }
    async function refresh() {
      packs=(await databaseAction('readonly', store=>store.getAll())).sort((a,b)=>b.savedAt-a.savedAt);
      rows.replaceChildren();
      if(!packs.length){const empty=document.createElement('div');empty.className='cc-empty';empty.textContent='No offline music packs saved yet.';rows.append(empty);}
      for(const pack of packs){
        const card=document.createElement('article'), name=document.createElement('b'), detail=document.createElement('small');
        card.className='cc-item';name.textContent=pack.name;detail.textContent=`${pack.tracks.length} track${pack.tracks.length===1?'':'s'} · ${bytes(pack.bytes)}`;
        card.append(name,detail,button('Play',()=>showPack(pack),true),button('Remove',async()=>{
          if(!confirm(`Remove “${pack.name}” from this browser?`))return;
          try{await databaseAction('readwrite', store=>store.delete(pack.id));if(active?.id===pack.id)closePlayer();await refresh();report('Music pack removed.');}
          catch(_){report('Could not remove this music pack.');}
        }));
        rows.append(card);
      }
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(loading)return;
      const name=form.elements.label.value.trim(), files=Array.from(form.elements.tracks.files || []);
      if(!name||!files.length){report('Enter a pack name and choose audio files.');return;}
      const size=files.reduce((total,file)=>total+file.size,0);
      if(files.length>MAX_TRACKS||size>MAX_PACK||files.some(file=>!file.size||file.size>MAX_FILE)){
        report('Use 1–24 nonempty files, up to 40 MB each and 160 MB per pack.');return;
      }
      loading=true;
      const submit=form.querySelector('button[type=submit]');submit.disabled=true;
      try{
        if(await databaseAction('readonly', store=>store.count())>=MAX_PACKS)throw new Error('Remove an existing pack before saving more than 50 packs.');
        const tracks=[];
        for(const [i,file] of files.entries()){
          const ext=(file.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
          if(!Object.hasOwn(formats,ext))throw new Error(`Unsupported format: “${file.name}”.`);
          report(`Checking track ${i+1} of ${files.length}…`);
          tracks.push({name:file.name.slice(0,180),blob:await playableBlob(file,formats[ext])});
        }
        await databaseAction('readwrite', store=>store.add({id:crypto.randomUUID(), name, tracks, bytes:size, savedAt:Date.now()}));
        form.reset();await refresh();report('Music pack saved on this device.');
      }catch(error){report(error?.name==='QuotaExceededError'?'There is not enough browser storage for this pack.':error?.message || 'Could not save the music pack.');}
      finally{loading=false;submit.disabled=false;}
    });
    refresh().catch(()=>{form.querySelector('button[type=submit]').disabled=true;report('This browser does not allow offline music storage here.');});
  }
  mount();
  window.addEventListener('cosmic-command-center-rendered',mount);
})();
