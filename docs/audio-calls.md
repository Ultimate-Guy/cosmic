# Cosmic Audio Calls

Cosmic Audio Calls are one-to-one, audio-only WebRTC calls between accepted Cosmic friends.

## TURN relay configuration

Direct peer-to-peer connections cannot work on every network. Cosmic supports Cloudflare Realtime TURN as a relay fallback.

Create a Cloudflare Realtime TURN key, then configure these two **Cloudflare Worker secrets** for the \`cosmicv2\` Worker:

- \`CLOUDFLARE_TURN_KEY_ID\` — the TURN key ID.
- \`CLOUDFLARE_TURN_KEY_API_TOKEN\` — the TURN key secret used to mint temporary credentials.

Set them with Wrangler from an authenticated environment:

\`\`\`sh
wrangler secret put CLOUDFLARE_TURN_KEY_ID
wrangler secret put CLOUDFLARE_TURN_KEY_API_TOKEN
\`\`\`

Never put either value in source files, \`wrangler.jsonc\`, browser JavaScript, or GitHub Pages. The Worker requests short-lived credentials for each accepted call and sends only those temporary credentials to the participants. The two-hour credential TTL is longer than Cosmic's one-hour call lifetime.

Without these secrets, or while the TURN credential service is unavailable, Cosmic falls back to STUN and identifies the call as direct-connect only. Some network configurations may still prevent audio in that mode.

## Validation

Run \`node scripts/test-cosmic-voice-calls.mjs\`. The regression test covers TURN credential issuance, server-side token isolation, participant authorization, endpoint filtering, fallback behavior, and trickle-ICE signaling. Automated tests do not replace a real two-account call using microphones on separate networks.
