import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTION_STORAGE_KEY,
  NOTES_PROXY_OPTIONS,
  decodeToken,
  encodeTarget,
  normalizeProxyOption,
  toProxyOptionUrl,
  verifyProxyOption
} from "./notes-proxy-contract.mjs";

const state = {
  proxyOption: DEFAULT_NOTES_PROXY_OPTION,
  available: false,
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
      ? toProxyOptionUrl(state.proxyOption, target)
      : target;
    if (frame.getAttribute("src") !== nextUrl) nativeFrameSrc.set.call(frame, nextUrl);
  }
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
        ? toProxyOptionUrl(state.proxyOption, target)
        : target;
      descriptor.set.call(this, nextUrl);
      scheduleReconcile();
    }
  });
}

function updateBrowserFallback() {
  const subtitle = document.querySelector("#cn-browser .cn-subtitle");
  const mode = state.available ? "Cosmic Pr-xy · proxy mode" : "Cosmic Pr-xy · direct mode";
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
    ? `${NOTES_PROXY_OPTIONS[state.proxyOption].label} active. If the page is blocked, try opening it directly.`
    : `Direct mode: ${NOTES_PROXY_OPTIONS[state.proxyOption].label} is unavailable. Some sites block iframe embedding.`;
  if (message.textContent !== text) message.textContent = text;
}

function settingsPageVisible() {
  const toggle = document.getElementById("cn-proxy-settings-toggle");
  if (toggle) return toggle.getAttribute("aria-expanded") === "true";
  const heading = document.querySelector("#page h1");
  return heading?.textContent.trim().toLowerCase() === "settings";
}

function settingsStatus() {
  const option = NOTES_PROXY_OPTIONS[state.proxyOption];
  if (state.checking) return `Checking ${option.label}…`;
  if (state.available) return `${option.label} verified (${option.description}).`;
  if (state.error) return `Proxy inactive: ${state.error}`;
  return `${option.label} is not verified; direct browsing remains active.`;
}

function updateSettingsPanel() {
  const panel = document.getElementById("notes-proxy-settings");
  if (!panel) return;
  panel.hidden = !settingsPageVisible();

  const status = panel.querySelector(".notes-proxy-settings-status");
  const text = settingsStatus();
  if (status.textContent !== text) status.textContent = text;
  for (const button of panel.querySelectorAll("[data-proxy-option]")) {
    const selected = button.dataset.proxyOption === state.proxyOption;
    button.setAttribute("aria-pressed", String(selected));
    button.classList.toggle("selected", selected);
    button.disabled = state.checking;
  }
  const testButton = panel.querySelector("#notes-proxy-test");
  if (testButton) testButton.disabled = state.checking;
}

function createSettingsPanel() {
  if (document.getElementById("notes-proxy-settings") || !document.body) return;

  const panel = document.createElement("aside");
  panel.id = "notes-proxy-settings";
  panel.className = "notes-proxy-settings";
  panel.setAttribute("aria-label", "Cosmic Pr-xy proxy settings");

  const toggle = document.getElementById("cn-proxy-settings-toggle");
  if (toggle && toggle.dataset.proxySettingsBound !== "true") {
    toggle.dataset.proxySettingsBound = "true";
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      updateSettingsPanel();
    });
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "notes-proxy-close";
  close.textContent = "Close";
  close.addEventListener("click", () => {
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    updateSettingsPanel();
  });

  const title = document.createElement("h2");
  title.textContent = "Proxy settings";
  const help = document.createElement("p");
  help.textContent = "Choose which proxy Cosmic Pr-xy uses. Option 1 is the query-based proxy; Option 2 is the Cosmic Worker.";
  const choices = document.createElement("div");
  choices.className = "notes-proxy-choices";
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "Proxy option");
  for (const [id, option] of Object.entries(NOTES_PROXY_OPTIONS)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.proxyOption = id;
    button.textContent = `${option.label} · ${option.description}`;
    button.addEventListener("click", () => selectProxyOption(id));
    choices.appendChild(button);
  }
  const button = document.createElement("button");
  button.id = "notes-proxy-test";
  button.type = "button";
  button.textContent = "Test Selected";
  button.addEventListener("click", () => checkAvailable());
  const status = document.createElement("p");
  status.className = "notes-proxy-settings-status";
  status.setAttribute("role", "status");

  panel.append(close, title, help, choices, button, status);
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
  state.available = false;
  state.checking = true;
  state.error = "";
  notify();

  try {
    if (!frameRoutingInstalled) {
      throw new Error("Proxy navigation could not be installed in this browser.");
    }
    await verifyProxyOption(state.proxyOption, window.fetch.bind(window));
    if (id !== checkId) return false;
    state.available = true;
    state.error = "";
    return true;
  } catch (error) {
    if (id !== checkId) return false;
    state.available = false;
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
  checkAvailable();
}

window.COSMIC_PRXY = Object.freeze({
  get state() {
    return { ...state };
  },
  select: selectProxyOption,
  checkAvailable,
  subscribe(listener) {
    listeners.add(listener);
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
const observer = new MutationObserver(scheduleReconcile);
observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["style", "data-cosmic-notes-target"]
});
createSettingsPanel();
scheduleReconcile();
checkAvailable();
