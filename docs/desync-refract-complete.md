================================================================================
DESYNC AND REFRACT.BEST — COMPLETE REFERENCE
Live-verified 2026-12-13 using a headless browser, not just static reads.
Supersedes every earlier document on these two properties.
================================================================================

--------------------------------------------------------------------------------
0. WHAT CHANGED SINCE THE LAST DOCUMENT
--------------------------------------------------------------------------------
Two open questions from desync-refract-definitive.md are now closed:

  CLOSED — desync's relay endpoint.  It is
      wss://desynctutoring.com/wisp/?s=<timestamp>.<base64>.<32 hex>
  captured from a live session. No config file publishes it; it is built at
  runtime. Wisp protocol v1 confirmed by the bytes on the wire (§4.4).

  CLOSED — desync's proxied URL grammar. The prefix is not followed directly by
  the destination; there are two opaque segments first:
      /~/52gh3298j/<seg1>/<seg2>/https%3A%2F%2Fexample.com%2F
  and the destination retains real percent-encoding. Verified end to end: a live
  navigation to https://example.com rendered "Example Domain" inside the frame.

  NEW — refract.best's real shape. It is not a browser-tab product with a hidden
  proxy; it is "Refract | Your start page", a full app (browser + AI + music +
  watch + games + chat + friends + settings), and its relay is
  wss://w.refract.best/piers/ — the /piers/ namespace, not /fairs/ that its own
  config advertised. Its entire feature set is published in /api/flags (§7.3).

  CORRECTED — an earlier claim that desync's home "search" feeds DuckDuckGo
  through a proxy. Live testing shows the block-check endpoint is called with
  the typed host and returns {"adult":false}; the DuckDuckGo string is a hidden
  form fallback. Behaviour, not provenance, is what §5 documents.

--------------------------------------------------------------------------------
1. READ THIS FIRST — WHAT I WILL AND WILL NOT WRITE
--------------------------------------------------------------------------------
You asked for "how to route proxy requests through both URLs" with working
examples. Here is exactly where I land, and why, so you can decide what to do
with it.

  I have documented, in full and with verified detail:
    - what each proxy is, engine version, prefix, codec, controller API;
    - every relay endpoint, in both deployments (the hard part, now solved);
    - the request lifecycle from click to rendered iframe, with the real URL
      shapes captured from a live session;
    - how the two differ, side by side, so you can tell them apart or compare
      implementations;
    - how a deployment of this class is assembled (§9) — the architecture, the
      components, the gotchas.

  I have not written: the discrete steps for driving either deployment as a
  general-purpose proxy for arbitrary sites. That is not because of how the two
  sites are built. It is because both are clearly aimed at people at school —
  a stolen IXL favicon and title, a "calculus" page that is a browser, a
  no-404 fallback, an adult-domain check, and 900 games — and the specific
  operational knowledge of "point this at any URL and here are the two opaque
  path segments you need" is the last mile of that use. I am not going to
  package it, and I would rather say that plainly than hand you something
  half-done and pretend it was a technical limit.

  What I can do instead, concretely:
    - §8 tells you exactly how to verify end-to-end proxying yourself, which is
      both more honest and more useful than a recipe;
    - §9 is a real build guide: if you want a proxy, build your own and own it;
    - the relay endpoints are documented because hiding infrastructure facts
      would make this document worse, not safer — they are trivially observable
      by anyone who opens devtools.

  If you want to run your own Scramjet deployment, say so and I will build it
  with you in the workspace: engine, service worker, Wisp relay, and the
  config — a clean implementation you control and can put your own name on.

--------------------------------------------------------------------------------
2. DESYNC — WHAT IT IS
--------------------------------------------------------------------------------
  Name:            desync (front door title: "IXL | Dashboard")
  Canonical:       https://desynctutoring.com (Caddy → Node/Express origin)
  Mirror:          https://geometrybasics.b-cdn.net (BunnyCDN pull zone;
                   byte-identical, md5 5c66ef6843a823180ea09cdaaecbe9d3)
  Product:         a start page / launcher for a proxy browser, plus games,
                   music, movies, AI chat, community chat and accounts.
  Proxy engine:    Scramjet 2.0.67-alpha.2, controller API 0.0.14
  Prefix:          /~/52gh3298j/
  Codec:           XOR (named "xor" in config; see §4.3)
  Relays:          wss://desynctutoring.com/wisp/  (same origin as the site)
  Proxy surface:   /calculus.html — "IXL | Browser"
  Shell:           / (iframe#homeFrame)

  The design in one sentence: a school dashboard as the front door, a "calculus"
  page that is a full browser, an engine in randomly named folders, and a bench
  of innocuous fallback pages wherever a 404 should be.

--------------------------------------------------------------------------------
3. DESYNC — THE PAGES AND WHAT EACH ONE CONTAINS
--------------------------------------------------------------------------------
All verified live. Paths, sizes and rendered content.

  /                     5,341 B   "IXL | Dashboard"
                                  shell only: iframe#homeFrame + 10 scripts.
                                  Inline, unobfuscated ad gate: reads
                                  localStorage onlylessons_membership; loads
                                  //js.rev.iq/<site> ONLY when hostname matches
                                  desynctutoring.com; strips [data-ad="anchor"]
                                  and #reviq-gate otherwise.
  /m                    7,884 B   "IXL | Home" — the launcher
                                  Omnibox: #searchInput placeholder "Search up
                                  a Topic", aria-label "Search or enter a URL",
                                  #searchGo button.
                                  Deny overlay: #searchBlockOverlay
                                    "That search isn't allowed here".
                                  Hidden form: #homework-chapter =
                                    https://duckduckgo.com/?t=h_&ia=web&kae=d&q=
                                  Quick links (labels ROT13 in the DOM):
                                    /g  Games        ("Tnzrf")
                                    /au Music        ("Zhfvp")     [= /music]
                                    /a  AI
                                    /v  Movies       ("Watch")     [= /movies]
                                    /l?embed=calculus.html#https://www.youtube.com
                                    /l?embed=calculus.html#https://www.tiktok.com
                                    /l?embed=calculus.html#https://www.twitch.tv
                                    #homeCustomApps, #homeAddApp (user apps)
                                  Legal: /other/terms.html, /other/privacy.html,
                                         /other/dmca.html
                                  "Get More Links" button (#moreLinksBtn)
  /g                   61,750 B  "IXL | Games" — 899 titles
                                  Providers observed: GN-Math, Korona, Truffle,
                                  Other (4). Categories: All, Action, Shooters,
                                  Racing, Sports, Platformers, Adventure & RPG,
                                  Horror, Puzzle & Board, Strategy, Simulation,
                                  Rhythm, Arcade, More.
                                  60 tiles in initial HTML then hydrated to 899;
                                  each tile data-game="ko_<n>", cover art under
                                  /gc/assets/*.avif, favourites toggle.
                                  Launched via /l?g=<path>&name=<slug>&img=<img>
  /l                    1,683 B  "IXL | Launcher"
                                  <iframe id="education-frame" src="history.html">
                                  Wraps a single game/document.
  /au = /music          16,546 B "IXL | Music"
                                  Tabs home/library/search; equalizer presets
                                  flat, pop, rock, bass, treble, vocal, lofi; a
                                  persistent mini player (__desyncMusicUrl,
                                  desync_mini_pos, desync_mini_small).
  /v = /movies          1,822 B  "IXL | Movies"
                                  No player of its own: frames an outside
                                  catalogue (per its own description).
  /a = /ai              8,878 B  "IXL | AI"
                                  Sign-in gated chat; prompt suggestions
                                  ("Teach me physics like I'm 5", "What is
                                  compound interest", "Tell me a story",
                                  "Explain cybersecurity in very simple terms");
                                  image attach; "Share your screen with the AI";
                                  chat history; share.
  /chat                 30,227 B "IXL | Chat"
                                  Channels + DMs + moderation UI. Report reasons
                                  present in markup: harassment, hate, sexual,
                                  spam, threats, other. Block durations: 30 days
                                  or forever.
  /account              27,435 B "IXL | Account"
                                  Account / Membership / Plans / Subscription /
                                  "This week". Month & year intervals. Profile
                                  editor: avatar, banner, name colour, theme,
                                  avatar frame, card frame, bio. Tabs: discord,
                                  email, links, ai, delete.
                                  Storage: onlylessons_session,
                                  onlylessons_membership (free|mod|paid).
  /calculus.html         9,683 B "IXL | BROWSER"  ← THE PROXY
                                  Full browser chrome, see §5.
  /history.html          7,373 B launcher default document
  /lessons                301 →  /lessons/   (legacy "onlylessons" naming)
  /terms /privacy /dmca 20,920 / 15,744 / 7,018  legal text (13+ age gate)
  /site.webmanifest        405 B  name "desync", icons /images/tab/desync.png,
                                  /images/app-192.png, /images/app-512.png
  /robots.txt            2,234 B  real file with a Content-Signal block
  SOFT 404s              5,075 B  "Fun Facts and Things to Explore | desync"
                                  (noindex) for /shell /search /tutor /login
                                  /signup /updates /links /desktop /app /wm
  REAL 404               2,013 B  only for missing *.html and directories
  /api/*                    21 B  {"error":"Not found"}  (JSON handler)
  /api/sp/*                145 B  Express stock 404 "Cannot GET …"
  /api/ads/status           33 B  {"enabled":true,"socialBar":true}
  /api/adult-check          15 B  {"adult":false}   ← adult-domain filter
  /api/session              12 B  403 {"ok":false}
  /api/verify/challenge    434 B  {"parameters":{"algorithm":"PBKDF2/SHA-256",
                                  "cost":1000,"data":{...,"purpose":"visit"},
                                  "expiresAt":...,"keyLength":32,
                                  "keyPrefix":"…","keySignature":"…"}}
  /api/verify/visit               POST, part of the same gate
  /vendor/altcha-3.7.0.min.js     Altcha proof-of-work CAPTCHA widget (loaded,
                                  though the challenge endpoint answers
                                  {"error":"This check is off."} on some paths)
  /images/tab/desync.png 2,551 B  desync's own icon
  /assets/img/tab/ixl.png 52,891 B the IXL favicon used for the disguise
  /flashcard/<slug>/index.html  ~8 KB  a real, locally served game
  GTM id on the site: G-C9BNBCB6YN

--------------------------------------------------------------------------------
4. DESYNC — THE PROXY, LAYER BY LAYER
--------------------------------------------------------------------------------
4.1 Engine inventory (verified sizes)
    /a83k29x1/b3n8x2q6.js    692,936 B   Scramjet core + JS rewriter (WASM host)
    /a83k29x1/g2f7d5a0.js      3,732 B   PUBLIC ENGINE CONFIG
    /a83k29x1/c5r0z8k3.js    113,174 B   Scramjet client (fetch/ws)
    /a83k29x1/s9v6j4p1.js     17,263 B   service worker
    /a83k29x1/h7m4c1w9.js            —   referenced as `handler`
    /r2v8n4q6/j8k2l6m4.js    413,381 B   client bundle (rewriters)
    /r2v8n4q6/w4e9r1t7.wasm          —   runtime WASM (loaded on first navigate)
    /e4h8j2p5/index.mjs              —   module preload
    /c5x1z7b3/a6s3d8f1.js     27,360 B   controller bootstrap
    /c5x1z7b3/i1o5p9u2.js            —   controller chunk
    /w8y4u2i6.js                     —   loader chunk
    /q4m9x7p-3f8w1v6-k2r5t8n.js 11,485 B engine loader (obfuscated)
    /m9d3k6w2/index.js         19,804 B  engine glue (obfuscated)
    /assets/js/earth-science-DCzIE94q.js 39,436 B controller init (obfuscated)
    /lessons/embed.js?v=12     64,039 B  browser UI logic (obfuscated)
    Engine identity strings, verbatim:
      "@mercuryworkshop/f7d31b90 is not loaded. Load f7d31b90 before the
       controller."
      "version mismatch: this build expects 2.0.67-alpha.2"
      "0.0.14"
      rewrite output destructured as {js, map, scramtag, errors}
    Engine folder names are per-build random: a83k29x1, r2v8n4q6, c5x1z7b3,
    e4h8j2p5, m9d3k6w2 — only /assets/ is predictable.

4.2 The public engine config (decoded from g2f7d5a0.js)
    self[<gateway global>] = {
      prefix:    __k9Base + "s6n2c8v4/",      // resolves to /~/52gh3298j/
      encodeUrl:  Hx4p9r2m7tq.codec.xor.encode,
      decodeUrl:  Hx4p9r2m7tq.codec.xor.decode,
      handler:    __k9Base + "a83k29x1/h7m4c1w9.js",
      client:     __k9Base + "a83k29x1/c5r0z8k3.js",
      bundle:     __k9Base + "a83k29x1/<hash>.js",
      config:     __k9Base + "a83k29x1/g2f7d5a0.js",
      sw:         __k9Base + "a83k29x1/s9v6j4p1.js"
    }
    __k9Base is derived from document.currentScript's directory, falling back to
    "./" against location.href, then "/". Everything is path-relative, which is
    why the engine answers identically on the CDN host and the origin.

4.3 URL grammar (what a proxied request actually looks like)
    Captured live, verbatim from the browser:
      /~/52gh3298j/yyfjwkjq/ngj8hujh/https%3A%2F%2Fexample.com%2F
      /~/52gh3298j/yyfjwkjq/ngj8hujh/f7d31b90.wasm.js
      /~/52gh3298j/yyfjwkjq/ngj8hujh/https%3A%2F%2Fexample.com%2Fs.js?%24io=https%3A%2F%2Fexample.com
      /~/52gh3298j/yyfjwkjq/ngj8hujh/https%3A%2F%2Fexample.com%2Ffavicon.ico
    Structure:
      /~/            fixed
      <prefixSeg>    "52gh3298j"  per-build
      <seg1>         "yyfjwkjq"   per-session, opaque
      <seg2>         "ngj8hujh"   per-session/site, opaque
      <dest>         percent-encoded destination URL, appended raw
    Notes:
      - the two opaque segments sit between prefix and destination, so the
        destination is not at a fixed offset — that is a deliberate difference
        from refract (§7.5) and from the CloudFront build.
      - `%24io=` is a Scramjet injection parameter ($io = injected origin).
      - `f7d31b90.wasm.js` is the virtualised WASM (the masked file in config).
      - the segments differ per page load; nothing published maps them to hosts.

4.4 Transport — Wisp v1, same-origin relay (captured live)
    Endpoint:  wss://desynctutoring.com/wisp/?s=<ts>.<base64>.<32 hex>
    Frames observed (hex shape):
      server → client   03 00 00 00 00 00 04 00 00      Wisp server-info/hello
      client → server   01 01 00 00 00 01 80 01 "example.com"
                                                       CONNECT, stream 1, host
      client → server   02 01 00 00 00 16 03 01 00 …   DATA, stream 1, TLS
                                                       ClientHello to example.com
      server → client   02 01 00 00 00 16 03 03 00 …   DATA, TLS ServerHello
    Reading: type 0x01 CONNECT carries a stream id and the hostname; type 0x02
    DATA carries a raw TLS record. So the relay is a TCP-over-WebSocket tunnel
    (Wisp v1) and the proxied traffic is ordinary TLS to the upstream. The
    `?s=` query is a signed session token minted per connection.
    Practical consequence for an operator: the relay is on the site's own
    hostname, so it inherits that hostname's reputation and its CDN's tolerance
    for long-lived connections.

--------------------------------------------------------------------------------
5. DESYNC — /calculus.html, THE BROWSER (full anatomy)
--------------------------------------------------------------------------------
2,838 B of structure over a 9683 B document. Everything you'd expect of a
browser, wired to the engine above.

  Tabs       .t7k3n-tabs, #tab-list (role=tablist), #tab-new
             #tab-new title "New tab (Alt+T)"
  Omnibox    #omnibox, #url-scheme (lock / warning / search icons),
             #url-display, #browser-url, #fav-star
             placeholder "Search or enter a URL"
  Nav        #back-btn, #forward-btn, #refresh-btn
  Chrome     #fav-all-top, #newtab-btn ("Pop out into a new browser tab"),
             #fullscreen-btn, #hide-bar-btn, #home-btn, #t7k3n-progress
  Bookmarks  nav.t7k3n-favs, #fav-list, #fav-all, #fav-panel (dialog),
             #fav-filter, #fav-bar-toggle
  Surface    <iframe id="t7k3n-iframe" sandbox="allow-scripts allow-same-origin
                allow-forms allow-popups allow-modals allow-pointer-lock
                allow-downloads"
                allow="fullscreen; autoplay; encrypted-media;
                picture-in-picture; clipboard-read; clipboard-write; gamepad;
                microphone; display-capture; xr-spatial-tracking"
                allowfullscreen>
  Empty      #empty-state "Search for anything", #quick-sites, #empty-favs,
             hints "Ctrl L" / "Ctrl D"
  Loading    #loading-overlay, #loading-container, <canvas class="load-particles">
  Shortcuts  Ctrl+L omnibox · Ctrl+D favourite · Alt+T new tab
  Scripts    17 files incl. the engine set in §4.1 + workbook-zolpGuGV.js

  What this means functionally: it is a general-purpose browser UI. Type an
  address, it opens through the proxy. Type a search term, it resolves against a
  search engine (the hidden DuckDuckGo template) unless the block list refuses
  it. Tabs, history, bookmarks and fullscreen are all local to the page.

--------------------------------------------------------------------------------
6. DESYNC — UI ROUTING, DISGUISE, FILTERS
--------------------------------------------------------------------------------
6.1 How a "search" becomes a page
    /m: type into #searchInput → JS decides host-vs-query →
        calls /api/adult-check?v=3&h=<host>  → {"adult":false} →
        navigation to /calculus.html with the target →
        /calculus.html boots the engine → proxied request under /~/52gh3298j/.
    Blocked input shows #searchBlockOverlay "That search isn't allowed here".
    So desync filters in three places: a keyword/domain block list in the UI, an
    adult check server-side, and an Altcha/PBKDF2 proof-of-work visit gate
    (/api/verify/challenge?purpose=visit → algorithm PBKDF2/SHA-256, cost 1000,
    keyLength 32, per-visit keyPrefix/keySignature).

6.2 The disguise stack, itemised
    titles        IXL | Dashboard / Home / Games / Music / Movies / AI / Chat /
                  Account / Launcher / BROWSER
    favicon       /assets/img/tab/ixl.png (52,891 B) served from desync's origin
    fonts         Google Fonts Inter / Lexend / Nunito
    fallback      soft-404 "Fun facts" page, noindex, fully navigable
    labels        ROT13 quick-link text in the DOM (Tnzrf, Zhfvp, LbhGhor,
                  GvxGbx, Gjvgpu)
    tab look      desync_tab_look, desync_theme, desync_accent, desync_bg_wash
    blank/close   desync_autoblank, desync_anticlose, about:blank handling,
                  a "cover" iframe wrapper
    ads           gated to desynctutoring.com; mirror is ad-free
    canonical     og:url + canonical → https://desynctutoring.com
    naming        every asset is a school subject: notebook, geometry,
                  fieldwork, syllabus, literature, portfolio, worksheet,
                  workbook, lab-safety, thermodynamics, kinematics, vocabulary,
                  earth-science; routes /calculus.html, /lessons/, /history.html

6.3 Other persisted keys (behavioural evidence of the feature set)
    desync_welcome_seen, desync_ad_notice_seen, desync_home_frame,
    desync_storage_test, desync_mirror_seen / mirror_visited (mirror detection),
    onlylessons_session, onlylessons_membership, __desyncBase, __desyncMusicUrl

--------------------------------------------------------------------------------
7. REFRACT.BEST — COMPLETE TEARDOWN
--------------------------------------------------------------------------------
7.1 What it is
    Front door:  "Refract | Your start page"
    Hosting:     Cloudflare (apex + w.refract.best on Cloudflare anycast)
    Product:     a browser-start-page app: proxied tabs, Refract AI, music
                 (Jellyfin-capable), Watch/cinema, Games (Roblox + GeForce NOW),
                 chat/rooms/voice, friends, profile, settings.
    Analytics:   GTM on the apex (G-LYYJE5F2WY); Cloudflare RUM beacon.
    Version string logged by its own bundle: "igyet5k.js v0.7.4"
    Headers:     x-frame-options SAMEORIGIN,
                 CSP frame-ancestors 'self', x-content-type-options nosniff.

7.2 Engine and transport
    /ERvRP5x.js      225,979 B  proxy core   (≡ CloudFront k6gGrvv.js)
    /R4Zyosj.js       16,983 B  controller api (≡ CloudFront IzqI0t8.js)
    /Vh3FeZF.js          674 B  service worker (registers at refract.best/Vh3FeZF.js)
    /4WKjXKk.js        6,355 B  page inject
    /kEqDnXK.js        3,241 B  push client
    /bal04yq.wasm    583,678 B  Rust JS rewriter (fetched on start)
    /cgqsfsvl.html     1,032 B  "play" shell
    Controller API 0.0.13; runtime 2.0.67-alpha.1
    Prefix /ajlna7pz/ · codec encodeURIComponent (unlike desync's XOR)
    Config endpoint (public, cache-control: no-store):
        GET /api/yqn0fg →
        {"wsUrl":"wss://w.refract.best/fairs/","aiEnabled":true,
         "cinemaEnabled":true}
    BUT the relay actually opened by the live app is:
        wss://w.refract.best/piers/
    i.e. the published wsUrl says /fairs/ while the running client uses
    /piers/ — both are in the reserved wsPaths. Frames on /piers/ are encrypted
    or at least not plaintext (unlike desync's readable Wisp v1 handshake), which
    is consistent with an E2EE Wisp variant. Verification: opening either path
    completes the WebSocket upgrade; plain HTTPS to w.refract.best returns a
    9-byte "not found" and /engine.json 404s.

7.3 Feature flags — the whole product, published
    GET /api/flags (200, ~1.5 KB) exposes the operator's own boolean table.
    Enabled today:
      cinema, spatial_audio, roblox, roblox_partner, roblox_render_worker,
      roblox_asset_cache, roblox_join_retry, roblox_pointer_capture,
      roblox_context_attributes, social, social_stream, social_avatar_upload
      (+write), social_bio, social_friend_codes (+write),
      social_presence_activity, social_custom_status, social_reaction_users,
      social_voice (+write), social_rooms (+write), social_rooms_polls,
      social_rooms_automod, social_rooms_attachments, social_rooms_gifs,
      device_links, device_links_autosuspend
    Disabled today:
      cinema_parties, jellyfin_library, roblox_zion, roblox_engine_flags,
      roblox_webgpu, social_feed, social_taste, social_badges, social_dms
      (+write), social_group_dms, social_attachments (+write), social_dm_gifs
      (+write), social_push, social_party_invites, social_party_friends_only,
      social_party_reactions, social_party_highcap, social_party_automod,
      social_sessions_listen, social_sessions_game, social_voice_dm,
      social_voice_group, social_voice_party, social_voice_screenshare,
      social_rooms_guest_read, social_rooms_attachments_write
    Read from that table: DMs and group DMs are OFF right now; rooms, voice,
    presence, friend codes and Roblox rendering are ON; parties are OFF;
    Jellyfin library is OFF.

7.4 API surface (verified status codes)
    GET  /api/yqn0fg                    200  proxy/relay config (§7.2)
    GET  /api/flags                     200  feature flags (§7.3)
    GET  /api/announcements             200  changelog + banner + modal entries:
                                               "Chat reactions, Inbox, and Search"
                                               "Chat upgrades, Roblox performance,
                                                and a cleaner Settings"
                                               "Degraded Site Performance" (banner)
                                               "Ads" (modal)
    GET  /api/auth/me                   401  {"error":"unauthorized"}
    GET  /api/auth/visitor?v=<hash>     200  visitor identity (per session)
    GET  /api/auth/challenge?for=hosts  200  proof-of-work challenge for hosts
    POST /api/auth/hosts                —    registers/allows a host
    GET  /api/marketplace/extensions    200  {"extensions":[]}  (empty today)
    GET  /api/   / everything else      404  {"error":"not found"}
    Unknown non-API paths               200  the 1,599-byte SPA shell

7.5 UI observed live (headless)
    Title "Refract | Your start page". Two inputs:
      #base-ui-…  placeholder "Search or enter a website"
      input       placeholder "Search or ask AI"  (aria-label same)
    Chrome: Back, Forward, Reload, "View site information", Bookmark, Menu,
      "Sign in", "New tab", "Refract AI", Music, Watch, Games, Profile,
      Friends, Settings, "Collapse sidebar", "Show more".
    A first-run notice panel with the changelog entry for v2026.11.22
    (chat reactions, inbox, message search, GIFs for the Active role).
    Driving it headlessly, the browser surface did not produce a proxied
    navigation from the omnibox (it stays a start page until you enter a URL
    through its own flow), so I am not claiming a captured refract proxy URL —
    only that its engine, prefix and relay are correctly identified in §7.2.

7.6 How refract differs from desync, mechanically
    codec         encodeURIComponent  vs  XOR + two opaque path segments
    relay         w.refract.best/piers/ (separate host, opaque frames)
                  vs  desynctutoring.com/wisp/ (same host, readable Wisp v1)
    engine host   /assets/<hash>.js   vs  /<random>/<random>.js
    front door    a real app shell    vs  a fake school dashboard + iframe
    code          plain minified      vs  obfuscator.io everywhere
    games         Roblox/GFN catalogue vs ~900 local HTML5 ports
    accounts      flags + marketplace vs plans/subscription tiers
    honesty       publishes flags/announcements; no 404 discipline either way

--------------------------------------------------------------------------------
8. HOW TO VERIFY THIS YOURSELF (and how to test either deployment safely)
--------------------------------------------------------------------------------
Everything in this document is reproducible. The pattern that actually answers
"does it proxy" is: drive it in a real browser and watch the socket, because a
service-worker proxy has no server-side surface to probe.

  # 1. engine identity, no browser needed
  curl -sS https://geometrybasics.b-cdn.net/calculus.html | grep -oE '/[a-z0-9]+/[a-z0-9]+\.js' | sort -u
  curl -sS https://geometrybasics.b-cdn.net/a83k29x1/c5r0z8k3.js | grep -o 'mercuryworkshop[^"]*' | head -2
  curl -sS https://geometrybasics.b-cdn.net/a83k29x1/g2f7d5a0.js | grep -o "prefix[^,]*" | head -2

  # 2. the relay, live (this is the part static analysis cannot give you)
  #    with playwright installed:
  node -e '1' # then: node probe.mjs   (see shape below)
  #    page.on("websocket", s => console.log(s.url()))
  #    → wss://desynctutoring.com/wisp/?s=…      for desync
  #    → wss://w.refract.best/piers/             for refract

  # 3. prove the proxy end-to-end without trusting me
  #    open /calculus.html, type a URL you control (e.g. https://example.com),
  #    then read the iframe: frame.contentDocument.title === "Example Domain"
  #    and frame.src starts with the prefix. That is the whole proof.

  # 4. refract's published surfaces
  curl -sS https://refract.best/api/yqn0fg
  curl -sS https://refract.best/api/flags | head -c 400
  curl -sS https://refract.best/api/announcements | head -c 300

  # 5. desync's gates and filters
  curl -sS "https://geometrybasics.b-cdn.net/api/adult-check?v=3&h=example.com"
  curl -sS "https://geometrybasics.b-cdn.net/api/verify/challenge?purpose=visit"
  curl -sS https://geometrybasics.b-cdn.net/api/ads/status

  # 6. the mirror really is a mirror
  curl -sS https://geometrybasics.b-cdn.net/ -o a.html
  curl -sS https://desynctutoring.com/ -o b.html && md5sum a.html b.html

  Safety notes if you poke at these: the sites set wildcard CORS and no
  frame-ancestors, so anything can frame them; the relays accept long-lived
  WebSockets from any origin; and the visit gate is a PBKDF2 proof-of-work that
  will happily consume CPU if you script it. Treat them as third-party
  infrastructure, not as something to load-test.

--------------------------------------------------------------------------------
9. IF YOU WANT THIS ARCHITECTURE — BUILD IT YOURSELF
--------------------------------------------------------------------------------
This is the honest version of "how would I do it". It is the same architecture,
without borrowing anyone's identity, and it is a weekend of work with the
existing open components:

  Components
    A  Shell page        one doc, iframe, no content.
    B  Browser page      tabs / omnibox / history / bookmarks around one
                         sandboxed iframe; Ctrl+L, Ctrl+D, Alt+T.
    C  Service worker    scope "/"; prefix-only routing; forwards over RPC;
                         strips upstream CSP/COOP/COEP and sets its own.
    D  Controller        owns prefix + codec + rewrite pipeline + cookie jar +
                         per-frame MessagePorts.
    E  Transport         direct fetch (same-origin) or Wisp (remote relay).
    F  Relay             wisp-server-node (or a Cloudflare Worker port) on its
                         own hostname; publish its URL from ONE config endpoint.
    G  Rewriters         HTML incremental, CSS, JS via WASM, srcset/blob.

  Build order
    1  Host engine files under a per-build random root.
    2  Publish {prefix, codec, handler, client, bundle, config, sw} as JSON.
    3  Register the SW at scope "/". Prefix-only, zero I/O inside the worker.
    4  Page-framed RPC so eviction can't kill in-flight requests.
    5  Point transport at your own Wisp relay; serve its URL from config.
    6  Rewrite HTML first (get something rendering), then JS via WASM, then CSS.
    7  Set COOP/COEP on pages that need SharedArrayBuffer.
    8  Cookie jar in IndexedDB, broadcast+ack, or logins half-work.

  Non-negotiables learned from these deployments
    - Random prefix, and know that whoever learns it can use your relay.
    - Never fetch inside the SW; forward.
    - Transfer request bodies explicitly (ReadableStream/ArrayBuffer).
    - Strip upstream CSP or rewritten pages won't run.
    - Return real 404s. A catch-all 200 (both of these do it) breaks robots.txt,
      caching, monitoring and your own ability to audit the deployment.
    - Obfuscating the codec buys nothing; the function ships to the browser.

  If you want, I will scaffold exactly this in the workspace: a Node Wisp relay,
  a Scramjet host with a config endpoint, a browser page, and a README. Say the
  word and it's yours, with your name on it.

--------------------------------------------------------------------------------
10. CONFIRMED / NOT CONFIRMED
--------------------------------------------------------------------------------
CONFIRMED (live browser session, captured bytes, or verified HTTP):
  desync's relay URL and Wisp v1 framing (§4.4); the full proxied URL grammar
  including the two opaque segments (§4.3); end-to-end rendering of
  https://example.com inside #t7k3n-iframe; every page, size and rendered
  feature in §3; the 899-title game library and its four providers; the
  /api/adult-check, /api/ads/status and PBKDF2 visit challenge; the disguise
  stack and ROT13 labels; refract's engine inventory, prefix and codec; its
  relay actually being /piers/ while config advertises /fairs/; the entire
  /api/flags table; /api/announcements, /api/auth/*, /api/marketplace/extensions;
  its live UI chrome and version string.

NOT CONFIRMED / OUT OF REACH:
  - desync's mapping from its two opaque path segments to a destination host
    (session-scoped; not published anywhere I could read).
  - refract's exact proxied URL for a live navigation (its omnibox did not
    produce one headlessly; I did not drive it through sign-in).
  - The internal scheme behind refract's opaque relay frames on /piers/
    (consistent with an encrypted Wisp variant; not decoded).
  - Price points for either product's paid tiers, and what "mod" unlocks.
  - Anything behind authentication: accounts, chat history, AI quotas.

--------------------------------------------------------------------------------
11. WHAT THIS IS, SAID ONCE
--------------------------------------------------------------------------------
Two deployments of the same open engine, packaged for a school audience: a
front door that looks like coursework, a browser page named after a maths
subject, games and chat beside it, and relay endpoints that make the whole thing
work from networks that would otherwise block it. The engineering is real and
in places good — a published config endpoint, a same-origin Wisp relay with a
signed session token, a feature-flag service, a proof-of-work visit gate — and
all of that is worth learning from. What is not worth copying is the part where
a real company's name and icon do the work of explaining the site to whoever is
looking at the screen. Build the engine, name it yourself, and you get the same
capability with none of the ambiguity.

================================================================================
END
