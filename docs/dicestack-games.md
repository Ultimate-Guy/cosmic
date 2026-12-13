# DiceStack games

The [DiceStack repository](https://github.com/ultimate-guy/dicestack) links to [its hosted launcher](https://dicestack88.github.io/launcher.html). `pages/lessons/dicestack-games.json` records direct hosted launch URLs, not game files. Cosmic's generated registry and search index include these entries, and Cosmic opens a registered game in the current tab as a top-level page, not inside an iframe. The game document and assets run on a separate origin without access to Cosmic account data. Use the browser’s Back button to return; Cosmic shortcuts cannot run on another origin. Updates published at the same source URLs are visible without a Cosmic release; check the manifest when new games are added or launch URLs move.

Real Geometry Dash launches [the published Geometry Dash Webport](https://gd-webport.pages.dev/) documented by [Ultimate-Guy/Geometry-Dash-Webport](https://github.com/Ultimate-Guy/Geometry-Dash-Webport). Older Cosmic links to the DiceStack Geometry Dash entry also open that webport. The rest of the manifest includes Celeste, all 14 Minecraft entries from the current launcher, and the Resent and Precision clients from the legacy listings. Large WASM games can take time to load and may require a desktop browser. The unreachable Aero entry and Voltan's launcher (which reported that it could not connect to a configured game server) are not listed as working games. Native executables, social pages, network tests, and download pages are not game entries.

## Launch checks

The local Worker tests check all 18 catalog entries for top-level navigation, Entry gating, and no iframe fallback. The published launch documents also responded during review; that does not verify gameplay, online servers, large asset downloads, or support on every device. Tuff launches the published JS build directly because the WASM launch endpoint did not load in the live check. The file named `1.21.11-wasm.html` is identified as Eaglercraft 1.12 by its HTML and bundled launch setup, so Cosmic labels it Eagler 1.12.

## How updates reach Cosmic

The shared **Sync game catalogs** workflow has a **sync-hosted-sources** task and a three-times-daily schedule (05:07, 13:07 and 21:07 UTC). It resolves and tests the owner forks' `main` commit SHAs before publishing. A release can also be pulled immediately by running that task. There is no source-repo push webhook; a push is picked up on the next sync.

- **Real Geometry Dash:** publishes the registered entry and service worker from `Ultimate-Guy/Geometry-Dash-Webport` on its own origin. Upstream WASM/assets referenced by the webport stay where the webport loads them from.
- **DiceStack:** publishes the supported launcher documents present in `Ultimate-Guy/dicestack` from an exact revision, streaming the original files and the Dylan LFS object without adding large binaries to Cosmic Git or Cloudflare static assets. Celeste, Modern, Tuff, and Resent are not in that fork, so those four still use their original deployments. Neither Hollow Knight build is available through the Cosmic source host.
- Publication checks a real launch document and Cosmic checks the pinned release inventory before switching from the registered fallback. No game is loaded inside a Cosmic iframe, and the publication Workers cannot access Cosmic accounts.

The weekly audit is separate from publication. New catalog entries and moved launch paths still need a manifest update. A reachable source document does not guarantee gameplay or any external multiplayer/asset service.
