# Cosmic Mail

Cosmic Mail is a Gmail-inspired, privacy-first email client built into Cosmic. It supports **real in-app sending and receiving** between Cosmic Mail addresses via Cosmic's Cloudflare Worker (`UsernameRegistry`), **real external receiving** through DuckMail (`@duckmail.sbs`) and Mail.tm, and **optional outbound internet email relay** via AgentMail or an existing Worker relay.

## Features

- **Gmail-style workspace**: Pill search bar with `Unread` / `Has attachment` filters, Left-rail `Compose` button, `Inbox`, `Starred`, `Sent`, `Drafts`, `Archive`, `All Mail`, and `Trash` folders, bulk checkboxes/actions, conversation threading, and keyboard shortcuts (`c` compose, `/` search, `r` reply, `Esc` close).
- **Floating & expandable Compose dock**: Pick `From` across up to five mailboxes, `To` / `Cc` / `Bcc` with Cosmic Mail directory autocomplete, rich formatting toolbar, file attachments (up to 5 files), and automatic Draft saving.
- **Inline Quick Reply & Forward**: Expandable thread cards with inline `Reply`, `Reply All`, and `Forward`.
- **Direct Cosmic-to-Cosmic delivery**: Messages sent to any registered Cosmic Mail address are delivered straight into the recipient's Cosmic Mail inbox via `/api/mail/send` and stored in your `Sent` folder.
- **DuckMail receiving + AES-GCM encrypted vault**: External incoming mail is polled from DuckMail (`@duckmail.sbs`) via `/api/mail-relay`, images stay blocked by default until clicked, and your local vault is encrypted in IndexedDB with PBKDF2-SHA-256 + AES-GCM-256.

## Enable AgentMail outbound (single approved sender)

Cosmic-to-Cosmic mail works without AgentMail. DuckMail and Mail.tm still receive mail, but they are not the outbound sender. To send to Gmail, Outlook, or another external service:

1. In the [AgentMail console](https://console.agentmail.to/), create a hosted inbox and an API key in the same AgentMail organization. Copy the full hosted inbox ID (e.g. `your-inbox@agentmail.to`), not just its display name.
2. In **Cloudflare → Workers & Pages → cosmicv2 → Settings → Variables and Secrets**, add the settings below to the production Worker. Store the API key as a **Secret**. The other values can also be entered as secrets so that they survive CI deploys without putting them in source. Do not paste the key into chat, the browser console, or GitHub source.

   | Setting | Value |
   | --- | --- |
   | `AGENTMAIL_API_KEY` | Your AgentMail API key (**Secret**) |
   | `AGENTMAIL_INBOX` | The full ID of the hosted AgentMail sender inbox |
   | `AGENTMAIL_ALLOWED_COSMIC_USER` | Your existing Cosmic Cloud username (not your AgentMail login) |
   | `AGENTMAIL_ALLOWED_MAILBOX` | The exact address you select in Cosmic Mail’s **From** menu, which you must control (usually `…@duckmail.sbs`) |

3. Open Cosmic on the main Worker origin and sign in to the approved Cosmic Cloud account. Unlock the matching mailbox in Cosmic Mail. First select **Check AgentMail** in Compose. This performs a read-only lookup of the configured inbox without sending an email. If the primary API is unreachable, Cosmic checks AgentMail’s official US East and US West endpoints. A send is attempted once, on the endpoint that verified the inbox. If that check passes, send a short test to an external inbox you control and check both the AgentMail Sent view and the recipient inbox/spam folder. A Sent status of **Accepted by mail provider** means AgentMail accepted the API call; it does not prove inbox delivery.

AgentMail sends **From** its hosted inbox, with **Reply-To** set to the approved Cosmic mailbox. This setup does not import the AgentMail inbox or migrate existing mail. It permits only the configured Cosmic account and mailbox, with up to five distinct external recipients per message and 20 per UTC day, including any attempted recipients that the provider later rejects. The local cap is separate from AgentMail's plan limits. If any AgentMail field is configured, partial setup will not fall through to another relay identity. To disable AgentMail, remove all four settings; existing optional relay configuration (Resend, MailChannels, or an SMTP relay) remains unchanged.

An external-only message known not to have been sent remains a draft. If the provider outcome is uncertain, check AgentMail before retrying; automatic retries could duplicate a send. A mixed internal/external message can still reach Cosmic recipients even if external delivery fails. To retry that external portion, use only the failed external recipients.

## Validation

Run from repository root:

```sh
node --check apps/cosmic-mail/app.js
node --check worker.js
node scripts/test-cosmic-api-contracts.mjs
node scripts/test-cosmic-mail-local.mjs
```
