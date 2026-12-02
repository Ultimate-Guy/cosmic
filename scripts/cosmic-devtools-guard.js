(() => {
  'use strict';
  if (window.__COSMIC_DEVTOOLS_GUARD__) return;
  try {
    Object.defineProperty(window, '__COSMIC_DEVTOOLS_GUARD__', {
      value: true,
      writable: false,
      configurable: false,
      enumerable: false
    });
  } catch (_) {
    window.__COSMIC_DEVTOOLS_GUARD__ = true;
  }

  const isTopFrame = (() => {
    try { return window.self === window.top; } catch (_) { return false; }
  })();
  const isAutomated = (() => {
    try {
      if (navigator.webdriver === true) return true;
      const qs = new URLSearchParams(location.search || '');
      return qs.has('catalogSmoke') || qs.has('platformSmoke') || qs.has('platformTourSmoke') ||
        qs.has('staleTourStateSmoke') || qs.has('featuresTourSmoke') || qs.has('notificationToastSmoke');
    } catch (_) {
      return false;
    }
  })();

  const isEditable = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return !!target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]');
  };

  const isCopyAllowed = (target) => {
    if (isEditable(target)) return true;
    if (!target || typeof target.closest !== 'function') return false;
    return !!target.closest('pre, code, [data-allow-copy]');
  };

  const blockEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    return false;
  };

  const isBlockedShortcut = (e) => {
    const key = String(e.key || '').toUpperCase();
    const code = String(e.code || '').toUpperCase();
    const ctrlOrMeta = Boolean(e.ctrlKey || e.metaKey);
    const shift = Boolean(e.shiftKey);
    const alt = Boolean(e.altKey);

    // Function & menu keys
    if (key === 'F12' || code === 'F12' || key === 'F7' || code === 'F7') return true;
    if (key === 'CONTEXTMENU' || code === 'CONTEXTMENU') return true;
    if (shift && (key === 'F10' || code === 'F10' || key === 'F7' || key === 'F9')) return true;

    // Chrome / Edge / Firefox DevTools shortcuts (Windows/Linux/ChromeOS)
    if (ctrlOrMeta && shift && ['I', 'J', 'C', 'K', 'E', 'M', 'S', 'P'].includes(key)) return true;

    // macOS Safari / Chrome DevTools shortcuts (Cmd + Option + I/J/C/U/K)
    if (e.metaKey && alt && ['I', 'J', 'C', 'U', 'K'].includes(key)) return true;

    // View source, Save page, Print DOM dump
    if (ctrlOrMeta && !alt && (key === 'U' || key === 'S' || key === 'P')) {
      if (key === 'U') return true;
      if (!isEditable(e.target)) return true;
    }
    return false;
  };

  const onKeyEvent = (e) => {
    if (isBlockedShortcut(e)) return blockEvent(e);
  };

  for (const target of [window, document]) {
    target.addEventListener('keydown', onKeyEvent, true);
    target.addEventListener('keypress', onKeyEvent, true);
    target.addEventListener('keyup', onKeyEvent, true);
    target.addEventListener('mousedown', (e) => {
      if (e.button === 2 && !isEditable(e.target)) return blockEvent(e);
    }, true);
    target.addEventListener('contextmenu', (e) => {
      if (!isEditable(e.target)) return blockEvent(e);
    }, true);
    target.addEventListener('dragstart', (e) => {
      const el = e.target;
      if (!el || isEditable(el)) return;
      if (typeof el.closest === 'function' && el.closest('[draggable="true"]')) return;
      if (el.tagName === 'IMG' || el.tagName === 'A' || el.tagName === 'IFRAME' || el.tagName === 'CANVAS') {
        return blockEvent(e);
      }
    }, true);
    target.addEventListener('selectstart', (e) => {
      if (!isCopyAllowed(e.target)) {
        e.preventDefault();
      }
    }, true);
    target.addEventListener('copy', (e) => {
      if (!isCopyAllowed(e.target)) return blockEvent(e);
    }, true);
    target.addEventListener('cut', (e) => {
      if (!isEditable(e.target)) return blockEvent(e);
    }, true);
  }

  let triggered = false;
  let consecutiveDetections = 0;
  const LOCK_ID = 'cosmic-devtools-lock';

  const LOCK_CSS = [
    'position:fixed',
    'inset:0',
    'z-index:2147483647',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:12px',
    'padding:24px',
    'text-align:center',
    'background:radial-gradient(circle at top,#0e2736,#040a11 72%)',
    'color:#effaff',
    'font:600 16px/1.5 system-ui,-apple-system,sans-serif'
  ].join(';');

  const ensureLockOverlay = () => {
    if (!document.body) return null;
    let overlay = document.getElementById(LOCK_ID);
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = LOCK_ID;
      overlay.setAttribute('role', 'alertdialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Inspect Protection Active');
      overlay.style.cssText = LOCK_CSS;
      const title = document.createElement('div');
      title.style.cssText = 'font-size:22px;font-weight:800;color:#2dccff';
      title.textContent = 'Inspect & Developer Tools Disabled';
      const body = document.createElement('p');
      body.style.cssText = 'margin:0;max-width:440px;color:#b8d0dc;font-weight:500;font-size:14px';
      body.textContent = 'Close developer tools to continue using Cosmic.';
      overlay.append(title, body);
      document.body.appendChild(overlay);
    } else if (overlay.getAttribute('style') !== LOCK_CSS) {
      overlay.style.cssText = LOCK_CSS;
    }
    return overlay;
  };

  const setLockState = (locked) => {
    triggered = locked;
    if (!document.body) return;
    if (locked) {
      for (const child of Array.from(document.body.children)) {
        if (child.id === LOCK_ID) continue;
        if (!child.dataset.cosmicPrevVis) {
          child.dataset.cosmicPrevVis = child.style.visibility || '__empty__';
        }
        child.style.visibility = 'hidden';
      }
      ensureLockOverlay();
    } else {
      const overlay = document.getElementById(LOCK_ID);
      if (overlay) overlay.remove();
      for (const child of Array.from(document.body.children)) {
        if (Object.prototype.hasOwnProperty.call(child.dataset, 'cosmicPrevVis')) {
          const prev = child.dataset.cosmicPrevVis;
          delete child.dataset.cosmicPrevVis;
          child.style.visibility = prev === '__empty__' ? '' : prev;
        }
      }
    }
  };

  const isMobileTouchViewport = () => {
    try {
      return window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 1024;
    } catch (_) {
      return false;
    }
  };

  let lastConsoleProbeAt = 0;
  const detectUndockedConsole = () => {
    if (!isTopFrame || isAutomated || isMobileTouchViewport()) return false;
    if (typeof console === 'undefined' || typeof console.debug !== 'function') return false;
    const now = Date.now();
    if (now - lastConsoleProbeAt < 2500) return false;
    lastConsoleProbeAt = now;
    try {
      let opened = false;
      const probe = /./;
      probe.toString = () => {
        opened = true;
        return '';
      };
      console.debug('%c', probe);
      return opened;
    } catch (_) {
      return false;
    }
  };

  const detectDockedDevTools = () => {
    if (!isTopFrame || isAutomated || isMobileTouchViewport()) return false;
    try {
      const widthGap = Math.max(0, (window.outerWidth || 0) - (window.innerWidth || 0));
      const heightGap = Math.max(0, (window.outerHeight || 0) - (window.innerHeight || 0));
      // Docked DevTools panes typically create >= 180px width or >= 220px height delta
      // beyond normal browser chrome on desktop windows.
      if ((window.outerWidth > 0 && widthGap > 180) || (window.outerHeight > 0 && heightGap > 220)) {
        return true;
      }
      if (detectUndockedConsole()) return true;
    } catch (_) {}
    return false;
  };

  const evaluateGuard = () => {
    if (!isTopFrame || isAutomated) return;
    const detected = detectDockedDevTools();
    if (detected) {
      consecutiveDetections++;
      if (consecutiveDetections >= 2 && !triggered) {
        setLockState(true);
      } else if (triggered) {
        ensureLockOverlay();
      }
    } else {
      consecutiveDetections = 0;
      if (triggered) setLockState(false);
    }
  };

  if (isTopFrame && !isAutomated) {
    window.addEventListener('resize', evaluateGuard, { passive: true });
    window.setInterval(evaluateGuard, 900);

    // Self-heal if someone removes or edits the lock overlay from the DOM
    try {
      const observer = new MutationObserver(() => {
        if (triggered) {
          ensureLockOverlay();
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden']
      });
    } catch (_) {}
  }

  try {
    Object.defineProperty(window, 'CosmicDevToolsGuard', {
      value: Object.freeze({
        active: true,
        version: 2,
        isTriggered: () => triggered
      }),
      writable: false,
      configurable: false
    });
  } catch (_) {}
})();
