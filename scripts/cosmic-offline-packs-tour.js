(() => {
  'use strict';
  if (window.__COSMIC_OFFLINE_PACKS_TOUR__) return;
  window.__COSMIC_OFFLINE_PACKS_TOUR__ = true;

  const KEY = 'cosmicOfflinePacksTourV1';
  const path = String(location.pathname || '');
  const base = location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  const isCommand = path === '/' || path === base || /\/index\.html$/i.test(path);
  const isPacks = /\/offline-packs(?:\.html)?$/i.test(path);
  const isGames = /\/pages\/lessons\/lessons(?:\.html)?$/i.test(path);
  const isStudio = /\/cosmic-studio(?:\.html)?$/i.test(path);
  const isEmbeddedStudio = isStudio && window.self !== window.top;
  if ((!isCommand && !isPacks && !isGames && !isStudio) || isEmbeddedStudio) return;

  const currentSurface = isStudio ? 'studio' : (isGames ? 'games' : isPacks ? 'packs' : 'command');
  const STEPS = [
    {
      id: 'open-studio',
      surface: currentSurface,
      selector: () => document.querySelector('#cc-offline-packs a[href*="cosmic-studio.html"]') ||
        document.querySelector('#cc-offline-packs-link') ||
        document.querySelector('#cc-offline-packs') ||
        document.querySelector('#cosmic-platform-launch') ||
        document.querySelector('#top-bar'),
      title: 'Offline Game Packs (1 of 5) · Open Cosmic Studio',
      text: 'Want to play games even with no internet? Open Cosmic Studio → Offline Game Packs to save single-player games directly inside Cosmic.',
      nextLabel: 'Go to Cosmic Studio →',
      onNext: (saveAndGo) => {
        saveAndGo(1, base + 'cosmic-studio.html#offline');
      }
    },
    {
      id: 'pick-game',
      surface: 'studio',
      selector: () => document.querySelector('#offline #pack-search') || document.querySelector('#offline'),
      title: 'Offline Game Packs (2 of 5) · Pick a Single-Player Game',
      text: 'Use the search box to choose a single-player game. Online-only multiplayer games are filtered out automatically.',
      nextLabel: 'Next →'
    },
    {
      id: 'install-pack',
      surface: 'studio',
      selector: () => document.querySelector('#offline #install-pack') || document.querySelector('#offline'),
      title: 'Offline Game Packs (3 of 5) · Install Inside Cosmic',
      text: 'Click "Install offline pack" to cache the game inside Cosmic. Some dependencies may not work offline, and available storage varies by browser and device.',
      nextLabel: 'Next →'
    },
    {
      id: 'back-to-cc',
      surface: 'studio',
      selector: () => document.querySelector('#studio-home-link') || document.querySelector('#offline'),
      title: 'Offline Game Packs (4 of 5) · Open Offline Packs',
      text: 'Once a pack finishes installing, open the Offline Packs page so you can launch it anytime — online or offline.',
      nextLabel: 'Open Offline Packs →',
      onNext: (saveAndGo) => {
        saveAndGo(4, base + 'offline-packs.html#cc-offline-packs');
      }
    },
    {
      id: 'view-cc-packs',
      surface: 'packs',
      selector: () => document.querySelector('#cc-offline-packs'),
      title: 'Offline Game Packs (5 of 5) · Find Your Offline Games Here',
      text: 'Installed offline game packs appear here. Game saves and online/offline progress transfer depend on the game and are not guaranteed.',
      nextLabel: 'Got it!'
    }
  ];

  function readState() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function writeState(next) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (_) {}
  }

  let highlighted = null;
  function clearHighlight() {
    if (highlighted) {
      highlighted.style.outline = '';
      highlighted.style.outlineOffset = '';
      highlighted = null;
    }
  }

  function closeOverlay() {
    clearHighlight();
    document.getElementById('cosmic-offline-packs-tour-card')?.remove();
  }

  function dismissTour(completed = false) {
    const s = readState();
    writeState({
      ...s,
      active: false,
      seen: true,
      dismissed: true,
      completed: Boolean(completed || s.completed),
      updatedAt: Date.now()
    });
    closeOverlay();
  }

  function saveAndNavigate(stepIndex, targetPath) {
    const s = readState();
    writeState({
      ...s,
      active: true,
      seen: true,
      step: stepIndex,
      updatedAt: Date.now()
    });
    closeOverlay();
    location.href = new URL(targetPath, location.origin).href;
  }

  function renderStep(stepIndex) {
    const idx = Math.max(0, Math.min(STEPS.length - 1, Number(stepIndex) || 0));
    const step = STEPS[idx];
    if (!step) return dismissTour(true);

    if (step.surface !== currentSurface && !(step.id === 'open-studio' && (isCommand || isPacks || isGames))) {
      if (step.surface === 'studio') saveAndNavigate(idx, base + 'cosmic-studio.html#offline');
      else if (step.surface === 'packs') saveAndNavigate(idx, base + 'offline-packs.html#cc-offline-packs');
      return;
    }

    const target = typeof step.selector === 'function' ? step.selector() : null;
    if (target && typeof target.scrollIntoView === 'function') {
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
    }

    clearHighlight();
    if (target) {
      highlighted = target;
      target.style.outline = '2px solid #2dccff';
      target.style.outlineOffset = '4px';
    }

    let card = document.getElementById('cosmic-offline-packs-tour-card');
    if (!card) {
      card = document.createElement('aside');
      card.id = 'cosmic-offline-packs-tour-card';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-label', 'Offline Game Packs mini tour');
      card.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483644;width:min(380px,calc(100vw - 32px));padding:16px 18px;border:1px solid #2dccff;border-radius:16px;background:linear-gradient(145deg,#071d2a,#051018);color:#effaff;font:13px/1.5 system-ui,sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.62)';
      document.body.appendChild(card);
    }

    card.innerHTML = '';
    const eyebrow = document.createElement('div');
    eyebrow.style.cssText = 'font-size:10px;font-weight:900;letter-spacing:.14em;color:#7fe5ff;margin-bottom:4px';
    eyebrow.textContent = 'OFFLINE GAME PACKS MINI TOUR';

    const title = document.createElement('h3');
    title.style.cssText = 'margin:0 0 6px;font-size:15px;color:#fff';
    title.textContent = step.title;

    const body = document.createElement('p');
    body.style.cssText = 'margin:0 0 12px;color:#bed6e2;font-size:13px';
    body.textContent = step.text;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap';

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.textContent = 'Close';
    skipBtn.style.cssText = 'padding:8px 12px;border:1px solid rgba(154,178,191,.35);border-radius:9px;background:transparent;color:#bed6e2;font-weight:700;cursor:pointer';
    skipBtn.onclick = () => dismissTour(false);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.textContent = step.nextLabel || 'Next →';
    nextBtn.style.cssText = 'padding:8px 14px;border:1px solid #2dccff;border-radius:9px;background:#2dccff;color:#031721;font-weight:900;cursor:pointer';
    nextBtn.onclick = () => {
      if (typeof step.onNext === 'function') {
        step.onNext(saveAndNavigate);
        return;
      }
      if (idx + 1 >= STEPS.length) {
        dismissTour(true);
        return;
      }
      const nextStep = idx + 1;
      const s = readState();
      writeState({ ...s, active: true, seen: true, step: nextStep, updatedAt: Date.now() });
      renderStep(nextStep);
    };

    actions.append(skipBtn, nextBtn);
    card.append(eyebrow, title, body, actions);
  }

  function startTour(stepIndex = 0) {
    const s = readState();
    writeState({ ...s, active: true, seen: true, step: stepIndex, updatedAt: Date.now() });
    renderStep(stepIndex);
  }

  function mountReplayButton() {
    if (isPacks) {
      const head = document.querySelector('#cc-offline-packs .cc-head');
      if (head && !document.getElementById('cc-offline-tour-btn')) {
        const btn = document.createElement('button');
        btn.id = 'cc-offline-tour-btn';
        btn.type = 'button';
        btn.className = 'cc-btn';
        btn.style.cssText = 'font-size:.66rem;padding:5px 10px';
        btn.textContent = '? How Offline Packs Work';
        btn.onclick = () => startTour(0);
        head.appendChild(btn);
      }
    } else if (isStudio) {
      const row = document.querySelector('#offline .row');
      if (row && !document.getElementById('studio-offline-tour-btn')) {
        const btn = document.createElement('button');
        btn.id = 'studio-offline-tour-btn';
        btn.type = 'button';
        btn.style.cssText = 'margin-left:auto;font-size:11px;padding:4px 9px';
        btn.textContent = '? Offline Packs Tour';
        btn.onclick = () => startTour(1);
        row.appendChild(btn);
      }
    }
  }

  function isReadyForAutoTour() {
    if (document.getElementById('cosmic-site-tour')) return false;
    if (isCommand || isPacks) {
      const root = document.getElementById('cc-root');
      return !!root && root.style.visibility !== 'hidden' && !!(document.getElementById('cc-offline-packs') || document.getElementById('cc-offline-packs-link'));
    }
    if (isGames) {
      const content = document.getElementById('site-content');
      return !!content && content.style.display !== 'none';
    }
    return isStudio;
  }

  function bootTour() {
    mountReplayButton();
    const state = readState();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    if (state.active) {
      const stepIdx = Number(state.step) || 0;
      const expectedSurface = STEPS[stepIdx]?.surface;
      if (expectedSurface === currentSurface || (stepIdx === 0 && (isCommand || isPacks || isGames))) {
        if (isReadyForAutoTour()) renderStep(stepIdx);
        return;
      }
    }

    // Auto-show once on next site/about visit (online, when neither completed nor dismissed)
    if (!state.seen && !state.dismissed && !state.completed && !isOffline && (isCommand || isPacks || isGames)) {
      if (isReadyForAutoTour()) {
        startTour(0);
      }
    }
  }

  window.CosmicOfflinePacksTour = {
    start: startTour,
    dismiss: () => dismissTour(false),
    STEPS
  };

  window.addEventListener('DOMContentLoaded', () => setTimeout(bootTour, 450));
  window.addEventListener('cosmic-account-authenticated', () => setTimeout(bootTour, 550));
  window.addEventListener('cosmic-games-page-ready', () => setTimeout(bootTour, 550));

  if (isCommand || isPacks) {
    const observer = new MutationObserver(() => {
      if (document.getElementById('cc-offline-packs') || document.getElementById('cc-offline-packs-link')) {
        mountReplayButton();
        const st = readState();
        if (st.active || (!st.seen && !st.dismissed && !st.completed)) {
          setTimeout(bootTour, 300);
        }
      }
    });
    if (document.body) observer.observe(document.body, { childList: true, subtree: true });
    else window.addEventListener('DOMContentLoaded', () => observer.observe(document.body, { childList: true, subtree: true }), { once: true });
  }
})();
