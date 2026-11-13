# Futurniture — Cosmic App

This app is adapted for Cosmic's static Worker hosting.

## Working features

- **Notes / Cosmic Browser:** responsive direct browser with tabs, address/search, back/forward/reload, Home, bookmarks, shortcuts, fullscreen, and an open-in-new-tab fallback. The browser UI is styled by `browser.css`. It loads sites directly in an iframe; sites that disallow embedding must be opened in a normal browser tab. It does not bypass site sign-ins, browser security, age gates, or content restrictions.
- **Tools:** Quick Calculator, Unit Converter, Focus Timer, and Word Counter are bundled in the local Tools catalog.
- **GN-Math:** loaded directly from jsDelivr.
- **Calculator:** uses Cosmic's existing AI endpoint with an educational prompt.
- **Account and cloud saves:** reuse Cosmic Cloud account sign-in, its owner-approved signup queue, and existing profile sync. No separate Futurniture account or cloud-save database is created.
- **Settings:** local preferences remain stored in this browser. Cosmic's optional Auto Privacy Cover can cover the visible page when it becomes hidden; it does not hide network activity or website-side information.

## Backend-dependent feature

- **Tutoring:** the original Matrix/Cinny server and room details were not included in the capture. The fallback page links to a Matrix client but does not claim to connect to the original room.
- The old Futurniture Notes rewrite-proxy endpoint remains disabled.
- No remote browsing relay is configured. The only `f.ayoni.net` reference in this repository is the original page's Open Graph canonical URL, not an API contract. A supported endpoint, request format, and security model are needed before a backend can be integrated.
- Futurniture's captured service-worker cleanup is disabled so it cannot unregister Cosmic's service worker.
- The captured package did not include KaTeX font files, so math typography falls back to system fonts.

Never put passwords or private API keys in this folder; static app files are public.
