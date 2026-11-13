(() => {
  "use strict";
  const nativeFetch = window.fetch.bind(window);
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
  const plain = (value, status = 200) => new Response(value, {
    status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
  const localTools = new URL("./tools.json", document.baseURI);

  function account() {
    try { return window.CosmicCloudProfile && window.CosmicCloudProfile.local() || {}; }
    catch (_) { return {}; }
  }
  function base64Ascii(value) {
    const escaped = JSON.stringify(value).replace(/[\u007f-\uffff]/g, ch =>
      "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0")
    );
    return btoa(escaped);
  }
  function legacyToken(user) {
    return "cosmic." + base64Ascii({
      userData: { username: String(user.username || ""), is_admin: false, jail: null },
      exp: Math.floor(Date.now() / 1000) + 1800
    }) + ".local";
  }
  function setLegacyCookies(user) {
    if (!user || !user.username || !user.account_token) return false;
    document.cookie = "amethyst_access=" + encodeURIComponent(legacyToken(user)) + "; Path=/; Max-Age=1800; SameSite=Strict; Secure";
    document.cookie = "amethyst_refresh=" + encodeURIComponent(String(user.account_token)) + "; Path=/; Max-Age=7776000; SameSite=Strict; Secure";
    return true;
  }
  function bridgeAccount() { setLegacyCookies(account()); }
  bridgeAccount();
  window.addEventListener("storage", event => {
    if (event && event.key === "cosmicCloudAccountV1") bridgeAccount();
  });
  window.addEventListener("cosmic-account-authenticated", bridgeAccount);

  async function bodyJson(input, init) {
    try {
      const body = init && init.body !== undefined
        ? init.body
        : input instanceof Request ? await input.clone().text() : null;
      if (typeof body === "string") return JSON.parse(body);
      if (body && typeof body === "object") return body;
    } catch (_) {}
    return {};
  }

  let syncPromise = null;
  let syncDirty = false;
  async function syncCloud(markDirty) {
    const cloud = window.CosmicCloudProfile;
    if (!cloud || typeof cloud.sync !== "function") throw new Error("Cosmic Cloud is unavailable.");
    if (markDirty) syncDirty = true;
    if (!syncPromise) {
      syncPromise = (async () => {
        let result;
        do {
          syncDirty = false;
          result = await cloud.sync();
        } while (syncDirty);
        return result;
      })().finally(() => { syncPromise = null; });
    }
    return syncPromise;
  }

  async function savedataRoute(id, method, input, init) {
    const user = account();
    if (!user.username || !user.account_token || !window.CosmicCloudProfile) {
      return json({ error: "Sign in with your Cosmic Cloud account to sync game saves." }, 401);
    }
    if (method === "GET") {
      try { await syncCloud(false); }
      catch (_) { return json({ error: "Cosmic Cloud could not load saves. Your local game data is preserved." }, 503); }
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem("savedata_cache") || "{}") || {}; } catch (_) {}
      return json({ data: Object.prototype.hasOwnProperty.call(saved, id) ? saved[id] : null });
    }
    if (method === "PUT") {
      const payload = await bodyJson(input, init);
      if (!Object.prototype.hasOwnProperty.call(payload, "data")) return json({ error: "Missing save data." }, 400);
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem("savedata_cache") || "{}") || {}; } catch (_) {}
      saved[id] = payload.data;
      try { localStorage.setItem("savedata_cache", JSON.stringify(saved)); }
      catch (_) { return json({ error: "This browser does not have enough storage space." }, 507); }
      try {
        const result = await syncCloud(true);
        if (result && result.direction === "conflict") {
          return json({ error: "cloud-sync-conflict", message: "The local save was kept. Cosmic Cloud has a newer copy; resolve the sync conflict before replacing it." }, 409);
        }
        return json({ ok: true, data: saved[id] });
      } catch (_) {
        return json({ error: "cloud-sync-unavailable", message: "The save remains on this device, but Cosmic Cloud could not sync it." }, 503);
      }
    }
    return json({ error: "Method not allowed." }, 405);
  }

  async function accountRoute(path, input, init) {
    const method = String(init && init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const cloud = window.CosmicCloudProfile;
    if (path === "/api/accs/v1/authModules/password/login" && method === "POST") {
      if (!cloud || typeof cloud.login !== "function") return json({ error: "Cosmic Cloud sign-in is unavailable." }, 503);
      const data = await bodyJson(input, init);
      try {
        const user = await cloud.login(String(data.username || ""), String(data.password || ""));
        if (!user || !user.username || !user.account_token) return json({ error: "invalid-login-response" }, 502);
        setLegacyCookies(user);
        return json({ token: user.account_token });
      } catch (error) {
        return json({ error: String(error && error.message || "Cosmic Cloud sign-in failed.") }, Number(error && error.status) || 401);
      }
    }
    if (path === "/api/accs/v1/refresh" && method === "GET") {
      const headers = new Headers(init && init.headers || (input instanceof Request ? input.headers : undefined));
      const bearer = String(headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      const user = account();
      if (!bearer || bearer !== user.account_token || !user.username) return json({ error: "cosmic-session-expired" }, 401);
      const token = legacyToken(user);
      setLegacyCookies(user);
      return json({ token });
    }
    return json({ error: "This Futurniture account endpoint is not supported by the Cosmic account adapter." }, 404);
  }

  window.fetch = function(input, init) {
    let url;
    try {
      const raw = input instanceof Request ? input.url : String(input);
      url = new URL(raw, location.href);
    } catch (_) { return nativeFetch(input, init); }
    if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return nativeFetch(input, init);

    const path = url.pathname;
    const method = String(init && init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();

    // Cosmic Cloud and Cosmic AI remain the real backend services.
    if (
      path === "/api/ai" ||
      path === "/api/cosmic-profile" ||
      path === "/api/usernames/reserve" ||
      path.startsWith("/api/accounts/")
    ) return nativeFetch(input, init);

    if (path === "/api/notes/ok") return Promise.resolve(new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } }));
    if (path === "/api/res/index.json") return nativeFetch(localTools.href, { cache: "no-store" });

    const toolPage = path.match(/^\/api\/res\/([A-Za-z0-9_-]+)\/index\.html$/);
    if (toolPage) return nativeFetch(new URL("./tools/" + encodeURIComponent(toolPage[1]) + "/index.html", document.baseURI).href);
    const toolThumb = path.match(/^\/api\/res\/thumbs\/([A-Za-z0-9_-]+)\/vert\.jpg$/);
    if (toolThumb) return nativeFetch(new URL("./tools/" + encodeURIComponent(toolThumb[1]) + "/vert.svg", document.baseURI).href);

    if (path === "/api/olu") return Promise.resolve(plain("0"));
    if (path === "/api/motd") return Promise.resolve(new Response(null, { status: 204 }));
    if (path === "/api/grids/v1/grid") return Promise.resolve(json([]));
    if (path === "/api/notes" || path.startsWith("/api/notes/")) {
      return Promise.resolve(json({ error: "The legacy rewrite proxy is not part of the direct Notes browser." }, 410));
    }
    if (path === "/api/calculator" && method === "POST") {
      return bodyJson(input, init).then(payload => {
        const history = Array.isArray(payload.messages) ? payload.messages.filter(message =>
          message && (message.role === "user" || message.role === "assistant") && typeof message.content === "string"
        ).slice(-10) : [];
        const messages = [{
          role: "system",
          content: "You are Cosmic Calculator, an educational assistant. Explain math clearly and show useful steps. Keep answers age-appropriate. Do not claim to access the user's device, accounts, or files."
        }, ...history];
        return nativeFetch(new URL("/api/ai", location.origin).href, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: "openrouter/free", temperature: 0.35, max_tokens: 900, messages })
        });
      });
    }
    if (path === "/api/calculator") return Promise.resolve(json({ error: "Use POST to send a calculator message." }, 405));
    if (path.startsWith("/api/accs/v1/")) return accountRoute(path, input, init);

    const saveMatch = path.match(/^\/api\/save\/v1\/([0-9]+)$/);
    if (saveMatch) return savedataRoute(saveMatch[1], method, input, init);
    if (path.startsWith("/api/save/v1/")) return Promise.resolve(json({ error: "Invalid save ID." }, 400));
    if (path.startsWith("/api/res/")) return Promise.resolve(json({ error: "Tool file not found in the local tools folder." }, 404));
    return Promise.resolve(json({ error: "This API route is unavailable in the Cosmic static edition." }, 503));
  };
})();