'use strict';

const zlib = require('node:zlib');

/**
 * A 5xx from a third-party game host or from one of Cosmic's dedicated
 * upstream-proxy routes is an external availability warning, not proof that
 * Cosmic's own assets/UI are broken. It must stay visible as inconclusive.
 *
 * A 503 from /gfiles/ is deliberately NOT classified as upstream: the Worker
 * uses that status when its required read token/configuration is missing.
 */
function isUpstreamProxyFailure(targetUrl, firstPartyOrigin, status) {
  const code = Number(status);
  if (!Number.isInteger(code) || code < 500 || code > 599) return false;

  let target;
  let firstParty;
  try {
    target = new URL(String(targetUrl));
    firstParty = new URL(String(firstPartyOrigin));
  } catch (_) {
    return false;
  }

  if (target.origin !== firstParty.origin) return true;

  const path = target.pathname.toLowerCase();
  if (
    path.startsWith('/ugs/') ||
    path.startsWith('/ugs-cdn/') ||
    path.startsWith('/ugs-repo/')
  ) return true;

  // /gfiles/ returns upstream GitHub HTTP 502 responses verbatim, but 503
  // means Cosmic's GFILES_READ_TOKEN/repository configuration is unavailable.
  const gfilesPrefixes = [
    '/gfiles/gfiles/',
    '/gfiles/gfiles2/',
    '/gfiles/gfiles3/',
    '/gfiles/gfiles4/',
    '/gfiles/gfiles5/'
  ];
  return code === 502 && gfilesPrefixes.some(prefix => path.startsWith(prefix));
}

const QUICK_BROWSER_REGRESSION_NAMES = ['2048', 'ballistic', 'blockysnakes', 'soccerbros', 'Basket Random'];

const FULL_BROWSER_REGRESSION_NAMES = [
  'Bee Swarm Simulator', 'Deadplate',
  "Friday Night Funkin': Vs. Dave and Bambi v3", '2048', 'ballistic', 'blockysnakes', 'unpkg', 'golfsunday',
  'goodbigtowertinysquare', 'googledino', 'pvz',
  'soccerbros', 'tailsskypatrol', '100in1nes',
  '0.5.2', 'Animal Arena', 'Level Devil', 'Polytrack', 's l o w r o a d s'
];

/**
 * Bound the number of live game pages opened by routine CI. A full browser
 * sweep is still available as a manual audit. Samples are spread through each
 * registry, while a small stable regression set is always exercised.
 */
function sampleBrowserGames(games, options = {}) {
  const localRegistry = options.localRegistry || 'pages/lessons/games.json';
  const importedRegistry = options.importedRegistry || 'pages/lessons/ugs-games.json';
  const fullAudit = options.fullAudit === true;
  const localSampleCount = Math.max(0, Number(options.localSampleCount ?? 4) || 0);
  const importedSampleCount = Math.max(0, Number(options.importedSampleCount ?? 4) || 0);
  const isExcluded = typeof options.isExcluded === 'function' ? options.isExcluded : () => false;
  const chosen = [];
  const seen = new Set();
  const add = game => {
    if (!game || isExcluded(game) || seen.has(game.name)) return;
    seen.add(game.name);
    chosen.push(game);
  };
  const localGames = games.filter(game =>
    game.__registry === localRegistry ||
    (!game.source && String(game.path || '').startsWith('pages/lessons/'))
  );
  const importedGames = games.filter(game =>
    game.__registry === importedRegistry && !isExcluded(game)
  );
  // These imports are sampled during routine deploys; the full audit checks all.
  const gamesLibGames = importedGames.filter(game =>
    String(game.source || '').toLowerCase() === 'petezahgames'
  );

  if (fullAudit) {
    // Preserve the old exhaustive local-game and pinned-regression coverage.
    for (const game of localGames) add(game);
    for (const name of FULL_BROWSER_REGRESSION_NAMES) add(games.find(game => game.name === name));
  } else {
    for (const name of QUICK_BROWSER_REGRESSION_NAMES) add(games.find(game => game.name === name));
    addDistributed(localGames, localSampleCount, add, seen);
  }

  // A rotating live sample limits asset-heavy production launches. Omitting the
  // limit (or requesting a full audit) retains complete Games-lib coverage.
  const limit = Number(options.gamesLibSampleCount);
  if (fullAudit || options.gamesLibSampleCount == null || !Number.isFinite(limit)) {
    for (const game of gamesLibGames) add(game);
  } else if (gamesLibGames.length) {
    const count = Math.max(0, Math.min(gamesLibGames.length, Math.floor(limit)));
    const rotation = Math.max(0, Math.floor(Number(options.rotation) || 0));
    for (let i = 0; i < count; i++) add(gamesLibGames[(rotation * count + i) % gamesLibGames.length]);
  }
  const otherImportedGames = importedGames.filter(game =>
    String(game.source || '').toLowerCase() !== 'petezahgames'
  );
  const importedTarget = Math.min(otherImportedGames.length, importedSampleCount);
  const importedAlreadyChosen = otherImportedGames.filter(game => seen.has(game.name)).length;
  const importedRemaining = Math.max(0, importedTarget - importedAlreadyChosen);
  addDistributed(otherImportedGames.filter(game => !seen.has(game.name)), importedRemaining, add, seen);
  return chosen;
}

function addDistributed(items, count, add, seen) {
  const target = Math.min(items.length, Math.max(0, Math.floor(Number(count) || 0)));
  if (!target) return;
  for (let index = 0; index < target; index++) {
    const game = items[Math.floor(index * items.length / target)];
    if (game && !seen.has(game.name)) add(game);
  }
  // Duplicate names or earlier regression picks can leave a slot unfilled.
  if (items.filter(game => seen.has(game.name)).length < target) {
    for (const game of items) {
      if (items.filter(item => seen.has(item.name)).length >= target) break;
      add(game);
    }
  }
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Inspects a PNG screenshot buffer (8-bit RGB/RGBA/Grayscale) without external
 * image dependencies and returns pixel variance metrics to detect solid black
 * or completely blank frames.
 */
function analyzePngPixelVariance(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 33) {
    return { valid: false, reason: 'not-a-png' };
  }
  const sig = buffer.subarray(0, 8);
  if (!sig.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { valid: false, reason: 'invalid-png-signature' };
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buffer.length) break;
    if (type === 'IHDR' && length >= 13) {
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      bitDepth = buffer[dataStart + 8];
      colorType = buffer[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(buffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }
  const channelsMap = { 0: 1, 2: 3, 4: 2, 6: 4 };
  const bpp = channelsMap[colorType];
  if (!width || !height || bitDepth !== 8 || !bpp || !idatChunks.length) {
    return { valid: false, reason: 'unsupported-png-format' };
  }
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idatChunks));
  } catch (_) {
    return { valid: false, reason: 'png-inflate-failed' };
  }
  const stride = width * bpp;
  if (raw.length < height * (stride + 1)) {
    return { valid: false, reason: 'truncated-png-scanlines' };
  }
  const decoded = Buffer.allocUnsafe(height * stride);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    const outRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[rowStart + 1 + x];
      const left = x >= bpp ? decoded[outRow + x - bpp] : 0;
      const up = y > 0 ? decoded[prevRow + x] : 0;
      const upLeft = y > 0 && x >= bpp ? decoded[prevRow + x - bpp] : 0;
      if (filter === 0) decoded[outRow + x] = val;
      else if (filter === 1) decoded[outRow + x] = (val + left) & 0xff;
      else if (filter === 2) decoded[outRow + x] = (val + up) & 0xff;
      else if (filter === 3) decoded[outRow + x] = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) decoded[outRow + x] = (val + paethPredictor(left, up, upLeft)) & 0xff;
      else return { valid: false, reason: 'unknown-png-filter' };
    }
  }
  const stepX = Math.max(1, Math.floor(width / 32));
  const stepY = Math.max(1, Math.floor(height / 24));
  const buckets = new Map();
  let samples = 0;
  let dominantKey = '';
  let dominantCount = 0;
  let dominantRgb = [0, 0, 0];
  for (let y = Math.floor(stepY / 2); y < height; y += stepY) {
    for (let x = Math.floor(stepX / 2); x < width; x += stepX) {
      const idx = y * stride + x * bpp;
      const r = decoded[idx];
      const g = bpp >= 3 ? decoded[idx + 1] : r;
      const b = bpp >= 3 ? decoded[idx + 2] : r;
      const key = `${r >> 4},${g >> 4},${b >> 4}`;
      const count = (buckets.get(key) || 0) + 1;
      buckets.set(key, count);
      samples++;
      if (count > dominantCount) {
        dominantCount = count;
        dominantKey = key;
        dominantRgb = [r, g, b];
      }
    }
  }
  const dominantColorRatio = samples ? dominantCount / samples : 1;
  const isNearBlack = dominantRgb[0] <= 16 && dominantRgb[1] <= 16 && dominantRgb[2] <= 16;
  return {
    valid: true,
    width,
    height,
    samples,
    uniqueBuckets: buckets.size,
    dominantKey,
    dominantRgb,
    dominantColorRatio,
    isBlackScreen: dominantColorRatio >= 0.996 && isNearBlack,
    isSolidBlank: dominantColorRatio >= 0.998
  };
}

function isCriticalRuntimeAsset(url, resourceType) {
  const raw = String(url || '').trim();
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) return false;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (_) {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();
  if (
    pathname.endsWith('/favicon.ico') ||
    pathname.endsWith('/robots.txt') ||
    pathname.endsWith('/manifest.json') ||
    pathname.endsWith('/sw.js') ||
    pathname.endsWith('/poki-sdk.js')
  ) {
    return false;
  }
  // Ignore third-party ad/analytics/SDK networks intentionally blocked or absent
  if (/(?:googlesyndication|doubleclick|google-analytics|googletagmanager|adservice|pagead|gamedistribution|poki\.com|adinplay|crazygames\.com|gamemonetize|cloudflareinsights)/i.test(host)) {
    return false;
  }
  if (['script', 'document'].includes(String(resourceType || '').toLowerCase())) return true;
  return /\.(?:m?js|wasm|unityweb|data|pck|mem)(?:$|[?#])/i.test(pathname);
}

function isFirstPartyCriticalFailure(assetUrl, firstPartyOrigin, status) {
  if (!Number.isFinite(Number(status)) || Number(status) < 400) return false;
  if (isUpstreamProxyFailure(assetUrl, firstPartyOrigin, status)) return false;
  let parsed;
  let origin;
  try {
    parsed = new URL(String(assetUrl));
    origin = new URL(String(firstPartyOrigin));
  } catch (_) {
    return false;
  }
  if (parsed.origin !== origin.origin) return false;
  const pathname = parsed.pathname.toLowerCase();
  // Proxied third-party game dependencies under /ugs/, /ugs-cdn/, /ugs-repo/, /gfiles/
  // may contain optional upstream 404 assets (e.g., unused locales or legacy SDK calls).
  // Pinned Games-lib / Basket Random assets are checked separately; direct first-party
  // assets (pages/lessons, scripts/, etc.) must never 404 or 5xx.
  if (
    pathname.startsWith('/ugs/') ||
    pathname.startsWith('/ugs-cdn/') ||
    pathname.startsWith('/ugs-repo/') ||
    pathname.startsWith('/gfiles/')
  ) {
    return false;
  }
  return true;
}

// A game can navigate away from its initial launcher while these optional
// site controls are loading. Don't count that specific browser cancellation
// as a game runtime failure; HTTP errors and game asset failures still fail.
function isOptionalLauncherCancellation(assetUrl, firstPartyOrigin, resourceType, error) {
  if (resourceType !== 'script' || error !== 'net::ERR_ABORTED') return false;
  try {
    const asset = new URL(assetUrl);
    return asset.origin === new URL(firstPartyOrigin).origin &&
      ['/scripts/cosmic-site-exit.js', '/scripts/cosmic-music-popup.js'].includes(asset.pathname);
  } catch (_) { return false; }
}

module.exports = { isOptionalLauncherCancellation, isUpstreamProxyFailure, sampleBrowserGames, analyzePngPixelVariance, isCriticalRuntimeAsset, isFirstPartyCriticalFailure };
