(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const byId = id => document.getElementById(id);
  const audio = document.querySelector('.player audio');
  const search = byId('search'), list = byId('music-packs'), status = byId('status');
  const previous = byId('previous-track'), next = byId('next-track'), toggle = byId('play');
  const seek = byId('seek'), favorite = byId('favorite'), volume = byId('volume');
  const views = [...document.querySelectorAll('[data-view]')];
  const viewNames = {library:'Saved music', favorites:'Favorites', recent:'Recently played', queue:'Queue', search:'Search results'};
  let packs = [], selected = null, source = '', epoch = 0, ready = false, view = 'library';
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
  const keyFor = (pack,index) => JSON.stringify([pack.id,index,pack.tracks[index].name]);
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
  function clear() {
    selected = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (source) URL.revokeObjectURL(source);
    source = '';
    previous.disabled = next.disabled = toggle.disabled = true;
    byId('current-track').textContent = 'Nothing playing';
    byId('current-pack').textContent = 'Choose a track to begin';
    updateTransport();
    markCurrent();
  }
  function start() {
    const url = source;
    audio.play().catch(error => {
      if (source !== url || error.name === 'AbortError') return;
      report(error.name === 'NotAllowedError' ? 'Press Play to start.' : 'This track could not be played.');
    });
  }
  function play(pack, index) {
    const track = pack?.tracks[index];
    if (!(track?.blob instanceof Blob)) return;
    clear();
    selected = {id:pack.id,index,key:keyFor(pack,index)};
    source = URL.createObjectURL(track.blob);
    byId('current-track').textContent = track.name;
    byId('current-pack').textContent = `${pack.name} · Track ${index + 1} of ${pack.tracks.length}`;
    previous.disabled = index === 0;
    next.disabled = index === pack.tracks.length - 1;
    toggle.disabled = false;
    audio.src = source;
    if (view === 'queue') render();
    markCurrent();
    start();
  }
  function step(offset) {
    if (selected) play(packs.find(pack => pack.id === selected.id), selected.index + offset);
  }
  function makeRow({pack,index,track}) {
    const row = document.createElement('div'), art = document.createElement('span');
    const text = document.createElement('div'), button = document.createElement('button'), detail = document.createElement('span');
    row.className = 'row'; art.className = 'row-art'; text.className = 'row-info';
    art.setAttribute('aria-hidden','true'); art.textContent = '♫';
    button.type = 'button'; button.className = 'track-name'; button.dataset.track = keyFor(pack,index); button.textContent = track.name;
    button.addEventListener('click', () => play(pack,index));
    detail.textContent = pack.name;
    text.append(button,detail); row.append(art,text);
    return row;
  }
  function render() {
    const query = normalize(search.value);
    const words = query ? query.split(' ') : [];
    const activeView = words.length ? 'search' : view;
    byId('library-title').textContent = viewNames[activeView];
    if (!ready) return;
    const matches = ({pack,track}) => {
      const terms = normalize(`${track.name} ${pack.name}`);
      return words.every(word => terms.includes(word));
    };
    const rows = packs.flatMap(pack => pack.tracks.map((track,index) => ({pack,index,track}))).filter(matches);
    const byKey = new Map(rows.map(row => [keyFor(row.pack,row.index),row]));
    list.replaceChildren();
    let shown = 0;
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
    const empty = {library:'No saved music yet. Add a pack in Cosmic Studio.', favorites:'Use the heart on the player to save a favorite.', recent:'Tracks you play will appear here.', queue:'Play a track to see what’s next in its pack.'};
    report(shown ? `${shown} ${shown === 1 ? 'track' : 'tracks'}` : !packs.length && activeView === 'search' ? empty.library : query ? 'No matching tracks or packs.' : empty[view]);
  }
  async function refresh() {
    const current = ++epoch;
    try {
      const saved = await window.CosmicSavedMusic.readPacks();
      if (current !== epoch) return;
      packs = saved.filter(pack => Array.isArray(pack.tracks) && pack.tracks.length);
      if (selected && !packs.some(pack => pack.id === selected.id)) clear();
      ready = true;
      render();
    } catch (_) {
      if (current === epoch && !ready) report('This browser could not open your saved music library.');
    }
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
  byId('search-form').onsubmit = event => { event.preventDefault(); render(); };
  search.addEventListener('keydown',event => { if(event.key === 'Escape' && search.value){event.preventDefault();search.value='';render();} });
  previous.onclick = () => step(-1);
  next.onclick = audio.onended = () => step(1);
  toggle.onclick = () => audio.paused ? start() : audio.pause();
  seek.oninput = () => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(seek.value) / 1000 * audio.duration; };
  volume.oninput = () => { audio.volume = Number(volume.value) / 100; };
  volume.oninput();
  for (const event of ['timeupdate','loadedmetadata','durationchange','play','pause','ended']) audio.addEventListener(event,updateTransport);
  audio.addEventListener('playing',() => {
    if (!selected || recent[0] === selected.key) return;
    recent = [selected.key,...recent.filter(id => id !== selected.key)].slice(0,60);
    write('recent',recent);
    if (view === 'recent') render();
  });
  search.addEventListener('input',render);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('focus',refresh);
  refresh();
})();
