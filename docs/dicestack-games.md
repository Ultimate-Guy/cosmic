# DiceStack games

The [DiceStack repository](https://github.com/ultimate-guy/dicestack) links to [its hosted launcher](https://dicestack88.github.io/launcher.html). `pages/lessons/dicestack-games.json` records direct hosted launch URLs, not game files. Cosmic's generated registry and search index include these entries, and Cosmic opens a registered game in the current tab as a top-level page, not inside an iframe. The original host serves the game document and assets; Cosmic does not copy them or run their scripts with access to Cosmic account data. Use the browser’s Back button to return; Cosmic shortcuts cannot run on another origin. Updates published at the same source URLs are visible without a Cosmic release; check the manifest when new games are added or launch URLs move.

Real Geometry Dash launches [the published Geometry Dash Webport](https://gd-webport.pages.dev/) documented by [Ultimate-Guy/Geometry-Dash-Webport](https://github.com/Ultimate-Guy/Geometry-Dash-Webport). Older Cosmic links to the DiceStack Geometry Dash entry also open that webport. The rest of the manifest includes Celeste, all 14 Minecraft entries from the current launcher, and the Resent and Precision clients from the legacy listings. Large WASM games can take time to load and may require a desktop browser. The unreachable Aero entry and Voltan's launcher (which reported that it could not connect to a configured game server) are not listed as working games. Native executables, social pages, network tests, and download pages are not game entries.

## Launch checks

The local Worker tests check all 18 catalog entries for top-level navigation, Entry gating, and no iframe fallback. The published launch documents also responded during review; that does not verify gameplay, online servers, large asset downloads, or support on every device. Tuff launches the published JS build directly because the WASM launch endpoint did not load in the live check. The file named `1.21.11-wasm.html` is identified as Eaglercraft 1.12 by its HTML and bundled launch setup, so Cosmic labels it Eagler 1.12.

## How updates reach Cosmic

| Entry | Source reference | What Cosmic actually opens |
| --- | --- | --- |
| Real Geometry Dash | [`Ultimate-Guy/Geometry-Dash-Webport`](https://github.com/Ultimate-Guy/Geometry-Dash-Webport) | The project’s documented public release at `gd-webport.pages.dev`. A successful production deployment for that hostname is recorded in the parent `Ale7208/Geometry-Dash-Webport` repository; no deployment from the Ultimate-Guy fork was verified. |
| Other DiceStack games | [`Ultimate-Guy/dicestack`](https://github.com/Ultimate-Guy/dicestack) | `dicestack88.github.io`, which GitHub Pages reports is served from the separate `dicestack88/dicestack88.github.io` repository. |

A release published to an existing launch URL is picked up on the next launch without deploying Cosmic. Editing either Ultimate-Guy repository is not, by itself, a publish to those hosts. To make fork pushes flow through automatically, connect each repository to its own publishing pipeline and use its verified stable production URL. Additions or moved launch paths still need an update to the Cosmic manifest; Cosmic does not execute newly pushed repository content on its own origin.

Both DiceStack Hollow Knight builds were removed from the catalog after black-screen reports.

The existing scheduled catalog audit now records the game and music source revisions alongside recorded publication revisions. It reports provenance; it does not publish these external repositories.
