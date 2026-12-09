# Offline game pack validation

The catalog is a list of **candidates**, not a list of individually verified offline games. Each pack is a snapshot made when installed. Dynamic loaders can hide dependencies from static discovery; some games need a server or have features that are unavailable offline. Building a pack successfully is not proof that it is playable. Test it without a connection before relying on it. Reinstall an existing pack while online to pick up changes to the pack builder; this does not promise to transfer game-owned saves.

## ULTRAKILL startup

The old web launcher pointed at the upstream `master` branch, which is no longer available. The launcher now uses the pinned web release via the Cosmic Worker asset route. It checks the download status and expected size of all six split files before starting Unity. Missing launcher files show a retry message rather than a black canvas, and the pack builder rejects a missing split file or framework. If you already installed an old pack, reconnect and launch it once from Offline Packs to refresh it; if that fails, reinstall it in Cosmic Studio while online.

Run **Cosmic PR release checks → Run workflow → ultrakill_live** on `master` to exercise the deployed game with WebGL in a disposable Chromium browser, then install and start a fresh pack with network access disabled. This tests rendering through startup, not a complete playthrough or the Piercer alternate fire.

## Derby investigation

Rocket Soccer Derby's UGS entry uses a legacy Unity loader, dynamically inserts a Poki SDK script, refers to a build manifest with spaces in its filename, and merges numbered files. Demolition Derby Crash Racing uses a similar loader and a build manifest whose data and code files live on an npm CDN. The old builder did not recognize the dynamic SDK reference and could miss the spaced manifest: in local Chromium both games stopped at their loading screen with a missing SDK `init` before the fixes.

The builder now recognizes SDK references in recursively discovered scripts, collects explicitly named legacy Unity manifests and files (including names with spaces), and rejects an installation when an explicit build manifest, Unity payload, merger part, or recognized split-ZIP part cannot be saved. Guessed assets remain optional: static analysis cannot establish whether every guessed URL is necessary. The same SDK shim is local to the offline pack and does not alter online games or contact the SDK.

In an isolated Chromium run, the actual source HTML and game assets were served from local copies of their GitHub/npm sources. With the network disabled after pack installation, Rocket Soccer Derby reached the practice match and control screen, and Demolition Derby Crash Racing reached career car selection. Blocky Demolition Derby (a different game) reached its main menu using its split ZIP assets. These observations do not establish complete playthroughs, save synchronization, physical Chromebook performance, real remote availability, the deployed Cosmic installation flow, or every game mode. Unity analytics and optional fonts attempted network requests while offline; the observed menus loaded without them.

Regression checks:

- `node scripts/test-cosmic-offline-packs.mjs` checks candidate filtering, split/missing files, spaced manifests and SDK discovery.
- With Playwright and Chromium installed, `node scripts/test-cosmic-offline-unity-browser.mjs` builds a **synthetic** split-loader pack and opens it offline through the real Command Center and service worker. The large parts are served from the pack cache.
- `node scripts/test-cosmic-offline-input-browser.mjs` and `node scripts/test-cosmic-offline-save-browser.mjs` test player input and one real game's save continuity respectively; they do not verify every game.

The source game assets used for the manual local investigation are not checked into Cosmic. No production site, account, leaderboard, or third-party API was used by those local tests.
