# Cosmic Pr-xy

Cosmic Pr-xy is a standalone Cosmic app containing the multi-tab browser previously inside Futurniture's Notes section.

## Features

- Multi-tab browser with a 12-tab limit
- Address bar with web search
- Back, forward, reload, and home controls
- Alt+Left/Right navigation and Ctrl/Command+R reload shortcuts
- Per-tab history for pages opened from Cosmic's address bar
- Docked Developer Tools with Elements, Console, and Network panels
- An element picker for same-origin embedded pages
- Saved bookmarks and quick shortcuts
- Fullscreen mode
- Four configurable Notes proxy routes and ten legacy routes with sequential endpoint failover
- Direct iframe mode when a proxy is unavailable

## Notes

This is a browser interface running inside Cosmic, not a standalone Chromium browser. Options 1 and 2 use Notes document routes, Options 3 and 5 are fixed preconfigured destinations, and Options 6 and 7 use path-based proxy routes. Option 4 is the supplied fixed YouTube Music channel link, not the separate YouTube Music app or a general-purpose proxy; it ignores the typed destination. Both supplied S3 forms returned HTTP 403 AccessDenied in an anonymous check. The option is excluded from unrelated automatic fallback, and a browser-opaque response cannot establish that it works. Existing saved proxy IDs are preserved even though their visible numbers shifted.

The proxy check first requests a readable CORS response and rejects HTTP failures and recognizable `AccessDenied`/`NoSuchKey` pages. If the provider blocks CORS, it falls back to a no-CORS reachability request and labels the result unverified: browsers do not expose an opaque response's HTTP status or page content, so they cannot distinguish an opaque 403/404 from a successful page. Back and Forward cover address-bar navigations stored by Cosmic; cross-origin links followed inside a proxy cannot be observed by the parent app. Developer Tools can inspect the document or select elements only when browser same-origin rules permit access; Console and Network data from cross-origin pages are not exposed to the app. Cosmic YouTube playback errors use the configured fallback routes for a YouTube embed; Shorts entries also provide a per-item proxy fallback. No proxy can override site or network restrictions.

## Updating the S3 shells

The optional replacement shell source is in `s3-shell/`. It can replace the existing Desync app page in the `desynctutoring/` and `math/` S3 prefixes if you control those buckets. This repository does not deploy or update those S3 objects automatically.

The shell reads the URL fragment and embeds that destination directly in an iframe; it is not a server-side proxy. Sites that disallow iframe embedding can still refuse to display.
