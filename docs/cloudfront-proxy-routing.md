================================================================================
d65ntvxoot46b.cloudfront.net — COMPLETE ROUTING + PROXY ARCHITECTURE
Reverse-engineered from the shipped bundles. Observed: 2026-12-12.
Scope: how requests are routed, rewritten and transported end to end, plus a
build blueprint for reproducing the same routing model on another site.
================================================================================

0. HOW TO READ THIS
--------------------------------------------------------------------------------
CONFIRMED  = read directly out of shipped code/data, or from a live request I made.
INFERRED   = consistent with the code but not provable without running/decompiling further.
UNKNOWN    = not present in these bundles; lives on a backend I could not reach.

Every identifier in quotes below (qvs729tp, yzpftlgh, $l6kplh0z, $xrbo2w$, $w4f$,
zibmrlz78bf, ...) is a per-build randomized name substituted for the real one.
Treat them as build artifacts, not API names.

--------------------------------------------------------------------------------
1. WHAT THE THING IS
--------------------------------------------------------------------------------
CONFIRMED
- Static SPA hosted on S3 behind CloudFront (server: AmazonS3, x-cache: RefreshHit,
  x-amz-server-side-encryption: AES256, last-modified 2026-11-16).
- Shell HTML is 1,056 bytes: <div id="root"></div> + React bundles. Every unknown
  path returns that same 1,056-byte shell with HTTP 200 (catch-all rewrite).
  /robots.txt DOES NOT EXIST — it serves the shell.
- The visible UI is a fake student dashboard ("GradePath", GPA 3.82, AP Biology,
  classroom/docs/forms shortcuts with real Google favicons). Under it is a full
  browser shell (tabs, bookmarks, history, saved pages) + a site proxy + a games
  launcher + a game-streaming client.
- The proxy is an obfuscated build of the Mercuryworkshop stack:
  Scramjet-class client rewriting (createWrapFn / unproxy / natives / sourcemaps)
  + Wisp-class websocket transport + a Rust/WASM JS rewriter.
  Evidence: runtime refuses to boot without global `$l6kplh0z`
  ("@mercuryworkshop/yzpftlgh is not loaded. Load yzpftlgh before the controller."),
  version constants 2.0.67-alpha.1 / 0.0.13, and WASM built with
  rustc 1.98.0-nightly (2026-05-23) + wasm-bindgen.

--------------------------------------------------------------------------------
2. ASSET MAP (verified live: path -> real bytes vs catch-all shell)
--------------------------------------------------------------------------------
Path                          HTTP  Bytes    Content-Type            Real?
/                             200   1056     text/html               SHELL
/robots.txt                   200   1056     text/html               SHELL
/sw.js                        200   1056     text/html               SHELL
/yzpftlgh.wasm.js             200   1056     text/html               SHELL
/yzpftlgh/yzpftlgh.js          200   1056     text/html               SHELL
/yzpftlgh/yzpftlgh.wasm        200   1056     text/html               SHELL
/controller/controller.inject.js 200 1056    text/html               SHELL
/qvs729tp/                    200   1056     text/html               SHELL
/iyxxpk3m/                    200   1056     text/html               SHELL
/k0vws7uj/                    200   1056     text/html               SHELL
/fairs/                       200   1056     text/html               SHELL
/piers/                       200   1056     text/html               SHELL
/qzizsf04  /e09l2lqwj3       200   1056     text/html               SHELL
/assets/                      200   1056     text/html               SHELL
/l1398h0.js                   200   4518     text/javascript         REAL (SW router)
/VFQAoNW.js                   200   2461     text/javascript         REAL (service worker)
/uAv6I5E.js                   200   6355     text/javascript         REAL (page inject)
/5rX0N5J.js                   200   3241     text/javascript         REAL (push client)
/k6gGrvv.js                   200   225979   text/javascript         REAL (proxy core)
/IzqI0t8.js                   200   16983    text/javascript         REAL (proxy api)
/9ivuW6x.wasm                 200   583678   application/wasm        REAL (JS rewriter)
/lqzrxbdy.html                200   1182     text/html               REAL (play shell)
/assets/C3gQ8qeW.js           200   642175   text/javascript         REAL (main app)
/assets/Dz9pfjnV.js           200   234889   text/javascript         REAL
/assets/CkfbSDgz.js           200   88280    text/javascript         REAL (config + app logic)
/assets/BCBRS0h0.js           200   176207   text/javascript         REAL (engine/game client)
/assets/Cjna2fnk.css          200   166419   text/css                REAL
/assets/aoKmjVdx.js           200   10315    text/javascript         REAL
/assets/C4O8pota.js           200   1936     text/javascript         REAL (probeBackend)
/assets/DCAz2SvJ.js           200   1900     text/javascript         REAL (probeTunnel)
/assets/CcshdnQ5.js           200   1743     REAL
/assets/C-0Nwx9x.js           200   1539     REAL
/assets/DZed2lhn.js           200   144      REAL
/assets/D3C_XMve.js           200   6811     REAL

KEY CONSEQUENCE OF THE CATCH-ALL: you cannot enumerate this deployment by path.
Only files that actually exist in the bucket return their real content; everything
else returns the app shell with 200. Every reserved proxy namespace (/qvs729tp/,
/iyxxpk3m/, /k0vws7uj/, /fairs/, /piers/) 404s AS THE SHELL — meaning those paths are
consumed by the client service worker, never by S3. The proxy backend is elsewhere.

--------------------------------------------------------------------------------
3. THE CONFIG OBJECT (from /assets/CkfbSDgz.js, verbatim values)
--------------------------------------------------------------------------------
var go = {
  files: {
    core:   "k6gGrvv.js",    // proxy core (rewriters, clients, cookie jar)
    wasm:   "9ivuW6x.wasm",  // Rust JS URL/HTML rewriter
    api:    "IzqI0t8.js",    // controller: prefix install, codec, cookie sync
    inject: "uAv6I5E.js",    // injected into proxied pages/frames (bindings)
    worker: "VFQAoNW.js",    // the service worker file
    push:   "5rX0N5J.js"     // service-worker push/notification client
  },
  playFile: "lqzrxbdy.html",           // fixed navigation target for media/games
  playParam: "mkg606",                 // query key carrying the encrypted target
  playKey: "way8aMfsOPAZ7AyixdoTT01h", // XOR key for that query value
  handoffMeta: "tc9lne70ec",           // <meta name=...> used to hand state to play doc
  prefixSegment: "qvs729tp",           // THE proxy URL namespace
  pushSegment: "qzizsf04",             // push endpoint namespace
  pushChannel: "e09l2lqwj3",           // push channel identifier
  socketPath: "/iyxxpk3m/",            // app realtime socket namespace
  gameSocketPath: "/k0vws7uj/",        // game socket namespace
  cfgPath: "",                         // same-origin config probe (empty = root)
  attr: "fbt1abyww",                   // data-attribute marking injected <script>s
  idb: {
    runtime: "$l6kplh0z",              // global name the runtime registers on
    controller: "kxbs60f5wmhdu5k7xp5pt",// IndexedDB database (cookies/state)
    extensions: "q0vhc8ct1579vgmvzta"
  },
  keys: {
    path: "whsg4suvid",                // property name exposed on document
    rewrite: "zibmrlz78bf",            // rewrite() on the runtime global
    unrewrite: "zsfarkizw7fmd"         // unrewrite()
  },
  wsPaths: ["/fairs/", "/piers/"],     // additional WS namespaces
  swless: {                            // "no service worker" fallback mode
    controllerPrefix: "$xrbo2w$",      // page<->controller message prefix
    workerPrefix: "$w4f$",             // worker<->page message prefix
    tabChannel: "ghr6ijg-"             // RPC id salt for tab messaging
  }
};
Timing constants in the same file: 1e4, 2, 6e3, 3e4, 1e3 (10s / 2 / 6s / 30s / 1s).

--------------------------------------------------------------------------------
4. ROUTING MODEL — FOUR LAYERS
--------------------------------------------------------------------------------
  LAYER 0  Origin + shell        S3/CloudFront serves one HTML doc for everything.
  LAYER 1  Service worker        owns the URL space: decides route / don't route.
  LAYER 2  Controller (page)     does the actual fetch, rewriting and transport.
  LAYER 3  Transport backend     separate host: Wisp/websocket relay + engine.

  browser -> [/qvs729tp/https%3A%2F%2Fsite.com%2Fpath]
              |
              |  fetch event, mode=navigate
              v
  [Service worker VFQAoNW.js]  --shouldRoute(pathname.startsWith(prefix))?-->
              |  yes
              |  MessagePort RPC {rawUrl, method, headers, body, destination...}
              v
  [Controller in page]  --decode-->  https://site.com/path
              |  fetch via transport (Wisp/WS relay or direct)
              v
  [Remote site]  --> raw response (HTML/JS/CSS/wasm/media)
              |
              v
  [Rewrite pipeline: Rust WASM rewriter (JS) + HTML/CSS rewriters + wrappers]
              |
              v
  Response(body, status, headers) returned by SW to the tab.

--------------------------------------------------------------------------------
5. LAYER 0 — THE HTML SHELL
--------------------------------------------------------------------------------
CONFIRMED (index.html, exact):
  <link rel="preload" as="script" href="./k6gGrvv.js">
  <link rel="preload" as="script" href="./IzqI0t8.js">
  <link rel="icon" href="https://ssl.gstatic.com/classroom/favicon.ico">
  <link rel="preconnect" href="https://icons.duckduckgo.com" crossorigin>
  <script type="module" crossorigin src="./assets/C3gQ8qeW.js">
  <link rel="modulepreload" ... Dz9pfjnV.js, CkfbSDgz.js, 3xM-nSIF.js ...>
  <link rel="stylesheet" href="./assets/Cjna2fnk.css">
  <body><div id="root"></div>
Notes:
- Favicon + preconnect to Google/DDG icon services = the disguise layer's only
  external network dependency (used to make tabs look like Classroom/Docs).
- Preloading the two proxy files before the app means the proxy core is warm
  before any navigation happens.

--------------------------------------------------------------------------------
6. LAYER 1 — SERVICE WORKER (VFQAoNW.js, 2,461 bytes)
--------------------------------------------------------------------------------
CONFIRMED, in order:

(1) Firefox shim:
    if (navigator.userAgent.includes("Firefox"))
      Object.defineProperty(globalThis,"crossOriginIsolated",{value:true,writable:false});
    -> Firefox never reports crossOriginIsolated in this context; pretending it's
       true unlocks the SharedArrayBuffer code paths.

(2) Router bootstrap:
    importScripts("./l1398h0.js");
    -> the SW itself is a thin shim; the 4.5 KB router does the work.

(3) Lifecycle: install -> self.skipWaiting(); activate -> self.clients.claim().
    -> takes control of every open tab under the origin immediately, no reload.

(4) Separate "play" fetch listener (NOT part of the proxy):
    if (request.mode !== "navigate") return;
    if (url.origin !== self.location.origin) return;
    if (!url.pathname.endsWith("/lqzrxbdy.html")) return;
    -> decrypts ?mkg606=... (see §11), then adds isolation headers:
       ?mode=dip  -> Document-Isolation-Policy: isolate-and-require-corp
       otherwise  -> Cross-Origin-Opener-Policy: same-origin
                     Cross-Origin-Embedder-Policy: require-corp
    -> these two headers are what make SharedArrayBuffer / crossOriginIsolated
       available to the play page (needed by the game engine's SAB ring buffers).

(5) The proxy listener:
    if (self.$r4w4tx33ma3cv5g2ya.shouldRoute(event)) {
      event.respondWith(self.$r4w4tx33ma3cv5g2ya.route(event));
    }
    -> everything else falls through to the network untouched. The dashboard,
       the bundles, API calls, the play page: all pass through.

--------------------------------------------------------------------------------
7. LAYER 1b — THE ROUTER (l1398h0.js, 4,518 bytes)
--------------------------------------------------------------------------------
CONFIRMED, complete logic:

const controllers = [];   // one entry per installed proxy prefix

function shouldRoute(e) {
  const url = new URL(e.request.url);
  return controllers.find(c => url.pathname.startsWith(c.prefix)) !== undefined;
}

async function route(e) {
  try {
    const url     = new URL(e.request.url);
    const ctrl    = controllers.find(c => url.pathname.startsWith(c.prefix));
    const client  = await clients.get(e.clientId);
    const headers = [...e.request.headers];       // note: array, not Headers
    const res = await ctrl.rpc.call("request", {
      rawUrl: e.request.url,
      rawReferrer: e.request.referrer,
      destination: e.request.destination,          // document | iframe | script | ...
      mode: e.request.mode,                        // navigate | cors | no-cors
      referrer: e.request.referrer,
      method: e.request.method,
      body: e.request.body,
      cache: e.request.cache,
      forceCrossOriginIsolated: false,
      initialHeaders: headers,
      rawClientUrl: client ? client.url : undefined,  // needed for referer policy
      clientId: e.clientId || e.resultingClientId
    }, (e.request.body instanceof ReadableStream ||
        e.request.body instanceof ArrayBuffer) ? [e.request.body] : undefined);
    return new Response(res.body, {
      status: res.status, statusText: res.statusText, headers: res.headers
    });
  } catch (err) {
    console.error("Service Worker error:", err);
    return new Response("Internal Service Worker Error: " + err.message, {status:500});
  }
}

Message protocol (worker side):
- controller registration message:  e.data.$xrbo2w$init  {prefix, port}  -> push {prefix,rpc}
- remote transport injection:       e.data.$w4f$initRemoteTransport {port, prefix}
      -> picks the controller whose prefix matches, then
         ctrl.rpc.call("initRemoteTransport", port, [port])
- cookie ack:                       e.data.$w4f$setCookieDone {id} -> resolve pending

NOTES / GOTCHAS
- The SW is deliberately dumb: it never touches bytes, only frames the RPC.
  Consequence: when no tab/controller is alive, proxied navigation fails.
- The request body is only transferred for ReadableStream/ArrayBuffer; other
  body types silently arrive undefined. (FormData/Blob navigations lose bodies.)
- clientId is passed so the controller can reconstruct referrer/origin for
  window.top / window.parent plumbing inside the rewrite pipeline.

--------------------------------------------------------------------------------
8. RPC FRAMING (used by worker<->page, page<->frame, tab<->tab)
--------------------------------------------------------------------------------
CONFIRMED (uAv6I5E.js, class at module 805):

class RPC {
  methods; id; sendRaw; counter = 0; promiseCallbacks = new Map();
  recieve(msg) {
    const pkt = msg[this.id];
    if (pkt.$type === "response") {
      const cb = this.promiseCallbacks.get(pkt.$token);
      this.promiseCallbacks.delete(pkt.$token);
      pkt.$error !== undefined ? cb.reject(Error(pkt.$error)) : cb.resolve(pkt.$data);
    } else if (pkt.$type === "request") {
      this.methods[pkt.$method](pkt.$args)
        .then(v => this.sendRaw({[this.id]:{$type:"response",$token:pkt.$token,$data:v?.[0]}}, v?.[1]))
        .catch(e => this.sendRaw({[this.id]:{$type:"response",$token:pkt.$token,$error:e?.toString()||"Unknown error"}}, []));
    }
  }
  call(method, args, transfer = []) {
    const token = this.counter++;
    return new Promise((resolve,reject) => {
      this.promiseCallbacks.set(token,{resolve,reject});
      this.sendRaw({[this.id]:{$type:"request",$method:method,$args:args,$token:token}}, transfer);
    });
  }
}

Envelope shape:  { "<rpc-id>": { $type, $token, $method, $args, $data, $error } }
RPC ids observed: "transport" (page<->frame), "ghr6ijg-<8 random chars>" (SW<->page,
salt from cfg.swless.tabChannel). Transferables are honoured (ArrayBuffers,
MessagePorts) — that's how the 2-way channel is established and how bodies move.

--------------------------------------------------------------------------------
9. LAYER 2 — THE CONTROLLER
--------------------------------------------------------------------------------
CONFIRMED (IzqI0t8.js ~17 KB, k6gGrvv.js ~226 KB)

9.1 Boot sequence
    Hr(e) = inject <script> for k6gGrvv.js then IzqI0t8.js
            (guarded: if document.querySelector(`script[fbt1abyww="<src>"]`) exists,
             resolve immediately — idempotent injection)
    jr(e) = navigator.serviceWorker.register("./VFQAoNW.js",
                         { scope: new URL(".", document.baseURI).href })
            -> scope is the whole origin.
            Xi(reg, swUrl) waits for the worker to claim this client.

9.2 Prefix install
    config = {
      prefix: "/qvs729tp/",
      injectPath: "/controller/controller.inject.js",
      wasmPath: "/yzpftlgh/yzpftlgh.wasm",
      virtualWasmPath: "yzpftlgh.wasm.js",     // served under a misleading name
      codec: { encode: encodeURIComponent, decode: decodeURIComponent }
    }
    flags: { ...defaults, allowFailedIntercepts: true }   // don't hard-fail an
                                                          // intercept that errored
    maskedfiles: ["inject.js","yzpftlgh.wasm.js"]         // paths served with
                                                          // non-obvious names

9.3 URL grammar
    Proxied page:  /qvs729tp/<encodeURIComponent(destination URL)>
    Example:       /qvs729tp/https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dcats
    Frame URLs are produced by frameUrl()/decodeFrameUrl() using the same codec,
    so nested iframes stay inside the prefix.
    Raw-URL escape hatch: Un(url, ctx, {origin, base}) = runtime.rewrite(url, context,
    {origin: location origin, base: location origin}).
    Config lookup path on the runtime global: keys.path ("whsg4suvid") is also
    installed as document.whsg4suvid = controller (from k6gGrvv: e.document[n.p]=this).

9.4 The rewrite pipeline (k6gGrvv + 9ivuW6x.wasm)
    Exports on the global `$l6kplh0z`:
      rewriteHtml, rewriteCss, rewriteJs, rewriteJsInner, rewriteSrcset,
      rewriteBlob, rewriteWorkers, rewriteWorkers, setWasm, unrewriteHtml,
      unrewriteCss, unrewriteBlob, zibmrlz78bf (= rewrite), zsfarkizw7fmd (= unrewrite),
      createLocationProxy, CookieJar, IncrementalHtmlRewriter, Plugin, Tap,
      Client / FetchHandler / FetchTrackedClient / Headers, flagEnabled,
      is{Html,Javascript,Xml,Css,Image,Font,AudioOrVideo,Archive,ZipBased,InlineDisplayable,
          Scriptable,Dedicated,Shared,ServiceWorker,Window,Worker}MimeType,
      parseMimeType, getOwnPropertyDescriptorHandler, versionInfo
    WASM (Rust) functions used for JS: rewriter_new, rewriter_rewrite_js,
    rewriter_rewrite_js_bytes, __wbg_rewriter_free.
    WASM string table reveals the rewriter's own options:
      sourcemaps, captureErrors, xdpa8k4ij (per-build flag), disableComputedWrap,
      destructure, prefix, wrapfn, wrappropertybase, wrappropertyfn, cleanrestfn,
      importfn, rewritefn, wrappostmessagefn, metafn, pushsourcemapfn, trysetfn,
      temp/locid/tempunusedid, "%24module=module&%24io=", "yzpftlgh.codec.encode"
    Error sentinels in WASM: __URL_REWRITER_ALREADY_ERRORED__, __URL_REWRITER_ERROR__,
      "url rewriter error: ", "JS Rewriter: ", "Rewriter was already rewriting"
    Sourcemap handling: sourcemap offsets are rewritten so devtools line numbers
    still roughly line up ("sourcemapscaptureErrors...locations...writeRewriters").
    JS wrapping: every function gets a wrapped identity; wrapped natives keep a
    .toString() that returns the original source (the "unproxy" map exists so
    Function.prototype.toString lies correctly). Known natives patched:
    MediaDevices.setCaptureHandleConfig, Navigator.bluetooth, Bluetooth,
    BluetoothDevice, navigator.serviceWorker, eval (direct + indirect),
    Function.prototype.toString, Worker/SharedWorker/ServiceWorker constructors.

9.5 Asset fast-path
    async assetUrl(url, ctx) {
      const p = await ctrl.fetchThrough(url, ctx);
      if (!p.ok) throw new Error("asset request failed");
      return URL.createObjectURL(await p.blob());
    }
    fetchProxied(url, ctx) { return ctrl ? ctrl.fetchThrough(url, ctx) : fetch(Un(url, ctx)); }
    -> binary assets (WASM, fonts, media) bypass the text rewrite pipeline and are
       exposed as object URLs; if no controller is live, falls back to raw fetch of
       the rewritten URL.

9.6 Controller-side plugin/lifecycle classes
    class X extends Base { frame=null; dependencies=[]; install(frame){ this.frame=frame } }
    -> plugins attach to a frame and can rewrite or tap its requests.

--------------------------------------------------------------------------------
10. STATE: COOKIE JAR + NOTIFICATIONS
--------------------------------------------------------------------------------
10.1 Cookies (CONFIRMED)
  Storage: IndexedDB database "kxbs60f5wmhdu5k7xp5pt", object store "state",
           record key "cookies", value shape { cookies: string, updatedAt: number }.
  Validation on load: must be an object with finite numeric updatedAt and string cookies.
  Write path, SW side:
    sendSetCookie({cookies, options}) ->
      const clientList = await clients.matchAll();
      for each client: postMessage({ $xrbo2w$setCookie: {cookies, options, id} });
      if destination !== "document" && destination !== "iframe":
          await Promise.any(acks)  // each ack is $xrbo2w$setCookieDone{id}
      raced against a 1,000 ms timeout
    On timeout it logs:
      "timed out waiting for set cookie response (deadlock?):
       cookies=<n> clients=<n> pending=<x>/<y> clientUrls=<list>"
  Page side: on $xrbo2w$setCookie -> apply to document.cookie and/or the jar ->
             postMessage($xrbo2w$setCookieDone{id}).
  Why broadcast: all tabs share one origin and therefore one jar; the SW has no
  view of document.cookie, so it delegates the write to every page and waits.
  Consequence (CONFIRMED by design): a backgrounded/throttled tab can stall a
  cookie write, and navigations that set cookies can deadlock for 1 s per set.

10.2 Push / notifications (CONFIRMED, 5rX0N5J.js)
  Types accepted: ["dm","mention","friend_request","party_invite","test"]
  Envelope: JSON, max 4,096 chars, must have {v:1, type, title, body, tag, url},
            optional conversationId matching /^[\w-]{1,64}$/
  Sanitizing: strip control chars, collapse whitespace, truncate
              title<=120, body<=300, tag<=100 (ellipsis \u2026).
  URL rules:  <=512 chars, no control chars, no backslashes, not absolute
              (rejects ^\s*[a-z][a-z0-9+.-]*: and ^\s*//), must resolve
              same-origin AND start with the SW's own pathname (page must stay
              inside its registration directory).
  Delivery: SW push event -> ShowNotification(tag dedupe) -> click -> open
            window under the allowed prefix. Namespace: pushSegment "qzizsf04",
            channel "e09l2lqwj3".

--------------------------------------------------------------------------------
11. LAYER 3 — TRANSPORT, SOCKETS, REMOTE BACKEND
--------------------------------------------------------------------------------
11.1 Reserved namespaces (CONFIRMED as strings; all return the shell over HTTP)
    /qvs729tp/    proxied pages, frames, and rewritten subresources
    /iyxxpk3m/    app realtime socket (chat/presence; cf. "presence." string)
    /k0vws7uj/    game socket
    /fairs/       WS namespace
    /piers/       WS namespace
    /qzizsf04     push segment;  channel "e09l2lqwj3"
    These never exist on S3 — the SW intercepts them before the network.

11.2 WebSocket routing (CONFIRMED structure)
    relayUrl() = (backend.protocol === "https:" ? "wss:" : "ws:") + "//" +
                 new URL(backend).host + f.socket
    - Client offers a tunnelled WebSocket object (cfg: WebSocket:La(d,o)); under the
      hood it is a Wisp-style upgrade: bytes are framed over the relay socket and
      dispatched by host:port.
    - UDP: udpUrl() + udpIpHostSuffix + a dedicated relay socket; datagrams are
      carried in SharedArrayBuffer slots (see 11.4), maxDatagram per slot.
    - Transferables: request bodies and channel ports use postMessage(..., [port]).
    - Fallback: `swless` mode moves the same RPC through tab messaging
      (controllerPrefix $xrbo2w$, workerPrefix $w4f$, id salt ghr6ijg-) so it can
      operate with no service worker at all.

11.3 Remote backend selection (CONFIRMED, CkfbSDgz.js + C4O8pota.js)
    Modes: "default" | "custom"
      default -> backend origin comes from a stored/derived value:
                 Dn() = V(g("388a9e6dabfa6eeddc90815...")) ?? V(St(g(...))[0] ?? "")
                 (g/St resolve an obfuscated lookup key to a URL; the key is a
                  per-build constant, so the origin is not literally in the bundle)
      custom  -> user-supplied URL from Settings ("set a different proxy server"),
                 validated (V) and rejected if it equals the current origin.
    Resulting descriptor: { kind: "same-origin" | "remote" | "none",
                            origin, headless?: boolean }
    Candidate list = stored manifests (Hn().map(mo)) minus the current backend,
                     prepended with the active one; `vo()` races all candidates and
                     resolves with the first that probes OK (Promise.withResolvers).
    probeBackend(origin, headless):
      GET <origin>/engine.json   (credentials:"omit", cache:"no-store", 8 s timeout)
      -> !ok  => { ok:false, error:"That server did not accept this site" }
      -> ok   => { ok:true, aiEnabled, cinemaEnabled, streamCacheSupported }
    probeTunnel(descriptor) exists for a tunnelled variant of the same probe.
    Cached capabilities are remembered ("rememberCapabilities") to skip re-probing;
    a failed probe short-circuits with a time gate (Date.now() < stalledUntil).

11.4 engine.json contract (CONFIRMED validator, BCBRS0h0.js)
    Required: upload   string matching /^version-[0-9a-f]+$/
              version  string
              sha256   string /^[0-9a-f]{64}$/        (engine bundle integrity)
              abi      object of numbers, every key REQUIRED:
                       base, magic, txHead, txTail, rxHead, rxTail, wake, selects,
                       recvd, addr, peer, updates, slot, slots, tx0, rx0, maxDatagram
              seal     { key: hex, iv: hex, id: /^[0-9a-f]{8}$/ }   (32-byte key, 16-byte iv)
    Optional: gate (validated by wa()), webgpu, notice (<=400 chars)
    Interpretation (INFERRED, consistent with the ABI names): the engine
    communicates through a SharedArrayBuffer ring buffer — tx/rx heads and tails,
    wake word via Atomics, selects/recvd counters, per-slot datagram regions tx0/rx0,
    peer/addr metadata — i.e. a UDP datagram relay driven from a worker, sealed with
    an AES-style key/iv/id so the engine payload can't be swapped by a third party.
    Client flow: verify sha256 -> Cache API (caches.open + put, evicting other URLs)
    -> instantiate in a worker -> hello{backend:"webgl2"|"webgpu"} handshake ->
    frames streamed back via Atomics counters (framesSent/framesDone).

11.5 Game streaming (CONFIRMED strings/flows)
    POST "game/claim" {ticket, token:true}  (with auth cookie)
      -> 404 => "Could not reach the game server through the proxy. A network
                 filter may be blocking it, or the server is down."
      -> returns { token, socket } with socket starting "/"
    Then: relayUrl -> wss://<backend host><socket>; joinScript injected;
          render in a worker (WebGPU or WebGL2) with an OffscreenCanvas;
          optional "stream cache" if the backend advertises streamCacheSupported.
    Roblox path: play.roblox.com/games/start?placeId=<digits>, validated:
      hostname must match (www.)?roblox.com, no port, no userinfo, path exactly
      /games/start, placeId numeric -> rewritten to play.roblox.com + rbxcdn assets.
    Other catalog entries observed: gfn/GeForce NOW, YouTube, TikTok, Instagram, Jitsi-ish.

--------------------------------------------------------------------------------
12. THE "PLAY" ROUTE (separate from the proxy)
--------------------------------------------------------------------------------
CONFIRMED
  Target:   /lqzrxbdy.html  (+ <meta name="tc9lne70ec" content=""> handoff slot)
  Param:    ?mkg606=<base64url blob>
  Decode (runs in the SW, byte-exact):
    1. alphabet = ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_
    2. if (blob.length % 4 === 1) return "";
    3. base64-decode 6 bits at a time into `cipher` (Uint8Array), bail on any
       character outside the alphabet
    4. chain XOR:  plain[i-1] = cipher[i] ^ cipher[i-1] ^ key[(i-1) % key.length]
       key = "way8aMfsOPAZ7AyixdoTT01h"
    5. TextDecoder("utf-8",{fatal:true}); any throw => "" (silently empty)
  Then: mode=dip -> Document-Isolation-Policy: isolate-and-require-corp
        else     -> COOP same-origin + COEP require-corp
  Shell: 1,182 bytes, <title>Play</title>, black background, loads
         /assets/BCBRS0h0.js (engine/game client) + handoff modules.
  This is obfuscation, not access control: the key ships in the bundle, so anyone
  reading two files can mint their own links. Decode is total-function (failure
  returns ""), so malformed links land on a blank player rather than an error.

--------------------------------------------------------------------------------
13. APP-LAYER ROUTING (above the proxy)
--------------------------------------------------------------------------------
CONFIRMED
- Single React SPA; "tabs" are internal state objects {id, title, url, icon},
  rendered as a browser chrome (bookmarks, history, "Recent visits", "Saved pages",
  "New tab"). Icon kinds: favicon | emoji | letter | gameThumbnail.
- Preset shortcut tabs (hardcoded): Google, Classroom ("Classes"), Docs, Forms,
  each with the real Google title/favicon so tabs read as school tools.
- Settings: proxy mode (default | custom URL), per-tab zoom/quality
  (percent/width/height/pixelRatio -> datagram budget), stream settings.
- Feature flags observed: ai, music, watch, games, chat, account.
- Events: "proxy_browse" (analytics-ish breadcrumb), capability probe results.

--------------------------------------------------------------------------------
14. FAILURE TAXONOMY (real strings, useful for matching behaviour)
--------------------------------------------------------------------------------
"The proxy server did not answer as expected. A network filter may be blocking or
 intercepting it."
"The proxy server could not be reached."
"The proxy server is taking too long to respond."
"Couldn't connect to the proxy"
"Close this to keep waiting, or set a different proxy server in Settings."
"That server did not accept this site"
"Could not reach the game server through the proxy. ..."
"This clears your bookmarks, site data, and proxy data. This cannot be undone."
Internal SW errors surface as: 500 "Internal Service Worker Error: <message>"

--------------------------------------------------------------------------------
15. END-TO-END LIFECYCLE (pseudocode, in order)
--------------------------------------------------------------------------------
 1. Browser loads /. S3 returns the 1 KB shell (200 for any path).
 2. Shell preloads k6gGrvv.js + IzqI0t8.js; React app boots (C3gQ8qeW.js).
 3. App reads settings: proxy mode (default/custom) -> backend descriptor.
 4. App probes backend: GET <backend>/engine.json (8 s, no-store, no creds).
 5. App injects core+api scripts (guarded by the fbt1abyww attribute).
 6. App registers VFQAoNW.js with scope = origin; waits for controllerclaim.
 7. SW importScripts l1398h0.js; install skipWaiting; activate clients.claim.
 8. Page opens a MessagePort, sends $xrbo2w$init {prefix:"/qvs729tp/", port}.
 9. SW pushes {prefix, rpc} into its controllers[] table.
10. User types a URL in the fake browser -> tab.url = that URL, then navigation to
    /qvs729tp/<enc(URL)>.
11. SW fetch event (mode=navigate) -> shouldRoute: pathname startsWith prefix = yes.
12. SW calls rpc "request" with {rawUrl, method, headers[], destination, mode,
    referrer, body, cache, rawClientUrl, clientId}; transfers body stream if any.
13. Controller decodes the prefix -> destination URL; builds headers from
    initialHeaders; attaches cookies from the jar (rule: cookie: <name>=<token>).
14. Controller fetches through the transport:
      - same-origin backend: plain fetch
      - remote backend: fetch via engineBase (<backend><path>) using its transport
      - websocket targets: wss://<backend host><socket> upgrade
      - GET+static+no-range: served from the Cache API if a hit exists, else
        fetched and stored (one entry, older keys evicted).
15. Response classified by MIME: HTML -> rewriteHtml (incremental rewriter),
    CSS -> rewriteCss, JS -> WASM rewriter (rewriter_rewrite_js), srcset/blob/media
    -> respective rewriters, binary -> assetUrl/fetchThrough -> object URL.
16. HTML rewriting injects the frame controller (controller.inject.js) and rewrites
    every URL to the prefix form; window/document/location are proxied;
    postMessage is wrapped so cross-frame state stays owned by the controller.
17. Response handed back; SW re-wraps as new Response(body,{status,statusText,headers}).
18. Subresource requests repeat 11–17 with destination script/img/css/etc.
19. Nested iframes repeat 8–17 with their own controller and prefix-scoped URLs.
20. Cookies set during navigation route through sendSetCookie -> broadcast to all
    clients -> acks or 1 s timeout -> jar updated in IndexedDB.
21. Realtime: chat/game clients connect to /iyxxpk3m/ and /k0wvs7uj/ (or
    wss://<backend>/<socket>) and share the same SW-owned URL space.
22. Media/games: navigate to /lqzrxbdy.html?mkg606=<blob>; SW decrypts, adds
    COOP/COEP (or DIP), page boots the engine, engine.json verified by sha256,
    engine streams frames from the relay.

--------------------------------------------------------------------------------
16. BLUEPRINT: REPRODUCING THIS ROUTING MODEL ON ANOTHER SITE
--------------------------------------------------------------------------------
This is the open (Mercuryworkshop) architecture: Scramjet = rewriting engine,
Wisp = websocket/stream transport, Ultraviolet-ToMPHTTP = the older equivalent.
You can build on the libraries directly or reimplement these five interfaces.

16.1 Components and interfaces
  A. SHELL        one HTML doc for every path (catch-all rewrite). Must be served
                  with no-store and must not be cached by a CDN in a way that
                  breaks SW updates. ~1 KB.
  B. SW ROUTER    scope "/" ; importScripts a router; two fetch listeners:
      shouldRoute(req)   -> bool   (prefix membership only)
      route(req)         -> Response (never does I/O; forwards over RPC)
      registration       -> {prefix, port} handshake, keep a prefix table
      cookieChannel      -> broadcast set-cookie, await acks with a timeout
      Lifecycle: skipWaiting + clients.claim so it takes over immediately.
      Keep it tiny and I/O-free: it is the only code that can't be reloaded.
  C. CONTROLLER   page-side. Owns:
      - codec        (URL <-> prefix path; encodeURIComponent is fine)
      - RPC server   ("request", "initRemoteTransport", cookie acks)
      - fetch layer  (transport choice: direct | wisp | engine)
      - rewriter     (HTML/CSS/JS; JS via a WASM rewriter is ~10x faster)
      - frame plumbing (inject a script into every proxied document; MessagePort
        per frame; location/document/window proxies)
      - plugin hooks (per-frame request taps)
  D. TRANSPORT    one interface, three implementations:
      directFetch(url, init)         same-origin deployment
      wispWebSocket(url, protocols)  framed bytes over a relay socket
      engineFetch(url, init)         remote backend <origin><path> + engine
      Plus: relayUrl() for wss endpoints, and a UDP path if you need datagrams.
  E. BACKEND      anything that terminates the relay: a Cloudflare Worker, a VPS
      running wisp-server-node, or a metal engine speaking engine.json. Serve
      engine.json {upload, version, sha256, abi, seal, gate?, webgpu?}.

16.2 Minimal viable build (what to write, in order)
  1. Catch-all static host serving shell.html for /* (S3+CloudFront, Pages, Worker).
  2. service-worker.js: shouldRoute/route over MessagePort; ~120 lines; no deps.
  3. controller.js: prefix install + RPC + directFetch + encodeURIComponent codec.
  4. Rewrite enough HTML to make a page render: rewrite src/href/action/srcset,
     inject a bootstrap script, proxy location/document, wrap fetch/XHR/WebSocket.
  5. Add a per-frame MessagePort so iframes work (this is where naive builds fail).
  6. Add Wisp transport + a backend, so it works on networks that block the origin.
  7. Replace the JS rewriter with a WASM one when you care about performance;
     keep a `.toString()` unproxy map or site code will detect you.
  8. Add the cookie jar (IndexedDB) + broadcast-ack, or logins will half-work.
  9. Add cache: Cache API with single-entry eviction for static GETs.
 10. Add COOP/COEP (or Document-Isolation-Policy) on any page that needs
     SharedArrayBuffer; that is mandatory for WASM threads and game streaming.

16.3 Non-obvious requirements learned from this build
  - The SW must do ZERO I/O. Any fetch inside the SW dies when the worker is
    evicted mid-request; the RPC-to-page pattern is what makes it survivable.
  - Transfer the request body explicitly (ReadableStream/ArrayBuffer only) or
    POST navigations silently break.
  - Pass rawClientUrl/clientId through so referer and window.parent resolve.
  - Prefix membership is a startsWith on pathname. That's the whole security
    boundary; make the prefix unguessable if you don't want others using it.
  - Serve the injector and the WASM under masked filenames (maskedfiles) so a
    rewritten page can't trivially detect them by name.
  - Keep a "swless" path (BroadcastChannel-style tab RPC) for browsers/profiles
    where SW registration fails; here it's controllerPrefix/workerPrefix + a salt.
  - Cookie writes need ack aggregation with Promise.any + timeout; do not await
    all clients serially or one throttled tab freezes login.
  - Datagram/game traffic needs SAB slots + Atomics wake, not postMessage, or
    latency eats the stream.

16.4 What you should NOT copy
  - Client-side "encryption" of a destination URL (the play param). It ships its
    own key; it only hides intent from casual reading. Use real auth for anything
    that matters.
  - A third-party favicon/preconnect (ssl.gstatic.com) wired into the shell.
    It is a detection signal in itself.
  - Catch-all 200 for every path. It breaks robots.txt, 404s, CDN caching
    semantics and health checks, and it makes your own deployment unauditable
    (exactly what happened here).

--------------------------------------------------------------------------------
17. SECURITY OBSERVATIONS (for whoever operates this)
--------------------------------------------------------------------------------
 1. Play-URL key "way8aMfsOPAZ7AyixdoTT01h" is client-side: obfuscation only.
 2. Cookie ack broadcast is deadlock-prone by design and logs it.
 3. The service worker claims the entire origin, including the app shell; a bad
    rewrite rule can take the dashboard down with it.
 4. allowFailedIntercepts:true means a failed rewrite returns a broken page
    rather than surfacing an error.
 5. Proxy prefix is a single fixed segment; anyone who knows it can use the
    deployment as an open relay for their own traffic.
 6. engine.json is verified by sha256 + seal, which is good practice; the seal
    key/iv are delivered by the same server, so it proves integrity, not origin.
 7. Catch-all 200 means there is no way to distinguish a real endpoint from the
    shell by status code — a self-inflicted blind spot for monitoring.

--------------------------------------------------------------------------------
18. CONFIRMED vs INFERRED vs UNKNOWN
--------------------------------------------------------------------------------
CONFIRMED (from bytes, headers, or live probes):
  every path/size/status in §2; config object §3; SW code §6; router + RPC §7–8;
  prefix/codec/masked files §9; cookie jar schema + ack protocol §10; push schema
  §10.2; reserved namespaces §11.1; relayUrl construction §11.2; probe/engine
  validation §11.3–11.4; game/claim + error string §11.5; play decrypt §12;
  WASM rewriter export names and option strings §9.4.

INFERRED:
  The kind="same-origin"|"remote"|"none" descriptor is the app's own naming
  (CkfbSDgz), while the headers/behaviour suggest a Cloudflare-Worker or
  wisp-server-node backend; I did not reach the backend origin (obfuscated lookup
  key, 8 s probe with no literal host in these bundles).
  §11.4 ABI names -> UDP ring buffer is an interpretation of numbers I could read,
  not a decompilation of the engine.

UNKNOWN:
  The backend host(s), whether the engine is a fork of a known project, the full
  list of stored backend manifests, and the server side of /iyxxpk3m/, /k0vws7uj/,
  /fairs/, /piers/. All of those resolve at runtime, not in the S3 bucket.

================================================================================
END
================================================================================
