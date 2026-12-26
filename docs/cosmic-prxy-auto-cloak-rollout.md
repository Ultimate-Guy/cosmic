# Cosmic Pr-xy Auto Cloak rollout

Companion change: [DogeHub PR #40](https://github.com/Ultimate-Guy/dogehub-staticv2/pull/40).
Cosmic's existing status iframe replies to its existing trusted Pages parent
with `type`, `signedIn`, `entry`, and the boolean `allowAutoCloak`. Only the
active account bound to the verified status cookie can qualify, and only for
`thedevilangel` with valid Entry. The cookie format, expiry, message sender
checks, and exact configured Worker-root login return are unchanged. No
account identifier or credential is added to the reply. The relay JWT is a
separate interface and is unchanged.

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
  the direct Worker-root path separately rather than widening the iframe sandbox.
- Nested top navigation can require a user click or be blocked; use the
  candidate's user-initiated fallback where supported. Don't promise a
  hands-free redirect.
- If third-party cookies are blocked or partitioned, the iframe may not see
  the existing Cosmic status or Entry cookies. The check fails closed.

Local Chromium and SQLite fixtures verify the producer policy and message
contract, not live account ownership, deployed Pages propagation, or a real
retained browser profile. Those release gates need separate evidence.
