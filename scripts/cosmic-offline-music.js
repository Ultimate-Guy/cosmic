(() => {
  'use strict';
  const DB_NAME = 'cosmic-offline-music-v1';
  const MiB = 1024 * 1024;
  const MAX_TRACKS = 24, MAX_FILE = 96 * MiB, MAX_PACK = 240 * MiB, MAX_PACKS = 50;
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
    root.innerHTML = `<p>Play music packs already saved in this browser. <a class="cc-btn" id="cc-music-studio" href="cosmic-studio.html#offline-music" hidden>Download in Cosmic Studio</a></p>
      <p role="status" class="cc-music-status"></p><div class="cc-music-player" hidden><strong></strong><label>Track <select aria-label="Track"></select></label><audio controls preload="metadata" aria-label="Offline music player"></audio></div><div class="cc-row cc-music-rows"></div>`;
    const status = root.querySelector('[role=status]'), rows = root.querySelector('.cc-music-rows');
    const studioLink = root.querySelector('#cc-music-studio');
    function updateStudioLink(){studioLink.hidden=navigator.onLine===false||document.documentElement.dataset.cosmicCachedOffline==='1'||window.__COSMIC_OFFLINE_MODE__===true;}
    updateStudioLink();
    for(const event of ['online','offline','cosmic-account-authenticated','cosmic-offline-command-center-ready'])window.addEventListener(event,updateStudioLink);
    const player = root.querySelector('.cc-music-player'), audio = player.querySelector('audio'), select = player.querySelector('select');
    let active=null, audioUrl='', refreshGeneration=0;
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
      const generation=++refreshGeneration;
      const packs=await readPacks();
      if(generation!==refreshGeneration)return;
      if(active&&!packs.some(pack=>pack.id===active.id))closePlayer();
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
    const load = () => refresh().catch(()=>report('This browser does not allow offline music storage here.'));
    load();
    for(const event of ['focus','pageshow','cosmic-saved-music-changed'])window.addEventListener(event,load);
  }
  async function readPacks(){
    return (await databaseAction('readonly',store=>store.getAll())).sort((a,b)=>b.savedAt-a.savedAt);
  }
  async function saveFiles(name, input, onProgress=()=>{}, {catalog=false}={}) {
    const files=Array.from(input || []);
    name=String(name || '').trim().slice(0,100);
    if(!name||!files.length)throw new Error('Enter a pack name and choose audio files.');
    const size=files.reduce((total,file)=>total+file.size,0);
    if(files.length>MAX_TRACKS||size>MAX_PACK||files.some(file=>!file.size||file.size>MAX_FILE)){
      throw new Error('Use 1–24 nonempty files, up to 96 MiB each and 240 MiB per pack.');
    }
    const tracks=[];
    for(const [i,file] of files.entries()){
      const ext=(file.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
      if(!Object.hasOwn(formats,ext))throw new Error(`Unsupported format: “${file.name}”.`);
      onProgress(i,files.length);
      tracks.push({name:file.name.slice(0,180),blob:await playableBlob(file,formats[ext]),...(file.cosmicSourceKey?{sourceKey:file.cosmicSourceKey}:{})});
    }
    if(catalog&&tracks.some(track=>!track.sourceKey))throw new Error('Missing catalog recording ID.');
    const pack={id:crypto.randomUUID(), name, tracks, bytes:size, savedAt:Date.now()};
    const db=await openDatabase();
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('packs','readwrite'), store=tx.objectStore('packs');
      let atLimit=false;
      // Serialize catalog deduplication with the write, including across tabs.
      if(catalog){
        const request=store.getAll();
        request.onsuccess=()=>{
          const existing=request.result;
          const keys=new Set(existing.flatMap(item=>item.tracks.map(track=>track.sourceKey)));
          const fresh=tracks.filter(track=>{
            if(keys.has(track.sourceKey))return false;
            keys.add(track.sourceKey);return true;
          });
          if(!fresh.length)return;
          const bytes=fresh.reduce((n,track)=>n+track.blob.size,0);
          const target=existing.find(item=>item.catalog===true&&item.tracks.length+fresh.length<=MAX_TRACKS&&item.bytes+bytes<=MAX_PACK);
          // Keep existing indices stable so playback history and favorites keep working.
          if(target)store.put({...target,tracks:[...target.tracks,...fresh],bytes:target.bytes+bytes});
          else if(existing.length<MAX_PACKS)store.add({...pack,catalog:true,tracks:fresh,bytes});
          else atLimit=true;
        };
      }else{
        const count=store.count();
        count.onsuccess=()=>{if(count.result<MAX_PACKS)store.add(pack);else atLimit=true;};
      }
      tx.oncomplete=()=>atLimit ? reject(new Error('Remove an existing pack before saving more than 50 packs.')) : resolve();
      tx.onabort=()=>reject(tx.error || new Error('Could not save this music pack.'));
    });
    window.dispatchEvent(new Event('cosmic-saved-music-changed'));
    return pack;
  }
  function mountInstaller(){
    const form=document.getElementById('studio-music-install');
    if(!form)return;
    const status=document.getElementById('studio-music-status'), rows=document.getElementById('studio-music-list');
    const progress=document.getElementById('music-pack-progress'),submit=form.querySelector('button[type=submit]');
    const report=message=>{status.textContent=message;};
    let loading=false;
    async function refresh(){
      const packs=await readPacks();
      rows.replaceChildren();
      if(!packs.length){const empty=document.createElement('div');empty.className='item muted';empty.textContent='No music packs installed yet.';rows.append(empty);}
      for(const pack of packs){
        const row=document.createElement('div');row.className='item';
        const title=document.createElement('strong');title.textContent=pack.name;
        const detail=document.createElement('small');detail.textContent=`${pack.tracks.length} track${pack.tracks.length===1?'':'s'} · ${bytes(pack.bytes)}`;
        row.append(title,detail);rows.append(row);
      }
    }
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(loading)return;
      const name=form.elements.label.value.trim(), files=Array.from(form.elements.tracks.files || []);
      loading=true;
      submit.disabled=true;progress.hidden=false;progress.max=files.length+1;progress.value=0;
      try{
        await saveFiles(name,files,(i,total)=>{
          report(`Checking track ${i+1} of ${total}…`);
          progress.value=i;
        });
        progress.value=progress.max;form.reset();report('Music pack saved on this device.');
        refresh().catch(()=>{});
      }catch(error){report(error?.name==='QuotaExceededError'?'There is not enough browser storage for this pack.':error?.message || 'Could not save the music pack.');}
      finally{loading=false;submit.disabled=false;progress.hidden=true;}
    });
    const load=()=>refresh().catch(()=>{submit.disabled=true;report('This browser does not allow offline music storage here.');});
    load();window.addEventListener('focus',load);
  }
  window.CosmicSavedMusic = Object.freeze({readPacks,saveFiles});
  mountInstaller();
  mount();
  window.addEventListener('cosmic-command-center-rendered',mount);
})();
