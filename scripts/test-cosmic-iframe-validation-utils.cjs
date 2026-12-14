'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { isOptionalLauncherCancellation, isUpstreamProxyFailure, sampleBrowserGames, analyzePngPixelVariance, isCriticalRuntimeAsset, isFirstPartyCriticalFailure } = require('./cosmic-iframe-validation-utils.cjs');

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
assert.ok(validator.includes('Basket Random Construct canvas did not become a visible game surface'),
  'Basket Random browser validation requires its visible Construct canvas');
assert.ok(validator.includes('isBasketRandomAssetUrl'),
  'Basket Random browser validation captures broken requests to pinned Games-lib assets');
assert.ok(validator.includes('const targetInconclusive = targetResults.filter(r => r.inconclusive && !r.excluded);'));
assert.ok(validator.includes('const targetFailures = targetResults.filter(r => !r.ok && !r.inconclusive);'));
assert.ok(validator.includes('if (targetFailures.length || browserFailures.length) process.exit(1);'));
const validationUtilsSource = fs.readFileSync('scripts/cosmic-iframe-validation-utils.cjs', 'utf8');
assert.ok(validationUtilsSource.includes("'Bee Swarm Simulator', 'Deadplate'"),
  'Deadplate remains included in the explicit full browser audit');

const localRegistry = 'pages/lessons/games.json';
const importedRegistry = 'pages/lessons/ugs-games.json';
const synthetic = [
  {name:'2048',__registry:importedRegistry},
  {name:'ballistic',__registry:importedRegistry},
  {name:'blockysnakes',__registry:importedRegistry},
  {name:'soccerbros',__registry:importedRegistry},
  {name:'Basket Random',__registry:localRegistry},
  {name:'Local A',__registry:localRegistry},
  {name:'Local B',__registry:localRegistry},
  {name:'Local C',__registry:localRegistry},
  {name:'Local D',__registry:localRegistry},
  {name:'Local E',__registry:localRegistry},
  {name:'Deadplate',__registry:importedRegistry}
];
const routineSample = sampleBrowserGames(synthetic,{
  fullAudit:false,localRegistry,importedRegistry,localSampleCount:2,importedSampleCount:2
});
assert.ok(routineSample.length <= 8,'routine browser sample stays bounded');
assert.ok(['2048','ballistic','blockysnakes','soccerbros','Basket Random'].every(name=>routineSample.some(game=>game.name===name)),
  'routine browser sample keeps its critical smoke set, including the Games-lib Basket Random integration');
assert.ok(!routineSample.some(game=>game.name==='Deadplate'),
  'asset-heavy Deadplate is reserved for the explicitly requested full audit');
assert.ok(routineSample.filter(game=>game.__registry===localRegistry).length <= 3,
  'routine local browser sample respects its configured bound plus one pinned local regression');
assert.ok(routineSample.filter(game=>game.__registry===importedRegistry).length <= 4,
  'routine imported browser sample respects its configured bound');

const gamesLibSynthetic = Array.from({length:31},(_,index)=>({
  name:'Games-lib Runtime '+(index+1),
  source:'PeteZahGames',
  __registry:importedRegistry
}));
const gamesLibSample = sampleBrowserGames([...synthetic,...gamesLibSynthetic],{
  fullAudit:false,localRegistry,importedRegistry,localSampleCount:2,importedSampleCount:2
});
assert.ok(gamesLibSynthetic.every(game=>gamesLibSample.includes(game)),
  'routine browser validation must launch every accepted Games-lib import');
assert.equal(gamesLibSample.length,routineSample.length+gamesLibSynthetic.length,
  'Games-lib runtime coverage must not displace the bounded sample of other imported sources');


const rotated = n => sampleBrowserGames([...synthetic,...gamesLibSynthetic],{
  fullAudit:false,localRegistry,importedRegistry,localSampleCount:2,importedSampleCount:2,
  gamesLibSampleCount:3,rotation:n
});
assert.equal(rotated(0).filter(g=>gamesLibSynthetic.includes(g)).length,3);
assert.ok(gamesLibSynthetic.every(g=>Array.from({length:11},(_,i)=>rotated(i)).some(sample=>sample.includes(g))),
  'rotating three imports eventually exercises every Games-lib entry');
assert.ok(gamesLibSynthetic.every(g=>sampleBrowserGames([...synthetic,...gamesLibSynthetic],{
  fullAudit:true,localRegistry,importedRegistry,gamesLibSampleCount:3
}).includes(g)), 'full audit ignores the routine limit');

const fullSample = sampleBrowserGames(synthetic,{
  fullAudit:true,localRegistry,importedRegistry,localSampleCount:2,importedSampleCount:2
});
assert.ok(fullSample.some(game=>game.name==='Deadplate'),
  'manual full browser audit retains the heavy Deadplate regression check');
assert.ok(synthetic.filter(game=>game.__registry===localRegistry).every(game=>fullSample.includes(game)),
  'manual full browser audit still covers every local game');

const workflow = fs.readFileSync('.github/workflows/static.yml','utf8');
assert.ok(workflow.includes("COSMIC_TARGET_SAMPLE: \${{ github.event_name == 'workflow_dispatch' && inputs.full_catalog_audit && '0' || '30' }}"),
  'routine deployments sample target checks instead of scanning all 3,186 catalog entries');
assert.ok(workflow.includes('full_catalog_audit:') && workflow.includes('COSMIC_FULL_BROWSER_AUDIT:'),
  'full catalog and browser audits remain explicitly available by manual dispatch');


// Regressions found by the live browser sweep:
// 8 Ball Classic has an external <base href>, so Cosmic runtime scripts must
// use absolute first-party URLs instead of resolving against the game CDN.
const ballClassic = fs.readFileSync('pages/lessons/8 Ball Classic/index.html', 'utf8');
assert.ok(ballClassic.includes('script.src = new URL(root + file, location.origin).href;'),
  '8 Ball Classic runtime scripts resolve against the Cosmic origin despite its external base href');

// Smash Karts embeds its Unity HTML in a document.write string. Literal source
// line breaks inside that double-quoted JavaScript string made the page fail
// at parse time before its Unity loader could start.
const smashKarts = fs.readFileSync('pages/lessons/Smash Karts (May not work at school)/index.html', 'utf8');
const writeStart = smashKarts.indexOf('document.write("');
const writeValueStart = writeStart + 'document.write("'.length;
const writeEnd = smashKarts.indexOf('");' + String.fromCharCode(10) + 'document.close()', writeValueStart);
assert.ok(writeStart >= 0 && writeEnd > writeValueStart,
  'Smash Karts embedded HTML document.write call remains present');

// Verify PNG black-screen / blank-frame detector and critical runtime asset classifier
const zlib = require('node:zlib');
function makePng(width, height, pixelFn) {
  function crc32(buf) {
    let crc = 0xffffffff;
    for (const byte of buf) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      const p = row + 1 + x * 4;
      raw[p] = r; raw[p + 1] = g; raw[p + 2] = b; raw[p + 3] = a;
    }
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const blackPng = makePng(64, 48, () => [0, 0, 0, 255]);
const blackCheck = analyzePngPixelVariance(blackPng);
assert.equal(blackCheck.valid, true);
assert.equal(blackCheck.isBlackScreen, true, 'solid black PNG must be flagged as black screen');
assert.equal(blackCheck.isSolidBlank, true);

const gamePng = makePng(64, 48, (x, y) => (x > 20 && x < 44 && y > 12 && y < 36) ? [45, 204, 255, 255] : [6, 16, 26, 255]);
const gameCheck = analyzePngPixelVariance(gamePng);
assert.equal(gameCheck.valid, true);
assert.equal(gameCheck.isBlackScreen, false, 'rendered game UI over dark background must pass');
assert.equal(gameCheck.isSolidBlank, false);

assert.equal(isOptionalLauncherCancellation(firstParty+'/scripts/cosmic-site-exit.js?v=2', firstParty, 'script', 'net::ERR_ABORTED'), true);
assert.equal(isOptionalLauncherCancellation(firstParty+'/scripts/cosmic-music-popup.js?v=4', firstParty, 'script', 'net::ERR_ABORTED'), true);
assert.equal(isOptionalLauncherCancellation(firstParty+'/scripts/cosmic-site-exit.js', firstParty, 'script', 'net::ERR_CONNECTION_RESET'), false);
assert.equal(isOptionalLauncherCancellation(firstParty+'/pages/lessons/2048/main.js', firstParty, 'script', 'net::ERR_ABORTED'), false);
assert.equal(isOptionalLauncherCancellation('https://cdn.example.com/scripts/cosmic-site-exit.js', firstParty, 'script', 'net::ERR_ABORTED'), false);
assert.equal(isCriticalRuntimeAsset('https://cosmicv2.v75ultimate.workers.dev/main.wasm', 'fetch'), true);
assert.equal(isCriticalRuntimeAsset('https://cosmicv2.v75ultimate.workers.dev/favicon.ico', 'other'), false);
assert.equal(isCriticalRuntimeAsset('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js', 'script'), false);
assert.equal(isFirstPartyCriticalFailure('https://cosmicv2.v75ultimate.workers.dev/pages/lessons/2048/main.js', firstParty, 404), true);
assert.equal(isFirstPartyCriticalFailure('https://cosmicv2.v75ultimate.workers.dev/ugs/optional.js', firstParty, 404), false);
assert.equal(isFirstPartyCriticalFailure('https://cdn.example.com/optional.js', firstParty, 404), false);
const embeddedHtmlLiteral = smashKarts.slice(writeValueStart, writeEnd);
assert.ok(!/[\r\n]/.test(embeddedHtmlLiteral),
  'Smash Karts document.write string contains escaped, not literal, line terminators');
new Function('document', smashKarts.slice(writeStart, writeEnd + 3));

console.log('Cosmic iframe validator and game-source regression tests passed.');
