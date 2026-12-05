# Cosmic Mail

Cosmic Mail is a Gmail-inspired, privacy-first email client built into Cosmic. It supports **real in-app sending and receiving** between Cosmic Mail addresses via Cosmic's Cloudflare Worker (`UsernameRegistry`), **real external receiving** through DuckMail (`@duckmail.sbs`) and Mail.tm, and **optional outbound internet email relay** via Worker secrets (`RESEND_API_KEY`, `MAILCHANNELS_API_KEY`, or `COSMIC_SMTP_RELAY_URL`).

## Features

- **Gmail-style workspace**: Pill search bar with `Unread` / `Has attachment` filters, Left-rail `Compose` button, `Inbox`, `Starred`, `Sent`, `Drafts`, `Archive`, `All Mail`, and `Trash` folders, bulk checkboxes/actions, conversation threading, and keyboard shortcuts (`c` compose, `/` search, `r` reply, `Esc` close).
- **Floating & expandable Compose dock**: Pick `From` across up to five mailboxes, `To` / `Cc` / `Bcc` with Cosmic Mail directory autocomplete, rich formatting toolbar, file attachments (up to 5 files), and automatic Draft saving.
- **Inline Quick Reply & Forward**: Expandable thread cards with inline `Reply`, `Reply All`, and `Forward`.
- **Direct Cosmic-to-Cosmic delivery**: Messages sent to any registered Cosmic Mail address are delivered straight into the recipient's Cosmic Mail inbox via `/api/mail/send` and stored in your `Sent` folder.
- **DuckMail receiving + AES-GCM encrypted vault**: External incoming mail is polled from DuckMail (`@duckmail.sbs`) via `/api/mail-relay`, images stay blocked by default until clicked, and your local vault is encrypted in IndexedDB with PBKDF2-SHA-256 + AES-GCM-256.

## Optional External Outbound Email Setup (Cloudflare Worker)

Cosmic-to-Cosmic sending works out of the box with zero configuration. To also deliver emails from Cosmic Mail to external providers (`@gmail.com`, `@outlook.com`, etc.), set one of the following secrets on the Cloudflare Worker (`wrangler secret put ...`):

- `AGENTMAIL_API_KEY` and `AGENTMAIL_INBOX`: a verified AgentMail account and its hosted sender address (no custom domain required). Configure these as Worker secrets. The free plan is limited; see AgentMail pricing. This integration has only been tested with mocks, not with a real Gmail inbox. Do not enable a shared relay for untrusted users until server-side sender ownership and abuse controls are in place.
- `RESEND_API_KEY` and `COSMIC_MAIL_FROM` using a sender on a domain verified with Resend (the default Resend test sender is restricted)
- `MAILCHANNELS_API_KEY`
- `COSMIC_SMTP_RELAY_URL` (with optional `COSMIC_SMTP_RELAY_TOKEN`)

A provider accepting a message is not proof that it reached an inbox. The sender is the configured provider address; the DuckMail address is used as Reply-To, not as a verified From address. With a shared AgentMail inbox, the account owner can see sent mail in the provider dashboard; treat the API key as sensitive. Do not configure a sender domain you do not control. When no relay is configured, external-only sends stay in Drafts; mixed sends are delivered only to registered Cosmic recipients and clearly marked. Previously saved Sent messages may not have reached external recipients.

## Validation

Run from repository root:

```sh
node --check apps/cosmic-mail/app.js
node --check worker.js
node scripts/test-cosmic-api-contracts.mjs
```
