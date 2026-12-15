# Cosmic Pr-xy

This directory contains the legacy standalone browser previously inside Futurniture’s Notes section. The Cosmic Apps registry now uses the companion Worker through the existing app wrapper; see [Cosmic account relay integration](../../docs/cosmic-prxy-account-session.md).

## Features

- Multi-tab browser with a 12-tab limit
- Address bar with in-app search results and a new-tab web search fallback
- Back, forward, reload, and home controls
- Alt+Left/Right navigation and Ctrl/Command+R reload shortcuts
- Per-tab history for pages opened from Cosmic's address bar
- Docked Developer Tools with Elements, Console, and Network panels
- An element picker for same-origin embedded pages
- Saved bookmarks and quick shortcuts
- Fullscreen mode
- Configurable proxy routes with automatic failover for verified, target-aware document endpoints
- Direct iframe mode when a proxy is unavailable

## Notes

This is a browser interface running inside Cosmic, not a standalone Chromium browser. Option 9 opens a fixed preconfigured destination; Options 4–8 open entered addresses in five Xylora mirrors; Options 10 and 11 use path-based proxy routes (Option 11 is the default); Option 12 is an additional YouTube-sourced Xylora mirror tested with Example Domain in an anonymous browser. Option 13 uses the supplied Doge proxy origin and starts its service worker before attempting a routed document; its availability and compatibility are unverified in the user’s network. The Xylora routes are explicit choices, excluded from unrelated automatic failover; only the first mirror has been confirmed by the user on their network. Cosmic crops the provider toolbar but cannot inspect or control its cross-origin contents, guarantee that the connection/loading page is hidden, or verify the current destination or network policy. Typed search phrases open a local results page, independent of the selected proxy. When web results are unavailable it can show reference results, and a regular new-tab web search is always available. The proxy check requests a uniquely marked test document in the background, never in the browsing pane. It rejects unrelated placeholder pages rather than treating any HTTP 200 response as proof a route works. If the provider blocks CORS, it falls back to a no-CORS reachability request and labels the result unverified: browsers do not expose an opaque response's HTTP status or page content. Back and Forward cover address-bar navigations stored by Cosmic; cross-origin links followed inside a proxy cannot be observed by the parent app. Developer Tools can inspect the document or select elements only when browser same-origin rules permit access; Console and Network data from cross-origin pages are not exposed to the app. Cosmic YouTube playback errors use configured fallback routes for a YouTube embed; Shorts entries also provide a per-item proxy fallback. No proxy can override site or network restrictions.

**Test selected proxy** tests only the selected route. **Find a verified route** checks the document providers and uses one only if the response contains Cosmic’s test marker. Refract remains unavailable as a document provider; its public landing page is not a replacement for a verified routing contract.

## Updating the S3 shells

The optional replacement shell source is in `s3-shell/`. It can replace the existing Desync app page in the `desynctutoring/` and `math/` S3 prefixes if you control those buckets. This repository does not deploy or update those S3 objects automatically.

The shell reads the URL fragment and embeds that destination directly in an iframe; it is not a server-side proxy. Sites that disallow iframe embedding can still refuse to display.
