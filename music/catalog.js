(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const form = document.getElementById('catalog-form');
  const search = document.getElementById('search');
  const results = document.getElementById('catalog-results');
  const status = document.getElementById('catalog-status');
  const alternate = document.getElementById('catalog-alternate');
  const direct = document.getElementById('catalog-direct');
  let active;
  const official = 'https://monochrome.st/';
  function record(row) {
    const item = document.createElement('li');
    item.className = 'row';
    const icon = document.createElement('span');
    icon.className = 'row-art';
    icon.setAttribute('aria-hidden','true');
    icon.textContent = '♫';
    const label = document.createElement('div');
    label.className = 'track-meta';
    const title = document.createElement('strong');
    title.textContent = row.title;
    const artist = document.createElement('span');
    artist.textContent = [row.artist,row.explicit ? 'Explicit' : ''].filter(Boolean).join(' · ');
    label.append(title,artist);
    const link = document.createElement('a');
    link.className = 'track-open';
    link.href = new URL(`track/tracks/${row.id}`,official).href;
    link.rel = 'noreferrer';
    link.textContent = 'Open on Monochrome ↗';
    link.setAttribute('aria-label',`Open ${row.title} on Monochrome`);
    item.append(icon,label,link);
    return item;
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
    direct.href = new URL(`search/${encodeURIComponent(q.toWellFormed())}`,official).href;
    alternate.hidden = false;
    results.replaceChildren();
    results.setAttribute('aria-busy','true');
    status.textContent = 'Searching Monochrome…';
    const current = new URL(location.href);
    current.searchParams.set('q',q);
    history.replaceState(null,'',current);
    try {
      const url = new URL('../api/music/catalog',location.href);
      url.searchParams.set('q',q);
      const response = await fetch(url,{signal:controller.signal,credentials:'same-origin'});
      if (!response.ok) throw new Error('catalog-unavailable');
      const payload = await response.json();
      if (active !== controller) return;
      const tracks = Array.isArray(payload.tracks) ? payload.tracks.filter(row=>row && typeof row.id==='string' && /^\d{1,25}$/.test(row.id) && typeof row.title==='string') : [];
      results.replaceChildren(...tracks.map(record));
      status.textContent = tracks.length ? `${tracks.length} ${tracks.length===1?'track':'tracks'} found.` : 'No matching tracks. Try a different title or artist.';
    } catch {
      if (active === controller) status.textContent = 'The catalog could not be reached. You can search directly on Monochrome below.';
    } finally {
      if (active === controller) { results.removeAttribute('aria-busy');active = null; }
    }
  }
  search.addEventListener('input',()=>{
    search.setCustomValidity('');
    if (search.value.trim()) return;
    active?.abort();active = null;
    results.replaceChildren();results.removeAttribute('aria-busy');
    status.textContent = '';
    alternate.hidden = true;
    const url = new URL(location.href);url.searchParams.delete('q');history.replaceState(null,'',url);
  });
  form.addEventListener('submit',event=>{ event.preventDefault();void lookup(); });
  form.hidden = false;
  const initial = new URL(location.href).searchParams.get('q')?.trim().slice(0,120);
  if (initial) { search.value = initial;void lookup(); }
})();
