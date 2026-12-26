# Game history and update dates

The owner command `/gamehistory` lists the current Cosmic Games catalog (including Unreliable Games) and active manual game imports. The timestamp is the first listing visible in the repository’s main-branch history, in UTC, not an original publication date or the latest upstream commit date. The evidence link opens the first listing’s commit. The source link points to the recorded code or the copy Cosmic hosts; an external listing is labeled separately. Historical manual imports did not store a timestamp, so they show “Not recorded.”

Production generates the owner-only data file from Git history after its catalog build. For a local build, use a full checkout and run `node scripts/build-game-catalog-history.mjs origin/master`. The generated JSON is not committed or published to the optional GitHub Pages mirror.

## Update card release evidence

Keep card copy short and user-facing. Use the UTC date the feature shipped, not the date the card was written or a change was first committed. These release references document the new batch:

| Date (UTC) | Cards | Release |
| --- | --- | --- |
| 2026-12-24 | Auto Save Cloud Storage; Auto Cloak opener and retry | [Production run](https://github.com/Ultimate-Guy/cosmic/actions/runs/51668990726) |
| 2026-12-23 | NoKrillion | [Production run](https://github.com/Ultimate-Guy/cosmic/actions/runs/51411932696) |
| 2026-12-20 | Offline pack refresh, playback reporting and mute controls | [Production run](https://github.com/Ultimate-Guy/cosmic/actions/runs/50648290542) |
| 2026-12-17 | Real Geometry Dash offline and YouTube handoff | [Geometry Dash rollout](https://github.com/Ultimate-Guy/cosmic/actions/runs/50178965476), [YouTube rollout](https://github.com/Ultimate-Guy/cosmic/actions/runs/50177909641) |
| 2026-12-14 | Offline Music library | [Release PR](https://github.com/Ultimate-Guy/cosmic/pull/251) |
| 2026-12-10 | Offline Packs page | [Release PR](https://github.com/Ultimate-Guy/cosmic/pull/216) |
| 2026-12-05 | Unreliable Games catalog | [Release PR](https://github.com/Ultimate-Guy/cosmic/pull/179) |
