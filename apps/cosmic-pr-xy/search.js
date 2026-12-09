const query = (new URL(location.href).searchParams.get('q') || '').trim().slice(0, 180);
const status = document.getElementById('status');
const results = document.getElementById('results');
const webSearch = document.getElementById('web-search');

function appendResult(result) {
  let url;
  try { url = new URL(result.url); } catch (_) { return; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || !result.title) return;
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.href = url.href;
  link.textContent = result.title;
  const external = document.createElement('a');
  external.href = url.href;
  external.className = 'external';
  external.target = '_blank';
  external.rel = 'noopener noreferrer';
  external.textContent = 'Open in a new browser tab ↗';
  if (parent !== window) link.addEventListener('click', event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    parent.postMessage({type:'cosmic-prxy-search-result', url:url.href}, location.origin);
  });
  item.append(link, external);
  results.appendChild(item);
}

async function search() {
  if (!query) { status.textContent = 'Enter a search phrase in the address bar.'; webSearch.hidden = true; return; }
  document.title = `${query} · Search results`;
  document.getElementById('query').textContent = `Results for “${query}”`;
  const external = new URL('https://duckduckgo.com/');
  external.searchParams.set('q', query);
  webSearch.href = external.href;
  const api = new URL('/api/prxy/search', location.origin);
  api.searchParams.set('q', query);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9500);
  try {
    const response = await fetch(api, {cache:'no-store', signal:controller.signal});
    if (!response.ok) throw new Error('search-unavailable');
    const payload = await response.json();
    if (!payload.ok || !Array.isArray(payload.results)) throw new Error('search-unavailable');
    payload.results.forEach(appendResult);
    status.textContent = results.children.length
      ? (payload.scope === 'reference' ? 'Reference results. Use web search above for more.' : 'Web results')
      : 'No results found. Try another phrase or use web search above.';
  } catch (_) {
    status.textContent = 'Search results are unavailable right now. You can still open the web search above.';
  } finally { clearTimeout(timeout); }
}
void search();
