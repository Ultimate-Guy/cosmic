# Actions workflow consolidation

There are three workflow files:

- `validate-cosmic-pr.yml`: PR release checks, unchanged trigger and job names, plus its existing manual Music diagnostic.
- `static.yml`: production deployment, live/backup validation and moderation update.
- `sync-games.yml`: game source synchronization and the weekly catalog audit.

## Routing

| Event | Jobs that start |
| --- | --- |
| Push to `master` (other than `.gitignore`-only) | Cloudflare Worker deploy followed by static/API, sampled game and live UI checks; optional Pages mirror (only if a Pages site exists and the repository is public); importer/blocklist writers only if their watched source files changed and the build succeeded. Deploy also runs catalog integrity checks. |
| 04:13 UTC daily | Cosmic Games/GN-Math sync |
| 04:31 UTC daily | PeteZah sync |
| 04:51 UTC daily | Rivals sync |
| 07:17 UTC Sunday | static catalog audit |
| 07:43 UTC daily | backup, live API, sampled browser and iframe validation |

Scheduled jobs run only while `Ultimate-Guy/cosmic` is public. Private mode skips all scheduled runner jobs; use manual tasks to run maintenance. GitHub can delay or skip scheduled runs. The push router compares the exact event commits, including all commits in a multi-commit push. If it cannot fetch the previous commit, the build fails closed rather than silently omitting a sync. A new branch push with no prior commit routes all four writers. A change to the workflow files alone does not trigger a game sync; use a manual task if needed. A failed push build does not start these writers. After a successful deploy, the handoff queues the separate sync workflow only if one of its watched paths changed.

## Manual tasks

In **Actions → Deploy to Cloudflare Workers and verify production → Run workflow**, choose one `task`:

- `deploy` (default) publishes Cloudflare production and runs static/API, sampled iframe and live UI validation on the new release; it is restricted to `master`.
- `validation` runs backup, API and sampled browser checks; optionally enable `full_catalog_audit` for the expensive broad live audit.
- `backup` runs only the read-only backup probes; `neon` runs only the read-only Neon staging probe.
- `moderator` updates the moderation blocklist on `master`.

In **Actions → Sync game catalogs → Run workflow**, `catalog-audit` is the read-only default. Select `sync-cosmicgames2`, `sync-petezah`, `sync-rivals` or `sync-all` to run the chosen writer(s) on `master`. The internal `changed` task selects sources flagged by a successful deployment.

**Game syncs write to master.** As before, changed Cosmic Games and Rivals syncs explicitly dispatch the deploy task; PeteZah does not, so its generated commit can await a later deploy. The moderation writer also does not dispatch a deploy. GitHub does not normally trigger push workflows for the default `GITHUB_TOKEN`'s commits. These existing deployment gaps remain intentional pending separate authorization/testing. None of the validation, backup, Neon or audit tasks should deploy. Manual sync/deploy tasks can affect production and consume minutes; run them only intentionally.

Deployment uses the existing non-canceling `pages` workflow lock. Schedules and separate manual task types use separate workflow groups; each catalog writer also has its own non-canceling job lock across push, schedule and dispatch. GitHub may replace a pending run in a concurrency group; non-canceling does not guarantee every pending run is retained. `sync-all` can run multiple writers, whose existing refresh/retry logic handles master advancing, but still cannot guarantee every retry succeeds.

## Validation and caveats

`scripts/test-cosmic-actions-budget.mjs` checks the actual job-condition routing matrix, watched paths, permissions and timeouts; `actionlint` checks workflow syntax. The change adds no schedule and preserves existing daily/weekly cadences. It does not guarantee an account-wide billing limit. Branch protection and external integrations that refer to the removed workflow names or job check contexts must be reviewed in GitHub; this checkout cannot establish whether they are required. The workflow split does not modify billing settings or delete historical runs.
