#!/usr/bin/env bash
# Compare the owner repositories' revisions with the public deployment sources.
# No source code is downloaded, executed, or published by this check.
set -euo pipefail
report() {
  echo '## Hosted Cosmic sources'
  echo '| Source | Current code revision | Latest recorded release |'
  echo '| --- | --- | --- |'
  for repo in Ultimate-Guy/Geometry-Dash-Webport Ultimate-Guy/dicestack Ultimate-Guy/music Ale7208/Geometry-Dash-Webport dicestack88/dicestack88.github.io; do
    sha=$(gh api "repos/$repo/commits/main" --jq .sha 2>/dev/null) || sha='unavailable'
    case "$repo" in
      *Geometry-Dash-Webport) env=production ;;
      */music) env=production ;;
      *) env=github-pages ;;
    esac
    deployed=$(gh api "repos/$repo/deployments?environment=$env&per_page=1" --jq '.[0].sha // "not recorded"' 2>/dev/null) || deployed='unavailable'
    printf '| %s | %s | %s |\n' "$repo" "${sha:0:12}" "$deployed"
  done
  echo
  echo 'A source revision is not a release. Cosmic continues to launch the registered production URLs.'
}
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then report >> "$GITHUB_STEP_SUMMARY"; else report; fi
