# Cosmic Pr-xy account relay

Cosmic's existing Apps entry launches the companion `Ultimate-Guy/cosmicpr0xy` Worker inside `apps/app.html`. The configured public URL is `https://cosmicpr0xy.p-5778.workers.dev/`. The public app shell can be checked independently, but it does not verify the deployed source revision, the companion signing binding, or a live handshake. If the companion is moved to a custom domain, change both `apps/apps.json` and the pinned URL in `scripts/cosmic-prxy-session.js` together. The legacy local Pr-xy page is not a second Apps listing.

## Configuration for the coordinated release

| Where | Name | Value |
| --- | --- | --- |
| Both Cosmic Workers (server-side secrets) | `COSMIC_SESSION_HMAC_SECRET` | The same securely generated high-entropy string on both Workers, at least 32 UTF-8 bytes. Do not put it in `wrangler.jsonc` vars, Git, or client code. |
| Both Cosmic Workers (server-side vars) | `COSMIC_SESSION_ISSUER` | The **exact same** issuer string on both. Cosmic sets `https://cosmicv2.v75ultimate.workers.dev` (no trailing slash); configure the companion to match exactly. |
| Cosmic parent Worker | `COSMIC_PRXY_EMBED_ENABLED` | `disabled` until the account-session companion is deployed and the shared secret is synchronized. Set to `enabled` in Cosmic’s Cloudflare release config only after both are ready. While disabled, Cosmic neither embeds the companion nor issues tickets. |
| Companion Worker | `COSMIC_SESSION_AUDIENCE` | `cosmic-pr-xy-relay` (fixed in the parent's ticket issuer). |
| Companion Worker | `COSMIC_PARENT_ORIGINS` | Exact origin of the Cosmic wrapper, e.g. `https://cosmicv2.v75ultimate.workers.dev` when launched there. No path, trailing slash, or wildcard. |
| Companion Worker | `ALLOWED_ORIGINS` | Exact origin of the document that opens the Wisp WebSocket. With the companion iframe opening it, this is `https://cosmicpr0xy.p-5778.workers.dev`, **not** the Cosmic parent origin. |

These are separate origins with separate roles. The account ticket API is same-origin with the parent and is not meant to be called from the iframe or a static GitHub Pages mirror. No relay-member records, member tokens, or relay administrator keys are required. Cosmic's existing Entry gate is unchanged and does not substitute for a valid account session.

## Handshake and verification

1. The registered iframe sends `cosmic-pr-xy:session-request` with app `cosmic-pr-xy`, audience `cosmic-pr-xy-relay`, and a fresh nonce (8–128 URL-safe characters, letters/digits/underscore/hyphen). It should use a new nonce for every attempt, including retries. The wrapper matches the frame window and origin before recording the nonce and rejects reuse within the page.
2. The wrapper calls same-origin `POST /api/cosmic-pr-xy/session` with the existing account bearer header and Entry cookie. Cosmic checks the real account session, including revocation and site restrictions, before returning a no-store, 120-second HS256 relay ticket. The stable subject is derived from the existing account, not the browser, its sign-in token, or a new member record.
3. The wrapper correlates the reply with the outstanding nonce, then sends `cosmic-pr-xy:session-response` with that nonce and the ticket to the specific iframe at its pinned origin. Keep the ticket in memory; don't persist it, put it in a URL, or log it. No Cosmic account credentials are sent to the iframe.

Run `node scripts/test-cosmic-prxy-session.mjs` for local account, handshake, and signing checks. After a separately authorized rollout, sign in normally and launch Cosmic Pr-xy from Apps at the configured parent origin. Verify that the embedded companion obtains a ticket, opens its authorized relay, and loads the intended destination. The public app shell alone is not proof of relay connectivity or Poki gameplay.

The Cosmic post-deploy check reports only whether a signing binding is present and whether the coordinated launch is enabled, and verifies signed-out and cross-origin denial. Presence is not proof that the two Workers have the same secret. The signed-in embedded test must be done after the companion update and activation, using a normal Cosmic account.

To check Cosmic without deploying, run **Deploy to Cloudflare Workers and verify production → Run workflow → search**. This compares the live wrapper and bridge to the checked-out revision and reports denials and the Cosmic-side binding status without ever returning a ticket. For a companion build failure, share the failing check name and redacted error lines, not tokens, environment dumps, or dashboards with secret values.

## DogeHub remembered-sign-in indicator

A standalone DogeHub page on `https://ultimate-guy.github.io` can embed
`https://cosmicv2.v75ultimate.workers.dev/apps/cosmic-pr-xy/session-check.html`.
This page does not need Entry. It is not the login form, an Entry grant, or an
app authorization endpoint. No CORS changes are required. The CDN SVG can
still be a login return destination, but the CDN origin cannot embed the check.

Register the parent listener before loading the iframe. In the iframe's `load`
handler, call `iframe.contentWindow.postMessage({type:'cosmic-prxy-session-request'},
'https://cosmicv2.v75ultimate.workers.dev')`. In the parent, check both
`event.origin === 'https://cosmicv2.v75ultimate.workers.dev'` and
`event.source === iframe.contentWindow` before handling the reply
`{type:'cosmic-prxy-session', signedIn: boolean, entry: boolean}`. Use a fresh
iframe navigation to refresh the results. Do not nest this page under a CDN
ancestor or use a sandbox that makes the DogeHub parent origin opaque.

Only a successful same-origin account login sets the 30-day HttpOnly status
cookie. Existing browser sessions may need to sign in once after rollout. The
cookie cannot authenticate any API, and the Worker checks the associated
account session has not been revoked. Cosmic sign-out clears the cookie. If
cross-site cookies are blocked, a session has expired, or the status lookup
fails, the status check fails closed. `entry` is checked independently from the
existing Entry cookie; account sign-in never grants Entry.

`COSMIC_DOGEHUB_COPIES` in `wrangler.jsonc` is the comma-separated list of
permitted `owner/repo` pairs for jsDelivr login returns. The original entry is
`Ultimate-Guy/dogehub-staticv2`. Adding an owner/repo pair does not authorize a
new iframe origin, or change the existing `main` and commit-ref restrictions.
