# Poki games

`poki-games.json` is a discovery snapshot of the public English games sitemap, not a list of verified playable games. Run `python3 scripts/update-poki-catalog.py` from a network with access to Poki, then review the diff. Existing Cosmic and GitHub game files remain in place. Exact normalized name matches have their existing launch path preserved as an original-version fallback; ambiguous or differently named matches are not inferred.

The launcher uses the selected Cosmic Pr-xy option (or Option 6 if none is saved), and clips a desktop-sized proxy page to the game rectangle. A different Poki layout, ads, consent dialog, a proxy change, or a differently sized game can defeat that crop. The **Show full page** button exposes the original page when needed; another click restores the crop. The browser fullscreen button requires a user gesture and can be exited with Escape.

A cross-origin proxy shell does not expose game readiness or internal errors to Cosmic. A load event is not proof of gameplay. A readable explicit proxy failure triggers the matching original version (or an unavailable message if there is none); otherwise use **Retry**, another proxy option, or **Original version**. This does not change the proxy itself and makes no guarantee that every Poki game or route works.
