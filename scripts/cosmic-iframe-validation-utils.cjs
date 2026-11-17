'use strict';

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
  // Every new entry accepted from Ultimate-Guy/Games-lib is small enough to
  // validate directly. Keep these 31 source imports in routine browser CI so
  // "static-entry-assets-pass" is not mistaken for proof that they launch.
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

  // Runtime-check every accepted Games-lib import, then retain a bounded
  // distributed sample of the much larger remaining imported catalog.
  for (const game of gamesLibGames) add(game);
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

module.exports = { isUpstreamProxyFailure, sampleBrowserGames };
