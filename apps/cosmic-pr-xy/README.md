# Cosmic Pr-xy

Cosmic Pr-xy is a multi-tab browser inside signed-in Cosmic. Enter an address, follow a web result, or build a launch link with `URL.searchParams.set('url', destination)`. The signed root hands the link to the same-origin app. Only full HTTP(S) URLs without credentials are valid launch destinations. The app removes the one-shot `url` query after reading it and opens the destination in the active tab—not in a new tab or at the top level.

## Member Wisp route

Set up the **isolated runtime origin** and **member relay WSS endpoint** in **Settings → Member Wisp route**. The saved route is those two public addresses, not a runtime preference. Use a dedicated origin with no Cosmic assets, authentication cookies, or other applications, and a relay URL in the exact form `wss://<relay-worker>/wisp/`. Secret-path URLs and URLs with query strings or credentials are rejected. Enter the relay's **complete member subprotocol item** (including any prefix specified by the relay) into the password field. The client offers `wisp` and that member item; the isolated runtime never receives the member item. Use a dedicated relay endpoint you trust; confirm its actual handshake contract before rollout. Browser developer tools can inspect the outgoing handshake, so do not share network exports. Nothing requires `WISP_SECRET` in a client URL or configuration file.

For each Cosmic-managed navigation (including links followed from inside the rendered page), Cosmic tries **Scramjet**, then **Ultraviolet** for the same URL if Scramjet fails or takes too long. If both fail, the tab shows an error. There is no direct destination fallback. Redirects, form submissions, and subresources inside a running page use its current engine and are not replayed in a second engine. In-app search remains local. The previous provider settings are retained under legacy diagnostics; those iframe adapters do not handle Wisp browsing.

The browser removes the old persisted `cosmicPrxySessionV1` record on startup. Back/Forward history, visited addresses and titles, authentication, and the active engine are kept only in memory by Cosmic. After a page reload or a new signed launch, unlock the saved route again to resume. Explicit bookmarks, appearance, and route settings remain saved. This is not a browser-wide history or site-storage eraser.

## Build and verify

The pinned, separate runtime build lives in `.github/prxy-wisp/`:

```sh
npm --prefix .github/prxy-wisp ci --ignore-scripts
node .github/prxy-wisp/build.mjs .github/prxy-wisp/dist apps/cosmic-pr-xy/wisp-vendor
node scripts/test-cosmic-prxy-launch.mjs
node scripts/test-cosmic-prxy-wisp.mjs
# Requires playwright-core, Chromium, and openssl; set CHROME_PATH to the browser executable.
node scripts/test-cosmic-prxy-wisp-browser.mjs
```

The main Worker build includes only the trusted Epoxy/Wisp transport asset. The isolated Worker (`.github/prxy-wisp/wrangler.jsonc`) serves the rewriters and does not receive the member token. Configure `COSMIC_PARENT_ORIGIN` to the exact HTTPS Cosmic origin before serving the isolated shell. The shell sends remote requests over a per-attempt message port to a dedicated Worker on the Cosmic origin. Epoxy uses the member item only in its Wisp WebSocket handshake. The transport currently supports HTTP(S) documents and resources, not destination WebSockets, and buffers bounded response sizes. Sites depending on unsupported browser features or incompatible rewrites may fail. Review the bundled upstream license notices and corresponding-source obligations (Epoxy is AGPL-3.0-only) before public distribution.

The Chromium test uses an authenticated **loopback** Wisp relay that opens a real TCP connection to one controlled test server. A random document marker and a script fetched as a subresource must appear in the active Cosmic tab, and the test forces both engine fallback and rejection with a wrong member credential. This does **not** prove a browser can use the deployed Cloudflare relay. The relay's allowlist and broad-mode switches are not altered by Cosmic.

For the deployed test, keep the relay restricted to its existing allowlist (`httpbin.org` and `neverssl.com`, TCP ports 80/443). In a fresh Chromium profile, use a signed link to an approved endpoint that returns a unique marker, such as a controlled `httpbin.org` response encoding a fresh nonce. Unlock the staging member route locally. Confirm the exact marker renders inside the active tab, the top-level page stays on Cosmic, and a request to the same destination is not made directly. Check denial with an invalid test credential and a disallowed destination. A redirect, successful WebSocket upgrade, or `/health` response alone is not a render test. Keep broad relay access disabled unless the relay has `ALLOW_ANY_PUBLIC_HOSTS=true`, valid `MEMBER_TOKEN_HASHES`, and a working global Durable Object limiter, and the authenticated staging tests have passed. Do not treat these tests as capacity or universal compatibility evidence.

## Optional S3 shells

The unrelated optional Desync replacement shell is in `s3-shell/`. This repository does not deploy those objects. That shell is not a Wisp runtime and is not used for Cosmic launch links.
