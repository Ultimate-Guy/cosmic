// Opt-in smoke check: exercise the real search handler against Apple, without
// credentials or consuming full audio. This does not verify subscriber playback.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const worker = await fs.readFile('worker.js', 'utf8');
const start = worker.indexOf('const COSMIC_MUSIC_INSTANCES =');
const end = worker.indexOf('\nexport default {', start);
assert.ok(start > 0 && end > start);
const handle = vm.runInNewContext(worker.slice(start, end) + ';handleCosmicMusic', {
  URL, URLSearchParams, Response, TextDecoder, Uint8Array, AbortController, setTimeout, clearTimeout,
  hasValidEntrySession: async () => true,
  fetch: (target, options) => {
    assert.equal(new URL(target).origin, 'https://itunes.apple.com');
    return fetch(target, options);
  },
});
const providers = [['Billie Jean', 'Michael Jackson'], ['Rolling in the Deep', 'Adele'], ['Blinding Lights', 'The Weeknd']];
for (const [title, artist] of providers) {
  const url = new URL('https://cosmic.test/api/music/originals');
  const request = new Request(url, {method: 'POST', headers: {'CF-Connecting-IP': '192.0.2.1'}, body: JSON.stringify({query: `${title} ${artist}`})});
  const response = await handle(request, {MUSIC_RATE_LIMITER: {limit: async () => ({success: true})}}, url);
  assert.equal(response.status, 200, `live catalog search for ${title}`);
  const {tracks} = await response.json();
  const match = tracks.find(track => track.title.toLowerCase() === title.toLowerCase() && track.artist.toLowerCase() === artist.toLowerCase());
  assert.ok(match, `expected exact catalog match for ${title} by ${artist}`);
  const embed = await fetch(`https://embed.music.apple.com${match.path}?i=${match.trackId}`, {redirect: 'manual', signal: AbortSignal.timeout(10000)});
  assert.equal(embed.status, 200, `official embed returned a document for ${title}`);
  assert.match(embed.headers.get('Content-Type') || '', /text\/html/i);
  await embed.body?.cancel();
  console.log(`Verified live Apple catalog match and embed response: ${title} — ${artist}`);
}
