(() => {
  "use strict";
  const nativeFetch = window.fetch.bind(window);
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
  const plain = (value, status = 200) => new Response(value, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
  const localTools = new URL("./tools.json", document.baseURI);
  const unavailable = feature => json({
    error: feature + " requires the original Futurniture backend and is unavailable in this static app."
  }, 503);

  window.fetch = function(input, init) {
    let url;
    try {
      const raw = input instanceof Request ? input.url : String(input);
      url = new URL(raw, location.href);
    } catch (_) {
      return nativeFetch(input, init);
    }
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) {
      return nativeFetch(input, init);
    }

    const path = url.pathname;
    if (path === "/api/notes/ok") {
      return Promise.resolve(new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }));
    }
    if (path === "/api/res/index.json") {
      return nativeFetch(localTools.href, { cache: "no-store" });
    }
    const toolPage = path.match(/^\/api\/res\/([A-Za-z0-9_-]+)\/index\.html$/);
    if (toolPage) {
      return nativeFetch(new URL("./tools/" + encodeURIComponent(toolPage[1]) + "/index.html", document.baseURI).href);
    }
    const toolThumb = path.match(/^\/api\/res\/thumbs\/([A-Za-z0-9_-]+)\/vert\.jpg$/);
    if (toolThumb) {
      return nativeFetch(new URL("./tools/" + encodeURIComponent(toolThumb[1]) + "/vert.jpg", document.baseURI).href);
    }
    if (path === "/api/olu") return Promise.resolve(plain("0"));
    if (path === "/api/motd") return Promise.resolve(new Response(null, { status: 204 }));
    if (path === "/api/grids/v1/grid") return Promise.resolve(json([]));
    if (path === "/api/notes" || path.startsWith("/api/notes/")) {
      return Promise.resolve(json({ error: "External website browsing is not part of local Notes. Your notes are saved in this browser." }, 410));
    }
    if (path === "/api/calculator") return Promise.resolve(unavailable("The AI Calculator"));
    if (path.startsWith("/api/accs/v1")) return Promise.resolve(unavailable("Account sign-in"));
    if (path.startsWith("/api/save/v1")) return Promise.resolve(unavailable("Cloud saves"));
    if (path.startsWith("/api/res/")) return Promise.resolve(json({ error: "Tool file not found in local tools/." }, 404));
    return Promise.resolve(json({ error: "This API route is unavailable in static mode." }, 503));
  };
})();