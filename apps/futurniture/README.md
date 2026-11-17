# Futurniture — Cosmic App

This app is adapted for Cosmic's static Worker hosting.

## Working features

- **Browser:** moved into the standalone Cosmic Pr-xy app. Futurniture now focuses on its study tools and account/settings features.
- **Tools:** Quick Calculator, Unit Converter, Focus Timer, and Word Counter are bundled in the local Tools catalog.
- **GN-Math:** loaded directly from jsDelivr.
- **Calculator:** uses Cosmic's existing AI endpoint with an educational prompt.
- **Account and cloud saves:** reuse Cosmic Cloud account sign-in, its owner-approved signup queue, and existing profile sync. No separate Futurniture account or cloud-save database is created.
- **Settings:** local preferences remain stored in this browser.

## Backend-dependent feature

- **Tutoring:** the original Matrix/Cinny server and room details were not included in the capture. The fallback page links to a Matrix client but does not claim to connect to the original room.
- Cosmic Pr-xy now owns browser navigation and proxy configuration. Futurniture no longer loads the browser or its proxy runtime.
- Futurniture's captured service-worker cleanup is disabled so it cannot unregister Cosmic's service worker.
- The captured package did not include KaTeX font files, so math typography falls back to system fonts.

Never put passwords or private API keys in this folder; static app files are public.


## Message of the Day

The original dismissible MOTD popup is restored. To publish a message, set the Cloudflare Worker text variable `FUTURNITURE_MOTD_HTML` to trusted HTML. The Worker serves it from `/api/motd`; when the variable is unset or empty, the endpoint returns 204 and no empty popup is shown.

Embedded website frames are sandboxed without popup permission. A website can navigate its current frame, but scripts inside it cannot create surprise tabs or take over the Cosmic page.
