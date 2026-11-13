# Futurniture — Cosmic App

This folder contains the standalone Vue app registered in `../apps.json`.

## Static edition

- The captured Vue interface and stylesheet are retained.
- `tools.json` is the local Tools catalog. Add local tool pages under `tools/<id>/index.html` and optional portraits at `tools/<id>/vert.jpg`.
- Notes is hidden because its server-side HTML/JavaScript rewriting proxy is not available here.
- Tutoring displays a local notice because the original Matrix chat service is not included.
- The AI Calculator, Futurniture account authentication, and Futurniture cloud saves require the original backend and return a clear unavailable response.
- Futurniture's captured service-worker cleanup was disabled so it cannot unregister Cosmic's service worker.
- KaTeX font-face declarations were removed because the captured package did not include those font files; math layout falls back to system fonts.

## Local tools catalog

The Vue bundle decodes `title`, `categories`, `searchTerms`, and optional `externalLink` using Base64 plus an XOR key of `doof`. The initial catalog is an empty array. Never put secrets or API keys in this directory because static files are public.
