import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  DEFAULT_NOTES_PROXY_OPTION,
  decodeToken,
  encodeTarget,
  normalizeProxyOption,
  NOTES_PROXY_OPTIONS,
  NOTES_PROXY_OPTION_STORAGE_KEY,
  NOTES_PROXY_TEST_URL,
  toProxyOptionUrl,
  verifyProxyOption,
  verifyProxyOptions
} from "../apps/cosmic-pr-xy/notes-proxy-contract.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [
  bundle, api, futurnitureHtml, toolsText, prxyHtml, browserJs, workerSource,
  browserCss, proxyRuntime, proxyContract, appearanceSettings, appCatalogText, wrapperControls
] = await Promise.all([
  readFile(path.join(root, "apps/futurniture/assets/index-C36eLboE.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/static-api.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/index.html"), "utf8"),
  readFile(path.join(root, "apps/futurniture/tools.json"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/index.html"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/browser.js"), "utf8"),
  readFile(path.join(root, "worker.js"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/browser.css"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/notes-proxy-runtime.mjs"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/notes-proxy-contract.mjs"), "utf8"),
  readFile(path.join(root, "apps/cosmic-pr-xy/appearance-settings.mjs"), "utf8"),
  readFile(path.join(root, "apps/apps.json"), "utf8"),
  readFile(path.join(root, "scripts/cosmic-wrapper-controls.js"), "utf8")
]);

const tools = JSON.parse(toolsText);
const apps = JSON.parse(appCatalogText);

assert.equal(tools.length, 4, "Four local Futurniture tools must remain available");
assert.ok(bundle.includes("fetch(`/api/motd?${Date.now()}`)") &&
  bundle.includes("createVNode(Popup,{show:s.value") &&
  bundle.includes("innerHTML:o.value"),
  "Futurniture must retain its dismissible, server-backed Message-of-the-Day popup");
assert.ok(bundle.includes('frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-pointer-lock allow-presentation")'),
  "The legacy embedded browser must not let third-party pages spawn pop-up tabs");
assert.ok(bundle.includes("Reset all local save data?")&&bundle.includes("Data loaded"),
  "Normal user-initiated confirmation and completion dialogs must remain available");
assert.ok(futurnitureHtml.includes("futurniture-motd-restored-popup-sandbox-v1"),
  "The restored MOTD bundle and iframe sandbox must bypass older cached copies");
assert.equal(DEFAULT_NOTES_PROXY_OPTION, "desync", "Option 1 should be the default proxy");
assert.equal(NOTES_PROXY_OPTION_STORAGE_KEY, "cosmicPrxyProxyOptionV1",
  "Cosmic Pr-xy must store its proxy selection independently from Futurniture");

assert.equal(
  toProxyOptionUrl("desync", NOTES_PROXY_TEST_URL),
  "https://s3.amazonaws.com/desynctutoring/s?cosmic=1#https%3A%2F%2Fexample.com",
  "Option 1 should use the Desync hash-target URL"
);
assert.equal(
  toProxyOptionUrl("math", NOTES_PROXY_TEST_URL),
  "https://s3.amazonaws.com/math/s?cosmic=1#https%3A%2F%2Fexample.com",
  "Option 2 should use the Math hash-target URL"
);
assert.equal(
  toProxyOptionUrl("query", NOTES_PROXY_TEST_URL),
  "https://proxy.ikunbeautiful.workers.dev/?url=https%3A%2F%2Fexample.com",
  "Option 3 should use its HTTPS query URL contract"
);
assert.equal(
  toProxyOptionUrl("cosmic", NOTES_PROXY_TEST_URL),
  NOTES_PROXY_OPTIONS.cosmic.baseUrl + "/p/aHR0cHM6Ly9leGFtcGxlLmNvbQ/",
  "Option 4 should use the Cosmic /p/ URL contract"
);
assert.equal(toProxyOptionUrl("ikun", NOTES_PROXY_TEST_URL), toProxyOptionUrl("query", NOTES_PROXY_TEST_URL),
  "Existing Option 1 selections should migrate to the new Option 3");

const shellOptions = [];
const optionOneCheck = await verifyProxyOption("desync", async (url, options) => {
  shellOptions.push({url, mode: options.mode});
  return new Response("<!doctype html><title>Desync browser</title>", { status: 200 });
});
assert.equal(optionOneCheck.optionId, "desync", "Option 1 health check should accept a reachable Desync browser route");
assert.deepEqual(shellOptions, [{
  url: "https://s3.amazonaws.com/desynctutoring/s?cosmic=1#https%3A%2F%2Fexample.com",
  mode: "no-cors"
}]);
assert.equal((await verifyProxyOption("math", async () =>
  new Response("<!doctype html><title>Desync browser</title>", { status: 200 })
)).optionId, "math", "Option 2 health check should accept a reachable Desync browser route");
assert.equal((await verifyProxyOption("query", async () =>
  new Response("<!doctype html><title>Example Domain</title>", {
    status: 200, headers: { "Content-Type": "text/html" }
  })
)).optionId, "query", "Option 3 health check should accept a proxied document");
const cosmicRequests = [];
const optionTwoCheck = await verifyProxyOption("cosmic", async url => {
  cosmicRequests.push(url);
  return String(url).endsWith("/ok")
    ? new Response(null, { status: 204 })
    : new Response("<!doctype html><title>Example Domain</title>", {
      status: 200, headers: { "Content-Type": "text/html" }
    });
});
assert.equal(optionTwoCheck.baseUrl, NOTES_PROXY_OPTIONS.cosmic.baseUrl,
  "Option 4 health check should verify the Cosmic Worker");
assert.deepEqual(cosmicRequests, [
  NOTES_PROXY_OPTIONS.cosmic.baseUrl + "/ok",
  NOTES_PROXY_OPTIONS.cosmic.baseUrl + "/p/aHR0cHM6Ly9leGFtcGxlLmNvbQ/"
]);
const fallbackCalls = [];
const fallbackResult = await verifyProxyOptions("desync", async (url) => {
  fallbackCalls.push(String(url));
  if (String(url).startsWith(NOTES_PROXY_OPTIONS.desync.baseUrl)) {
    throw new TypeError("network unavailable");
  }
  return new Response("<!doctype html><title>Proxy shell</title>", {
    status: 200, headers: { "Content-Type": "text/html" }
  });
});
assert.equal(fallbackResult.optionId, "math", "Failover should use Option 2 when the Desync route is unavailable");
assert.deepEqual(fallbackResult.attempted, ["desync", "math"]);
assert.equal(fallbackCalls.length, 2, "Failover should stop after its first healthy route");
await assert.rejects(
  verifyProxyOptions("desync", async () => { throw new TypeError("network unavailable"); }),
  /All four proxy options failed/
);

assert.ok(apps.some(item => item.name === "Cosmic Pr-xy" && item.path === "cosmic-pr-xy/index.html"),
  "Cosmic Pr-xy must be registered as a standalone Cosmic app");
assert.ok(apps.some(item => item.name === "Futurniture" && item.path === "futurniture/index.html"),
  "Futurniture must remain registered independently");
assert.ok(prxyHtml.includes("<title>Cosmic Pr-xy</title>"), "Standalone browser must have its own app document");
assert.ok(prxyHtml.includes('id="cn-settings-page"') && prxyHtml.includes('id="cn-settings-back"'),
  "Settings must be a full in-app page with a back button");
for (const option of ["desync", "math", "query", "cosmic"]) {
  assert.ok(prxyHtml.includes(`data-proxy-option="${option}"`), "Settings must include proxy option " + option);
}
assert.ok(prxyHtml.includes('id="cn-proxy-settings-toggle" type="button">Settings</button>'),
  "The browser header must label the settings action simply Settings");
assert.ok(!prxyHtml.includes("cn-open-outside") && !prxyHtml.includes("Open in new tab"),
  "Cosmic Pr-xy must not show an open-in-new-tab control");
assert.ok(!browserJs.includes("window.open(") && !browserJs.includes("openOutside"),
  "Browser controller must not provide open-in-new-tab actions");
assert.ok(browserJs.includes("function openSettings()") && browserJs.includes("function closeSettings()"),
  "Settings must navigate to and from the dedicated in-app page");
assert.ok(browserJs.includes('const target = document.documentElement;'),
  "Fullscreen control must use the full document viewport");
assert.ok(browserCss.includes("position:fixed;inset:0") && browserCss.includes("width:100vw") &&
  browserCss.includes("height:100dvh") && browserCss.includes(".cn-settings-page"),
  "The browser and Settings must use the full-screen horizontal app layout");
assert.ok(!proxyRuntime.includes("new MutationObserver") && !proxyRuntime.includes("createSettingsPanel"),
  "Settings must not be implemented as a popup or use an unnecessary page observer");
assert.ok(proxyRuntime.includes("function updateSettingsPage()") && proxyRuntime.includes('data-proxy-option'),
  "Proxy options must update on the dedicated Settings page");

assert.ok(proxyRuntime.includes("function scheduleReconcile()"),
  "Proxy iframe navigation must define its reconciliation callback");

const runtimeSourceForTest = proxyRuntime.replace(
  /^import\s+\{[\s\S]*?\}\s+from\s+["']\.\/notes-proxy-contract\.mjs(?:\?v=[^"']*)?["'];\s*/,
  ""
);
assert.notEqual(runtimeSourceForTest, proxyRuntime,
  "The proxy runtime import must be removable for isolated navigation testing");

const proxyFramesForTest = [];
const proxyFetchUrls = [];
class ProxyTestIframeElement {
  constructor() {
    this.className = "cn-frame";
    this.classList = { contains: name => this.className.split(/\s+/).includes(name) };
    this.dataset = {};
    this.style = { display: "none" };
    this.attributes = { src: "about:blank" };
  }
  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name === "data-cosmic-notes-target") delete this.dataset.cosmicNotesTarget;
  }
  closest() { return null; }
}
Object.defineProperty(ProxyTestIframeElement.prototype, "src", {
  configurable: true,
  get() { return this.attributes.src || ""; },
  set(value) { this.attributes.src = String(value); }
});

const proxyWindowForTest = {
  fetch: async url => {
    proxyFetchUrls.push(String(url));
    return new Response("<!doctype html><html><title>Example Domain</title></html>", {
      status: 200,
      headers: { "Content-Type": "text/html" }
    });
  }
};
const proxyStorageForTest = new Map();
proxyStorageForTest.set(NOTES_PROXY_OPTION_STORAGE_KEY, "math");
const proxyDocumentForTest = {
  baseURI: "https://cosmic.example/apps/cosmic-pr-xy/",
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => proxyFramesForTest
};
const runtimeSandboxForTest = {
  window: proxyWindowForTest,
  document: proxyDocumentForTest,
  localStorage: {
    getItem: key => proxyStorageForTest.has(key) ? proxyStorageForTest.get(key) : null,
    setItem: (key, value) => proxyStorageForTest.set(key, String(value))
  },
  HTMLIFrameElement: ProxyTestIframeElement,
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTION_STORAGE_KEY,
  NOTES_PROXY_OPTIONS,
  decodeToken,
  encodeTarget,
  normalizeProxyOption,
  toProxyOptionUrl,
  verifyProxyOption,
  verifyProxyOptions,
  URL,
  TextEncoder,
  TextDecoder,
  btoa,
  atob,
  AbortController,
  Response,
  setTimeout,
  clearTimeout,
  queueMicrotask,
  console
};
vm.runInNewContext(runtimeSourceForTest, runtimeSandboxForTest);

const proxyFrameForTest = new ProxyTestIframeElement();
proxyFramesForTest.push(proxyFrameForTest);
assert.doesNotThrow(() => {
  proxyFrameForTest.src = "about:blank";
  proxyFrameForTest.src = "https://example.com/";
}, "Submitting an address must not throw while resetting the iframe before navigation");

const proxyVerifiedForTest = await proxyWindowForTest.COSMIC_PRXY.checkAvailable();
assert.equal(proxyVerifiedForTest, true, "The test proxy should verify before the frame is routed");
assert.equal(proxyWindowForTest.COSMIC_PRXY.state.proxyOption, "math",
  "The browser must keep the selected healthy Math route");
assert.ok(proxyFetchUrls.length > 0 && proxyFetchUrls.every(url =>
  url === "https://s3.amazonaws.com/math/s?cosmic=1#https%3A%2F%2Fexample.com"
), "The selected Math browser route must be checked with the target fragment");
assert.equal(proxyFrameForTest.dataset.cosmicNotesTarget, "https://example.com/",
  "The iframe must retain the original target URL");
assert.equal(proxyFrameForTest.getAttribute("src"),
  "https://s3.amazonaws.com/math/s?cosmic=1#https%3A%2F%2Fexample.com%2F",
  "The iframe must navigate to the Math browser route with the exact target fragment");


assert.ok(prxyHtml.includes('src="./browser.js?v=cosmic-prxy-v17"'), "Standalone app must load its updated browser controller");
assert.ok(browserJs.includes('frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-pointer-lock allow-presentation")') &&
  !browserJs.includes("allow-popups"),
  "Third-party sites in Cosmic Pr-xy must not be able to create unrequested tabs");
assert.ok(prxyHtml.includes('id="cn-load-indicator"') && prxyHtml.includes('id="cn-load-label"'),
  "Cosmic Pr-xy must include an accessible loading indicator");
assert.ok(browserJs.includes("function beginLoading(tab)") && browserJs.includes("function completeLoading(tab)") &&
  browserJs.includes("function failLoading(tab)"),
  "Browser navigation must expose loading, complete, and error states");
assert.ok(browserJs.includes("Still waiting for ") && browserJs.includes("Page responded · "),
  "Loading feedback must distinguish a slow response from a completed navigation");
assert.ok(browserCss.includes(".cn-load-indicator.is-loading") &&
  browserCss.includes("@keyframes cn-loading-sweep") &&
  browserCss.includes("@media(prefers-reduced-motion:reduce)"),
  "The loading bar must animate and respect reduced-motion preferences");
assert.ok(browserJs.includes('import "./notes-proxy-runtime.mjs?v=cosmic-prxy-v9"'), "Browser controller must load the cache-busted proxy runtime");
assert.ok(proxyRuntime.includes('from "./notes-proxy-contract.mjs?v=cosmic-prxy-v9"'),
  "Proxy runtime must load the current URL contract rather than a cached version");
assert.ok(prxyHtml.includes('href="./browser.css?v=cosmic-prxy-v13"'), "Standalone app must load its updated visual design");
assert.ok(browserCss.includes('.cn-frame[src^="https://s3.amazonaws.com/desynctutoring/s?cosmic=1"]') &&
  browserCss.includes('.cn-frame[src^="https://s3.amazonaws.com/math/s?cosmic=1"]') &&
  browserCss.includes("height:calc(100% + 88px);transform:translateY(-88px)"),
  "Cosmic Pr-xy must hide the Desync tabs and toolbar when its empty favorites row collapses");
assert.ok(browserCss.includes(".cn-bookmarks{display:none}"),
  "Cosmic Pr-xy must hide its own saved-sites row so it does not consume viewport space");
for (const label of ["Option 1", "Option 2", "Option 3", "Option 4"]) {
  const optionIndex = prxyHtml.indexOf(`<strong>${label}</strong>`);
  assert.ok(optionIndex >= 0, `Proxy settings must show ${label}`);
  const optionEnd = prxyHtml.indexOf("</button>", optionIndex);
  assert.ok(!prxyHtml.slice(optionIndex, optionEnd).includes("<small>"),
    `${label} must not include a description in proxy settings`);
}

assert.ok(!proxyContract.includes("description:") && !proxyRuntime.includes("option.description"),
  "Proxy options must not define or display descriptions anywhere in Settings");

for (const control of [
  "cn-accent-picker", "cn-accent-hex", "cn-accent-reset",
  "cn-background-picker", "cn-background-hex", "cn-background-reset",
  "cn-reduced-motion", "cn-animate-background", "cn-loading-screen"
]) {
  assert.ok(prxyHtml.includes(`id="${control}"`), "Appearance Settings is missing " + control);
}
for (const effect of ["none","gradient","flow","meteors","aurora","plasma","waves","starfall"]) {
  assert.ok(prxyHtml.includes(`data-background-effect="${effect}"`),
    "Appearance Settings is missing background effect " + effect);
}
for (const shape of ["boxed","pill","circle"]) {
  assert.ok(prxyHtml.includes(`data-interface-shape="${shape}"`),
    "Appearance Settings is missing interface shape " + shape);
}
assert.ok(browserJs.includes('import "./appearance-settings.mjs?v=cosmic-prxy-appearance-v2"'),
  "The browser must load the appearance settings runtime");
assert.ok(appearanceSettings.includes('"cosmicPrxyAppearanceV1"') &&
  appearanceSettings.includes("localStorage.setItem(STORAGE_KEY") &&
  appearanceSettings.includes("applySettings()"),
  "Appearance settings must persist locally and apply on startup");
assert.ok(appearanceSettings.includes("requestAnimationFrame(animate)") &&
  appearanceSettings.includes("document.visibilityState !== \"hidden\"") &&
  appearanceSettings.includes("preferences.reduceMotion"),
  "Decorative background effects must pause when hidden or reduced motion is enabled");
assert.ok(appearanceSettings.includes("cosmic-prxy-loading-start") &&
  appearanceSettings.includes("cosmic-prxy-loading-end") &&
  browserJs.includes("cosmic-prxy-loading-start"),
  "The loading screen setting must be connected to actual browser navigation");
assert.ok(browserCss.includes(".cn-background-canvas") &&
  browserCss.includes(".cn-page-splash") &&
  browserCss.includes("--accent-rgb") &&
  browserCss.includes('[data-interface-shape="circle"]'),
  "Appearance styles must include the background canvas, splash, accent theme and layout shapes");
assert.ok(!futurnitureHtml.includes("notes-proxy-runtime.mjs"),
  "Futurniture must no longer load the Notes proxy runtime");
assert.ok(!futurnitureHtml.includes("browser.css"),
  "Futurniture must no longer load Cosmic Pr-xy styles");

assert.ok(!bundle.includes('name:"Notes",pageName:"Notes"'),
  "Futurniture navigation must no longer include Notes");
assert.ok(!bundle.includes('unref(e).page=="Notes"'),
  "Futurniture must no longer render the Notes browser route");
assert.ok(bundle.includes('pageName:"Study Tools"') && bundle.includes('pageName:"Calculator"') &&
  bundle.includes('pageName:"Tutoring"') && bundle.includes('pageName:"Account"') &&
  bundle.includes('pageName:"Settings"'),
  "Futurniture's other navigation entries must be preserved");

for (const marker of [
  'id="cn-tabs"', 'id="cn-address"', 'id="cn-back"', 'id="cn-forward"',
  'id="cn-reload"', 'id="cn-home"', 'id="cn-bookmark"', 'id="cn-inspect"',
  'id="cn-inspector"', 'id="cn-inspector-close"', 'id="cn-inspect-access"', 'id="cn-inspect-title-value"',
  'id="cn-inspect-elements"', 'id="cn-inspect-element"',
'id="cn-fullscreen"', 'id="cn-bookmarks"',
  'id="cn-proxy-settings-toggle"'
]) {
  assert.ok(prxyHtml.includes(marker), "Cosmic Pr-xy HTML is missing " + marker);
}
for (const marker of [
  "function navigate(value, fromHistory)",
  "function back()",
  "function forward()",
  "function reload()",
  "function inspectPage()",
  "function addBookmark()",
  "window.COSMIC_PRXY.subscribe",
  'const BOOKMARK_KEY = "cosmicPrxyBookmarksV1"'
]) {
  assert.ok(browserJs.includes(marker), "Cosmic Pr-xy browser controller is missing " + marker);
}
const backNavigation = browserJs.slice(browserJs.indexOf("  function back()"), browserJs.indexOf("  function forward()"));
const forwardNavigation = browserJs.slice(browserJs.indexOf("  function forward()"), browserJs.indexOf("  function openSettings()"));
const reloadNavigation = browserJs.slice(browserJs.indexOf("  function reload()"), browserJs.indexOf("  function back()"));
assert.ok(backNavigation.includes("tab.historyIndex -= 1") &&
  backNavigation.includes("navigate(tab.history[tab.historyIndex], true)") &&
  !backNavigation.includes("contentWindow.history"),
  "Back must use Cosmic's per-tab history rather than cross-origin iframe history");
assert.ok(forwardNavigation.includes("tab.historyIndex += 1") &&
  forwardNavigation.includes("navigate(tab.history[tab.historyIndex], true)") &&
  !forwardNavigation.includes("contentWindow.history"),
  "Forward must use Cosmic's per-tab history rather than cross-origin iframe history");
assert.ok(reloadNavigation.includes("frame.src = tab.url") &&
  reloadNavigation.includes("beginLoading(tab)") &&
  !reloadNavigation.includes("contentWindow"),
  "Reload must reassign the active target through proxy routing without cross-origin frame access");
assert.ok(browserJs.includes("function updateNavigationControls()") &&
  browserJs.includes("backButton.disabled") && browserJs.includes("forwardButton.disabled"),
  "Back and Forward controls must reflect the active tab's available history");
assert.ok(browserJs.includes("browser security blocks DOM inspection") &&
  browserJs.includes("cn-inspect-access") &&
  browserJs.includes("embeddedDocument.title.trim()"),
  "The inspector must report cross-origin restrictions and show an accessible document title");
assert.ok(browserJs.includes("function inspectElements()") &&
  browserJs.includes('pageDocument.addEventListener("pointermove"') &&
  browserJs.includes("Element inspection is unavailable because the embedded page is cross-origin"),
  "Element inspection must be interactive and respect same-origin restrictions");
assert.ok(browserJs.includes('event.altKey && event.key === "ArrowLeft"') &&
  browserJs.includes('event.altKey && event.key === "ArrowRight"') &&
  browserJs.includes('key === "r"'),
  "Back, forward and reload must support common browser keyboard shortcuts");

class BrowserTestElement {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.listeners = {};
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.className = "";
    this.textContent = "";
    this.value = "";
    this.hidden = false;
    this.disabled = false;
    this.parentElement = null;
    this.classList = {
      add: (...names) => {
        const values = new Set(this.className.split(/\s+/).filter(Boolean));
        names.forEach(name => values.add(name));
        this.className = [...values].join(" ");
      },
      remove: (...names) => {
        this.className = this.className.split(/\s+/).filter(name => name && !names.includes(name)).join(" ");
      },
      contains: name => this.className.split(/\s+/).includes(name)
    };
  }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  append(...nodes) {
    nodes.forEach(node => {
      this.children.push(node);
      node.parentElement = this;
    });
  }
  appendChild(node) { this.append(node); return node; }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  removeAttribute(name) { delete this.attributes[name]; }
  focus() {}
  select() {}
}

const browserElements = new Map(
  [...prxyHtml.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [
    id,
    new BrowserTestElement(id.endsWith("-form") ? "form" : "div")
  ])
);
const browserDocument = {
  baseURI: "https://cosmic.example/apps/cosmic-pr-xy/",
  documentElement: new BrowserTestElement("html"),
  getElementById: id => browserElements.get(id) || null,
  createElement: tag => new BrowserTestElement(tag),
  addEventListener() {},
  fullscreenElement: null
};
const browserWindow = {
  COSMIC_PRXY: {
    state: { checking: false, available: false },
    options: {},
    subscribe() {},
    reportFailure() {}
  },
  addEventListener() {},
  dispatchEvent() {}
};
const browserSource = browserJs.replace(/^import .*$/gm, "");
vm.runInNewContext(browserSource, {
  document: browserDocument,
  window: browserWindow,
  localStorage: { getItem: () => null, setItem() {} },
  URL,
  CustomEvent: class {
    constructor(type, options) { this.type = type; this.detail = options?.detail; }
  },
  setTimeout: () => 1,
  clearTimeout() {},
  console,
  String, Number, Object, Array, Map, Set, JSON
}, { filename: "browser.js" });

const browserAddress = browserElements.get("cn-address");
const submitAddress = browserElements.get("cn-address-form").listeners.submit;
const openAddress = value => {
  browserAddress.value = value;
  submitAddress({ preventDefault() {} });
};
openAddress("https://example.com/one");
const browserFrame = browserElements.get("cn-view").children.find(element => element.className === "cn-frame");
assert.ok(browserFrame, "Address navigation must create a page frame");
openAddress("https://example.com/two");
assert.equal(browserElements.get("cn-back").disabled, false, "Back must enable after a second address navigation");
browserElements.get("cn-back").listeners.click();
assert.equal(browserFrame.src, "https://example.com/one", "Back must reload the previous per-tab target");
assert.equal(browserAddress.value, "https://example.com/one", "Back must synchronize the address bar");
browserElements.get("cn-forward").listeners.click();
assert.equal(browserFrame.src, "https://example.com/two", "Forward must restore the next per-tab target");
browserElements.get("cn-back").listeners.click();
openAddress("https://example.com/three");
assert.equal(browserElements.get("cn-forward").disabled, true, "New navigation must truncate forward history");
const activeTarget = browserFrame.src;
browserElements.get("cn-reload").listeners.click();
assert.equal(browserFrame.src, activeTarget, "Reload must reissue the active target");
browserFrame.contentDocument = {
  title: "Example title",
  readyState: "complete",
  querySelectorAll: selector => selector === "a" ? [1] : []
};
browserElements.get("cn-inspect").listeners.click();
assert.equal(browserElements.get("cn-inspect-title-value").textContent, "Example title",
  "Inspector must show the accessible page title");
assert.match(browserElements.get("cn-inspect-access").textContent, /1 links, 0 forms/);
Object.defineProperty(browserFrame, "contentDocument", {
  configurable: true,
  get() {
    const error = new Error("cross-origin");
    error.name = "SecurityError";
    throw error;
  }
});
assert.doesNotThrow(() => browserElements.get("cn-inspect").listeners.click(),
  "Inspector must handle cross-origin document errors");
assert.match(browserElements.get("cn-inspect-access").textContent, /browser security blocks DOM inspection/);

assert.ok(browserCss.includes(".prxy-app") && browserCss.includes(".cn-root") &&
  browserCss.includes("@media(max-width:700px)"),
  "The standalone app must own its responsive visual design");
assert.ok(!browserCss.includes("#sidebar") && !browserCss.includes("#page") &&
  !browserCss.includes("#app > .flex.m-3"),
  "Standalone browser styles must not affect other Cosmic/Futurniture app layouts");
assert.ok(proxyRuntime.includes("window.COSMIC_PRXY") &&
  proxyRuntime.includes("notes-proxy-test") &&
  proxyRuntime.includes("patchFrameNavigation()"),
  "Standalone proxy runtime must expose proxy routing and its own settings UI");
assert.ok(proxyContract.includes('"cosmicPrxyProxyOptionV1"'),
  "Proxy settings must use Cosmic Pr-xy-specific local storage");
assert.ok(wrapperControls.includes("const wrappedUrl = new URLSearchParams(location.search).get('url')") &&
  wrapperControls.includes("cosmic-pr-xy") && wrapperControls.includes("return;"),
  "The four shared game-wrapper controls must be skipped for Cosmic Pr-xy");
assert.ok(wrapperControls.includes("add('⛶', 'Fullscreen'") &&
  wrapperControls.includes("add('↻', 'Reload'") &&
  wrapperControls.includes("add('↗', 'Pop out'") &&
  wrapperControls.includes("add('⚠', 'Report this game'"),
  "The shared toolbar controls must remain defined for other apps and games");

assert.ok(futurnitureHtml.indexOf('src="../../scripts/cosmic-cloud-profile.js"') <
  futurnitureHtml.indexOf('src="./static-api.js"'),
  "Cosmic Cloud client must load before the Futurniture static API adapter");
assert.ok(bundle.includes("cloud.reserve(r,e,"),
  "Futurniture signup should still enter the Cosmic owner-approval queue");
assert.ok(!bundle.includes("getRegistrations()") && !bundle.includes("unregister()"),
  "Futurniture must not unregister Cosmic's service worker");
assert.ok(api.includes('status: 204'), "Legacy Notes health response should remain available to existing tool integration");
assert.ok(api.includes('}, 410)'), "Legacy Notes proxy routes must remain disabled");
assert.ok(api.includes('new URL("/api/ai", location.origin)'), "Calculator must be routed to Cosmic AI");
assert.ok(api.includes("function savedataRoute") && api.includes("cloud.sync"),
  "Futurniture cloud saves should continue to use Cosmic's profile sync");
assert.ok(api.includes('if (path === "/api/motd") return nativeFetch(input, init);'),
  "The static adapter must forward MOTD requests to the Worker");
assert.ok(workerSource.includes("FUTURNITURE_MOTD_HTML") && workerSource.includes("url.pathname === '/api/motd'") &&
  workerSource.includes("text/html; charset=utf-8"),
  "The Worker must serve configured MOTD HTML without caching it");

let account = { username: "tester", account_token: "cosmic-test-token" };
let syncCalls = 0;
let aiBody = null;
const storage = new Map();
const localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key,value) => storage.set(key,String(value)),
  removeItem: key => storage.delete(key)
};
const cloud = {
  local: () => account,
  reserve: async () => ({pending:true,request_id:"pending-1",request_token:"request-token"}),
  login: async () => account,
  sync: async () => { syncCalls++; return {direction:"upload"}; }
};
const cookieLines = [];
const document = {
  baseURI: "https://cosmic.example/apps/futurniture/",
  get cookie() { return cookieLines.join("; "); },
  set cookie(value) { cookieLines.push(String(value)); }
};
async function nativeFetch(input,init={}) {
  const url = new URL(input instanceof Request ? input.url : String(input), "https://cosmic.example");
  if (url.pathname === "/apps/futurniture/tools.json") {
    return new Response(toolsText,{status:200,headers:{"Content-Type":"application/json"}});
  }
  if (url.pathname === "/api/motd") {
    return new Response("<p>Futurniture update</p>", {
      status:200,headers:{"Content-Type":"text/html; charset=utf-8"}
    });
  }
  if (url.pathname === "/api/ai") {
    aiBody = JSON.parse(init.body);
    return new Response(JSON.stringify({choices:[{message:{role:"assistant",content:"Calculator response"}}]}),{
      status:200,headers:{"Content-Type":"application/json"}
    });
  }
  return new Response(JSON.stringify({ok:true}),{status:200,headers:{"Content-Type":"application/json"}});
}
const window = {fetch:nativeFetch,CosmicCloudProfile:cloud,addEventListener:()=>{}};
const sandbox = {
  window,document,localStorage,
  location:{href:"https://cosmic.example/apps/futurniture/",origin:"https://cosmic.example"},
  URL,Request,Response,Headers,Promise,JSON,String,TextEncoder,btoa,encodeURIComponent,Date,Math
};
vm.runInNewContext(api,sandbox);

const notesAvailable = await window.fetch("https://cosmic.example/api/notes/ok",{cache:"no-store"});
assert.equal(notesAvailable.status,204,"Existing local tools health check must remain compatible");
const motdResponse = await window.fetch("https://cosmic.example/api/motd");
assert.equal(motdResponse.status,200,"The configured MOTD should pass through the static adapter.");
assert.equal(await motdResponse.text(),"<p>Futurniture update</p>","The MOTD HTML should reach Futurniture unchanged.");
const legacyProxy = await window.fetch("https://cosmic.example/api/notes/p/dGVzdA/");
assert.equal(legacyProxy.status,410,"Unrestricted legacy Notes proxy route must remain disabled");
const toolResponse = await window.fetch("https://cosmic.example/api/res/index.json");
assert.equal(toolResponse.status,200,"Local tool catalog must load");
assert.equal((await toolResponse.json()).length,4,"Four bundled tools must be returned");
const login = await window.fetch("https://cosmic.example/api/accs/v1/authModules/password/login",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"tester",password:"pw"})
});
assert.equal(login.status,200,"Futurniture login adapter should reuse Cosmic Cloud");
assert.ok(document.cookie.includes("amethyst_access="),"Legacy access cookie should be bridged");
const refresh = await window.fetch("https://cosmic.example/api/accs/v1/refresh",{
  method:"GET",headers:{Authorization:"Bearer cosmic-test-token"}
});
assert.equal(refresh.status,200,"Futurniture access token should refresh from the Cosmic session");
const save = await window.fetch("https://cosmic.example/api/save/v1/12",{
  method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({data:{level:7}})
});
assert.equal(save.status,200,"Game save should sync through Cosmic Cloud");
assert.equal(JSON.parse(localStorage.getItem("savedata_cache"))["12"].level,7,
  "Local game save should be retained");
assert.ok(syncCalls>0,"Cosmic Cloud profile sync should be called");
const calculator = await window.fetch("https://cosmic.example/api/calculator",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({messages:[{role:"system",content:"captured third-party prompt"},{role:"user",content:"What is 2 + 2?"}]})
});
assert.equal(calculator.status,200,"Calculator should route to Cosmic AI");
assert.equal(aiBody.messages[0].role,"system");
assert.ok(aiBody.messages[0].content.includes("Cosmic Calculator"));
assert.ok(!aiBody.messages.some(m=>m.content==="captured third-party prompt"),
  "Captured system prompt must be discarded");
console.log("Futurniture separation, Cosmic Pr-xy browser/proxy, Tools, Calculator, Account, and Cloud Save tests passed.");
