# Cosmic Pr-xy

Cosmic Pr-xy is a standalone Cosmic app containing the multi-tab browser previously inside Futurniture's Notes section.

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

## Launch links

Build a link with `URL` and `searchParams.set('url', destination)` rather than interpolating the destination into the query string. The Cosmic Pr-xy app reads the destination on startup; a signed launch from Cosmic's root hands off to the app on the same origin. The launch uses the saved proxy option and the browser's existing `navigate → COSMIC_PRXY.navigateFrame → routeFrame` path. If the option can't open the requested URL, the active tab displays the destination and asks for a working route instead of making a direct request. Ordinary tabs retain their existing routing and fallback behavior. A launch tab does not automatically fall back to direct mode on reload, history navigation, or failed route checks.

## Cloudflare Wisp transport status

This checkout does **not** ship a BareMux, Epoxy, Scramjet, or Ultraviolet runtime. The current browser uses iframe adapters for external document providers and provider-hosted browser shells; it has no browser-side rewriter/transport slot that can accept a WebSocket URL. The separate Cloudflare Wisp relay is not an HTTP document provider or an iframe URL. It is deliberately not registered as a route, and no calls or credentials are sent to it. Existing defaults are unchanged.

The proposed relay permits `httpbin.org` and `neverssl.com`, on ports 80/443 only. Keep that policy enforced server-side. A browser connecting directly to the current shared-secret URL would expose the secret in its networking tools even if it came from a server environment variable. A future integration needs a compatible, isolated client runtime and an authenticated relay entry point that does not disclose the shared relay secret, with rate and abuse controls. Before enabling it, verify in a fresh browser that a controlled allowed-host page displays inside Cosmic, and test rejection of disallowed hosts/ports. The launch browser test uses a mocked existing document route; it is not a live Wisp test.
