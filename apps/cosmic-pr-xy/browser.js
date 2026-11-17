import "./notes-proxy-runtime.mjs?v=cosmic-prxy-v9";
import "./appearance-settings.mjs?v=cosmic-prxy-appearance-v2";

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
  const inspector = document.getElementById("cn-inspector");
  const inspectButton = document.getElementById("cn-inspect");
  const inspectElementButton = document.getElementById("cn-inspect-elements");
  const inspectElementStatus = document.getElementById("cn-inspect-element-status");
  let loadingHideTimer = 0;
  let loadingWaitTimer = 0;
  let elementInspectionCleanup = null;
  const browserPage = document.getElementById("cn-browser");
  const settingsPage = document.getElementById("cn-settings-page");
  const settingsToggle = document.getElementById("cn-proxy-settings-toggle");
  const frames = new Map();

  let nextId = 1;
  let tabs = [];
  let activeId = 0;
  let bookmarks = [];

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
      else target = new URL("https://duckduckgo.com/?q=" + encodeURIComponent(raw));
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
    if (loadingWaitTimer) clearTimeout(loadingWaitTimer);
    loadingHideTimer = 0;
    loadingWaitTimer = 0;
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
    showLoading(tab);
    syncAppearanceLoading(tab);
    if (activeId === tab.id) setStatus("Loading " + hostName(tab.url) + "…");
    loadingWaitTimer = setTimeout(() => {
      loadingWaitTimer = 0;
      if (tab.loading && activeId === tab.id) {
        if (loadingLabel) loadingLabel.textContent = "Still waiting for " + hostName(tab.url) + "…";
        setStatus("Still loading. Some websites take longer to respond.");
      }
    }, 18000);
    renderTabs();
  }

  function completeLoading(tab) {
    if (!tab.url || !tab.loading) return;
    tab.loading = false;
    tab.error = false;
    if (tab.id === activeId) syncAppearanceLoading(tab);
    if (loadingWaitTimer) clearTimeout(loadingWaitTimer);
    loadingWaitTimer = 0;
    if (activeId === tab.id && loadingIndicator) {
      loadingIndicator.hidden = false;
      loadingIndicator.classList.remove("is-loading", "is-error");
      loadingIndicator.classList.add("is-complete");
      if (loadingLabel) loadingLabel.textContent = "Page responded · " + hostName(tab.url);
      setStatus("Loaded " + hostName(tab.url));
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
  }

  function failLoading(tab) {
    if (!tab.url) return;
    tab.loading = false;
    tab.error = true;
    if (tab.id === activeId) syncAppearanceLoading(tab);
    if (loadingWaitTimer) clearTimeout(loadingWaitTimer);
    loadingWaitTimer = 0;
    if (activeId === tab.id && loadingIndicator) {
      loadingIndicator.hidden = false;
      loadingIndicator.classList.remove("is-loading", "is-complete");
      loadingIndicator.classList.add("is-error");
      if (loadingLabel) loadingLabel.textContent = "Could not load " + hostName(tab.url);
      setStatus("Page load error. Check the selected proxy in Settings.");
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
  }

  function updateStatus(tab) {
    if (!tab || !tab.url) {
      setStatus("Ready");
      if (loadingIndicator) loadingIndicator.hidden = true;
      return;
    }
    setStatus(tab.loading ? "Loading " + hostName(tab.url) + "…" : "Viewing " + hostName(tab.url));
    if (tab.loading) showLoading(tab);
    else if (loadingIndicator && !loadingIndicator.classList.contains("is-complete") &&
      !loadingIndicator.classList.contains("is-error")) loadingIndicator.hidden = true;
  }

  function getFrame(tab) {
    if (frames.has(tab.id)) return frames.get(tab.id);
    const frame = document.createElement("iframe");
    frame.className = "cn-frame";
    frame.title = "Cosmic Pr-xy web page";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-downloads allow-modals allow-pointer-lock allow-presentation");
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "fullscreen; autoplay";
    frame.addEventListener("load", () => {
      // Only a real target URL ends the loading state; blank/home resets do not.
      if (!tab.url || !tab.loading) return;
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
    if (url) navigate(url);
  }

  function closeTab(id) {
    const index = tabs.findIndex(tab => tab.id === id);
    if (index < 0) return;
    if (activeId === id) stopElementInspection();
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
  }

  function navigate(value, fromHistory) {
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
    // One direct navigation avoids a blank-frame load racing the target page.
    frame.src = url;
    frame.style.display = "block";
    if (frame.parentElement !== view) view.appendChild(frame);

    if (address) address.value = url;
    if (start) start.hidden = true;
    updateStatus(tab);
    renderTabs();
    updateNavigationControls();
  }

  function home() {
    const tab = activeTab();
    if (!tab) return;
    stopElementInspection();
    tab.url = "";
    tab.title = "New tab";
    tab.inspectedElement = "";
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
    beginLoading(tab);
    frame.src = tab.url;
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

  function inspectPage() {
    const tab = activeTab();
    if (!tab || !inspector) return;
    stopElementInspection();
    const frame = frames.get(tab.id);
    const proxy = window.COSMIC_PRXY && window.COSMIC_PRXY.state;
    const option = proxy && window.COSMIC_PRXY.options[proxy.proxyOption];
    document.getElementById("cn-inspect-address").textContent = tab.url || "No page loaded";
    document.getElementById("cn-inspect-host").textContent = tab.url ? hostName(tab.url) : "New tab";
    const pageTitle = document.getElementById("cn-inspect-title-value");
    if (pageTitle) pageTitle.textContent = tab.title || "New tab";
    document.getElementById("cn-inspect-status").textContent =
      tab.error ? "Load error" : tab.loading ? "Loading" : tab.url ? "Loaded" : "Idle";
    document.getElementById("cn-inspect-proxy").textContent = proxy && proxy.available
      ? (option && option.label || "Proxy") + " active"
      : "Direct mode";

    const frameUrl = frame && frame.getAttribute("src");
    let frameOrigin = "No embedded page";
    if (frameUrl) {
      try { frameOrigin = new URL(frameUrl, document.baseURI).origin; }
      catch { frameOrigin = "Embedded frame URL unavailable"; }
    }
    document.getElementById("cn-inspect-frame").textContent = frameOrigin;
    document.getElementById("cn-inspect-element").textContent = tab.inspectedElement || "None";

    const access = document.getElementById("cn-inspect-access");
    try {
      const embeddedDocument = frame && frame.contentDocument;
      if (embeddedDocument && embeddedDocument.title && pageTitle) {
        pageTitle.textContent = embeddedDocument.title.trim() || tab.title || "New tab";
      }
      access.textContent = embeddedDocument
        ? `Same-origin document available (${embeddedDocument.readyState || "state unavailable"}); ${embeddedDocument.querySelectorAll("a").length} links, ${embeddedDocument.querySelectorAll("form").length} forms.`
        : "Cross-origin document; browser security blocks DOM inspection.";
    } catch (error) {
      if (error && error.name === "SecurityError") {
        access.textContent = "Cross-origin document; browser security blocks DOM inspection.";
      } else {
        throw error;
      }
    }

    inspector.hidden = false;
    inspectButton.setAttribute("aria-expanded", "true");
    document.getElementById("cn-inspector-close").focus();
  }

  function stopElementInspection() {
    if (!elementInspectionCleanup) return;
    elementInspectionCleanup();
    elementInspectionCleanup = null;
  }

  function inspectElements() {
    const tab = activeTab();
    const frame = tab && frames.get(tab.id);
    let pageDocument;
    try {
      pageDocument = frame && frame.contentDocument;
    } catch (error) {
      if (error && error.name === "SecurityError") {
        if (inspectElementStatus) inspectElementStatus.textContent =
          "Element inspection is unavailable because the embedded page is cross-origin.";
        return;
      }
      throw error;
    }
    if (!pageDocument || !pageDocument.body) {
      if (inspectElementStatus) inspectElementStatus.textContent =
        "Element inspection is unavailable because the embedded page is cross-origin or not ready.";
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
      if (inspectElementStatus) inspectElementStatus.textContent = "Element selected. Inspect another element or close this panel.";
      inspectPage();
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
    if (inspectElementStatus) inspectElementStatus.textContent =
      "Move over the page and click an element to inspect it. Press Escape to stop.";
    closeInspector();
    setStatus("Element inspection active. Press Escape to stop.");
  }

  function closeInspector() {
    if (!inspector || inspector.hidden) return;
    inspector.hidden = true;
    inspectButton.setAttribute("aria-expanded", "false");
    inspectButton.focus();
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
    inspectButton.addEventListener("click", inspectPage);
    document.getElementById("cn-inspector-close").addEventListener("click", closeInspector);
    inspectElementButton.addEventListener("click", inspectElements);
    document.getElementById("cn-bookmark").addEventListener("click", addBookmark);
    settingsToggle.addEventListener("click", openSettings);
    document.getElementById("cn-settings-back").addEventListener("click", closeSettings);

    window.addEventListener("keydown", event => {
      if (event.key === "Escape" && settingsPage && !settingsPage.hidden) {
        closeSettings();
        return;
      }
      if (event.key === "Escape" && inspector && !inspector.hidden) {
        closeInspector();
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
      if (key === "l") {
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

  function updateProxyState(snapshot) {
    const state = snapshot || window.COSMIC_PRXY && window.COSMIC_PRXY.state || {};
    if (!proxyState || !statusMode) return;

    proxyState.classList.remove("is-ready", "is-direct", "is-checking");
    if (state.checking) {
      proxyState.textContent = "Checking proxy…";
      proxyState.classList.add("is-checking");
      statusMode.textContent = "Testing the selected proxy endpoint.";
    } else if (state.available) {
      const option = window.COSMIC_PRXY && window.COSMIC_PRXY.options[state.proxyOption];
      proxyState.textContent = (option && option.label || "Proxy") + " active";
      proxyState.classList.add("is-ready");
      statusMode.textContent = state.error
        ? state.error + " Some websites may still block embedded pages."
        : "Proxy verified. Some websites may still block embedded pages.";
    } else {
      proxyState.textContent = "Direct mode";
      proxyState.classList.add("is-direct");
      statusMode.textContent = state.error
        ? state.error + " Direct mode is active."
        : "All proxy checks failed; direct iframe mode is being used.";
    }
  }

  loadBookmarks();
  renderBookmarks();
  renderShortcuts();
  bindControls();
  newTab();

  if (window.COSMIC_PRXY && typeof window.COSMIC_PRXY.subscribe === "function") {
    window.COSMIC_PRXY.subscribe(updateProxyState);
    updateProxyState(window.COSMIC_PRXY.state);
  } else {
    updateProxyState({ checking: false, available: false });
  }
})();
