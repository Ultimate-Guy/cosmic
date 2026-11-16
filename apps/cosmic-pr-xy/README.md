# Cosmic Pr-xy

Cosmic Pr-xy is a standalone Cosmic app containing the multi-tab browser previously inside Futurniture's Notes section.

## Features

- Multi-tab browser with a 12-tab limit
- Address bar with web search
- Back, forward, reload, and home controls
- Alt+Left/Right navigation and Ctrl/Command+R reload shortcuts
- Per-tab history for pages opened from Cosmic's address bar
- A page information inspector with document-title and same-origin access diagnostics
- An element picker for same-origin embedded pages
- Saved bookmarks and quick shortcuts
- Fullscreen mode
- Four configurable proxy options with sequential endpoint failover
- Direct iframe mode when a proxy is unavailable

## Notes

This is a browser interface running inside Cosmic, not a standalone Chromium browser. At startup it checks the selected proxy and then tries the remaining options in order, saving the first reachable option. Back and Forward cover address-bar navigations stored by Cosmic; cross-origin links followed inside a proxy cannot be observed by the parent app. The page inspector shows navigation and frame diagnostics. Its element picker is available only when browser same-origin rules allow access to the embedded document; it cannot inspect most proxied page contents. The Desync and Math S3 options load the Desync `/s` shell with an encoded destination URL. Because those pages are cross-origin, Cosmic cannot hide their controls directly; when Desync has no saved favorites, its 34px favorites row collapses, so Cosmic offsets the shell by 88px to hide the 38px tabs and 50px toolbar without cropping the destination page. This depends on the hosted shell keeping the same layout and favorites state. S3 availability checks can confirm only that the route is reachable, not that the destination will render. Cosmic YouTube playback errors load YouTube's single-video embed through Desync Option 1 inside the Cosmic player area; the full YouTube watch page is not used because YouTube blocks it from being framed. The YouTube player’s own fullscreen control remains available, and the Exit video button closes the proxy frame and returns to Cosmic. No proxy can override video-owner or network restrictions.

## Updating the S3 shells

The optional replacement shell source is in `s3-shell/`. It can replace the existing Desync app page in the `desynctutoring/` and `math/` S3 prefixes if you control those buckets. This repository does not deploy or update those S3 objects automatically.

The shell reads the URL fragment and embeds that destination directly in an iframe; it is not a server-side proxy. Sites that disallow iframe embedding can still refuse to display.
