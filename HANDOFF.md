# Cosmic Pr-xy handoff

This is the parent-side handoff for `Ultimate-Guy/cosmicpr0xy`, maintained in
`Ultimate-Guy/cosmic`. See [the configuration guide](docs/cosmic-prxy-account-session.md)
for Worker settings. Do not store shared signing secrets or test credentials in Git.

## Launch and login

- The only Cosmic Apps registry entry for Cosmic Pr-xy points to
  `https://cosmicpr0xy.p-5778.workers.dev/`. `apps/app.html` uses the existing wrapper;
  `scripts/cosmic-prxy-session.js` pins the same URL and exact origin. It does not
  trust a launch URL sent by the iframe.
- The Pr-xy overlay is login-only. It uses Cosmic's normal `POST /api/accounts/login`
  with `{username, password}` and `X-Cosmic-Device`. Existing sessions are checked
  with `GET /api/cosmic-profile` and bearer authorization. The approved account
  session is saved under `cosmicCloudAccountV1` on Cosmic's origin; the password is
  not persisted. Cosmic still handles account creation, recovery, and new-device
  approval separately.
- The static DogeUB gate at `Ultimate-Guy/dogehub-staticv2@45a86b2` documents the
  same login contract, but jsDelivr is not a safe host for a credential or session
  store. CORS is origin-wide, not repository- or URL-specific; storage for one
  SVG on `https://cdn.jsdelivr.net` is shared with other executable content on that
  origin. Do not allow that origin to read Cosmic account API responses. Link
  visitors to the first-party Cosmic launch or host the shell on a dedicated,
  controlled origin and keep account authentication on Cosmic.

## Public DogeHub launcher

The separate DogeHub Apps entry uses a sandboxed SVG iframe with exactly
`allow-scripts allow-top-navigation-by-user-activation`. The wrapper sends no
account state or tickets. **Continue with Cosmic** is a user-activated link to
`/apps/apps.html` in the top-level window. Login stays on Cosmic; the CDN frame
is not a login or relay client.

## Companion protocol

The registered iframe sends `{ type: 'cosmic-pr-xy:session-request', app:
'cosmic-pr-xy', audience: 'cosmic-pr-xy-relay', nonce }` to the exact Cosmic
parent origin. The parent validates origin and window, checks a fresh nonce, and
obtains a 120-second HS256 ticket from its same-origin account API. It replies to
that iframe only with `{ type: 'cosmic-pr-xy:session-response', nonce, ticket }`.
Keep tickets in memory. The iframe must never receive the Cosmic bearer token,
Entry cookie, password, or signing key.

Production parent and issuer: `https://cosmicv2.v75ultimate.workers.dev`.
Audience: `cosmic-pr-xy-relay`. The companion's WebSocket origin allowlist is
`https://cosmicpr0xy.p-5778.workers.dev`. Both Workers require the same secret for
production; do not configure production credentials on previews. Signed-out,
revoked, or untrusted-origin requests must not receive tickets.
