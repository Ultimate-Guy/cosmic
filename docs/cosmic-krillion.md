# Cosmic Krillion

Cosmic Krillion is the locally hosted trivia game at its original URL. Its save key, prompt and answer IDs, daily scores, accounts, and leaderboard protocol remain unchanged.

## Rules and compatibility

- **Classic Daily** and the original practice and bonus modes retain their existing four metres per point and penalties. Scores submitted to the existing leaderboard remain comparable; a perfect daily dive is 2,800 m.
- **Cosmic Dive** is a new unlimited, offline-playable mode: seven prompts, 25 seconds per prompt, no additional time penalty for incorrect guesses, and ten metres per point (7,000 m maximum). It is not sent to the classic daily leaderboard. Your discoveries still enter the existing logbook.
- The original 115-prompt daily V1 pool is frozen by ID. The expanded prompts are available in Cosmic Dive, practice packs (including the dedicated Cosmic discoveries pack), and other bonus modes, not in Classic Daily or the archive. This deliberately avoids changing existing and future shared daily selections on older clients. Moving expansions into a shared daily requires a coordinated version/rollout, not merely changing the bank length.
- Answer tiers are editorial estimates, not measured player popularity, and lists are not exhaustive. The older bank has not been fully fact-checked. The insect prompt now explicitly includes arachnids because the original accepted spider; the answer ID and historical results are preserved.
- The same original save key and catalog identity are retained. The local game uses versioned script and stylesheet URLs to avoid mixing older cached assets with this release; bump the asset version when changing them in a future release. Existing installed offline packs are snapshots; reinstall/update the pack to receive the new scripts and rules.
- The Cosmic game shell reserves space for its floating controls on narrow screens so they do not cover Krillion's own navigation.

## Maintaining the bank

`js/prompts-cosmic.js` contains 14 independently written prompts and 267 normalized answers, plus aliases. Each answer has a stable first alias, from which its saved ID is derived. Do not change or reuse existing IDs without a migration. Add independent, verifiable answers only; make prompt boundaries clear, avoid overlapping aliases/tiers, and label subjective tiers honestly. The tests validate aliases and daily scheduling, but cannot prove factual correctness of every answer.

Reference checks include the [National Park Service park list](https://www.nps.gov/aboutus/national-park-system.htm), [NASA's Jupiter moons](https://science.nasa.gov/jupiter/jupiter-moons/amalthea/), [USGS on Parícutin](https://volcanoes.usgs.gov/vsc/glossary/cinder_cone.html), [Australian Antarctic Program on penguins](https://www.antarctica.gov.au/magazine/issue-3-autumn-2002/feature/study-to-identify-places-important-for-birds/), and [Britannica on woodwinds](https://www.britannica.com/art/woodwind). These are factual references, not sources for copied game question lists.

Run `node scripts/test-cosmic-krillion.mjs` and, with Playwright and Chromium installed, `node scripts/test-cosmic-krillion-browser.mjs`, `node scripts/test-cosmic-krillion-launch-browser.mjs`, and `node scripts/test-cosmic-offline-save-browser.mjs`. The launcher test searches the real local catalog and plays inside the real shell on desktop and mobile with account services mocked. Browser tests block external leaderboard calls; they are not live backend or deployed-site verification.
