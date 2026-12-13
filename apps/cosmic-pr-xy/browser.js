import "./notes-proxy-runtime.mjs?v=cosmic-prxy-v41";
import {readLaunchRequest} from "./launch-url.mjs?v=1";
import "./appearance-settings.mjs?v=cosmic-prxy-appearance-v3";

(() => {
  "use strict";

  const BOOKMARK_KEY = "cosmicPrxyBookmarksV1";
  const MAX_TABS = 12;
  const defaults = [
    { label: "YouTube", url: "https://www.youtube.com/", icon: "▶" },
    { label: "Discord", url: "https://discord.com/", icon: "◈" },
    { label: "Wikipedia", url: "https://www.wikipedia.org/", icon: "W" },
    { label: "GitHub", url: "https://github.com/", icon: "⌘" }
  ];

  const tabsHost = document.getElementById("cn-tabs");
  const view = document.getElementById("cn-view");
  const start = document.getElementById("cn-start");
  const address = document.getElementById("cn-address");
  const startSearch = document.getElementById("cn-start-search");
  const status = document.getElementById("cn-status");
  const statusMode = document.getElementById("cn-status-mode");
  const proxyState = document.getElementById("cn-proxy-state");
  const loadingIndicator = document.getElementById("cn-load-indicator");
  const loadingLabel = document.getElementById("cn-load-label");
  const backButton = document.getElementById("cn-back");
  const forwardButton = document.getElementById("cn-forward");
  const reloadButton = document.getElementById("cn-reload");
  const devtools = document.getElementById("cn-devtools");
  const devtoolsToggle = document.getElementById("cn-devtools-toggle");
  const devtoolsPage = document.getElementById("cn-devtools-page");
  const devtoolsDom = document.getElementById("cn-devtools-dom");
  const devtoolsSelected = document.getElementById("cn-devtools-selected");
  const devtoolsPickButton = document.getElementById("cn-devtools-pick");
  const devtoolsNetworkName = document.getElementById("cn-devtools-network-name");
  const devtoolsNetworkStatus = document.getElementById("cn-devtools-network-status");
  const devtoolsNetworkTime = document.getElementById("cn-devtools-network-time");
  let loadingHideTimer = 0;
  const searchPage = new URL("./search.html", import.meta.url);
  let fallbackLink;
  let elementInspectionCleanup = null;
  let devtoolsTab = "elements";
  const browserPage = document.getElementById("cn-browser");
  const settingsPage = document.getElementById("cn-settings-page");
  const settingsToggle = document.getElementById("cn-proxy-settings-toggle");
const SESSION_KEY = "cosmicPrxySessionV1";
function saveSession() {
  try {
    const data = tabs.map(t => ({ url: t.url, history: t.history, historyIndex: t.historyIndex, title: t.title, proxyRequired:t.proxyRequired===true }));
    localStorage.setItem(SESSION_KEY, JSON.stringify({ tabs: data, activeIndex: tabs.findIndex(t => t.id === activeId), savedAt: Date.now() }));
  } catch (_) {}
}
function restoreSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.tabs) || !data.tabs.length) return false;
    tabs = [];
    activeId = 0;
    nextId = 1;
    for (const t of data.tabs.slice(0, MAX_TABS)) {
      const tab = { id: nextId++, title: t.title || "New tab", url: t.url || "", proxyRequired:t.proxyRequired===true, loading: false, error: false, history: Array.isArray(t.history) ? t.history : [], historyIndex: Number.isFinite(t.historyIndex) ? t.historyIndex : -1 };
      tabs.push(tab);
    }
    if (!tabs.length) return false;
    const idx = Number.isFinite(data.activeIndex) ? Math.max(0, Math.min(tabs.length - 1, data.activeIndex)) : 0;
    activeId = tabs[idx].id;
    return true;
  } catch (_) { return false; }
}

  let nextId = 1;
  let tabs = [];
  let activeId = 0;
  let bookmarks = [];
  const frames = new Map();

  function activeTab() {
    return tabs.find(tab => tab.id === activeId) || null;
  }

  function updateNavigationControls() {
    const tab = activeTab();
    if (backButton) backButton.disabled = !tab || tab.historyIndex <= 0;
    if (forwardButton) {
      forwardButton.disabled = !tab || tab.historyIndex < 0 || tab.historyIndex >= tab.history.length - 1;
    }
    if (reloadButton) reloadButton.disabled = !tab || !tab.url;
  }

  function hostName(value) {
    try { return new URL(value).hostname.replace(/^www\./, ""); }
    catch { return String(value || "New tab"); }
  }

  function parseAddress(value) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    try {
      let target;
      if (/^https?:\/\//i.test(raw)) target = new URL(raw);
      else if (!/\s/.test(raw) && /^(localhost|[\w-]+(\.[\w-]+)+)(:\d+)?(\/.*)?$/i.test(raw)) target = new URL("https://" + raw);
      else {
        target = new URL(searchPage);
        target.searchParams.set("q", raw.slice(0, 180));
      }
      if (target.protocol !== "https:" && target.protocol !== "http:") return null;
      target.username = "";
      target.password = "";
      return target.href;
    } catch {
      return null;
    }
  }

  function setStatus(message) {
    if (status) status.textContent = String(message || "");
  }

  function clearLoadingTimers() {
    if (loadingHideTimer) clearTimeout(loadingHideTimer);
    loadingHideTimer = 0;
  }

  function showLoading(tab) {
    if (!loadingIndicator || !tab) return;
    if (loadingHideTimer) clearTimeout(loadingHideTimer);
    loadingHideTimer = 0;
    loadingIndicator.hidden = false;
    loadingIndicator.classList.remove("is-complete", "is-error");
    loadingIndicator.classList.add("is-loading");
    if (loadingLabel) loadingLabel.textContent = "Loading " + hostName(tab.url) + "…";
  }

  function syncAppearanceLoading(tab) {
    if (!tab || tab.id !== activeId || !tab.loading || !tab.url) {
      window.dispatchEvent(new CustomEvent("cosmic-prxy-loading-end"));
      return;
    }
    window.dispatchEvent(new CustomEvent("cosmic-prxy-loading-start", {
      detail: { label: hostName(tab.url) }
    }));
  }

  function beginLoading(tab) {
    clearLoadingTimers();
    tab.loading = true;
    tab.error = false;
    tab.loadStartedAt = Date.now();
    if (tab.id === activeId) { showLoading(tab); syncAppearanceLoading(tab); }
    if (activeId === tab.id) setStatus("Loading " + hostName(tab.url) + "…");
    clearTimeout(tab.loadTimer);
    tab.loadTimer = setTimeout(() => {
      if (tab.loading) failLoading(tab);
    }, 22000);
    renderTabs();
  }

  function completeLoading(tab) {
    if (!tab.url || !tab.loading) return;
    clearTimeout(tab.loadTimer);
    tab.loading = false;
    tab.error = false;
    tab.loadDuration = tab.loadStartedAt ? Date.now() - tab.loadStartedAt : 0;
    tab.loadStartedAt = 0;
    if (tab.id === activeId) syncAppearanceLoading(tab);
    if (activeId === tab.id && loadingIndicator) {
      loadingIndicator.hidden = false;
      loadingIndicator.classList.remove("is-loading", "is-error");
      loadingIndicator.classList.add("is-complete");
      if (loadingLabel) loadingLabel.textContent = "Page responded · " + hostName(tab.url);
      setStatus("Page responded · " + hostName(tab.url));
      if (loadingHideTimer) clearTimeout(loadingHideTimer);
      loadingHideTimer = setTimeout(() => {
        loadingHideTimer = 0;
        if (activeId === tab.id && !tab.loading) {
          loadingIndicator.hidden = true;
          loadingIndicator.classList.remove("is-complete");
          updateStatus(tab);
        }
      }, 1000);
    }
    renderTabs();
    renderDevtools();
  }

  function failLoading(tab) {
    if (!tab.url) return;
    clearTimeout(tab.loadTimer);
    tab.loading = false;
    tab.error = true;
    tab.loadDuration = tab.loadStartedAt ? Date.now() - tab.loadStartedAt : 0;
    tab.loadStartedAt = 0;
    if (tab.id === activeId) syncAppearanceLoading(tab);
    if (activeId === tab.id && loadingIndicator) {
      loadingIndicator.hidden = false;
      loadingIndicator.classList.remove("is-loading", "is-complete");
      loadingIndicator.classList.add("is-error");
      if (loadingLabel) loadingLabel.textContent = "Could not load " + hostName(tab.url);
      updateStatus(tab);
      if (loadingHideTimer) clearTimeout(loadingHideTimer);
      loadingHideTimer = setTimeout(() => {
        loadingHideTimer = 0;
        if (activeId === tab.id && !tab.loading) {
          loadingIndicator.hidden = true;
          loadingIndicator.classList.remove("is-error");
          updateStatus(tab);
        }
      }, 2600);
    }
    renderTabs();
    renderDevtools();
  }

  function updateStatus(tab) {
    if (!tab || !tab.url) {
      if (fallbackLink) fallbackLink.hidden = true;
      setStatus("Ready");
      if (loadingIndicator) loadingIndicator.hidden = true;
      renderDevtools();
      return;
    }
    const blocked=frames.get(tab.id)?.dataset.cosmicProxyBlocked;
    setStatus(blocked ? "Proxy required for this launch. Check or choose a target-aware route in Settings." : tab.loading ? "Loading " + hostName(tab.url) + "…" : tab.error
      ? "Page did not respond. Check the proxy in Settings or open it separately."
      : "Viewing " + hostName(tab.url));
    if (fallbackLink) {
      fallbackLink.href = tab.url;
      fallbackLink.hidden = tab.proxyRequired || tab.url.startsWith(searchPage.href + "?") && !tab.error;
    }
    if (tab.loading) showLoading(tab);
    else if (loadingIndicator && !loadingIndicator.classList.contains("is-complete") &&
      !loadingIndicator.classList.contains("is-error")) loadingIndicator.hidden = true;
    renderDevtools();
  }

  function getFrame(tab) {
    if (frames.has(tab.id)) return frames.get(tab.id);
    const frame = document.createElement("iframe");
    frame.className = "cn-frame";
    frame.title = "Cosmic Pr-xy web page";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "fullscreen; autoplay; encrypted-media; picture-in-picture; clipboard-read; clipboard-write; gamepad; xr-spatial-tracking";
    frame.addEventListener("cosmic-prxy-rerouted", () => beginLoading(tab));
    frame.addEventListener("cosmic-prxy-launch-blocked", () => failLoading(tab));
    frame.addEventListener("load", () => {
      // Only a real target URL ends the loading state; blank/home resets do not.
      if (!tab.url || !tab.loading || frame.dataset.cosmicProxyBootstrap || frame.dataset.cosmicProxyBlocked) return;
      try {
        const title = frame.contentDocument && frame.contentDocument.title;
        if (title && title.trim()) tab.title = title.trim().slice(0, 48);
      } catch (_) {}
      completeLoading(tab);
    });
    frame.addEventListener("error", () => {
      if (!tab.url || !tab.loading) return;
      window.COSMIC_PRXY && window.COSMIC_PRXY.reportFailure?.();
      failLoading(tab);
    });
    frames.set(tab.id, frame);
    return frame;
  }

  function renderTabs() {
    if (!tabsHost) return;
    tabsHost.replaceChildren();

    for (const tab of tabs) {
      const item = document.createElement("div");
      item.className = "cn-tab" + (tab.id === activeId ? " active" : "");
      item.setAttribute("role", "presentation");

      const select = document.createElement("button");
      select.type = "button";
      select.className = "cn-tab-select";
      select.setAttribute("role", "tab");
      select.setAttribute("aria-selected", String(tab.id === activeId));
      select.textContent = (tab.loading ? "◌ " : "") + tab.title;
      select.title = tab.url || "New tab";
      select.addEventListener("click", () => selectTab(tab.id));

      const close = document.createElement("button");
      close.type = "button";
      close.className = "cn-tab-close";
      close.textContent = "×";
      close.title = "Close tab";
      close.setAttribute("aria-label", "Close " + tab.title);
      close.addEventListener("click", event => {
        event.stopPropagation();
        closeTab(tab.id);
      });

      item.append(select, close);
      tabsHost.appendChild(item);
    }

    const add = document.createElement("button");
    add.type = "button";
    add.className = "cn-add";
    add.textContent = "+";
    add.title = "New tab";
    add.setAttribute("aria-label", "New tab");
    add.disabled = tabs.length >= MAX_TABS;
    add.addEventListener("click", () => newTab());
    tabsHost.appendChild(add);
  }

  function renderBookmarks() {
    const bar = document.getElementById("cn-bookmarks");
    if (!bar) return;
    bar.replaceChildren();

    for (const item of bookmarks) {
      const wrap = document.createElement("div");
      wrap.className = "cn-bookmark";

      const open = document.createElement("button");
      open.type = "button";
      open.className = "cn-bookmark-open";
      open.textContent = item.label;
      open.title = item.url;
      open.addEventListener("click", () => navigate(item.url));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cn-bookmark-remove";
      remove.textContent = "×";
      remove.title = "Remove bookmark";
      remove.setAttribute("aria-label", "Remove bookmark " + item.label);
      remove.addEventListener("click", () => {
        bookmarks = bookmarks.filter(entry => entry.url !== item.url);
        saveBookmarks();
        renderBookmarks();
      });

      wrap.append(open, remove);
      bar.appendChild(wrap);
    }
  }

  function saveBookmarks() {
    try { localStorage.setItem(BOOKMARK_KEY, JSON.stringify(bookmarks)); }
    catch (_) { setStatus("Could not save bookmarks in this browser."); }
  }

  function renderShortcuts() {
    const host = document.getElementById("cn-start-links");
    if (!host) return;
    host.replaceChildren();
    for (const item of defaults) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cn-start-link";
      const icon = document.createElement("span");
      icon.textContent = item.icon;
      const label = document.createElement("span");
      label.textContent = item.label;
      button.append(icon, label);
      button.addEventListener("click", () => navigate(item.url));
      host.appendChild(button);
    }
  }

  function showTab() {
    const tab = activeTab();
    if (!tab) return;

    if (address) address.value = tab.url || "";
    if (start) start.hidden = !!tab.url;
    if (startSearch) startSearch.value = "";

    for (const current of tabs) {
      const frame = frames.get(current.id);
      if (!frame) continue;
      frame.style.display = current.id === tab.id && current.url ? "block" : "none";
      if (frame.parentElement !== view) view.appendChild(frame);
    }

    updateStatus(tab);
    syncAppearanceLoading(tab);
    renderTabs();
    updateNavigationControls();
  }

  function selectTab(id) {
    stopElementInspection();
    activeId = id;
    showTab();
  }

  function newTab(url) {
    if (tabs.length >= MAX_TABS) {
      setStatus("Cosmic Pr-xy supports up to " + MAX_TABS + " open tabs.");
      return;
    }
    const tab = {
      id: nextId++,
      title: "New tab",
      url: "",
      loading: false,
      error: false,
      history: [],
      historyIndex: -1
    };
    tabs.push(tab);
    activeId = tab.id;
    showTab();
    saveSession();
    if (url) navigate(url);
  }

  function closeTab(id) {
    const index = tabs.findIndex(tab => tab.id === id);
    if (index < 0) return;
    if (activeId === id) stopElementInspection();
    clearTimeout(tabs[index].loadTimer);
    const frame = frames.get(id);
    if (frame) {
      frame.src = "about:blank";
      frame.remove();
      frames.delete(id);
    }
    tabs.splice(index, 1);
    if (!tabs.length) {
      newTab();
    } else if (activeId === id) {
      activeId = tabs[Math.max(0, index - 1)].id;
      showTab();
    } else {
      renderTabs();
    }
    saveSession();
}

  function navigate(value, fromHistory, {launch=false}={}) {
    const url = parseAddress(value);
    if (!url) {
      setStatus("Enter an HTTP(S) address or a search phrase.");
      return;
    }
    stopElementInspection();

    let tab = activeTab();
    if (!tab) {
      newTab();
      tab = activeTab();
    }
    if (!tab) return;
    if (launch) tab.proxyRequired=true;

    if (tab.url !== url) tab.inspectedElement = "";
    if (!fromHistory) {
      tab.history = tab.history.slice(0, tab.historyIndex + 1);
      if (tab.history[tab.history.length - 1] !== url) {
        tab.history.push(url);
        tab.historyIndex = tab.history.length - 1;
      }
    }

    tab.url = url;
    tab.title = hostName(url);

    const frame = getFrame(tab);
    beginLoading(tab);
    // One navigation avoids a blank-frame load racing the target page.
    if (tab.proxyRequired) {
      frame.dataset.cosmicRequireProxy="1";
      frame.setAttribute("sandbox","allow-scripts allow-same-origin allow-forms");
      frame.referrerPolicy="no-referrer";
      if (typeof window.COSMIC_PRXY?.navigateFrame === "function") {
        window.COSMIC_PRXY.navigateFrame(frame,url);
      } else {
        frame.dataset.cosmicProxyBlocked="1";
        frame.src="about:blank";
      }
    } else frame.src = url;
    frame.style.display = "block";
    if (frame.parentElement !== view) view.appendChild(frame);

    if (address) address.value = url;
    if (start) start.hidden = true;
    if (frame.dataset.cosmicProxyBlocked && !window.COSMIC_PRXY?.state?.checking) failLoading(tab);
    updateStatus(tab);
    renderTabs();
    updateNavigationControls();
    saveSession();
  }

  function home() {
    const tab = activeTab();
    if (!tab) return;
    stopElementInspection();
    tab.url = "";
    tab.title = "New tab";
    tab.inspectedElement = "";
    clearTimeout(tab.loadTimer);
    tab.loading = false;
    tab.error = false;
    clearLoadingTimers();
    if (loadingIndicator) loadingIndicator.hidden = true;
    const frame = frames.get(tab.id);
    if (frame) frame.src = "about:blank";
    showTab();
  }

  function reload() {
    const tab = activeTab();
    if (!tab || !tab.url) return;
    stopElementInspection();
    const frame = getFrame(tab);
    if (tab.proxyRequired) { navigate(tab.url,true);return; }
    beginLoading(tab);
    try {
      if (!frame.contentWindow) throw new TypeError("The page frame is unavailable.");
      frame.contentWindow.location.reload();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "SecurityError") &&
        !(error instanceof TypeError)) throw error;
      frame.src = tab.url;
    }
    updateStatus(tab);
  }

  function back() {
    const tab = activeTab();
    if (!tab) return;
    if (tab.historyIndex > 0) {
      tab.historyIndex -= 1;
      navigate(tab.history[tab.historyIndex], true);
    } else {
      setStatus("No previous page in this tab.");
    }
  }

  function forward() {
    const tab = activeTab();
    if (!tab) return;
    if (tab.historyIndex >= 0 && tab.historyIndex < tab.history.length - 1) {
      tab.historyIndex += 1;
      navigate(tab.history[tab.historyIndex], true);
    } else {
      setStatus("No next page in this tab.");
    }
  }

  function openSettings() {
    if (!browserPage || !settingsPage) return;
    browserPage.hidden = true;
    settingsPage.hidden = false;
    settingsToggle.setAttribute("aria-expanded", "true");
    document.getElementById("cn-settings-back").focus();
  }

  function closeSettings() {
    if (!browserPage || !settingsPage) return;
    settingsPage.hidden = true;
    browserPage.hidden = false;
    settingsToggle.setAttribute("aria-expanded", "false");
    settingsToggle.focus();
  }

  function fullScreen() {
    const target = document.documentElement;
    if (!target) return;
    if (document.fullscreenElement) {
      document.exitFullscreen && document.exitFullscreen().catch(() => {});
    } else if (target.requestFullscreen) {
      target.requestFullscreen().catch(() => {});
    }
  }

  function addBookmark() {
    const tab = activeTab();
    if (!tab || !tab.url) {
      setStatus("Open a page before bookmarking it.");
      return;
    }
    if (bookmarks.some(item => item.url === tab.url)) {
      setStatus("This page is already bookmarked.");
      return;
    }
    bookmarks.unshift({ label: hostName(tab.url), url: tab.url });
    bookmarks = bookmarks.slice(0, 24);
    saveBookmarks();
    renderBookmarks();
    setStatus("Bookmark saved.");
  }

  function setDevtoolsTab(name) {
    devtoolsTab = name;
    for (const button of devtools?.querySelectorAll("[data-devtools-tab]") || []) {
      const selected = button.dataset.devtoolsTab === name;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    for (const panel of devtools?.querySelectorAll(".cn-devtools-panel") || []) {
      panel.hidden = panel.id !== "cn-devtools-" + name;
    }
    if (name === "elements") devtoolsPickButton?.focus();
    renderDevtools();
  }

  function renderDevtools() {
    if (!devtools || devtools.hidden) return;
    const tab = activeTab();
    const frame = tab && frames.get(tab.id);
    if (devtoolsPage) devtoolsPage.textContent = tab?.url || "No page";
    if (devtoolsNetworkName) devtoolsNetworkName.textContent = tab?.url || "—";
    if (devtoolsNetworkStatus) {
      devtoolsNetworkStatus.textContent = !tab?.url
        ? "No request observed"
        : tab.error
          ? "Frame error event; HTTP status unavailable"
          : tab.loading
            ? "Pending; HTTP status unavailable"
            : "Frame loaded; HTTP status unavailable";
    }
    if (devtoolsNetworkTime) devtoolsNetworkTime.textContent = tab?.loadDuration
      ? `${tab.loadDuration} ms`
      : tab?.loading
        ? "Pending"
        : "—";

    if (devtoolsPickButton) devtoolsPickButton.disabled = !tab?.url || Boolean(tab?.loading);
    if (!devtoolsDom) return;
    if (!tab?.url) {
      devtoolsDom.textContent = "Open a page to inspect its document.";
      if (devtoolsSelected) devtoolsSelected.textContent = "No element selected";
      return;
    }

    try {
      const pageDocument = frame?.contentDocument;
      if (!pageDocument?.documentElement) {
        let crossOrigin = false;
        try {
          if (frame?.contentWindow) void frame.contentWindow.location.href;
        } catch (error) {
          if (error instanceof DOMException && error.name === "SecurityError") crossOrigin = true;
          else throw error;
        }
        devtoolsDom.textContent = crossOrigin
          ? "DOM inspection unavailable: this page is cross-origin.\n" +
            "The browser's same-origin policy prevents Cosmic from reading or editing its document."
          : "The document is not ready yet.";
      } else {
        const elementCount = pageDocument.querySelectorAll("*").length;
        const links = pageDocument.querySelectorAll("a").length;
        const forms = pageDocument.querySelectorAll("form").length;
        const lines = [`#document (${pageDocument.readyState})`];
        const pending = [{ element: pageDocument.documentElement, depth: 0, last: true }];
        while (pending.length && lines.length < 82) {
          const item = pending.pop();
          const element = item.element;
          const id = element.id ? "#" + element.id.slice(0, 80) : "";
          const classes = (element.getAttribute("class") || "")
            .trim().split(/\s+/).filter(Boolean).slice(0, 3).map(name => "." + name.slice(0, 40)).join("");
          lines.push(`${"  ".repeat(item.depth)}${item.last ? "└─" : "├─"} <${element.tagName.toLowerCase()}${id}${classes}>`);
          const children = [...element.children];
          for (let index = children.length - 1; index >= 0; index--) {
            pending.push({ element: children[index], depth: item.depth + 1, last: index === children.length - 1 });
          }
        }
        if (pending.length) lines.push("… DOM tree truncated");
        lines.push("", `${elementCount} elements · ${links} links · ${forms} forms`);
        devtoolsDom.textContent = lines.join("\n");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError") {
        devtoolsDom.textContent =
          "DOM inspection unavailable: this page is cross-origin.\\n" +
          "The browser's same-origin policy prevents Cosmic from reading or editing its document.";
      } else {
        throw error;
      }
    }
    if (devtoolsSelected) {
      devtoolsSelected.textContent = tab.inspectedElement || "No element selected";
    }
  }

  function openDevtools() {
    if (!devtools || devtools.hidden) {
      if (!devtools) return;
      devtools.hidden = false;
      view?.classList.add("is-devtools-open");
      devtoolsToggle?.setAttribute("aria-expanded", "true");
      setDevtoolsTab(devtoolsTab);
    } else {
      closeDevtools();
    }
  }

  function closeDevtools() {
    if (!devtools || devtools.hidden) return;
    stopElementInspection();
    devtools.hidden = true;
    view?.classList.remove("is-devtools-open");
    devtoolsToggle?.setAttribute("aria-expanded", "false");
    devtoolsToggle?.focus();
  }

  function stopElementInspection() {
    if (!elementInspectionCleanup) return;
    elementInspectionCleanup();
    elementInspectionCleanup = null;
  }

  function inspectElements() {
    const tab = activeTab();
    const frame = tab && frames.get(tab.id);
    setDevtoolsTab("elements");
    let pageDocument;
    try {
      pageDocument = frame && frame.contentDocument;
    } catch (error) {
      if (error instanceof DOMException && error.name === "SecurityError") {
        if (devtoolsDom) devtoolsDom.textContent =
          "Element picker unavailable: the embedded page is cross-origin.";
        return;
      }
      throw error;
    }
    if (!pageDocument || !pageDocument.body) {
      if (devtoolsDom) devtoolsDom.textContent =
        "Element picker unavailable: the embedded page is cross-origin or not ready.";
      return;
    }

    const highlight = pageDocument.createElement("div");
    highlight.setAttribute("aria-hidden", "true");
    Object.assign(highlight.style, {
      position: "fixed",
      zIndex: "2147483647",
      pointerEvents: "none",
      border: "2px solid #35bdf2",
      background: "rgba(53, 189, 242, 0.12)",
      boxSizing: "border-box"
    });
    pageDocument.body.appendChild(highlight);

    const onPointerMove = event => {
      const target = event.target;
      if (!target || target.nodeType !== 1 || target === highlight || highlight.contains(target)) return;
      const bounds = target.getBoundingClientRect();
      Object.assign(highlight.style, {
        display: "block",
        left: bounds.left + "px",
        top: bounds.top + "px",
        width: bounds.width + "px",
        height: bounds.height + "px"
      });
    };

    const onClick = event => {
      const target = event.target;
      if (!target || target.nodeType !== 1 || target === highlight || highlight.contains(target)) return;
      event.preventDefault();
      event.stopPropagation();
      const tag = target.tagName.toLowerCase();
      const id = target.id ? "#" + target.id : "";
      const classes = (target.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      tab.inspectedElement = "<" + tag + ">" + id + classes.map(name => "." + name).join("");
      stopElementInspection();
      if (devtoolsSelected) devtoolsSelected.textContent = "Selected " + tab.inspectedElement;
      renderDevtools();
    };
    const onKeyDown = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      stopElementInspection();
      setStatus("Element inspection stopped.");
    };

    pageDocument.addEventListener("pointermove", onPointerMove, true);
    pageDocument.addEventListener("click", onClick, true);
    pageDocument.addEventListener("keydown", onKeyDown, true);
    elementInspectionCleanup = () => {
      pageDocument.removeEventListener("pointermove", onPointerMove, true);
      pageDocument.removeEventListener("click", onClick, true);
      pageDocument.removeEventListener("keydown", onKeyDown, true);
      highlight.remove();
    };
    if (devtoolsDom) devtoolsDom.textContent =
      "Element picker active. Move over the page and click an element. Press Escape to stop.";
    setStatus("Element inspection active. Press Escape to stop.");
  }

  function bindControls() {
    document.getElementById("cn-address-form").addEventListener("submit", event => {
      event.preventDefault();
      navigate(address.value);
    });
    document.getElementById("cn-start-form").addEventListener("submit", event => {
      event.preventDefault();
      navigate(startSearch.value);
    });
    document.getElementById("cn-fullscreen").addEventListener("click", fullScreen);
    document.getElementById("cn-back").addEventListener("click", back);
    document.getElementById("cn-forward").addEventListener("click", forward);
    document.getElementById("cn-reload").addEventListener("click", reload);
    document.getElementById("cn-home").addEventListener("click", home);
    devtoolsToggle?.addEventListener("click", openDevtools);
    document.getElementById("cn-devtools-close")?.addEventListener("click", closeDevtools);
    devtoolsPickButton?.addEventListener("click", inspectElements);
    for (const button of devtools?.querySelectorAll("[data-devtools-tab]") || []) {
      button.addEventListener("click", () => setDevtoolsTab(button.dataset.devtoolsTab));
    }
    document.getElementById("cn-bookmark").addEventListener("click", addBookmark);
    settingsToggle.addEventListener("click", openSettings);
    document.getElementById("cn-settings-back").addEventListener("click", closeSettings);

    window.addEventListener("keydown", event => {
      if (event.key === "Escape" && settingsPage && !settingsPage.hidden) {
        closeSettings();
        return;
      }
      if (event.key === "Escape" && devtools && !devtools.hidden) {
        closeDevtools();
        return;
      }
      if (event.key === "Escape" && elementInspectionCleanup) {
        stopElementInspection();
        setStatus("Element inspection stopped.");
        return;
      }
      if (event.altKey && event.key === "ArrowLeft") {
        event.preventDefault();
        back();
        return;
      }
      if (event.altKey && event.key === "ArrowRight") {
        event.preventDefault();
        forward();
        return;
      }
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (event.shiftKey && key === "i") {
        event.preventDefault();
        if (devtools && devtools.hidden) openDevtools();
        else closeDevtools();
      } else if (key === "l") {
        event.preventDefault();
        address.focus();
        address.select();
      } else if (key === "t") {
        event.preventDefault();
        newTab();
      } else if (key === "w") {
        event.preventDefault();
        const tab = activeTab();
        if (tab) closeTab(tab.id);
      } else if (key === "r") {
        event.preventDefault();
        reload();
      }
    });
  }

  function loadBookmarks() {
    try {
      const saved = JSON.parse(localStorage.getItem(BOOKMARK_KEY) || "null");
      bookmarks = Array.isArray(saved)
        ? saved.filter(item => item && typeof item.url === "string" && typeof item.label === "string").slice(0, 24)
        : defaults.map(item => ({ label: item.label, url: item.url }));
    } catch (_) {
      bookmarks = defaults.map(item => ({ label: item.label, url: item.url }));
    }
  }

  let cosmicProxyCheckStartedAt=0;
  let cosmicProxyCheckWatchdog=null;
  function updateProxyState(snapshot) {
    const state = snapshot || window.COSMIC_PRXY && window.COSMIC_PRXY.state || {};
    if (!proxyState || !statusMode) return;

    const subtitle = document.querySelector("#cn-browser .cn-subtitle");
    proxyState.classList.remove("is-ready", "is-unverified", "is-direct", "is-checking");
    if (state.checking) {
      if(!cosmicProxyCheckStartedAt){
        cosmicProxyCheckStartedAt=Date.now();
        cosmicProxyCheckWatchdog=setTimeout(()=>{
          if(window.COSMIC_PRXY?.state?.checking){
            proxyState.textContent="Connection test is taking longer than expected";
            statusMode.textContent="Verification is delayed. The selected proxy and browsing remain unchanged.";
            if(subtitle)subtitle.textContent="Cosmic Pr-xy · verification delayed";
          }
        },12000);
      }
      if(Date.now()-cosmicProxyCheckStartedAt>=12000){
        proxyState.textContent="Connection test is taking longer than expected";
        statusMode.textContent="Verification is delayed. The selected proxy and browsing remain unchanged.";
      }else{
        proxyState.textContent = "Checking proxy…";
        statusMode.textContent = "Testing the selected proxy endpoint.";
        if (subtitle && subtitle.textContent !== "Cosmic Pr-xy · checking proxy…") subtitle.textContent = "Cosmic Pr-xy · checking proxy…";
      }
      proxyState.classList.add("is-checking");
    } else if (state.available) {
      cosmicProxyCheckStartedAt=0;
      if(cosmicProxyCheckWatchdog){clearTimeout(cosmicProxyCheckWatchdog);cosmicProxyCheckWatchdog=null;}
      const option = window.COSMIC_PRXY && window.COSMIC_PRXY.options[state.proxyOption];
      if (state.verification === "unverified") {
        proxyState.textContent = (option && option.label || "Proxy") + " unverified";
        proxyState.classList.add("is-unverified");
        statusMode.textContent = "Individual page access is unverified.";
        if (subtitle) subtitle.textContent = "Cosmic Pr-xy · proxy mode";
      } else if (state.verification === "opaque") {
        proxyState.textContent = (option && option.label || "Proxy") + " reachable";
        proxyState.classList.add("is-unverified");
        statusMode.textContent = state.error
          ? state.error
          : "Provider responded, but browser security hides its HTTP status and page content.";
        if (subtitle && subtitle.textContent !== "Cosmic Pr-xy · " + (option && option.label || "Proxy") + " reachable") subtitle.textContent = "Cosmic Pr-xy · " + (option && option.label || "Proxy") + " reachable";
      } else {
        proxyState.textContent = (option && option.label || "Proxy") + " active";
        proxyState.classList.add("is-ready");
        statusMode.textContent = state.error
          ? state.error + " Some websites may still block embedded pages."
          : "Proxy response verified. Some websites may still block embedded pages.";
        if (subtitle && subtitle.textContent !== "Cosmic Pr-xy · " + (option && option.label || "Proxy") + " active") subtitle.textContent = "Cosmic Pr-xy · " + (option && option.label || "Proxy") + " active";
      }
    } else {
      cosmicProxyCheckStartedAt=0;
      if(cosmicProxyCheckWatchdog){clearTimeout(cosmicProxyCheckWatchdog);cosmicProxyCheckWatchdog=null;}
      proxyState.textContent = "Direct mode";
      proxyState.classList.add("is-direct");
      statusMode.textContent = state.error
        ? state.error + " Direct mode is active."
        : "All proxy checks failed; direct iframe mode is being used.";
      if (subtitle && subtitle.textContent !== "Cosmic Pr-xy · direct mode") subtitle.textContent = "Cosmic Pr-xy · direct mode";
    }
  }

  fallbackLink = document.createElement("a");
  fallbackLink.className = "cn-external-fallback";
  fallbackLink.hidden = true;
  fallbackLink.target = "_blank";
  fallbackLink.rel = "noopener noreferrer";
  fallbackLink.textContent = "Open in a new browser tab ↗";
  status?.after(fallbackLink);
  window.addEventListener("message", event => {
    const tab = activeTab();
    if (!tab || event.origin !== location.origin || event.source !== frames.get(tab.id)?.contentWindow ||
        !tab.url.startsWith(searchPage.href + "?") || event.data?.type !== "cosmic-prxy-search-result") return;
    try {
      const result = new URL(event.data.url);
      if (["https:", "http:"].includes(result.protocol) && !result.username && !result.password) navigate(result.href);
    } catch (_) {}
  });

  loadBookmarks();
  renderBookmarks();
  renderShortcuts();
  bindControls();
  const launch=readLaunchRequest(location.href);
  if (!restoreSession()) newTab();
  else showTab();
  if (launch.present) {
    if (launch.destination) navigate(launch.destination,false,{launch:true});
    else {
      // Do not restore a saved external page for a malformed explicit launch.
      if (activeTab()?.url) home();
      setStatus("Invalid launch URL. Enter a full HTTP or HTTPS URL without credentials.");
    }
  } else if (activeTab()?.url) navigate(activeTab().url,true);

  if (window.COSMIC_PRXY && typeof window.COSMIC_PRXY.subscribe === "function") {
    window.COSMIC_PRXY.subscribe(updateProxyState);
    // The subscribe function now immediately calls the listener with current state,
    // so no need to call updateProxyState again here.
  } else {
    updateProxyState({ checking: false, available: false });
  }

  // Force initial UI update for subtitle in case subscribe wasn't available yet
  updateProxyState(window.COSMIC_PRXY?.state || { checking: false, available: false });

  // Extra safety: call once more after a tick to catch any late state changes
  queueMicrotask(() => updateProxyState(window.COSMIC_PRXY?.state || { checking: false, available: false }));

  // Auto-connect to an available proxy in the background without blocking direct mode
  setTimeout(() => {
    const prxy = window.COSMIC_PRXY;
    if (prxy && typeof prxy.checkAvailable === "function" && !prxy.state?.checking && !prxy.state?.available) {
      if (launch.present || activeTab()?.proxyRequired) void prxy.checkAvailable(false);
      else void prxy.checkAvailable(true);
    }
  }, 0);
})();
