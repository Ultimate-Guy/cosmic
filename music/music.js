(() => {
  const form = document.getElementById('search-form');
  const input = document.getElementById('search');
  input.addEventListener('input', () => input.setCustomValidity(''));
  form.addEventListener('submit', event => {
    const query = input.value.trim();
    if (!query || /^\.{1,2}$/.test(query)) {
      event.preventDefault();
      input.setCustomValidity('Enter a song, artist, or album.');
      input.reportValidity();
      return;
    }
    // Fixed official origin; the query is exactly one encoded path segment.
    form.action = 'https://monochrome.st/search/' + encodeURIComponent(query.toWellFormed());
    // GET form submissions can append an empty query string. It isn't needed
    // by Monochrome, which reads the search terms from the pathname.
  });
})();
