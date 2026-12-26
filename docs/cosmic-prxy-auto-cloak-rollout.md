# Cosmic Pr-xy Auto Cloak rollout

Companion change: [DogeHub PR #40](https://github.com/Ultimate-Guy/dogehub-staticv2/pull/40).
Cosmic's existing status iframe replies to its existing trusted Pages parent
with `type`, `signedIn`, `entry`, and the boolean `allowAutoCloak`. Only the
active account bound to the verified status cookie can qualify, and only for
`thedevilangel` with valid Entry. The cookie format, expiry, message sender
checks, and exact configured Worker-root login return are unchanged. No
account identifier or credential is added to the reply. The relay JWT is a
separate interface and is unchanged.

## Cosmic top-level handoff

The configured Worker can send the candidate's `dogehub-cloak-parent-request`
to the top-level Cosmic launcher. Cosmic checks the actual iframe window and
exact configured origin, then checks entitlement through a same-origin POST to
the existing status-cookie path. The POST returns only the boolean and does
not alter cookies. The launcher checks again before loading the popup and
before redirecting. Both modes require a trusted click in Cosmic's own prompt.
The only popup destination is the configured Worker root with
`?cosmic_cloak_shell=1`. Pinned rollback launchers and configurations with a
non-root Worker URL do not opt into this protocol.

The popup checks readiness against the exact Worker origin and iframe window.
The opener then checks the popup window, Cosmic origin and request UUID. The
original tab only navigates to the fixed Google URL after readiness and the
final entitlement check. A blocked redirect leaves a normal link. A failed or
cancelled open leaves the original tab in place. The same sandbox rules apply
in both popup modes; a Cosmic launcher already nested in another frame does
not act as a top-level coordinator.

### Non-deploying staging test

Use `scripts/test-cosmic-prxy-parent-handoff-browser.mjs` with
`COSMIC_PRXY_WORKER_TEST_FILE` pointing at Cosmic's Wrangler `--dry-run`
bundle. Set `COSMIC_DOGEHUB_CANDIDATE_DIR` to a directory containing the four
reviewed files from DogeHub PR #40 at commit
`4a289615d71d4eb6e39a8bec2c88eecc78200ddb`:

- `workers/private-frame/release-worker.mjs` → `release-worker.mjs`
- `cosmic-gate.js` and `index.html` → the same filenames
- `scripts/cosmic-look.js` → `cosmic-look.js`

The browser runs these exact Worker, Pages relay, sign-in gate, and Auto Cloak
client files inside intercepted HTTPS origins. The account registry, CDN
engine, and redirect destination are fixtures; no Cloudflare bindings, real
credentials, or personal browser profiles are used. The runner signs in one
fixture owner for each mode and an ordinary fixture account, saves a cloak
and a custom Wisp choice, then restarts Chromium with those temporary profiles.
It checks that the saved values and sign-in survive, the ordinary account
doesn't trigger a handoff, and the original tab stays put on Cancel, when
opening a popup returns null, or while the candidate engine mount is delayed.
The other test cases cover denied/forged messages, exact sign-in return, and
blocked forms. The
upstream bundled settings test separately checks the actual Privacy control.
`COSMIC_DOGEHUB_CANDIDATE_FILE` can still be used for the Worker-only fixture
run. These checks are not evidence of production or real-account behavior.

### Real-account staging prerequisites

- An authorized operator needs a private staging Cosmic Worker and companion
  Worker, and reviewed candidate Pages/CDN content. PR #40 still references
  the production Cosmic origin and stable CDN `@main`; do not point a staging
  run at production or publish the candidate to `@main` to make a test pass.
  A private staging build must use its exact trusted origins and reviewed
  assets consistently, or an approved origin-preserving test environment must
  serve the candidate bytes privately. Do not add broad origin exceptions.
- Use approved test bindings and secure credential provisioning or sign in
  directly from an authorized staging browser. Use one eligible and one
  ordinary account, with an existing **staging** profile from a prior run.
  Do not export, import, clear, or transplant a production browser's cookies,
  storage, or account tokens. Don't use an Entry approval password as an
  account password. An account without Entry must still be denied.
- Verify the exact Worker-root login return, actual Privacy visibility,
  sign-in and persisted preferences in both saved modes. Hold the target
  iframe before readiness to verify the original tab stays put; then resume
  it and confirm the redirect. Repeat with the browser popup blocked and with
  Cancel. Confirm a saved choice cannot trigger a popup or show the setting
  for the ordinary account. Exercise a benign POST/GET fixture and require no
  submission in the outer sandbox. Record outcomes without credentials.
- Manual Cloudflare work remains: provisioning or uploading the two private
  staging candidates with approved bindings, and separately deploying the
  reviewed companion Worker after sign-off. A Cosmic merge or a DogeHub Pages
  publish does not update the companion Worker. No production promotion until
  both owners agree on the verified revisions and release order below.

## Native forms and sandbox review

Chromium exercises a native GET and POST using a trusted click in the chain
`About:Blank or Blob → Cosmic sandbox → DogeHub Worker → CDN iframe`. The
inner iframe has `allow-forms`, but the Cosmic sandbox does not. Chromium
reports the inherited restriction and no form request reaches the test
endpoint. The ordinary Cosmic embed also blocks native form submission. As a
control, direct navigation to the same DogeHub Worker (without the Cosmic
ancestor) delivers both methods and the fixture data. This tests browser
sandbox enforcement with a simulated CDN document, not forms on live sites.
The click-to-sign-in link still returns to the exact Worker root; the password
form is served by Cosmic at the top level, outside these sandboxes.

Adding `allow-forms` to the outer popup would enable submissions throughout
that descendant chain wherever the other sandbox and CSP rules permit. It
would not grant cross-origin response access, popup permission, or unrestricted
top navigation, but it would allow requests carrying form data to be sent and
could trigger state changes even when the response can't be read. The outer
page's `form-action 'none'` does not protect separate descendant documents.
No sandbox or CSP was relaxed. If native forms are later approved, keep any
permission change scoped to the intended surface, confirm accepted destinations
and CSRF protections, and test GET/POST and frame versus top-level targets in
staging before release.

## Official Krillion apps

The Krillion.io and NoKrillion Apps use the configured Pr-xy Worker and its
verified CDN launcher behind Cosmic Entry. Each shows its fixed official
address with a copy button. They leave the original Cosmic games unchanged.

A DogeHub Scramjet navigation looks like
`sj2-route/<controller-id>/<frame-id>/<encoded-url>?%24io=<encoded-origin>`.
DogeHub generates the controller and frame IDs at runtime and registers the
service worker to handle those navigations under `sj2-route/`. The sample chess
URL identifies a particular existing frame, not a public or reusable game
address. Don't hard-code those IDs or construct a direct static CDN iframe
from them. The user pastes the official address into the existing signed-in
Pr-xy launcher, which generates the navigation in its own active frame. For a
one-click launch, DogeHub would need to support a reviewed fixed destination
identifier that it consumes only after the normal login and Entry checks.
Browser tests confirm the launch path and copy behavior with a fixture CDN
launcher; actual game loading and interaction remain upstream checks.

## Release order and gates

1. Review and test the Cosmic change and DogeHub candidate independently. A
   deployed older Pages relay may omit the new field. A new consumer must
   treat a missing field or anything other than boolean `true` as denied.
2. Publish **Cosmic's status producer first**, with DogeHub Pages and the
   companion Worker unchanged. Check the real sign-out and password sign-in
   flow and exact configured Worker-root return. Verify the live iframe
   returns `true` for the real authorized account with Entry and `false` for a
   real ordinary account, signed-out, and missing or expired Entry/session.
   For the compatibility check, the existing live companion runner
   `scripts/test-cosmic-rook-account-live.mjs` supports
   `COSMIC_ROOK_DEPLOYED=true COSMIC_PRXY_CHECK_AUTO_CLOAK=true`. It verifies the
   live Cosmic iframe and live Pages relay using a test page at the CDN origin;
   it accepts the legacy relay dropping the field. Use only approved private
   credential configuration; the managed account covers the ordinary account,
   never the positive case. Don't record passwords, cookies, or browser traces.
3. Before releasing DogeHub's Auto Cloak, use a staged candidate and real
   sign-in, not a mocked iframe response. Include a **previously used browser
   profile** with its existing session and saved cloak choice; do not clear
   cookies or storage to make the check pass. Confirm the authorized account
   can still use both About:Blank and Blob, and a signed-in ordinary account
   neither sees the setting nor auto-opens a window from a saved choice. Check
   no redirect happens before the new window is signed in and ready. Exercise
   both direct Worker-root and Cosmic Apps-embedded launches and the exact
   Worker-root sign-in return. The live runner's saved-Wisp fixture is useful
   for regression coverage, but does not replace this retained-profile check.
4. Promote the reviewed DogeHub Pages relay/launcher and manually managed
   companion Worker only after the checks pass. Recheck with
   `COSMIC_PRXY_REQUIRE_RELAY_CAPABILITY=true` as well as the flags above. If
   the handoff regresses, revert the DogeHub frontend and companion versions;
   old consumers can ignore the new Cosmic field. Do not relax Origin, CSP,
   Entry, or iframe sandbox restrictions to get a passing result.

## Browser limits

- A browser may block a popup without a recent user gesture; a click-to-retry
  path is needed. Cosmic's current Apps iframe does not grant `allow-popups`,
  so the embedded companion cannot open a popup there, even with a click. Test
  the direct Worker-root path separately. In a top-level Cosmic launcher, use
  Cosmic's own trusted-gesture prompt rather than widening the iframe sandbox.
- Nested top navigation can require a user click or be blocked; use the
  candidate's user-initiated fallback where supported. Don't promise a
  hands-free redirect.
- If third-party cookies are blocked or partitioned, the iframe may not see
  the existing Cosmic status or Entry cookies. The check fails closed.

Local Chromium and SQLite fixtures verify the producer policy and message
contract, not live account ownership, deployed Pages propagation, or a real
retained browser profile. Those release gates need separate evidence.
