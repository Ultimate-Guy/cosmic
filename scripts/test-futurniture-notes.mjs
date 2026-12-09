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
assert.equal(DEFAULT_NOTES_PROXY_OPTION, "futurniture", "The existing default remains Futurniture, now displayed as Option 1");
assert.equal(NOTES_PROXY_OPTION_STORAGE_KEY, "cosmicPrxyProxyOptionV3",
  "Cosmic Pr-xy must store its proxy selection independently from Futurniture");

for (const [option, host, number] of [
  ["futurniture", "futurniture.site/api/notes", 1]
]) {
  assert.equal(
    toProxyOptionUrl(option, "https://www.youtube.com/@Poki"),
    `https://${host}/p/aHR0cHM6Ly93d3cueW91dHViZS5jb20vQFBva2k/`,
    `Option ${number} should use the working Notes proxy route format`
  );
}
for (const [option, host, number] of [
  ["angelfern", "s3.amazonaws.com/angelfern/index.html?route=%2Fsearch%3Fquery%3DaHR0cHM6Ly95b3V0dWJlLmNvbQ%253D%253D%26v%3D%25221%2522", 3],
  ["learnhive", "learnhive.us-lax-4.linodeobjects.com/q/r/05380e224063435f092509315c2b085e0e23177d5d30180202", 4],
  ["query", "proxy.ikunbeautiful.workers.dev", 5],
  ["cosmic", "cosmicpr0xy.v75ultimate.workers.dev", 6]
]) {
  const expected = option.startsWith("angelfern") || option.startsWith("learnhive")
    ? `https://${host}`
    : `https://${host}/p/aHR0cHM6Ly93d3cueW91dHViZS5jb20vQFBva2k/`;
  assert.equal(
    toProxyOptionUrl(option, "https://www.youtube.com/@Poki"),
    expected,
    `Option ${number} should use the working proxy route format`
  );
}
assert.equal(normalizeProxyOption("ulw"), DEFAULT_NOTES_PROXY_OPTION,
  "The removed ULW option should fall back to the new default");
assert.throws(
  () => toProxyOptionUrl("futurniture", "https://user:pass@example.com/"),
  /embedded credentials/,
  "Notes proxy routes must reject embedded credentials"
);

const readProbe = url => new URL(decodeToken(new URL(url).pathname.split('/').filter(Boolean).at(-1)));
const probeHtml = url => `<!doctype html><title>Document check</title><p>document-check:${readProbe(url).searchParams.get('id')}</p>`;
const shellOptions = [];
const optionOneCheck = await verifyProxyOption("futurniture", async (url, options) => {
  shellOptions.push({url, mode: options.mode});
  return new Response(probeHtml(url), { status: 200, headers: { "Content-Type": "text/html" } });
});
assert.equal(optionOneCheck.optionId, "futurniture", "Option 1 health check should accept a reachable Futurniture route");
assert.deepEqual(shellOptions, [{
  url: toProxyOptionUrl("futurniture", readProbe(shellOptions[0].url).href),
  mode: "cors"
}]);
const cosmicRequests = [];
const optionTwoCheck = await verifyProxyOption("cosmic", async url => {
  cosmicRequests.push(url);
  return new Response(probeHtml(url), {
    status: 200, headers: { "Content-Type": "text/html" }
  });
});
assert.equal(optionTwoCheck.optionId, "cosmic", "Option 11 health check should verify the Cosmic Worker");
assert.equal(optionTwoCheck.baseUrl, NOTES_PROXY_OPTIONS.cosmic.baseUrl,
  "Option 11 health check should verify the Cosmic Worker");
assert.deepEqual(cosmicRequests, [
  toProxyOptionUrl("cosmic", readProbe(cosmicRequests[0]).href)
]);
const fallbackCalls = [];
const fallbackResult = await verifyProxyOptions("futurniture", async (url) => {
  fallbackCalls.push(String(url));
  if (String(url).startsWith(NOTES_PROXY_OPTIONS.futurniture.baseUrl)) {
    throw new TypeError("network unavailable");
  }
  return new Response(probeHtml(url), {
    status: 200, headers: { "Content-Type": "text/html" }
  });
});
assert.equal(fallbackResult.optionId, "query", "Failover must skip fixed destinations");
assert.deepEqual(fallbackResult.attempted, ["futurniture", "query"]);
assert.equal(fallbackCalls.length, 3, "Failover probes the preferred route twice before checking a target-aware route");

assert.ok(apps.some(item => item.name === "Cosmic Pr-xy" && item.path === "cosmic-pr-xy/index.html"),
  "Cosmic Pr-xy must be registered as a standalone Cosmic app");
assert.ok(apps.some(item => item.name === "Futurniture" && item.path === "futurniture/index.html"),
  "Futurniture must remain registered independently");
assert.ok(prxyHtml.includes("<title>Cosmic Pr-xy</title>"), "Standalone browser must have its own app document");
assert.ok(prxyHtml.includes('id="cn-settings-page"') && prxyHtml.includes('id="cn-settings-back"'),
  "Settings must be a full in-app page with a back button");
for (const option of [
  "futurniture", "angelfern", "xylora", "xylora2", "xylora3", "xylora4", "xylora6", "learnhive", "query", "cosmic", "xylora7"
]) {
  assert.ok(prxyHtml.includes(`data-proxy-option="${option}"`), "Settings must include proxy option " + option);
}
assert.ok(!prxyHtml.includes('data-proxy-option="ayoni"') && !proxyContract.includes('f.ayoni.net'),
  "The removed f.ayoni.net option must not appear in Settings or contract");
assert.ok(!prxyHtml.includes('data-proxy-option="ulw"'),
  "The removed ULW option must not appear in Settings");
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
    return new Response(probeHtml(url), {
      status: 200,
      headers: { "Content-Type": "text/html" }
    });
  }
};
const proxyStorageForTest = new Map();
proxyStorageForTest.set(NOTES_PROXY_OPTION_STORAGE_KEY, "cosmic");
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
assert.equal(proxyWindowForTest.COSMIC_PRXY.state.proxyOption, "cosmic",
  "The browser must keep the selected healthy Cosmic route");
assert.ok(proxyFetchUrls.length > 0 && proxyFetchUrls.every(url =>
  url.startsWith(NOTES_PROXY_OPTIONS.cosmic.baseUrl + "/p/") && readProbe(url).href.startsWith(NOTES_PROXY_TEST_URL + "?id=")
), "The selected Cosmic proxy route must be checked with the target path");
assert.equal(proxyFrameForTest.dataset.cosmicNotesTarget, "https://example.com/",
  "The iframe must retain the original target URL");
assert.equal(proxyFrameForTest.getAttribute("src"),
  NOTES_PROXY_OPTIONS.cosmic.baseUrl + "/p/aHR0cHM6Ly9leGFtcGxlLmNvbS8/",
  "The iframe must navigate to the Cosmic proxy route with the exact target path");


proxyWindowForTest.COSMIC_PRXY.select("xylora");
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(proxyWindowForTest.COSMIC_PRXY.state.verification, "unverified");
const firstXyloraUrl = new URL(proxyFrameForTest.getAttribute("src"));
assert.equal(firstXyloraUrl.origin + firstXyloraUrl.pathname, NOTES_PROXY_OPTIONS.xylora.baseUrl);
assert.equal(decodeURIComponent(firstXyloraUrl.hash.slice(1)), "https://example.com/");
assert.ok(firstXyloraUrl.searchParams.has("cosmic-nav"));
assert.equal(proxyFrameForTest.dataset.cosmicRoute, "xylora-browser");
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(proxyFrameForTest.getAttribute("src"), firstXyloraUrl.href, "Reconciliation must not reload a settled route");
proxyFrameForTest.src = "https://example.org/path?test=1#section";
await new Promise(resolve => setTimeout(resolve, 0));
const secondXyloraUrl = new URL(proxyFrameForTest.getAttribute("src"));
assert.equal(decodeURIComponent(secondXyloraUrl.hash.slice(1)), "https://example.org/path?test=1#section");
assert.notEqual(secondXyloraUrl.search, firstXyloraUrl.search, "Each destination must start a fresh provider document");
proxyFrameForTest.src = "https://example.org/path?test=1#section";
await new Promise(resolve => setTimeout(resolve, 0));
assert.notEqual(new URL(proxyFrameForTest.getAttribute("src")).search, secondXyloraUrl.search, "Reload must start a fresh provider document");
proxyWindowForTest.COSMIC_PRXY.select("xylora2");
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(new URL(proxyFrameForTest.getAttribute("src")).origin, new URL(NOTES_PROXY_OPTIONS.xylora2.baseUrl).origin);
assert.equal(proxyFrameForTest.dataset.cosmicRoute, "xylora-browser");
assert.ok(browserCss.includes('.cn-frame[data-cosmic-route="xylora-browser"]') && browserCss.includes("transform:translateY(-100px)"), "Provider bars must be cropped");


assert.ok(prxyHtml.includes('src="./browser.js?v=cosmic-prxy-v38-search"'), "Standalone app must load the status-watchdog browser controller");
assert.ok(browserJs.includes('frame.allow = "fullscreen; autoplay; encrypted-media; picture-in-picture; clipboard-read; clipboard-write; gamepad; xr-spatial-tracking"'),
  "Proxy shell and destination sites must receive the browser capabilities the shell supports");
assert.ok(prxyHtml.includes('id="cn-load-indicator"') && prxyHtml.includes('id="cn-load-label"'),
  "Cosmic Pr-xy must include an accessible loading indicator");
assert.ok(browserJs.includes("function beginLoading(tab)") && browserJs.includes("function completeLoading(tab)") &&
  browserJs.includes("function failLoading(tab)"),
  "Browser navigation must expose loading, complete, and error states");
assert.ok(browserJs.includes("Page did not respond.") && browserJs.includes("Page responded · "),
  "Loading feedback must distinguish a timed-out response from a completed navigation");
assert.ok(browserCss.includes(".cn-load-indicator.is-loading") &&
  browserCss.includes("@keyframes cn-loading-sweep") &&
  browserCss.includes("@media(prefers-reduced-motion:reduce)"),
  "The loading bar must animate and respect reduced-motion preferences");
assert.ok(browserJs.includes('import "./notes-proxy-runtime.mjs?v=cosmic-prxy-v38"'), "Browser controller must load the cache-busted proxy runtime");
assert.ok(proxyRuntime.includes('from "./notes-proxy-contract.mjs?v=cosmic-prxy-v38"'),
  "Proxy runtime must load the current URL contract rather than a cached version");
assert.ok(prxyHtml.includes('href="./browser.css?v=cosmic-prxy-v18"'), "Standalone app must load its updated visual design");
assert.ok(browserJs.includes('state.verification === "opaque"') &&
  browserJs.includes('" reachable"') &&
  browserCss.includes(".cn-proxy-state.is-unverified:before"),
  "Opaque route checks must be presented as reachable but unverified, not active");
assert.ok(browserCss.includes('.cn-frame[src^="https://s3.amazonaws.com/desynctutoring/s?cosmic=1"]') &&
  browserCss.includes('.cn-frame[src^="https://s3.amazonaws.com/math/s?cosmic=1"]') &&
  browserCss.includes("height:calc(100% + 88px);transform:translateY(-88px)"),
  "Cosmic Pr-xy must hide the Desync tabs and toolbar when its empty favorites row collapses");
assert.ok(browserCss.includes(".cn-bookmarks{display:none}"),
  "Cosmic Pr-xy must hide its own saved-sites row so it does not consume viewport space");
for (const label of Object.values(NOTES_PROXY_OPTIONS).map(option=>option.label)) {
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
assert.ok(browserJs.includes('import "./appearance-settings.mjs?v=cosmic-prxy-appearance-v3"'),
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
  'id="cn-reload"', 'id="cn-home"', 'id="cn-bookmark"', 'id="cn-devtools-toggle"',
  'id="cn-devtools"', 'id="cn-devtools-close"', 'id="cn-devtools-pick"',
  'id="cn-devtools-elements"', 'id="cn-devtools-console"', 'id="cn-devtools-network"',
'id="cn-fullscreen"', 'id="cn-bookmarks"',
  'id="cn-proxy-settings-toggle"'
]) {
  assert.ok(prxyHtml.includes(marker), "Cosmic Pr-xy HTML is missing " + marker);
}
assert.ok(!prxyHtml.includes("Page information") && !prxyHtml.includes('id="cn-inspector"'),
  "The page-information button and popup must be removed");
for (const marker of [
  "function navigate(value, fromHistory)",
  "function back()",
  "function forward()",
  "function reload()",
  "function renderDevtools()",
  "function openDevtools()",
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
  reloadNavigation.includes("frame.contentWindow.location.reload()"),
  "Reload must reassign the active target URL and start page loading feedback");
assert.ok(browserJs.includes("function updateNavigationControls()") &&
  browserJs.includes("backButton.disabled") && browserJs.includes("forwardButton.disabled"),
  "Back and Forward controls must reflect the active tab's available history");
assert.ok(browserJs.includes("same-origin policy prevents Cosmic from reading or editing its document") &&
  browserJs.includes("cn-devtools-dom") &&
  !browserJs.includes("cn-inspect-proxy") &&
  !prxyHtml.includes('id="cn-inspect-proxy"'),
  "Developer Tools must report cross-origin restrictions instead of pretending page contents are accessible");
assert.ok(browserJs.includes("function inspectElements()") &&
  browserJs.includes('pageDocument.addEventListener("pointermove"') &&
  browserJs.includes("Element picker unavailable: the embedded page is cross-origin"),
  "The DevTools element picker must respect same-origin restrictions");
assert.ok(browserJs.includes('event.shiftKey && key === "i"') &&
  browserJs.includes('data-devtools-tab'),
  "Developer Tools must expose panels and the Ctrl/Command+Shift+I shortcut");
assert.ok(browserJs.includes('event.altKey && event.key === "ArrowLeft"') &&
  browserJs.includes('event.altKey && event.key === "ArrowRight"') &&
  browserJs.includes('key === "r"'),
  "Back, forward and reload must support common browser keyboard shortcuts");

assert.ok(browserCss.includes(".prxy-app") && browserCss.includes(".cn-root") &&
  browserCss.includes(".cn-devtools") &&
  browserCss.includes("@media(max-width:700px)"),
  "The standalone app must own its responsive visual design");
assert.ok(!browserCss.includes("#sidebar") && !browserCss.includes("#page") &&
  !browserCss.includes("#app > .flex.m-3"),
  "Standalone browser styles must not affect other Cosmic/Futurniture app layouts");
assert.ok(proxyRuntime.includes("window.COSMIC_PRXY") &&
  proxyRuntime.includes("notes-proxy-test") &&
  proxyRuntime.includes("patchFrameNavigation()"),
  "Standalone proxy runtime must expose proxy routing and its own settings UI");
assert.ok(proxyContract.includes('"cosmicPrxyProxyOptionV3"'),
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
assert.ok(!prxyHtml.includes("Initializing…"),
  "Cosmic Pr-xy static HTML must never render stuck on Initializing");
assert.ok(proxyRuntime.includes("verifyProxyOption") && /import\s*\{[\s\S]*verifyProxyOption[\s\S]*\}\s*from\s*["']\.\/notes-proxy-contract\.mjs/.test(proxyRuntime),
  "Cosmic Pr-xy runtime must import verifyProxyOption before calling it");
assert.ok(browserJs.includes("prxy.checkAvailable(true)"),
  "Cosmic Pr-xy browser startup must probe proxy availability in the background");
console.log("Futurniture separation, Cosmic Pr-xy browser/proxy, Tools, Calculator, Account, and Cloud Save tests passed.");
