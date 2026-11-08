'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { isUpstreamProxyFailure } = require('./cosmic-iframe-validation-utils.cjs');

const firstParty = 'https://cosmicv2.v75ultimate.workers.dev';

assert.equal(isUpstreamProxyFailure('https://third-party.example/game/index.html', firstParty, 502), true,
  'a third-party 502 is an upstream warning');
assert.equal(isUpstreamProxyFailure('https://third-party.example/game/index.html', firstParty, 503), true,
  'a third-party 503 is an upstream warning');
assert.equal(isUpstreamProxyFailure(firstParty + '/ugs/example.html', firstParty, 502), true,
  'the pinned source proxy exposes upstream 5xx responses');
assert.equal(isUpstreamProxyFailure(firstParty + '/ugs-cdn/gh/example/repo/index.html', firstParty, 504), true,
  'the CDN proxy exposes upstream 5xx responses');
assert.equal(isUpstreamProxyFailure(firstParty + '/ugs-repo/main/UGS-Files/example.html', firstParty, 503), true,
  'the repository proxy exposes upstream 5xx responses');
assert.equal(isUpstreamProxyFailure(firstParty + '/gfiles/gfiles2/example/index.html', firstParty, 502), true,
  'the gfiles proxy upstream 502 is an availability warning');
assert.equal(isUpstreamProxyFailure(firstParty + '/gfiles/gfiles2/example/index.html', firstParty, 503), false,
  'a gfiles 503 can mean Cosmic configuration is missing and remains a hard failure');
assert.equal(isUpstreamProxyFailure(firstParty + '/pages/lessons/index.html', firstParty, 502), false,
  'a normal first-party asset 502 remains a hard failure');
assert.equal(isUpstreamProxyFailure(firstParty + '/api/cosmic-profile', firstParty, 503), false,
  'a first-party API 503 remains a hard failure');
assert.equal(isUpstreamProxyFailure(firstParty + '/ugs/example.html', firstParty, 404), false,
  'a missing upstream source remains a hard failure');
assert.equal(isUpstreamProxyFailure('https://third-party.example/game/index.html', firstParty, 404), false,
  'a third-party 404 remains a hard failure');
assert.equal(isUpstreamProxyFailure('https://third-party.example/game/index.html', firstParty, 429), false,
  'rate limits are not silently reclassified as upstream 5xx warnings');

// Ensure the live validator consumes this classification and still fails on
// confirmed target failures and browser iframe failures.
const validator = fs.readFileSync('scripts/validate-game-iframes.mjs', 'utf8');
assert.ok(validator.includes('isUpstreamProxyFailure(url,GAME_ORIGIN,response.status)'));
assert.ok(validator.includes('const targetInconclusive = targetResults.filter(r => r.inconclusive && !r.excluded);'));
assert.ok(validator.includes('const targetFailures = targetResults.filter(r => !r.ok && !r.inconclusive);'));
assert.ok(validator.includes('if (targetFailures.length || browserFailures.length) process.exit(1);'));

console.log('Cosmic iframe validator upstream-failure classification tests passed.');
