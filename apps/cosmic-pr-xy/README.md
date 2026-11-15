# Cosmic Pr-xy

Cosmic Pr-xy is a standalone Cosmic app containing the multi-tab browser previously inside Futurniture's Notes section.

## Features

- Multi-tab browser with a 12-tab limit
- Address bar with web search
- Back, forward, reload, and home controls
- Saved bookmarks and quick shortcuts
- Fullscreen mode
- Four configurable proxy options with sequential endpoint failover
- Direct iframe mode when a proxy is unavailable

## Notes

This is a browser interface running inside Cosmic, not a standalone Chromium browser. At startup it checks the selected proxy and then tries the remaining options in order, saving the first reachable option. For the two S3-hosted HTML shells, browser CORS prevents inspection of the response, so the check can only confirm that the shell request completed; it cannot detect whether the shell successfully loaded its hash-target page. Proxy availability checks do not prove that a destination site will render, and no proxy can guarantee every site works or override a site's framing policy.

## Updating the S3 shells

The S3 URLs in Settings point to static website shells. The replacement shell source is in `s3-shell/`. To make those hosted URLs load the destination after `#`, upload both `s3-shell/index.html` and `s3-shell/target-shell.js` to each bucket prefix (`desynctutoring/` and `math/`), replacing the existing `index.html` and adding `target-shell.js`. This repository does not deploy or update those S3 objects automatically.

The shell reads the URL fragment and embeds that destination directly in an iframe; it is not a server-side proxy. Sites that disallow iframe embedding can still refuse to display.
