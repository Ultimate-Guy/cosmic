#!/usr/bin/env bash
# Run only in the trusted publication job, never in the upstream build job.
set -euo pipefail
source="$1"
commit="$2"
[[ "$commit" =~ ^[a-f0-9]{40}$ ]]
case "$source" in
  geometry-dash|dicestack) entry=games.mjs ;;
  music) entry=music.mjs ;;
  *) exit 2 ;;
esac
name="cosmic-source-$source"
origin="https://$name.v75ultimate.workers.dev"
# The published version is the source of truth; don't redeploy an identical
# source/build/runtime, but do roll out serving code changes.
fingerprint=$(cat ".github/source-release/$entry" "$0" .github/workflows/sync-games.yml | sha256sum | cut -c1-64)
if [[ "$(curl -fsS --max-time 10 "$origin/__cosmic_revision" | jq -r .release || :)" == "$commit-$fingerprint" ]]; then
  echo "$source is already published at $commit"
  exit 0
fi
config=$(mktemp --suffix=.json -p .github/source-release)
trap 'rm -f "$config"' EXIT
jq -n --arg entry "$entry" --arg name "$name" --arg source "$source" --arg commit "$commit" --arg release "$commit-$fingerprint" '
  {name:$name,main:$entry,compatibility_date:"2026-09-09",workers_dev:true,preview_urls:false,
   vars:{SOURCE:$source,SOURCE_COMMIT:$commit,SOURCE_RELEASE:$release}} +
  (if $source=="music" then {assets:{directory:"../../_source_music",binding:"ASSETS",run_worker_first:true,not_found_handling:"single-page-application"}} else {} end)
' > "$config"
npx --yes wrangler@4 deploy --config "$config"
curl -fsS --max-time 15 --retry 3 "$origin/__cosmic_revision" | jq -e --arg commit "$commit" '.commit == $commit'
if [[ "$source" == music ]]; then path=/; elif [[ "$source" == geometry-dash ]]; then path=/; else path=/files/ebclient.html; fi
curl -fsSI --max-time 20 "$origin$path" | grep -i '^content-type: text/html'
