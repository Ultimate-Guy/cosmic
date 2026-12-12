(() => {
  try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; }
  catch (_) { return; }
  const form = document.getElementById('search-form');
  const input = document.getElementById('search');
  const player = document.getElementById('music-player');
  const direct = document.getElementById('music-direct');
  const home = 'https://monochrome.st/';
  function show(url) {
    if (player.src !== url) player.src = url;
    direct.href = url;
  }
  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const query = input.value.trim();
    if (!query || /^\.{1,2}$/.test(query)) {
      input.setCustomValidity('Enter a song, artist, or album.');
      input.reportValidity();
      return;
    }
    show(home + 'search/' + encodeURIComponent(query.toWellFormed()));
  });
  document.getElementById('music-home').addEventListener('click', () => show(home));
  document.getElementById('music-recent').addEventListener('click', () => show(home + 'recent'));
  document.getElementById('music-unreleased').addEventListener('click', () => show(home + 'unreleased'));
  show(home);
})();
