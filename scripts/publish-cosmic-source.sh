#!/usr/bin/env bash
# Run only in the trusted publication job, never in the upstream build job.
set -euo pipefail
source="$1"
commit="$2"
[[ "$commit" =~ ^[a-f0-9]{40}$ ]]
case "$source" in
  geometry-dash) entry=games.mjs; path=/ ;;
  dicestack) entry=games.mjs; path=/files/ebclient.html ;;
  music) entry=music.mjs; path=/ ;;
  *) exit 2 ;;
esac
name="cosmic-source-$source"
origin="https://$name.v75ultimate.workers.dev"
# The published version is the source of truth; don't redeploy an identical
# source/build/runtime, but do roll out serving code changes.
fingerprint=$(cat ".github/source-release/$entry" "$0" .github/workflows/sync-games.yml | sha256sum | cut -c1-64)
config=$(mktemp --suffix=.json -p .github/source-release)
logs=$(mktemp)
trap 'rm -f "$config" "$logs"' EXIT
probe() {
  local headers report
  headers=$(curl -sSI --max-time 12 "$origin$path") || return 1
  if [[ "$source" == geometry-dash ]]; then
    local geometry_html
    geometry_html=$(curl -fsS --max-time 12 "$origin$path") || return 1
    if ! grep -qi '^x-cosmic-gd-playback: 1' <<< "$headers" ||
       [[ "$geometry_html" != *'data-cosmic-gd-playback="1"'* ||
          "$geometry_html" != *'data-cosmic-gd-controls'* ||
          "$geometry_html" != *'id="cosmic-gd-mute"'* ||
          "$geometry_html" == *"if(!document.fullscreenElement){var button=document.getElementById('fsBtn');if(button)button.click();}"* ]]; then
      echo '::warning::Geometry Dash did not serve the controller and windowed playback patch.'
      return 1
    fi
  fi
  if [[ "$source" == music ]]; then
    local panel="$origin/track/tracks/155102871061270528?cosmic=panel"
    local panel_headers panel_html
    panel_headers=$(curl -fsSI --max-time 12 "$panel") || return 1
    panel_html=$(curl -fsS --max-time 12 "$panel") || return 1
    if ! grep -qi '^content-security-policy:.*frame-ancestors.*https://cosmicv2.v75ultimate.workers.dev' <<< "$panel_headers" ||
       grep -qi '^x-frame-options:' <<< "$panel_headers" || [[ "$panel_html" != *'<base href="/">'* ]]; then
      echo '::warning::Music track panel did not grant framing to Cosmic or serve the fork document.'
      return 1
    fi
  fi
  if grep -qi '^content-type: text/html' <<< "$headers" && grep -qi "^x-cosmic-source-commit: $commit" <<< "$headers"; then
    return 0
  fi
  report=$(awk 'tolower($0) ~ /^(http\/|x-cosmic-upstream-status:|content-type:)/ {gsub(/\r/,""); printf "%s; ",$0}' <<< "$headers")
  echo "::warning::$source document probe: ${report:-no response headers}"
  return 1
}
if [[ "$(curl -fsS --max-time 10 "$origin/__cosmic_revision" | jq -r .release || :)" == "$commit-$fingerprint" ]] && probe; then
  echo "$source is already published at $commit"
  exit 0
fi
jq -n --arg entry "$entry" --arg name "$name" --arg source "$source" --arg commit "$commit" --arg release "$commit-$fingerprint" --arg paths "${SOURCE_PATHS:-[]}" '
  {name:$name,main:$entry,compatibility_date:"2026-09-09",workers_dev:true,preview_urls:false,
   vars:{SOURCE:$source,SOURCE_COMMIT:$commit,SOURCE_RELEASE:$release,SOURCE_PATHS:$paths}} +
  (if $source=="music" then {assets:{directory:"../../_source_music",binding:"ASSETS",run_worker_first:true,not_found_handling:"single-page-application"}} else {} end)
' > "$config"
if ! npx --yes wrangler@4 deploy --config "$config" 2>&1 | tee "$logs"; then
  code=$(grep -Eo '\[code: [0-9]+\]' "$logs" | head -1 || :)
  echo "::error::$source Wrangler deployment failed ${code:-before an API error code was returned}."
  exit 1
fi
for attempt in 1 2 3 4; do
  if (curl -fsS --max-time 12 "$origin/__cosmic_revision" | jq -e --arg release "$commit-$fingerprint" '.release == $release') && probe; then
    echo "Published and verified $source at $commit"
    exit 0
  fi
  sleep 3
done
echo "::error::$source deployment did not serve the expected revision and launch document."
exit 1
