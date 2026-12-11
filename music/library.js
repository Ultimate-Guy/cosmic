(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const search = document.getElementById('search');
  const list = document.getElementById('music-packs');
  const status = document.getElementById('library-status');
  const player = document.querySelector('.local-player');
  const title = document.getElementById('current-track');
  const packName = document.getElementById('current-pack');
  const audio = player.querySelector('audio');
  const previous = document.getElementById('previous-track');
  const next = document.getElementById('next-track');
  let packs = [], selected = null, source = '', epoch = 0, ready = false;
  const normalize = value => String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const report = text => { status.textContent = text; };
  function markCurrent() {
    for (const button of list.querySelectorAll('button[data-index]')) {
      const current = selected?.id === button.dataset.pack && selected?.index === Number(button.dataset.index);
      if (current) button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
  }
  function clear() {
    selected = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (source) URL.revokeObjectURL(source);
    source = '';
    player.hidden = true;
    markCurrent();
  }
  function play(pack, index) {
    const track = pack?.tracks[index];
    if (!(track?.blob instanceof Blob)) return;
    clear();
    selected = {id:pack.id,index};
    const url = source = URL.createObjectURL(track.blob);
    title.textContent = track.name;
    packName.textContent = `${pack.name} · Track ${index + 1} of ${pack.tracks.length}`;
    previous.disabled = index === 0;
    next.disabled = index === pack.tracks.length - 1;
    audio.src = url;
    player.hidden = false;
    markCurrent();
    audio.play().catch(error => {
      if (source !== url || error.name === 'AbortError') return;
      report(error.name === 'NotAllowedError' ? 'Press Play in the audio controls to start.' : 'This track could not be played.');
    });
  }
  function step(offset) {
    if (selected) play(packs.find(pack => pack.id === selected.id), selected.index + offset);
  }
  function render() {
    if (!ready) return;
    const query = normalize(search.value.trim());
    list.replaceChildren();
    let tracksShown = 0;
    for (const pack of packs) {
      const matchesPack = normalize(pack.name).includes(query);
      const tracks = document.createElement('ul');
      for (const [index,track] of pack.tracks.entries()) {
        if (!matchesPack && !normalize(track.name).includes(query)) continue;
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.pack = pack.id;
        button.dataset.index = index;
        button.textContent = track.name;
        button.addEventListener('click', () => play(pack,index));
        li.append(button);
        tracks.append(li);
        tracksShown++;
      }
      if (!tracks.childElementCount) continue;
      const section = document.createElement('section'), heading = document.createElement('h3');
      heading.textContent = pack.name;
      section.append(heading, tracks);
      list.append(section);
    }
    markCurrent();
    report(!packs.length ? 'No saved music yet. Add a pack in Cosmic Studio.' : !tracksShown ? 'No matching tracks or packs.' : `${tracksShown} ${tracksShown === 1 ? 'track' : 'tracks'}`);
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
  previous.onclick = () => step(-1);
  next.onclick = audio.onended = () => step(1);
  search.addEventListener('input',render);
  window.addEventListener('pagehide',clear);
  window.addEventListener('pageshow',refresh);
  window.addEventListener('focus',refresh);
  refresh();
})();
