# Targeted game-health evidence

Cosmic already runs a sampled browser/HTTP validator after deployment. It detects selected HTTP errors, missing assets, JavaScript errors and some blank frames; it also marks some upstream failures as inconclusive. The opt-in evidence mode adds screenshots and a minimal JSON index to that existing validator. It does not change the game, the catalog, user saves or live traffic schedules.

## Run a targeted check

Install `playwright-core`, provide Chromium in `CHROME_PATH`, and supply the Entry credentials in `COSMIC_ENTRY_ACCESS_CODE` and `COSMIC_ENTRY_OWNER_PASSWORD` through an appropriate secret store. Never put credentials into repository files or shared logs. Then, for example:

```sh
COSMIC_GAME_NAMES='["Drive Mad","2048"]' \
COSMIC_GAME_EVIDENCE_DIR='.cache/game-health/drive-and-2048' \
node scripts/validate-game-iframes.mjs
```

The names are case-insensitive **exact names from the two original game registries**, not Poki slugs or fuzzy searches. Duplicate records with the same name are all included. A missing or restricted name fails before an audit starts; named mode checks only the selected entries rather than opening the entire catalog. Without `COSMIC_GAME_NAMES`, existing sampling/full-target settings remain unchanged. Without `COSMIC_GAME_EVIDENCE_DIR`, no screenshots or evidence report are saved. A fresh report is written after browser checks; the directory should be unique per run so files from older runs are not mistaken for current evidence. It is not automatically uploaded or committed.

The report records game names, status, screenshot filenames and counts, but omits URLs and detailed error text because they can contain credentials. The existing validator's console output can contain diagnostic URLs, so treat logs as sensitive. Screenshots may contain third-party game content or other sensitive information; review them before sharing. Each game is opened in an isolated fresh browser context with an Entry session, not a real user's account or saved browser profile. The evidence directory is created with restrictive permissions where supported.

A screenshot or an HTTP response does **not** prove a game is playable or that progress saves correctly. A blank/opaque frame, external host restriction, or blocked third-party asset can also be inconclusive. Review screenshots, failed requests and console diagnostics, then manually exercise actual input and save/restore with disposable data before declaring a game healthy. Do not change an existing game's source or migrate saves merely because a test fails.
