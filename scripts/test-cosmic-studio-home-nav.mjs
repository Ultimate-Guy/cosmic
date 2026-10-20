import assert from 'node:assert/strict';
import fs from 'node:fs';

const studio = fs.readFileSync('cosmic-studio.html', 'utf8');
const header = studio.slice(studio.indexOf('<header>'), studio.indexOf('</header>') + '</header>'.length);

assert.ok(header.includes('id="studio-home-link"'), 'Studio header must provide a Home link');
assert.ok(header.includes('href="./index.html"'), 'Home link must resolve to the repository root on Cloudflare and /cosmic/ on GitHub Pages');
assert.ok(header.includes('aria-label="Return to Cosmic Home / Command Center"'), 'Home link must have an accessible, descriptive name');
assert.ok(header.indexOf('id="studio-home-link"') < header.indexOf('id="refresh"'), 'Home link should be in the visible header toolbar before Refresh');
assert.ok(studio.includes('.home-link:focus-visible'), 'Home link must have a visible keyboard focus indicator');
assert.ok(studio.includes('.home-link:hover,.home-link:focus-visible'), 'Home link must retain the Studio toolbar styling');
console.log('Cosmic Studio Home / Command Center navigation test passed.');
