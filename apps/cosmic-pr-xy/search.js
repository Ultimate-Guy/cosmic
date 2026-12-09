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

async function browserReferenceSearch() {
  // The browser can reach a public reference feed even when the server-side
  // connection is refused. Do not forward a Cosmic session to the feed.
  const api = new URL('https://en.wikipedia.org/w/api.php');
  api.search = new URLSearchParams({action:'opensearch',search:query,namespace:'0',limit:'12',format:'json',origin:'*'});
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(api, {credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
    if (!response.ok) return;
    const [,titles,,links] = await response.json();
    if (Array.isArray(titles) && Array.isArray(links)) titles.slice(0,12).forEach((title,index)=>appendResult({title,url:links[index]}));
  } catch (_) {} finally { clearTimeout(timeout); }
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
    if (payload.scope !== 'external') {
      payload.results.forEach(appendResult);
      status.textContent = results.children.length
        ? (payload.scope === 'reference' ? 'Reference results. Use web search above for more.' : 'Web results')
        : 'No results found. Try another phrase or use web search above.';
      return;
    }
  } catch (_) {
    // The fallback is available immediately; it does not wait for a provider.
  } finally { clearTimeout(timeout); }
  status.textContent = 'In-app results are unavailable right now. Use the web search above.';
  await browserReferenceSearch();
  if (results.children.length) status.textContent = 'Reference results. Use web search above for more.';
}
void search();
