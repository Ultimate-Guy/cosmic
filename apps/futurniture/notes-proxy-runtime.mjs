import {
  NOTES_PROXY_DEFAULT_BASE_URL,
  NOTES_PROXY_STORAGE_KEY,
  decodeToken,
  encodeTarget,
  normalizeProxyBaseUrl,
  toProxyDocumentUrl,
  toProxyRawUrl,
  verifyProxyContract
} from "./notes-proxy-contract.mjs";

const state = {
  proxyBaseUrl: NOTES_PROXY_DEFAULT_BASE_URL,
  available: false,
  checking: false,
  error: ""
};
const listeners = new Set();
let checkId = 0;
let nativeFrameSrc;
let frameRoutingInstalled = false;

try {
  const savedProxyBaseUrl = localStorage.getItem(NOTES_PROXY_STORAGE_KEY);
  if (savedProxyBaseUrl !== null) {
    if (savedProxyBaseUrl.trim().replace(/\/+$/, "") === "https://f.ayoni.net") {
      localStorage.setItem(NOTES_PROXY_STORAGE_KEY, NOTES_PROXY_DEFAULT_BASE_URL);
    } else {
      state.proxyBaseUrl = savedProxyBaseUrl;
    }
  }
} catch (error) {
  state.error = `Could not read the saved proxy setting: ${error.message}`;
}

function notify() {
  for (const listener of listeners) listener({ ...state });
  applyFrameMode();
  updateBrowserFallback();
  updateSettingsPanel();
}

function activeFrame() {
  return [...document.querySelectorAll("#cn-browser .cn-frame")]
    .find(frame => frame.style.display !== "none" && frame.dataset.cosmicNotesTarget) || null;
}

function applyFrameMode() {
  if (!nativeFrameSrc) return;
  for (const frame of document.querySelectorAll("#cn-browser .cn-frame[data-cosmic-notes-target]")) {
    const target = frame.dataset.cosmicNotesTarget;
    const nextUrl = state.available
      ? toProxyDocumentUrl(state.proxyBaseUrl, target)
      : target;
    if (frame.getAttribute("src") !== nextUrl) nativeFrameSrc.set.call(frame, nextUrl);
  }
}

function patchFrameNavigation() {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src");
  if (!descriptor?.set || !descriptor.configurable) {
    console.error("Could not install Futurniture proxy routing: iframe src is not configurable.");
    return;
  }

  nativeFrameSrc = descriptor;
  frameRoutingInstalled = true;
  Object.defineProperty(HTMLIFrameElement.prototype, "src", {
    ...descriptor,
    set(value) {
      if (!this.classList?.contains("cn-frame")) {
        descriptor.set.call(this, value);
        return;
      }

      const raw = String(value);
      if (raw === "about:blank") {
        this.removeAttribute("data-cosmic-notes-target");
        descriptor.set.call(this, raw);
        scheduleReconcile();
        return;
      }

      let target;
      try {
        const parsed = new URL(raw, document.baseURI);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          descriptor.set.call(this, value);
          return;
        }
        target = parsed.href;
      } catch {
        descriptor.set.call(this, value);
        return;
      }

      this.dataset.cosmicNotesTarget = target;
      this.style.display = "block";
      const startPage = this.closest("#cn-browser")?.querySelector("#cn-start");
      if (startPage) startPage.hidden = true;
      const nextUrl = state.available
        ? toProxyDocumentUrl(state.proxyBaseUrl, target)
        : target;
      descriptor.set.call(this, nextUrl);
      scheduleReconcile();
    }
  });
}

function updateBrowserFallback() {
  const subtitle = document.querySelector("#cn-browser .cn-subtitle");
  const mode = state.available ? "Cosmic browser · proxy mode" : "Cosmic browser · direct mode";
  if (subtitle && subtitle.textContent !== mode) subtitle.textContent = mode;

  const view = document.querySelector("#cn-browser #cn-view");
  if (!view) return;

  let bar = view.querySelector(":scope > .cn-proxy-fallback");
  if (!bar) {
    bar = document.createElement("aside");
    bar.className = "cn-proxy-fallback";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Browser navigation fallback");

    const message = document.createElement("span");
    message.className = "cn-proxy-fallback-message";
    message.setAttribute("role", "status");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cn-proxy-fallback-button";
    button.textContent = "Open in New Tab";
    button.addEventListener("click", () => {
      const target = activeFrame()?.dataset.cosmicNotesTarget;
      if (!target) return;
      window.open(target, "_blank", "noopener,noreferrer");
    });

    bar.append(message, button);
    view.appendChild(bar);
  }

  const target = activeFrame()?.dataset.cosmicNotesTarget || "";
  bar.hidden = !target;
  const message = bar.querySelector(".cn-proxy-fallback-message");
  const text = state.available
    ? "Proxy enabled. If this page is blank, try opening it directly."
    : state.proxyBaseUrl
      ? "Direct mode: the configured proxy is unavailable. Some sites block iframe embedding."
      : "Direct mode: some sites block iframe embedding.";
  if (message.textContent !== text) message.textContent = text;
}

function settingsPageVisible() {
  const heading = document.querySelector("#page h1");
  return heading?.textContent.trim().toLowerCase() === "settings";
}

function settingsStatus() {
  if (state.checking) return "Checking /ok and /p/…";
  if (state.available) return "Proxy verified. Document paths use /p/{token}/; the proxy must rewrite assets to /raw/{token}/.";
  if (state.error) return `Proxy inactive: ${state.error}`;
  if (state.proxyBaseUrl) return "Proxy is not verified; direct browsing remains active.";
  return "No proxy configured. Direct browsing is active.";
}

function updateSettingsPanel() {
  const panel = document.getElementById("notes-proxy-settings");
  if (!panel) return;
  panel.hidden = !settingsPageVisible();

  const status = panel.querySelector(".notes-proxy-settings-status");
  const text = settingsStatus();
  if (status.textContent !== text) status.textContent = text;
  const button = panel.querySelector("button");
  if (button) button.disabled = state.checking;
}

function createSettingsPanel() {
  if (document.getElementById("notes-proxy-settings") || !document.body) return;

  const panel = document.createElement("aside");
  panel.id = "notes-proxy-settings";
  panel.className = "notes-proxy-settings";
  panel.setAttribute("aria-label", "Notes browser proxy settings");

  const title = document.createElement("h2");
  title.textContent = "External browser proxy";
  const help = document.createElement("p");
  help.textContent = "Optional. Use an HTTPS base URL with GET /ok, /p/{base64url}/ for documents, and /raw/{base64url}/ for rewritten assets.";
  const label = document.createElement("label");
  label.htmlFor = "notes-proxy-base-url";
  label.textContent = "Proxy base URL";
  const input = document.createElement("input");
  input.id = "notes-proxy-base-url";
  input.type = "url";
  input.autocomplete = "url";
  input.spellcheck = false;
  input.placeholder = "https://proxy.example";
  input.value = state.proxyBaseUrl;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Save & Test";
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await configureProxy(input.value);
    } finally {
      button.disabled = state.checking;
    }
  });
  const status = document.createElement("p");
  status.className = "notes-proxy-settings-status";
  status.setAttribute("role", "status");

  panel.append(title, help, label, input, button, status);
  document.body.appendChild(panel);
  updateSettingsPanel();
}

function scheduleReconcile() {
  queueMicrotask(() => {
    createSettingsPanel();
    updateBrowserFallback();
    updateSettingsPanel();
  });
}

async function checkAvailable() {
  const id = ++checkId;
  if (!state.proxyBaseUrl) {
    state.available = false;
    state.checking = false;
    state.error = "";
    notify();
    return false;
  }

  state.available = false;
  state.checking = true;
  state.error = "";
  notify();

  try {
    if (!frameRoutingInstalled) {
      throw new Error("Proxy navigation could not be installed in this browser.");
    }
    await verifyProxyContract(state.proxyBaseUrl, window.fetch.bind(window));
    if (id !== checkId) return false;
    state.available = true;
    state.error = "";
    return true;
  } catch (error) {
    if (id !== checkId) return false;
    state.available = false;
    state.error = error.message || "The proxy contract check failed.";
    console.warn("Futurniture proxy check failed:", error);
    return false;
  } finally {
    if (id === checkId) {
      state.checking = false;
      notify();
    }
  }
}

async function configureProxy(value) {
  ++checkId;
  let base;
  try {
    base = normalizeProxyBaseUrl(value);
  } catch (error) {
    state.available = false;
    state.checking = false;
    state.error = error.message;
    notify();
    return false;
  }

  try {
    localStorage.setItem(NOTES_PROXY_STORAGE_KEY, base);
  } catch (error) {
    state.available = false;
    state.checking = false;
    state.error = `Could not save the proxy setting: ${error.message}`;
    notify();
    return false;
  }

  ++checkId;
  state.proxyBaseUrl = base;
  state.available = false;
  state.error = "";
  notify();
  return base ? checkAvailable() : true;
}

window.COSMIC_NOTES_PROXY = Object.freeze({
  get state() {
    return { ...state };
  },
  configure: configureProxy,
  checkAvailable,
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  encodeTarget,
  decodeToken,
  toDocumentUrl(targetUrl) {
    return toProxyDocumentUrl(state.proxyBaseUrl, targetUrl);
  },
  toRawUrl(targetUrl) {
    return toProxyRawUrl(state.proxyBaseUrl, targetUrl);
  }
});

patchFrameNavigation();
const observer = new MutationObserver(scheduleReconcile);
observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["style", "data-cosmic-notes-target"]
});
createSettingsPanel();
scheduleReconcile();
if (state.proxyBaseUrl) checkAvailable();
