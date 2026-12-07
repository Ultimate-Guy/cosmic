# GitHub Actions usage safeguards

Cosmic is a private repository: GitHub-hosted job time consumes the repository owner's shared Actions allowance, rounded separately for each job. In the December 1–7, 2026 investigation, job timestamps estimated about 2,044 rounded minutes (not an invoice): around 1,240 for Cosmic validation, 404 for PR checks, 181 for deployment and 219 for other workflows. Repeated deploys, retries and short parallel jobs contributed. The official billing view is authoritative.

## Routine policy

- Every successful deploy still checks the release/facade and runs static, API and read-only backup checks. A newer deploy cancels obsolete post-deploy checks.
- The six backup probes now share one runner, and each is attempted even if another fails. Their six-hour schedule remains. These probes do **not** prove a backup can be restored.
- Sampled live browser/iframe validation runs daily and on manual dispatch rather than after every deploy. There is a longer detection window; use workflow dispatch after a risky release. `full_catalog_audit` explicitly runs the expensive broad audit; `backup_only` omits it.
- Draft PRs run static/Worker release checks, but skip the separate browser job; marking a PR ready triggers that job. Do not merge before checks for the final commit pass.
- The live Music provider/deployment probe is off by default on manual PR-check dispatch. Set `music_live` to run it; the normal PR test still runs mocked/local tests.
- Catalog synchronization checks run every six hours (or manually/on relevant changes), so source updates may appear later.

These measures reduce this repository's demand, **not** establish a monthly guarantee. Other private repositories, minutes, retries, manual full audits, paid runners and storage can also consume shared allowance or budget. In GitHub billing, review current included usage and configure appropriate Actions budget alerts and a hard-stop budget if desired; a hard stop deliberately blocks jobs and deployments when reached. The present billing/payment block must be resolved separately by the account owner; no billing settings were changed. Once Actions works again, monitor actual billing and workflow durations rather than relying on timestamp estimates.
