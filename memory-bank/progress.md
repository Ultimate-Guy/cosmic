# Progress

## Done
- Analyzed entire repository structure and architecture
- Created `/workspaces/cosmic/.clinerules` — project architecture, key files, coding conventions
- Created `/workspaces/cosmic/memory-bank/` with `projectbrief.md`, `activeContext.md`, `progress.md`
- Cosmic Pr-xy proxy options configured to 7 working options: futurniture (Option 1), mnm (Option 2), ayoni (Option 3), angelfern (Option 4, YouTube), learnhive (Option 5, Discord Nitro), query (Option 6, proxy beautiful), cosmic (Option 7, proxy hosted url)
- Removed all non-working proxy options: cloudfront, rookclass, rookclassVirtual, azionMonster, azionDrive, azionDriveAlt, desync, math
- `notes-proxy-contract.mjs` — 7 options with notes-proxy/baked-route/query-proxy contracts; restored CORS→no-cors fallback in `verifyProxyOption`
- `index.html` — 7 proxy option buttons; bumped asset cache-buster to v15/v26
- `browser.css` — added angelfern/learnhive frame CSS selectors
- `notes-proxy-runtime.mjs` — startup no longer calls `checkAvailable()` (opens immediately in direct mode); `checkAvailable(true)` used by Test button for full failover
- `test-cosmic-prxy-option-order.mjs` — updated for 7 consecutive options
- `test-futurniture-notes.mjs` — updated for 7-option layout
- `cosmic-youtube-prxy-fallback.mjs` — fixed "All four" → "All three" error message
- All three test suites pass:
  - `test-cosmic-prxy-option-order.mjs` PASSED
  - `test-futurniture-notes.mjs` PASSED
  - `test-cosmic-youtube-embed-errors.mjs` PASSED

## In progress
- None

## Blocked
- None

## Upcoming
- Awaiting next task from user

## Notes
- Repo is clean on `master`, up to date with `origin/master`
- cosmic-pr-xy proxy contract: 7 options (futurniture, mnm, ayoni, angelfern, learnhive, query, cosmic)
- No code changes to worker.js were needed — proxy routing is entirely client-side
- Startup must NOT call `checkAvailable()` — it blocks the UI with network timeouts while all proxy options fail