import assert from 'node:assert/strict';
import fs from 'node:fs';

for (const file of ['apps/cosmic-cloud-gaming/index.html', 'pages/lessons/poki-shell.html']) {
  const html = fs.readFileSync(file, 'utf8');
  const external = [...html.matchAll(/<a\b[^>]+href="(https?:\/\/[^" ]+)"[^>]*>/g)];
  assert.equal(external.length, 1, file);
  assert.equal(external[0][1], 'https://pepefelipe.org/');
  assert.match(external[0][0], /target="_blank"/);
  assert.match(external[0][0], /rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /<iframe\b|<select\b|next connection|toProxyOptionUrl/);
}
assert.doesNotMatch(fs.readFileSync('apps/cosmic-cloud-gaming/app.mjs', 'utf8'), /toProxyOptionUrl|location\.assign/);
console.log('Cloud Gaming and Unreliable Games point to one fixed provider without forwarding session data.');
