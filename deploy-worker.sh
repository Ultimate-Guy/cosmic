#!/bin/sh
set -eu

: "${COSMIC_ADMIN_PASSWORD:?COSMIC_ADMIN_PASSWORD build secret is required}"

npm --prefix .github/prxy-wisp ci --ignore-scripts --omit=dev --no-audit --no-fund
node .github/prxy-wisp/build.mjs .cache/prxy-isolated-shell apps/cosmic-pr-xy/wisp-vendor

SECRETS_FILE=".wrangler-deploy-secrets.env"
trap 'rm -f "$SECRETS_FILE"' EXIT HUP INT TERM

printf 'COSMIC_ADMIN_PASSWORD=%s\n' "$COSMIC_ADMIN_PASSWORD" > "$SECRETS_FILE"
npx wrangler deploy --secrets-file "$SECRETS_FILE"
