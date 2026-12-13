import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTION_STORAGE_KEY,
  NOTES_PROXY_OPTIONS,
  decodeToken,
  encodeTarget,
  normalizeProxyOption,
  toProxyOptionUrl,
  verifyProxyOption,
  verifyProxyOptions
} from "./notes-proxy-contract.mjs?v=cosmic-prxy-v39";

const state = {
  proxyOption: DEFAULT_NOTES_PROXY_OPTION,
  available: false,
  verification: "",
  checking: false,
  error: ""
};
const listeners = new Set();
let checkId = 0;
let nativeFrameSrc;
let frameRoutingInstalled = false;

try {
  state.proxyOption = normalizeProxyOption(
    localStorage.getItem(NOTES_PROXY_OPTION_STORAGE_KEY) || DEFAULT_NOTES_PROXY_OPTION
  );
} catch (error) {
  state.error = `Could not read the saved proxy setting: ${error.message}`;
}

function notify() {
  for (const listener of listeners) listener({ ...state });
  applyFrameMode();
  updateBrowserFallback();
  updateSettingsPage();
}

function activeFrame() {
  return [...document.querySelectorAll("#cn-browser .cn-frame")]
    .find(frame => frame.style.display !== "none" && frame.dataset.cosmicNotesTarget) || null;
}

// The provider handles URL fragments only at startup. Each requested navigation
// needs a fresh document, not a same-document fragment update.
const assignedRoutes = new WeakMap();
let navigationSerial = 0;
function routeFrame(frame, target, force = false) {
  const required=frame.dataset.cosmicRequireProxy==='1';
  const chosen=NOTES_PROXY_OPTIONS[state.proxyOption];
  if (required && (!state.available || chosen?.contract==='baked-route')) {
    assignedRoutes.get(frame)?.cancel?.();
    assignedRoutes.delete(frame);
    delete frame.dataset.cosmicRoute;
    delete frame.dataset.cosmicProxyBootstrap;
    frame.dataset.cosmicProxyBlocked='1';
    if (frame.getAttribute('src')!=='about:blank') nativeFrameSrc.set.call(frame,'about:blank');
    if (!state.checking) frame.dispatchEvent(new Event('cosmic-prxy-launch-blocked'));
    return;
  }
  const wasBlocked=frame.dataset.cosmicProxyBlocked==='1';
  delete frame.dataset.cosmicProxyBlocked;
  const optionId = state.available ? state.proxyOption : "direct";
  const canonical = state.available ? toProxyOptionUrl(optionId, target) : target;
  const previous = assignedRoutes.get(frame);
  if (!force && previous?.canonical === canonical && frame.getAttribute("src") === previous.assigned) return;
  previous?.cancel?.();
  delete frame.dataset.cosmicProxyBootstrap;
  let assigned = canonical;
  const contract = state.available ? NOTES_PROXY_OPTIONS[optionId]?.contract : "";
  const isXylora = contract === "xylora-browser";
  if (contract === "doge-service-worker") {
    // Its routed documents require a service worker registered on the proxy
    // origin first. Cross-origin rules prevent observing registration, so wait
    // after the provider homepage loads; this does not prove availability.
    const bootstrap = new URL(NOTES_PROXY_OPTIONS[optionId].baseUrl);
    bootstrap.searchParams.set("cosmic-nav", String(++navigationSerial));
    assigned = bootstrap.href;
    let timer = 0, cancelled = false;
    const route = {canonical, assigned, cancel() {cancelled=true;clearTimeout(timer);frame.removeEventListener("load", loaded);}};
    function loaded() {
      timer=setTimeout(() => {
        if (cancelled || assignedRoutes.get(frame)!==route) return;
        route.assigned=canonical;
        delete frame.dataset.cosmicProxyBootstrap;
        nativeFrameSrc.set.call(frame, canonical);
        frame.dispatchEvent(new Event("cosmic-prxy-rerouted"));
      }, 12000);
    }
    frame.addEventListener("load", loaded, {once:true});
    delete frame.dataset.cosmicRoute;
    assignedRoutes.set(frame,route);
    frame.dataset.cosmicProxyBootstrap="1";
    nativeFrameSrc.set.call(frame,assigned);
    if((previous || wasBlocked) && frame.isConnected) frame.dispatchEvent(new Event("cosmic-prxy-rerouted"));
    return;
  }
  if (isXylora) {
    const url = new URL(canonical);
    url.searchParams.set("cosmic-nav", String(++navigationSerial));
    assigned = url.href;
  }
  if (isXylora) frame.dataset.cosmicRoute = "xylora-browser";
  else delete frame.dataset.cosmicRoute;
  assignedRoutes.set(frame, { canonical, assigned });
  nativeFrameSrc.set.call(frame, assigned);
  if((previous || wasBlocked) && frame.isConnected) frame.dispatchEvent(new Event("cosmic-prxy-rerouted"));
}

function applyFrameMode() {
  if (!nativeFrameSrc) return;
  for (const frame of document.querySelectorAll("#cn-browser .cn-frame[data-cosmic-notes-target]")) {
    routeFrame(frame, frame.dataset.cosmicNotesTarget);
  }
}

let reconcilePending = false;

function scheduleReconcile() {
  if (reconcilePending) return;
  reconcilePending = true;
  queueMicrotask(() => {
    reconcilePending = false;
    applyFrameMode();
    updateBrowserFallback();
    updateSettingsPage();
  });
}

function patchFrameNavigation() {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src");
  if (!descriptor?.set || !descriptor.configurable) {
    console.error("Could not install Cosmic Pr-xy proxy routing: iframe src is not configurable.");
    return;
  }

  nativeFrameSrc = descriptor;
  frameRoutingInstalled = true;
  Object.defineProperty(HTMLIFrameElement.prototype, "src", {
    ...descriptor,
    set(value) {
      if (!this.classList?.contains("cn-frame") || this.dataset.cosmicWisp === "1") {
        descriptor.set.call(this, value);
        return;
      }

      const raw = String(value);
      if (raw === "about:blank") {
        this.removeAttribute("data-cosmic-notes-target");
        assignedRoutes.get(this)?.cancel?.();
        assignedRoutes.delete(this);
        delete this.dataset.cosmicRoute;
        delete this.dataset.cosmicProxyBootstrap;
        delete this.dataset.cosmicProxyBlocked;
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

      const targetUrl = new URL(target);
      if (this.dataset.cosmicRequireProxy!=="1" && targetUrl.origin === new URL(document.baseURI).origin && targetUrl.pathname === new URL('./search.html', document.baseURI).pathname) {
        this.removeAttribute("data-cosmic-notes-target");
        assignedRoutes.get(this)?.cancel?.();
        assignedRoutes.delete(this);
        delete this.dataset.cosmicRoute;
        delete this.dataset.cosmicProxyBootstrap;
        descriptor.set.call(this, target);
        scheduleReconcile();
        return;
      }

      this.dataset.cosmicNotesTarget = target;
      this.style.display = "block";
      const startPage = this.closest("#cn-browser")?.querySelector("#cn-start");
      if (startPage) startPage.hidden = true;
      routeFrame(this, target, true);
      scheduleReconcile();
    }
  });
}

function updateBrowserFallback() {
  if (document.querySelector("[data-cosmic-wisp-browser]")) return;
  const subtitle = document.querySelector("#cn-browser .cn-subtitle");
  const mode = state.available ? "Cosmic Pr-xy · proxy mode" : "Cosmic Pr-xy · direct mode";
  if (subtitle && subtitle.textContent !== mode) subtitle.textContent = mode;

  const view = document.getElementById("cn-view");
  if (!view) return;
  let notice = view.querySelector(":scope > .cn-proxy-fallback");
  if (!notice) {
    notice = document.createElement("aside");
    notice.className = "cn-proxy-fallback";
    notice.setAttribute("role", "status");
    view.appendChild(notice);
  }
  const target = activeFrame()?.dataset.cosmicNotesTarget || "";
  notice.hidden = !target || (state.available && state.verification === "unverified");
  const message = activeFrame()?.dataset.cosmicProxyBlocked
    ? "This launch requires a working proxy route. No direct request was made."
    : state.available && state.verification === "opaque"
    ? "Proxy host is reachable, but browser security hides its HTTP status and page content."
    : state.available
    ? "Proxy response received. Some websites may still block embedded viewing."
    : "Proxy unavailable. Direct mode is active; some websites may not allow embedded viewing.";
  if (notice.textContent !== message) notice.textContent = message;
}

function settingsStatus() {
  const option = NOTES_PROXY_OPTIONS[state.proxyOption];
  if (state.checking) return "Checking " + option.label + "…";
  if (state.available) {
    if (state.error) return state.error;
    if (state.verification === "unverified") return option.label + " selected; page availability is unverified.";
    if (state.verification === "opaque") {
      return option.label + " reachable; provider response is hidden from Cosmic.";
    }
    return option.label + " verified.";
  }
  if (state.error) return "Proxy inactive: " + state.error;
  return option.label + " is not verified. Direct mode remains active.";
}

function updateSettingsPage() {
  const page = document.getElementById("cn-settings-page");
  if (!page) return;
  const status = document.getElementById("cn-settings-status");
  const message = settingsStatus();
  if (status && status.textContent !== message) status.textContent = message;
  for (const button of page.querySelectorAll("[data-proxy-option]")) {
    const selected = button.dataset.proxyOption === state.proxyOption;
    button.setAttribute("aria-pressed", String(selected));
    button.disabled = state.checking;
  }
  for (const id of ["notes-proxy-test","notes-proxy-find"]) {
    const button=document.getElementById(id);
    if (button) button.disabled=state.checking;
  }
}

function bindSettingsControls() {
  const page = document.getElementById("cn-settings-page");
  if (!page || page.dataset.proxyControlsBound === "true") return;
  page.dataset.proxyControlsBound = "true";
  for (const button of page.querySelectorAll("[data-proxy-option]")) {
    button.addEventListener("click", () => selectProxyOption(button.dataset.proxyOption));
  }
  document.getElementById("notes-proxy-test")?.addEventListener("click", () => checkAvailable(false));
  document.getElementById("notes-proxy-find")?.addEventListener("click", () => checkAvailable(true));
}

async function checkAvailable(tryAll = false) {
  const id = ++checkId;
  state.available = false;
  state.verification = "";
  state.checking = true;
  state.error = "";
  notify();

  try {
    if (!frameRoutingInstalled) {
      throw new Error("Proxy navigation could not be installed in this browser.");
    }
    const selectedRoute=NOTES_PROXY_OPTIONS[state.proxyOption];
    const candidate=selectedRoute.contract && selectedRoute.contract!=="notes-proxy"
      ? DEFAULT_NOTES_PROXY_OPTION : state.proxyOption;
    const result = tryAll
      ? await verifyProxyOptions(candidate, window.fetch.bind(window))
      : await verifyProxyOption(state.proxyOption, window.fetch.bind(window));
    if (id !== checkId) return false;
    if (result.verification === "opaque" && NOTES_PROXY_OPTIONS[result.optionId].contract!=="baked-route") {
      throw new Error("The proxy answered, but its response could not be verified. Direct mode remains active.");
    }
    state.proxyOption = result.optionId;
    try {
      // An automatic fallback must not overwrite the user’s saved choice.
      if (!tryAll) localStorage.setItem(NOTES_PROXY_OPTION_STORAGE_KEY, state.proxyOption);
    } catch (error) {
      state.available = false;
      state.error = `Proxy works, but the selected option could not be saved: ${error.message}`;
      return false;
    }
    state.available = true;
    state.verification = result.verification || "verified";
    state.error = tryAll && result.failures.length
      ? `${result.failures.join(" ")} Using ${NOTES_PROXY_OPTIONS[result.optionId].label}.`
      : "";
    return true;
  } catch (error) {
    if (id !== checkId) return false;
    state.available = false;
    state.verification = "";
    state.error = error.message || "The proxy check failed.";
    console.warn("Cosmic Pr-xy proxy check failed:", error);
    return false;
  } finally {
    if (id === checkId) {
      state.checking = false;
      notify();
    }
  }
}

function selectProxyOption(optionId) {
  ++checkId;
  try {
    state.proxyOption = normalizeProxyOption(optionId);
    localStorage.setItem(NOTES_PROXY_OPTION_STORAGE_KEY, state.proxyOption);
  } catch (error) {
    state.available = false;
    state.checking = false;
    state.error = `Could not save the proxy option: ${error.message}`;
    notify();
    return;
  }
  state.available = false;
  state.error = "";
  notify();
  void checkAvailable(false);
}

function reportFailure() {
  // Direct mode stays active; the user clicks "Test selected proxy" to verify.
  notify();
}

window.COSMIC_PRXY = Object.freeze({
  get state() {
    return { ...state };
  },
  navigateFrame(frame,target) {
    if (!frameRoutingInstalled) {
      frame.dataset.cosmicProxyBlocked='1';
      frame.dispatchEvent(new Event('cosmic-prxy-launch-blocked'));
      return;
    }
    frame.src=target;
  },
  select: selectProxyOption,
  checkAvailable,
  reportFailure,
  subscribe(listener) {
    listeners.add(listener);
    // Immediately call with current state so late subscribers get the latest status
    listener({ ...state });
    return () => listeners.delete(listener);
  },
  encodeTarget,
  decodeToken,
  toUrl(targetUrl) {
    return toProxyOptionUrl(state.proxyOption, targetUrl);
  },
  options: NOTES_PROXY_OPTIONS
});

patchFrameNavigation();
bindSettingsControls();
updateSettingsPage();
// Startup opens immediately in direct mode; the user clicks
// "Test selected proxy" to verify the chosen route without blocking the UI.
// Do NOT auto-check on startup - let the user manually test when they want to use proxy mode.
// This avoids the UI being stuck on "Checking proxy..." if the proxy is slow/unavailable.
// The proxy state will show "Direct mode" until the user explicitly tests.
notify();

// Make the initial check available for manual trigger via test button
// checkAvailable() can be called by user clicking "Test selected proxy"
