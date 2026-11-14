# Futurniture — Cosmic App

This app is adapted for Cosmic's static Worker hosting.

## Working features

- **Notes / Cosmic Browser:** responsive browser with tabs, address/search, back/forward/reload, Home, bookmarks, shortcuts, fullscreen, and an open-in-new-tab fallback. The `https://cosmicpr0xy.v75ultimate.workers.dev` external proxy is configured by default and checked before proxy navigation is enabled. Users can change or clear it in Settings. Direct iframe browsing remains available when the proxy is unavailable; sites that block embedding can be opened in a new tab.
- **Tools:** Quick Calculator, Unit Converter, Focus Timer, and Word Counter are bundled in the local Tools catalog.
- **GN-Math:** loaded directly from jsDelivr.
- **Calculator:** uses Cosmic's existing AI endpoint with an educational prompt.
- **Account and cloud saves:** reuse Cosmic Cloud account sign-in, its owner-approved signup queue, and existing profile sync. No separate Futurniture account or cloud-save database is created.
- **Settings:** local preferences remain stored in this browser.

## Backend-dependent feature

- **Tutoring:** the original Matrix/Cinny server and room details were not included in the capture. The fallback page links to a Matrix client but does not claim to connect to the original room.
- The Notes proxy setting is stored locally as `cosmicNotesProxyBaseUrlV1`. A compatible HTTPS proxy base must provide CORS-enabled `GET /ok` (204), `GET /p/{base64url-target}/` for documents, and rewrite assets to `GET /raw/{base64url-target}/`. Futurniture verifies `/ok` and an encoded `https://example.com` document before enabling proxy navigation. The static app does not provide a proxy backend or bypass browser embedding restrictions; when the proxy is unavailable, Notes uses direct iframe navigation and offers an open-in-new-tab fallback.
- Futurniture's captured service-worker cleanup is disabled so it cannot unregister Cosmic's service worker.
- The captured package did not include KaTeX font files, so math typography falls back to system fonts.

Never put passwords or private API keys in this folder; static app files are public.
