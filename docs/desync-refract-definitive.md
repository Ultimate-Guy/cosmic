================================================================================
DESYNC + REFRACT.BEST — DEFINITIVE ENGINEERING REFERENCE
Subjects:  https://geometrybasics.b-cdn.net/   (CDN mirror)
           https://desynctutoring.com/         (origin)
           https://refract.best/               (separate deployment, same stack)
Written:   2026-12-13 (supersedes desync-definitive.md and
           desync-geometrybasics-routing.md)
Audience:  engineer with no prior context. Read §0 first, then use as reference.
================================================================================

--------------------------------------------------------------------------------
0. CORRECTION NOTICE — READ BEFORE ANYTHING ELSE
--------------------------------------------------------------------------------
An earlier version of this analysis concluded "desync is not a proxy."
THAT WAS WRONG, and this document corrects it. I reached that conclusion by
auditing the bundles loaded by the index shell (/), where there genuinely is no
proxy code. The proxy does not live there. It lives on a different page:

    /calculus.html   —   <title>IXL | Browser</title>

That page is a complete in-browser web browser (tabs, omnibox, back/forward,
reload, favourites, fullscreen) with a sandboxed iframe, and it boots Scramjet —
the same rewriting engine used by refract.best and by the CloudFront site. The
home page's "Search up a Topic" box is not a search box; it is the entry point
that launches that browser with whatever URL you type.

Evidence that settles it (all reproducible, §12):
  - /calculus.html loads nine engine scripts, including
      /a83k29x1/b3n8x2q6.js   692,936 bytes   Scramjet core + JS rewriter
      /a83k29x1/c5r0z8k3.js   113,174 bytes   Scramjet client
      /a83k29x1/s9v6j4p1.js    17,263 bytes   service worker
      /a83k29x1/g2f7d5a0.js     3,732 bytes   public engine config
  - The controller string appears verbatim in the code:
      "@mercuryworkshop/f7d31b90 is not loaded. Load f7d31b90 before the
       controller."      and      "version mismatch: this build expects
       2.0.67-alpha.2"
  - The rewritten-page return value is destructured as
      let {js, map, scramtag, errors} = ...
    "scramtag" is a Scramjet identifier — the engine identifies itself.
  - The engine's own URL codec is named "xor"; the prefix is
    "/~/52gh3298j/".
  - The service worker strips exactly the header set a rewriter must strip
    and applies COOP/COEP, as every Scramjet deployment does.

So the accurate model is: **desync is a Scramjet proxy that hides its browser
and its engine on unlisted pages, presents an education dashboard as the front
door, and routes its traffic to a remote Wisp backend.** The disguise and the
proxy are the same product; I had only found the disguise.

--------------------------------------------------------------------------------
1. GLOSSARY (everything this document assumes)
--------------------------------------------------------------------------------
Origin            The server that really holds the files. Here: a Node/Express
                  app behind Caddy at desynctutoring.com.
CDN / pull zone   Cached copies of the origin near users; a "pull zone" fetches
                  from origin on first request (BunnyCDN here).
Edge              The CDN server nearest the visitor.
Shell             A page with no content of its own; it hosts the real content
                  in an iframe.
Proxy (here)      Software that fetches a third-party site on the user's behalf
                  and rewrites its HTML/JS/CSS so it renders under the proxy's
                  own origin. Two families exist: service-worker proxies
                  (rewrite inside the browser) and server-side proxies (rewrite
                  in a Node/Worker/Go process and stream back HTML).
Scramjet          A service-worker proxy engine by Mercuryworkshop. Rewrites
                  pages in the browser, using a Rust/WASM JS rewriter.
Wisp              The websocket protocol Scramjet uses to reach an upstream
                  ("relay") when the deployment runs a remote backend.
Bare / barews     Bare-client transport layer; "barews" is the WebSocket wrapper
                  a Bare client uses instead of the browser's own WebSocket.
Prefix            The URL namespace a proxy reserves for rewritten pages, e.g.
                  /~/52gh3298j/https%3A%2F%2Fexample.com%2F.
Codec             How a destination URL is encoded into that namespace.
                  desync uses "xor"; refract uses encodeURIComponent.
Omnibox           The combined address+search bar in a browser UI.
Soft 404          Serving a normal page where a 404 belongs.
Obfuscation       Renaming and encoding code so it is hard to read. Reversible.
String array      Obfuscator technique: every literal string is moved into one
                  encoded array and fetched by index through a decoder.
COOP / COEP       Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy.
                  Required to enable SharedArrayBuffer (and thus WASM threads).
Altcha            A proof-of-work CAPTCHA widget (seen in desync's server code).

--------------------------------------------------------------------------------
2. THE TWO DEPLOYMENTS AT A GLANCE
--------------------------------------------------------------------------------
                        desync                          refract.best
  Front door            /  "IXL | Dashboard"            /  "Numera | Math practice"
  Hosting               BunnyCDN pull zone → Caddy      Cloudflare
                        → Node/Express
  Mirror of             desynctutoring.com (identical)  none observed
  Browser page          /calculus.html "IXL | Browser"  SPA shell (React) itself
  Proxy engine          Scramjet 2.0.67-alpha.2         Scramjet 2.0.67-alpha.1
  Controller API        0.0.14                          0.0.13
  URL codec             XOR ("codec.xor.encode/decode") encodeURIComponent
  Proxy prefix          /~/52gh3298j/                  /ajlna7pz/
  Engine file base      /a83k29x1/  (random)            /assets/ (hashed names)
  Transport backend     barews/Wisp, endpoint resolved  wss://w.refract.best/fairs/
                        at runtime (not on this host)   (published in /api/yqn0fg)
  Gateway endpoints     /api/* JSON 404, /api/sp/*      /api/yqn0fg (config)
                        Express 404                      /api/marketplace/extensions
  Client code           obfuscator.io over everything    plain minified
  Proxy engine size     692,936 + 113,174 + 413,381 B   225,979 + 16,983 B
  Games                 ~60 local titles (/flashcard/…) Roblox/GFN catalogue
  Media                 music player, movies, YouTube   cinema/AI flags
  Accounts/billing      plans, subscription, tiers      account + marketplace
  CAPTCHA/verification  Altcha, currently disabled      n/a observed

  Both are the same class of product: a school-branded page in front of a
  Scramjet proxy with games, media and chat beside it. They differ in packaging,
  in where the engine lives, and in how the URL codec works.

--------------------------------------------------------------------------------
3. HOSTING AND TOPOLOGY (desync)
--------------------------------------------------------------------------------
CONFIRMED

   Visitor ──► geometrybasics.b-cdn.net ──► BunnyCDN edge ──► origin
                                                                 │
                                             desynctutoring.com ──┤ (Caddy)
                                                                 │
                                                        Node/Express app
                                                                 │
                                     ┌───────────────────────────┴──────────┐
                                     │ static pages, /assets, /api,          │
                                     │ Scramjet engine at /a83k29x1/*        │
                                     └──────────────────────────────────────┘
                                                                 │
                                   engine proxy traffic ─────────┘
                                        │
                                        ▼
                              barews / Wisp relay
                              (endpoint supplied at runtime;
                               NOT served from this origin)

  PROOF the CDN mirror and the origin are one site:
    md5(geometrybasics.b-cdn.net/) == md5(desynctutoring.com/) ==
    5c66ef6843a823180ea09cdaaecbe9d3   (5,341 bytes)
  PROOF the engine is served by both hosts (so it is the site's own engine, not
  a CDN-only artefact):
    GET https://desynctutoring.com/a83k29x1/b3n8x2q6.js   → 200, 692,936
    GET https://desynctutoring.com/a83k29x1/s9v6j4p1.js   → 200,  17,263
    GET https://desynctutoring.com/calculus.html          → 200,   9,683
    GET https://desynctutoring.com/lessons/embed.js       → 200,  64,039

  Edge headers (verbatim):
      cache-control: no-store
      access-control-allow-origin: *
      content-security-policy: object-src 'none'; base-uri 'self'
        (no script-src, no frame-ancestors — anything can be framed/loaded)
      referrer-policy: strict-origin-when-cross-origin
      permissions-policy: geolocation=()
      strict-transport-security: max-age=15552000
      x-content-type-options: nosniff
      cdn-pullzone: 6760614 / cdn-edgestorageid: 986 / cdn-cache: MISS
      cdn-requestpullsuccess: True / cdn-requestpullcode: 200

  ORIGIN FINGERPRINT (CONFIRMED): /api/sp/* returns Express's stock
  "Cannot GET /api/sp/prefetch/" page, while /api/* returns a 21-byte
  {"error":"Not found"}. Two different 404 handlers → a Node/Express app with at
  least two mounted routers.

--------------------------------------------------------------------------------
4. THE PROXY — WHAT IT IS AND HOW IT ROUTES
--------------------------------------------------------------------------------
CONFIRMED. desync runs Scramjet, the service-worker rewriting proxy.

4.1 Engine identity
  "@mercuryworkshop/f7d31b90 is not loaded. Load f7d31b90 before the
   controller."
  "version mismatch: this build expects 2.0.67-alpha.2, but the loaded runtime
   is <x>"
  "0.0.14"   ← controller API version
  Return shape: {js, map, scramtag, errors}   ← Scramjet rewrite output
  Public config object (from /a83k29x1/g2f7d5a0.js, decoded):
      self[<gateway global>] = {
        prefix:     __k9Base + "s6n2c8v4/",        // → "/~/52gh3298j/"
        encodeUrl:  Hx4p9r2m7tq.codec.xor.encode,
        decodeUrl:  Hx4p9r2m7tq.codec.xor.decode,
        handler:    __k9Base + "a83k29x1/h7m4c1w9.js",
        client:     __k9Base + "a83k29x1/c5r0z8k3.js",
        bundle:     __k9Base + "a83k29x1/<hash>.js",
        config:     __k9Base + "a83k29x1/g2f7d5a0.js",
        sw:         __k9Base + "a83k29x1/s9v6j4p1.js"
      }
  __k9Base is computed at runtime as the directory of document.currentScript,
  falling back to "./" against location.href, then "/". So the whole engine is
  path-relative and relocatable — that is why the same files answer on both the
  CDN host and the origin.

4.2 The prefix and the codec
  Prefix:   /~/52gh3298j/
            (nested one level under "~" so it can never collide with a real
             route, and generated per build)
  Codec:    named "xor". It is NOT plain encodeURIComponent like refract; the
            destination is XOR-transformed before it is placed in the path.
            Consequence: you cannot read a proxied destination by eye, and you
            cannot construct one by hand without the key shipped in the bundle.
  Shape:    /~/52gh3298j/<encoded destination>
            Verified: without a live controller, the origin answers
              404 "Not found" (9 bytes, text/plain) for anything under the prefix.

4.3 Why the prefix 404s from the outside
  The prefix is consumed by the service worker inside the page, not by the
  server. A curl request has no service worker, so it falls through to the
  origin's normal router and 404s. That is the correct, expected behaviour for
  every service-worker proxy, and it is NOT evidence that the proxy is absent
  (this is exactly the mistake the earlier report made).

4.4 Request lifecycle inside desync (end to end)
   1. Visitor lands on / — the shell. Nothing proxy-related loads.
   2. Visitor types a URL or search into "Search up a Topic", or clicks an app
      shortcut. Both resolve to a navigation to:
        /calculus.html  … or  /l?embed=calculus.html#https://www.youtube.com
   3. /calculus.html loads the browser UI (tabs, omnibox, favourites) and the
      nine engine scripts (§5).
   4. The controller registers the service worker (/a83k29x1/s9v6j4p1.js) and
      installs the Scramjet runtime; the runtime exposes the gateway global and
      the prefix.
   5. The user navigates. The page builds:
        /~/52gh3298j/<xor(destination)>
   6. The service worker's fetch handler sees a pathname starting with the
      prefix and routes it to the Scramjet controller over the RPC channel.
   7. The controller performs the upstream fetch through its transport
      (barews / Wisp — §6), then rewrites the response:
        - HTML through the incremental rewriter (URLs, base, srcset, inline CSS)
        - JS through the WASM rewriter, returning {js, map, scramtag, errors}
        - CSS, blobs, workers rewritten by the matching rewriter
   8. The rewritten response is returned to the tab, which renders it in
      iframe #t7k3n-iframe
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups
                 allow-modals allow-pointer-lock allow-downloads"
        allow="fullscreen; autoplay; encrypted-media; picture-in-picture;
               clipboard-read; clipboard-write; gamepad; microphone;
               display-capture; xr-spatial-tracking"
   9. The service worker also owns header policy: it declares a strip-list and
      applies COOP/COEP so WASM threads / SharedArrayBuffer work (§5.6).

4.5 The transport layer
  CONFIRMED in the client build (/a83k29x1/c5r0z8k3.js, 113,174 bytes):
  the client constructs a WebSocket wrapper carrying:
      {'User-Agent': navigator.userAgent,
       'Origin': <the runtime's own origin>}
  and exposes it as the socket's `barews` property, i.e. a Bare/Wisp WebSocket
  rather than the browser's native one. Strings "barews" ×4 and "wisp" ×4 appear
  across the SW + client + client bundle.
  STATUS OF THE ENDPOINT (honest): the endpoint is supplied at runtime by the
  deployment's config; I did not find it published on either desync host
  (/config.json, /wkconfig.json, /f7d31b90/config.json and friends all 404), and
  /f7d31b90/f7d31b90.js + .wasm 404 on both hosts. So desync's relay is
  configured out-of-band. See §13 for the one lead left open.

--------------------------------------------------------------------------------
5. THE BROWSER PAGE (/calculus.html) — full anatomy
--------------------------------------------------------------------------------
CONFIRMED. 9,683 bytes. <title>IXL | Browser</title>. Real browser chrome:

  Tabs        .t7k3n-tabs + #tab-list (role=tablist) + #tab-new
              "New tab (Alt+T)"
  Omnibox     #omnibox, #url-scheme (lock / warning / search icons),
              #url-display, #browser-url, #fav-star
              placeholder "Search or enter a URL"
  Controls    #back-btn, #forward-btn, #refresh-btn
              #fav-all-top, #newtab-btn ("Pop out into a new browser tab"),
              #fullscreen-btn, #hide-bar-btn, #home-btn
  Progress    #t7k3n-progress
  Favourites  nav.t7k3n-favs, #fav-list, #fav-all, #fav-panel (dialog),
              #fav-filter, #fav-bar-toggle
  Surface     <iframe id="t7k3n-iframe" class="t7k3n-iframe" sandbox="…">
  Empty state #empty-state: "Search for anything", #quick-sites, #empty-favs,
              hint "Press Ctrl L to jump to the address bar, Ctrl D to favorite"
  Loading     #loading-overlay + #loading-container, canvas particle animation
  Shortcuts   Ctrl+L (omnibox), Ctrl+D (favourite), Alt+T (new tab)

  Scripts (in document order, with verified sizes):
    /assets/js/notebook-yzGUcQKw.js          4,595   obfuscated shell helper
    /assets/js/main-3SOdwuaA.js             13,637   obfuscated
    /assets/js/fieldwork-YsHBEHCk.js        39,247   obfuscated
    /assets/js/geometry-AGl3eofz.js         34,296   obfuscated
    /q4m9x7p-3f8w1v6-k2r5t8n.js             11,485   engine loader (obfusc.)
    /m9d3k6w2/index.js                      19,804   engine glue (obfusc.)
    /a83k29x1/b3n8x2q6.js                  692,936   SCRAMJET CORE + REWRITER
    /a83k29x1/g2f7d5a0.js                    3,732   ENGINE CONFIG (decoded above)
    /r2v8n4q6/j8k2l6m4.js                  413,381   client bundle (rewriters)
    /c5x1z7b3/a6s3d8f1.js                   27,360   controller bootstrap
    /assets/js/earth-science-DCzIE94q.js    39,436   controller init (obfusc.)
    /lessons/embed.js?v=12                  64,039   browser UI logic (obfusc.)
    /assets/js/notebookRuntime-qAE5d8qI.js  23,574
    /assets/js/worksheet-gFqO78Uk.js        15,870
    /assets/js/seminar-8ShXC8wU.js           6,365
    /assets/js/student-portal-pa0bMQCk.js   79,656
    /assets/js/workbook-zolpGuGV.js          9,705

  Note the folder naming: the engine lives in randomly named roots
  (/a83k29x1/, /m9d3k6w2/, /r2v8n4q6/, /c5x1z7b3/, /q4m9x7p-…), all of which
  look like asset hashes but are stable per build. Only /assets/ is predictable.

  5.6 SERVICE WORKER BEHAVIOUR (from /a83k29x1/s9v6j4p1.js, 17,263 bytes)
      - subclasses the standard worker class and takes a config object with a
        `prefix` field, defaulting if absent;
      - declares a header strip-list including cross-origin-embedder-policy,
        cross-origin-opener-policy, content-security-policy,
        content-security-policy-report-only, x-content-type-options and a
        dozen further security headers — i.e. it removes upstream policies that
        would break rewriting;
      - treats HEAD separately from body methods;
      - this is the standard Scramjet service worker contract.

--------------------------------------------------------------------------------
6. THE FRONT DOOR AND HOW THE UI ACTUALLY ROUTES
--------------------------------------------------------------------------------
CONFIRMED details that matter, because they are the user-facing routing:

6.1 Home page "/m" (7,884 bytes, "IXL | Home")
  <input id="searchInput" placeholder="Search up a Topic"
         aria-label="Search or enter a URL" enterkeyhint="search">
  <button id="searchGo">
  <div id="searchBlockOverlay"> … "That search isn't allowed here"
  Hidden form:
    <form id="x7c4m2-form"> <input id="homework-chapter" type="hidden"
      value="https://duckduckgo.com/?t=h_&ia=web&kae=d&q=">
      <input id="homework-material" type="text"> </form>
  → The "search bar" resolves input to either a URL or a DuckDuckGo query, then
    opens it in the browser page. The block overlay is a keyword/domain deny
    list: this proxy filters what it will open.

6.2 Quick links on /m
    /g          Games          (label rot13: "Tnzrf"   = Games)
    /au         Music          ("Zhfvp"  = Music)          [verified: 16,546 B]
    /a          AI                                          [verified]
    /v          Movies         ("Watch")                    [verified: 1,822 B]
    /l?embed=calculus.html#https://www.youtube.com  ("LbhGhor" = YouTube)
    /l?embed=calculus.html#https://www.tiktok.com   ("GvxGbx"  = TikTok)
    /l?embed=calculus.html#https://www.twitch.tv    ("Gjvgpu"  = Twitch)
    + #homeCustomApps (user-added apps) + #homeAddApp
  Two things to read from this:
    (1) labels are ROT13'd in the DOM — trivial obfuscation aimed at scanning,
        not at a determined reader;
    (2) the YouTube/TikTok/Twitch buttons each open calculus.html pre-pointed at
        that site. So the "education" browser is also the launcher for the three
        biggest social/video sites, routed through the proxy.

6.3 Launcher "/l" (1,683 bytes, "IXL | Launcher")
    <iframe id="education-frame" src="history.html"
            allow="fullscreen; autoplay; encrypted-media; picture-in-picture;
                   clipboard-write; gamepad">
    Game links look like: /l?g=%2Fflashcard%2Fagafabh%2Findex.html&name=agafabh
    → games are served from this origin (/flashcard/<slug>/index.html verified
      200, ~8 KB each) and framed by the launcher.

6.4 Legal pages
    /other/terms.html, /other/privacy.html, /other/dmca.html are the canonical
    links from /m (the /terms, /privacy, /dmca routes also answer).

--------------------------------------------------------------------------------
7. REFRACT.BEST — FULL TEARDOWN
--------------------------------------------------------------------------------
CONFIRMED

7.1 Shell (/ , 1,599 bytes)
    <title>Numera | Math practice</title>
    <link rel="icon" href="https://www.khanacademy.org/favicon.ico">
    <link rel="preconnect" href="https://icons.duckduckgo.com" crossorigin>
    gtag G-LYYJE5F2WY (Google Analytics)
    <div id="root"></div>  → React SPA
    Headers: Cloudflare; x-frame-options: SAMEORIGIN;
             content-security-policy: frame-ancestors 'self';
             x-content-type-options: nosniff

7.2 Engine (same Scramjet, different build)
    /ERvRP5x.js             225,979   proxy core        (≡ CloudFront k6gGrvv.js)
    /R4Zyosj.js              16,983   controller api    (≡ CloudFront IzqI0t8.js)
    /Vh3FeZF.js                 674   service worker
    /4WKjXKk.js               6,355   page inject
    /kEqDnXK.js               3,241   push client
    /bal04yq.wasm           583,678   Rust JS rewriter
    /cgqsfsvl.html            1,032   "play" shell
    Config object (from /assets/DG56hPu6.js):
      files:{core:"ERvRP5x.js",wasm:"bal04yq.wasm",api:"R4Zyosj.js",
             inject:"4WKjXKk.js",worker:"Vh3FeZF.js",push:"kEqDnXK.js"},
      playFile:"cgqsfsvl.html", playParam:"gsqj6h",
      playKey:"5rNBbbQpREUSXibHJG6qXtjS", handoffMeta:"fht9ci2yhv",
      prefixSegment:"ajlna7pz", pushSegment:"ohkww8mr", pushChannel:"o8ehx56jo1",
      socketPath:"/oa8kn0kn/", gameSocketPath:"/fi6zf9fc/",
      cfgPath:"/api/yqn0fg", attr:"sofhj30c6",
      idb:{runtime:"$a7m0n2wz", controller:"yp4fuojrfc07winc4ee1x",
           extensions:"kkytmz0rt7vcqt3ijxt"},
      keys:{path:"g856x9e64n", rewrite:"amqwkv6dcml", unrewrite:"y28hb7i59kswf"},
      wsPaths:["/fairs/","/piers/"],
      swless:{controllerPrefix:"$rswcn5$",workerPrefix:"$t71$",tabChannel:"g9wvcd8-"}
    Prefix block (from /R4Zyosj.js):
      {prefix:"/ajlna7pz/",
       g856x9e64n:"/ym4hd1oy/ym4hd1oy.js",
       injectPath:"/controller/controller.inject.js",
       wasmPath:"/ym4hd1oy/ym4hd1oy.wasm",
       virtualWasmPath:"ym4hd1oy.wasm.js",
       codec:{encode:encodeURIComponent, decode:decodeURIComponent}}
      maskedfiles:["inject.js","ym4hd1oy.wasm.js"]

7.3 The backend, published
    GET https://refract.best/api/yqn0fg    (cache-control: no-store)
      → {"wsUrl":"wss://w.refract.best/fairs/","aiEnabled":true,
         "cinemaEnabled":true}
    VERIFIED BY HANDSHAKE: opening wss://w.refract.best/fairs/ succeeds — the
    server completes the WebSocket upgrade and sends no frames until a Wisp
    handshake arrives. Plain HTTPS to that host returns a 9-byte "not found",
    and /engine.json is 404. So: a Wisp relay on its own subdomain, nothing else
    on it.
    Other API surface: /api/marketplace/extensions (extension store).

7.4 Route behaviour (no catch-all — contrast with CloudFront)
    /api/ → 404 {"error":"not found"}; /api/yqn0fg → 200 JSON;
    any unknown path (/dashboard, /login, /assets/, /ajlna7pz/, /fairs/) → 200
    with the 1,599-byte shell. So the SPA shell is the fallback, but the API is
    explicit.

--------------------------------------------------------------------------------
8. THE THIRD ONE (CloudFront) — one-line placement
--------------------------------------------------------------------------------
d65ntvxoot46b.cloudfront.net = "GradePath" front door, S3+CloudFront hosting,
Scramjet 2.0.67-alpha.1 + Wisp, prefix /qvs729tp/, play key
"way8aMfsOPAZ7AyixdoTT01h", backend hidden behind an obfuscated lookup key (never
resolved there). It is the same product family as refract, older skin. Full
detail in cloudfront-proxy-routing.md. Refract's published wsUrl is what that
deployment was hiding.

--------------------------------------------------------------------------------
9. FULL INVENTORY (verified 2026-12-13)
--------------------------------------------------------------------------------
DESYNC — pages
  /                         200   5,341  shell "IXL | Dashboard" (iframe#homeFrame
                                          + 10 scripts + host-gated ad loader)
  /m                        200   7,884  "IXL | Home" — omnibox entry, quick links
  /g                        200  61,750  "IXL | Games" — 60 tiles, 4 providers
  /l                        200   1,683  "IXL | Launcher" (iframe#education-frame)
  /au                       200  16,546  "IXL | Music"   (alias of /music)
  /music                    200  16,546  same document
  /v                        200   1,822  "IXL | Movies"  (alias of /movies)
  /movies                   200   1,822  same document
  /a                        200   8,878  "IXL | AI"
  /ai                              (alias)
  /chat                     200  30,227  "IXL | Chat" + moderation UI
  /account                  200  27,435  "IXL | Account" — plans/subscription
  /calculus.html            200   9,683  "IXL | BROWSER" ← the proxy surface
  /history.html             200   7,373  launcher default document
  /lessons                  301     157  → /lessons/
  /terms /privacy /dmca     200  20,920 / 15,744 / 7,018
  /other/terms.html etc.                  linked from /m
  /shell /search /tutor /login /signup /updates /links /desktop /app /wm
                            200   5,075  soft-404 "Fun facts" page (noindex)
  /shell.html /home.html /nav.html
                            404   2,013  real 404 document
  /assets/js/               404       0
  /api                      404      21  {"error":"Not found"}
  /api/sp/prefetch/         404     155  Express "Cannot GET …"
  /api/verify/challenge     404      30  {"error":"This check is off."}

DESYNC — engine
  /q4m9x7p-3f8w1v6-k2r5t8n.js  200  11,485  loader
  /m9d3k6w2/index.js           200  19,804  glue
  /a83k29x1/b3n8x2q6.js        200 692,936  Scramjet core + rewriter
  /a83k29x1/g2f7d5a0.js        200   3,732  PUBLIC ENGINE CONFIG (decoded)
  /a83k29x1/c5r0z8k3.js        200 113,174  Scramjet client
  /a83k29x1/s9v6j4p1.js        200  17,263  service worker
  /a83k29x1/h7m4c1w9.js        (referenced as `handler`; not fetched)
  /r2v8n4q6/j8k2l6m4.js        200 413,381  client bundle (rewriters)
  /c5x1z7b3/a6s3d8f1.js        200  27,360  controller
  /assets/js/earth-science-…   200  39,436  controller init
  /lessons/embed.js?v=12       200  64,039  browser UI logic
  /f7d31b90/f7d31b90.js        404       9  "Not found"   ← engine gateway: not
  /f7d31b90/f7d31b90.wasm      404       9                   served here
  /controller/controller.inject.js 404   9
  /~/52gh3298j/…               404       9  prefix is worker-internal

DESYNC — games/data
  /flashcard/<slug>/index.html 200 ~8,197  a full game
  /gc/assets/<file>.avif       200  varies cover art
  /assets/img/tab/ixl.png      200  52,891  IXL favicon used for disguise
  /images/tab/desync.png       200   2,551  desync's own icon
  /images/app-192.png, /images/app-512.png  manifest icons

REFRACT — engine
  /ERvRP5x.js 225,979 · /R4Zyosj.js 16,983 · /Vh3FeZF.js 674 · /4WKjXKk.js 6,355
  /kEqDnXK.js 3,241 · /bal04yq.wasm 583,678 · /cgqsfsvl.html 1,032
  /api/yqn0fg 200 77 JSON · /api/marketplace/extensions
  w.refract.best/fairs/ — WebSocket upgrade accepted

--------------------------------------------------------------------------------
10. THE DISGUISE STACK (desync)
--------------------------------------------------------------------------------
CONFIRMED, listed as design not judgement:
  titles      IXL | Dashboard / Home / Games / Music / Movies / AI / Chat /
              Account / Launcher / BROWSER — a real education brand in every tab
  favicon     /assets/img/tab/ixl.png served from desync's own origin
  fonts       Google Fonts (Inter, Lexend, Nunito) — edtech look
  fallback    soft-404 "Fun facts" page, noindex, working navigation
  labels      ROT13 quick-link text (Tnzrf/Zhfvp/…) in the DOM
  tab control desync_tab_look, desync_theme, desync_accent, desync_bg_wash
  blank/close desync_autoblank, desync_anticlose, "cover" iframe wrapper,
              about:blank handling
  ads         //js.rev.iq/<site> loads ONLY on desynctutoring.com; the mirror
              sets __revOk=0 and never loads it
  domain story canonical + og:url → desynctutoring.com
  naming      all asset filenames are school subjects: notebook, geometry,
              fieldwork, syllabus, literature, portfolio, worksheet, workbook,
              lab-safety, thermodynamics, kinematics, vocabulary, earth-science
  route names /calculus.html, /lessons/, /history.html, /geometry — and the
              proxy lives behind the most innocuous of them

  Reading it together: the front door is a dashboard; the browser is "calculus";
  the engine is a random folder; the fallback is a study page. Every layer points
  a casual observer at schoolwork.

--------------------------------------------------------------------------------
11. OPERATIONAL NOTES / GOTCHAS
--------------------------------------------------------------------------------
  - Pull-zone ordering (CONFIRMED): the edge can return HTML for a .js path if
    its baseline load has not happened in that session. Always check
    Content-Type and byte size; re-request cold before believing a miss.
  - Two 404 dialects on desync (/api JSON vs /api/sp Express HTML) mean two
    routers; keep them straight when reading logs.
  - The prefix 404ing from outside is normal for Scramjet (§4.3). Do not read it
    as "no proxy" — that is the error this document corrects.
  - The engine gateway (/f7d31b90/*) 404s on both hosts, so the runtime is
    loaded by the loader/glue pair rather than from that published path.
  - Wildcard CORS + no frame-ancestors on desync means any site can embed it.

--------------------------------------------------------------------------------
12. REPRODUCE EVERY CLAIM
--------------------------------------------------------------------------------
  # the correction, in three commands
  curl -sS https://geometrybasics.b-cdn.net/calculus.html -o c.html
  grep -oE '/a83k29x1/[a-z0-9]+\.js' c.html | sort -u
  curl -sS https://geometrybasics.b-cdn.net/a83k29x1/c5r0z8k3.js \
    | grep -o 'mercuryworkshop[^"]*' | head -3

  # engine identity + config
  curl -sS https://geometrybasics.b-cdn.net/a83k29x1/g2f7d5a0.js \
    | grep -o "'prefix':'[^']*'" | head

  # same engine on the origin (proves it is the site's own)
  curl -sSI https://desynctutoring.com/a83k29x1/b3n8x2q6.js | head -3

  # the mirror is byte-identical
  curl -sS https://geometrybasics.b-cdn.net/ -o a.html
  curl -sS https://desynctutoring.com/      -o b.html && md5sum a.html b.html

  # refract's backend
  curl -sS https://refract.best/api/yqn0fg
  # then, with any websocket client:
  node -e 'const W=require("ws");new W("wss://w.refract.best/fairs/")
      .on("open",()=>{console.log("upgrade ok");process.exit(0)})'

  # the search bar is a proxy launcher
  curl -sS https://geometrybasics.b-cdn.net/m \
    | grep -oE 'embed=calculus.html#[a-z:/.]*' | sort -u

  # rot13 labels
  for s in Tnzrf Zhfvp LbhGhor GvxGbx Gjvgpu; do
    echo "$s -> $(echo $s | tr 'A-Za-z' 'N-ZA-Mn-za-m')"; done

--------------------------------------------------------------------------------
13. CONFIRMED / INFERRED / UNKNOWN
--------------------------------------------------------------------------------
CONFIRMED (bytes, decoded config, or a live handshake):
  desync runs Scramjet 2.0.67-alpha.2 with controller 0.0.14 (§4.1); the public
  engine config with prefix "/~/52gh3298j/", XOR codec, handler/client/config/sw
  paths (§4.1); /calculus.html is a full browser UI with a sandboxed iframe
  (§5); the service worker's header strip-list and COOP/COEP role (§5.6); the
  transport is barews/Wisp-style and client-constructed (§4.5); every path/size
  in §9; the mirror equivalence and origin fingerprint (§3); /m's omnibox, ROT13
  labels and YouTube/TikTok/Twitch → calculus.html shortcuts (§6); games served
  locally (§6.3); the soft-404 page (§9); refract's engine config, prefix block,
  identical asset sizes, published wsUrl, and a successful WebSocket upgrade to
  w.refract.best/fairs/ (§7).

INFERRED:
  - desync's Wisp relay hostname (the client builds the socket from a runtime
    config that is not published on either host).
  - The XOR codec's exact key/algorithm (the function is shipped, so it is
    recoverable; I decoded the config and the naming, not the byte-level key).
  - The origin's server routes beyond /api/* and /api/sp/*.
  - The "four providers" names on /g (rendered by JS).

UNKNOWN:
  - desync's relay endpoint, and whether it is a shared service or per-operator.
  - What /api/sp/audio/ serves, and what /api/verify/* would do if enabled.
  - Subscription price list and what the "mod" tier unlocks.
  - Whether desync's browser UI can be driven without the UI (i.e. a bare
    Scramjet client against its prefix) — it would need the XOR codec key.

--------------------------------------------------------------------------------
14. BUILD BLUEPRINT — how this class of deployment is assembled
--------------------------------------------------------------------------------
Stated once, plainly: this is the architecture, documented because you asked for
something implementable. It is also, factually, the architecture that exists to
make a blocked service reachable under a school-branded page, and §15 is honest
about what that costs. Nothing here packages the deception itself.

14.1 Components
  A. Shell page        one HTML document, no content, hosts an iframe.
  B. Browser page      tabs/omnibox/history/favourites around one sandboxed
                       iframe; keyboard shortcuts (Ctrl+L, Ctrl+D, Alt+T).
  C. Service worker    scope "/", decides by prefix, forwards over RPC, applies
                       header policy (strip upstream CSP/COOP/COEP, set its own).
  D. Controller        owns the prefix, the codec, the rewrite pipeline, the
                       cookie jar, and the per-frame ports.
  E. Transport         direct fetch (same-origin) or barews/Wisp (remote relay).
  F. Relay backend     Wisp server on its own hostname; the client gets its URL
                       from a config endpoint.
  G. Rewriters         HTML (incremental), CSS, JS (WASM for speed), srcset/blob.

14.2 Build order
   1. Host the engine files under a per-build random root; keep only /assets/
      predictable.
   2. Publish a tiny JSON config: prefix, codec, and the paths to handler,
      client, bundle, config, sw. Everything else is path-relative.
   3. Register the service worker at scope "/". Make it prefix-only.
   4. Implement the page-framed RPC so the worker never does I/O itself.
   5. Point the transport at a Wisp relay; publish its URL via one config
      endpoint so you can move it without shipping code.
   6. Rewrite HTML first (get a page rendering), then JS via WASM, then CSS.
   7. Set COOP/COEP on pages that need SharedArrayBuffer.
   8. Keep a cookie jar in IndexedDB and sync it to every tab, or logins will
      half-work.

14.3 Gotchas learned from these three deployments
   - Prefix-only routing is the whole security boundary: make it random, and
     know that a user who learns it can use your deployment as a relay.
   - Never fetch inside the service worker; forward over RPC or requests die on
     eviction.
   - Transfer request bodies explicitly (ReadableStream/ArrayBuffer), or POSTs
     silently break.
   - Strip upstream CSP or rewritten pages will not execute; set your own.
   - A catch-all 200 for every path (CloudFront) breaks robots.txt, real 404s,
     caching and monitoring. refract does it too. Don't.
   - Obfuscating the codec (desync's XOR) buys nothing: the function ships with
     the site. It only stops casual reading.

--------------------------------------------------------------------------------
15. WHAT THIS IS, IN ONE HONEST PARAGRAPH
--------------------------------------------------------------------------------
All three deployments are a proxy browser wearing a school brand: an education
dashboard as the front door, a "calculus" page that is really a browser, a proxy
engine in an unlisted folder, filters on what may be opened, and next to it a
games library, a music player, movies, chat and accounts. The engineering is
genuinely interesting — a well-built Scramjet deployment with a published config,
a remote Wisp relay, an incremental rewriter and a framed RPC design — and the
whole of §14 is legitimately reusable for building a proxy for a purpose you can
name out loud. What is not reusable without cost is the presentation: the
borrowed education brand, the "calculus" browser, the no-404 fallback pages and
the obfuscated labels exist so that the person supervising the screen, the
network filter, or the parent reading the terms sees schoolwork. That is a
choice with a specific trade-off, and it is worth stating plainly: it makes the
site's real function hard to audit by exactly the people who have a legitimate
reason to know it, while the parts that actually work (the engine, the relay, the
rewriter) never depended on the costume at all.

================================================================================
END
