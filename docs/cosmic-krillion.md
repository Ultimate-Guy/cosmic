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

## Fact Dive: 500 total questions

Fact Dive adds 371 one-answer questions to the 129 existing open-answer prompts. Each seven-question dive favors different topics, uses a fresh set on replay, and explains every answer, including when the player chooses **Reveal answer** for no points. Accurate alternate names and compatible spellings are accepted; unlike the open-answer modes, unrelated similar-looking words are not treated as correct. The same logbook can track these discoveries, but none of them change Classic Daily, original bonus pools, or seeded friend challenges. The dataset is bundled with the game and runs offline.

`js/prompts-facts.js` combines 143 original clues across science, space, nature, literature, games, arts, and history with 118 element identifications and 110 capital questions. Reference points include [IUPAC’s periodic table](https://iupac.org/what-we-do/periodic-table-of-elements/), the [U.S. Census state-capital table](https://www.census.gov/library/publications/2010/compendia/statab/130ed/population.html), the [CIA World Factbook](https://www.cia.gov/the-world-factbook/), [NASA Solar System Exploration](https://science.nasa.gov/solar-system/), and [Smithsonian collections](https://www.si.edu/collections). Keep the first answer and ID stable once released; add alternative names after it. Counts and matching are tested separately from editorial fact checking.
