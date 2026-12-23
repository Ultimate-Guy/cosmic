(() => {
  'use strict';

  if (window.__COSMIC_WRAPPER_CONTROLS_LOADER__) return;
  window.__COSMIC_WRAPPER_CONTROLS_LOADER__ = true;

  // These apps provide their own controls. Do not overlay duplicate game
  // controls when either app is opened inside apps/app.html.
  try {
    if (document.querySelector('#appframe[data-cosmic-prxy], #appframe[data-cosmic-dogehub]')) return;
    const wrappedUrl = new URLSearchParams(location.search).get('url');
    if (wrappedUrl) {
      const targetPath = new URL(wrappedUrl, location.href).pathname.replace(/\/+$/, '');
      if (/\/apps\/(?:cosmic-pr-xy|cosmic-cloud-gaming)\/index\.html$/i.test(targetPath)) return;
    }
  } catch (_) {}

  const cosmicRoot = () => location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  const loadGlobalState = () => {
    if (window.__COSMIC_GLOBAL_STATE__ || document.querySelector('script[data-cosmic-global-state]')) return;
    const s = document.createElement('script');
    s.dataset.cosmicGlobalState = '1';
    s.src = cosmicRoot() + 'scripts/cosmic-global-state.js?v=global-state';
    (document.head || document.documentElement).appendChild(s);
  };

  loadGlobalState();

  // Prefer the actual game iframe over a canvas or incidental iframe.
  // Fullscreen and pop-out controls must act on the game surface, not the host page.
  const findFrame = () =>
    document.querySelector('iframe#game,iframe#appframe,iframe[data-cosmic-game-frame]') ||
    document.querySelector('iframe') ||
    document.querySelector('#unity-canvas,canvas');

  // Leave room for Home alongside all six controls on a 320px viewport.
  const toolbarButtonSize = 'width:clamp(24px,calc((100vw - 158px) / 6),34px);height:32px;padding-inline:0;';
  const buttonStyle = toolbarButtonSize + 'border:1px solid #2dccff;border-radius:8px;background:#0d1a21;color:#2dccff;font:700 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.45);touch-action:none';
  const warningStyle = toolbarButtonSize + 'border:1px solid #ffb454;border-radius:8px;background:#241b0e;color:#ffc66d;font:700 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.35);touch-action:none';

  function makeControlIndividuallyDraggable(control, key) {
    if (!control || control.__cosmicIndividualDrag) return;
    control.__cosmicIndividualDrag = true;
    control.style.cursor = 'grab';
    control.style.touchAction = 'none';
    control.style.userSelect = 'none';
    control.style.webkitUserSelect = 'none';

    const clamp = (left, top) => ({
      left: Math.max(0, Math.min(Math.max(0, window.innerWidth - control.offsetWidth), left)),
      top: Math.max(0, Math.min(Math.max(0, window.innerHeight - control.offsetHeight), top))
    });
    const placeFloating = (left, top) => {
      if (!document.body) return;
      control.style.position = 'fixed';
      control.style.left = '0px';
      control.style.top = '0px';
      control.style.right = 'auto';
      control.style.bottom = 'auto';
      control.style.margin = '0';
      control.style.zIndex = '2147483647';
      if (control.parentElement !== document.body) document.body.appendChild(control);
      const position = clamp(left, top);
      control.style.left = position.left + 'px';
      control.style.top = position.top + 'px';
      control.dataset.cosmicFloatingControl = '1';
    };
    // Floating positions intentionally live only for the current game session.

    let dragging = false, moved = false, pointerId = null;
    let startX = 0, startY = 0, startLeft = 0, startTop = 0;
    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
    };
    const onPointerMove = event => {
      if (!dragging || event.pointerId !== pointerId) return;
      const dx = event.clientX - startX, dy = event.clientY - startY;
      if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) moved = true;
      if (!moved) return;
      placeFloating(startLeft + dx, startTop + dy);
      event.preventDefault();
    };
    const finish = (event, canceled = false) => {
      if (!dragging || (event && event.pointerId !== pointerId)) return;
      dragging = false;
      control.style.cursor = 'grab';
      if (moved) {
        if (!canceled) control.dataset.dragged = '1';
      }
      cleanup();
      pointerId = null;
    };
    function onPointerUp(event) { finish(event, false); }
    function onPointerCancel(event) { finish(event, true); }

    control.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      if (control.disabled) return;
      const rect = control.getBoundingClientRect();
      dragging = true; moved = false; pointerId = event.pointerId;
      startX = event.clientX; startY = event.clientY;
      startLeft = rect.left; startTop = rect.top;
      control.style.cursor = 'grabbing';
      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerup', onPointerUp, true);
      window.addEventListener('pointercancel', onPointerCancel, true);
    });
    control.addEventListener('click', event => {
      if (control.dataset.dragged !== '1') return;
      control.dataset.dragged = '0';
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }, true);
    window.addEventListener('resize', () => {
      if (control.dataset.cosmicFloatingControl !== '1') return;
      const rect = control.getBoundingClientRect();
      const position = clamp(rect.left, rect.top);
      control.style.left = position.left + 'px';
      control.style.top = position.top + 'px';
    });
  }

  async function resolveCurrentGameName() {
    const params = new URLSearchParams(location.search);
    const explicitName = String(params.get('name') || '').trim().slice(0, 100);
    if (explicitName) return explicitName;

    if (document.body.hasAttribute('data-cosmic-poki-shell') && /^[a-z0-9-]+$/.test(params.get('slug') || '')) return params.get('slug').replace(/-/g,' ').slice(0,100);
    const base = cosmicRoot();
    let targetPath = location.pathname || '';
    try {
      const raw = params.get('game');
      if (raw) targetPath = new URL(raw, location.href).pathname || targetPath;
    } catch (_) {}

    const normalize = value => {
      try {
        return decodeURIComponent(String(value || '')).replace(/\\/g, '/').replace(/\/index\.html$/i, '').replace(/\/+$/, '').toLowerCase();
      } catch (_) {
        return String(value || '').toLowerCase().replace(/\/index\.html$/i, '').replace(/\/+$/, '');
      }
    };
    const current = normalize(targetPath);

    for (const registryPath of ['pages/lessons/games.json', 'pages/lessons/ugs-games.json']) {
      try {
        const response = await fetch(base + registryPath + '?report=' + Date.now(), { cache: 'no-store' });
        if (!response.ok) continue;
        const games = await response.json();
        if (!Array.isArray(games)) continue;
        for (const game of games) {
          if (!game || !game.path || !game.name) continue;
          let gamePath = '';
          try {
            const rawPath = String(game.path);
            const href = /^https?:\/\//i.test(rawPath)
              ? rawPath + String(game.entry || '')
              : base + rawPath.replace(/^\/+/, '') + String(game.entry || '');
            gamePath = new URL(href, location.origin).pathname;
          } catch (_) { continue; }
          const normalized = normalize(gamePath);
          if (current === normalized || current.startsWith(normalized + '/')) return String(game.name).trim().slice(0, 100);
        }
      } catch (_) {}
    }

    try {
      const parts = decodeURIComponent(targetPath).split('/').filter(Boolean);
      const lessons = parts.map(x => x.toLowerCase()).lastIndexOf('lessons');
      if (lessons >= 0 && parts[lessons + 1]) return parts[lessons + 1].replace(/[-_]+/g, ' ').slice(0, 100);
    } catch (_) {}
    return 'Current game';
  }

  window.cosmicOpenStudioGameReport = async function () {
    // Open the tab synchronously from the warning-button click so popup blockers
    // recognize the user gesture; resolve the display name while it is still blank.
    const reportTab = window.open('about:blank', '_blank');
    if (!reportTab) return false;
    try {
      const target = new URL(cosmicRoot() + 'cosmic-studio.html', location.origin);
      target.searchParams.set('source', 'game-report');
      target.searchParams.set('game', (await resolveCurrentGameName()).slice(0, 100));
      reportTab.location.href = target.href;
      return true;
    } catch (_) {
      try {
        reportTab.location.href = new URL(cosmicRoot() + 'cosmic-studio.html?source=game-report', location.origin).href;
        return true;
      } catch (_) {
        reportTab.close();
        return false;
      }
    }
  };

  function install() {
    if (document.getElementById('cosmic-wrapper-controls')) return true;

    const frame = findFrame();
    if (!document.body) return false;

    if (!document.getElementById('home') && !document.getElementById('cosmic-home-button')) {
      let home = document.getElementById('cosmic-game-home');
      if (!home) {
        home = document.createElement('button');
        home.id = 'cosmic-game-home';
        home.type = 'button';
        home.textContent = '← Home';
        home.title = 'Return to Cosmic games';
        home.setAttribute('aria-label', 'Return to Cosmic games');
        home.style.cssText = 'position:fixed;top:12px;left:12px;z-index:2147483647;padding:9px 15px;border:2px solid #2dccff;border-radius:10px;background:#0d1a21;color:#2dccff;font:700 14px system-ui,sans-serif;cursor:grab;user-select:none;touch-action:none;box-shadow:0 4px 16px rgba(0,0,0,.55)';
        home.addEventListener('click', () => { location.href = cosmicRoot() + 'pages/lessons/lessons.html'; });
        document.body.appendChild(home);
      }
      makeControlIndividuallyDraggable(home, 'home');
    }
    if (document.body.hasAttribute('data-cosmic-poki-shell')) makeControlIndividuallyDraggable(document.getElementById('home'), 'home');
    const touchToggle = document.getElementById('touch-toggle');
    if (touchToggle) makeControlIndividuallyDraggable(touchToggle, 'touch-controls-toggle');

    if (!frame) return false;

    const wrap = document.createElement('div');
    wrap.id = 'cosmic-wrapper-controls';
    wrap.setAttribute('role', 'toolbar');
    wrap.setAttribute('aria-label', 'Game controls. Drag the black background to move the buttons together.');
    wrap.style.cssText = 'position:fixed;top:var(--cosmic-game-toolbar-top,12px);right:var(--cosmic-game-toolbar-right,12px);z-index:2147483647;display:flex;flex-wrap:nowrap;box-sizing:border-box;max-width:calc(100vw - 24px);gap:5px;align-items:center;padding:8px;border:1px solid rgba(45,204,255,.24);border-radius:11px;background:rgba(5,14,21,.92);backdrop-filter:blur(8px);box-shadow:0 6px 22px rgba(0,0,0,.5);cursor:grab;user-select:none;touch-action:none';

    const add = (label, title, fn, style = buttonStyle) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.style.cssText = style;
      b.dataset.cosmicControl = '1';
      b.addEventListener('click', fn);
      wrap.appendChild(b);
      return b;
    };

    add('⛶', 'Fullscreen', async () => {
      try {
        // Fullscreen only the selected game surface; never fall back to the whole page.
        const surface = document.querySelector('[data-cosmic-fullscreen-surface]');
        if (surface?.requestFullscreen) await surface.requestFullscreen();
        else if (frame.requestFullscreen) await frame.requestFullscreen();
      } catch (_) {}
    });

    add('↻', 'Reload', () => {
      try {
        if (frame.tagName === 'IFRAME' && frame.src) frame.src = frame.src;
        else location.reload();
      } catch (_) { location.reload(); }
    });

        add('↗', 'Pop out', () => {
      try {
        // The Poki iframe is a full proxy page; pop out the cropped launcher,
        // not the raw cross-origin page with its toolbar and recommendations.
        if (document.body.hasAttribute('data-cosmic-poki-shell')) { window.open(location.href, '_blank'); return; }
        // Only open a dedicated iframe source. Do not fall back to location.href,
        // which can open the Cosmic host page instead of a single game.
        const source = frame.tagName === 'IFRAME' && frame.src && frame.src !== 'about:blank' ? frame.src : '';
        if (!source) {
          window.alert('Pop out is available only when this game is running in its own iframe. Use the main game controls instead.');
          return;
        }
        const escaped = source.replace(/&/g, '&').replace(/"/g, '"');
        const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic Game</title><style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#000}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe id="cosmic-popout" src="' + escaped + '" allow="fullscreen; autoplay; gamepad; clipboard-read; clipboard-write" allowfullscreen></iframe><button id="fs" style="position:fixed;right:12px;bottom:12px;padding:9px 12px;border:1px solid #2dccff;border-radius:9px;background:#081923;color:#8fe8ff;font:700 13px system-ui,sans-serif;cursor:pointer">Fullscreen</button><script>const f=document.getElementById("cosmic-popout"),b=document.getElementById("fs");b.onclick=()=>f.requestFullscreen?.().catch(()=>{});<\/script></body></html>';
        const win = window.open('about:blank', '_blank');
        if (!win) return;
        win.document.open();
        win.document.write(html);
        win.document.close();
      } catch (_) {}
    });

    add('📤', 'Send to My Devices', () => {
      const params = new URLSearchParams(location.search);
      const pokiShell = document.body.hasAttribute('data-cosmic-poki-shell');
      const gameId = pokiShell ? params.get('slug') : params.get('game');
      const gameName = params.get('name') || (pokiShell ? gameId : '') || 'Cosmic Game';
      if (!gameId) return;
      const handoffUrl = pokiShell ? location.origin + location.pathname + location.search : location.origin + location.pathname + '?game=' + encodeURIComponent(gameId) + '&name=' + encodeURIComponent(gameName);
      if (window.CosmicSpaces) {
        // Try to use the handoff API if available
        fetch('/api/cosmic-features', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'handoff-send', url: handoffUrl, title: gameName, type: 'game' })
        }).catch(() => {});
      }
      // Fallback: copy to clipboard and show notification
      navigator.clipboard.writeText(handoffUrl).then(() => {
        const note = document.createElement('div');
        note.textContent = 'Game link copied! Open Cosmic on another device and paste in Pr-xy or use Handoff inbox.';
        note.style.cssText = 'position:fixed;bottom:60px;right:12px;z-index:2147483647;padding:10px 14px;border:1px solid #2dccff;border-radius:8px;background:#0d1a21;color:#2dccff;font:13px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.5)';
        document.body.appendChild(note);
        setTimeout(() => note.remove(), 5000);
      });
    });

    add('⚠', 'Report this game', () => {
      window.cosmicOpenStudioGameReport?.();
    }, warningStyle);
    if(window.CosmicGameAudio && frame.tagName==='IFRAME'){
      const sound=add('🔊','Mute game sound',()=>{});
      window.CosmicGameAudio.setupButton(sound,frame);
    }

    document.body.appendChild(wrap);

    let dragging = false, moved = false, startX = 0, startY = 0, startLeft = 0, startTop = 0;

    wrap.addEventListener('pointerdown', e => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('button')) return;
      const r = wrap.getBoundingClientRect();
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      startLeft = r.left;
      startTop = r.top;
      // Freeze the measured outer dimensions before switching from right to left anchoring.
      wrap.style.boxSizing = 'border-box';
      wrap.style.width = Math.round(r.width) + 'px';
      wrap.style.height = Math.round(r.height) + 'px';
      wrap.style.minWidth = Math.round(r.width) + 'px';
      wrap.style.maxWidth = 'calc(100vw - 24px)';
      wrap.style.flex = '0 0 auto';
      wrap.style.flexWrap = 'nowrap';
      wrap.style.left = Math.round(r.left) + 'px';
      wrap.style.top = Math.round(r.top) + 'px';
      wrap.style.right = 'auto';
      wrap.style.cursor = 'grabbing';
      wrap.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });

    wrap.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) moved = true;
      if (moved) {
        wrap.style.left = Math.max(0, Math.min(window.innerWidth - wrap.offsetWidth, startLeft + dx)) + 'px';
        wrap.style.top = Math.max(0, Math.min(window.innerHeight - wrap.offsetHeight, startTop + dy)) + 'px';
        e.preventDefault();
      }
    });

    const stop = e => {
      if (!dragging) return;
      dragging = false;
      wrap.style.cursor = 'grab';
      if (wrap.releasePointerCapture?.(e.pointerId) && wrap.hasPointerCapture?.(e.pointerId)) wrap.releasePointerCapture(e.pointerId);
    };
    wrap.addEventListener('pointerup', stop);
    wrap.addEventListener('pointercancel', () => { dragging = false; wrap.style.cursor = 'grab'; });

    window.addEventListener('resize', () => {
      if (!wrap.isConnected || wrap.style.right !== 'auto') return;
      const r = wrap.getBoundingClientRect();
      wrap.style.left = Math.max(0, Math.min(window.innerWidth - wrap.offsetWidth, r.left)) + 'px';
      wrap.style.top = Math.max(0, Math.min(window.innerHeight - wrap.offsetHeight, r.top)) + 'px';
    });

    return true;
  }

  const tryInstall = () => {
    loadGlobalState();
    if (install()) return;
  };

  tryInstall();
  let attempts = 0;
  const timer = setInterval(() => {
    tryInstall();
    attempts++;
    if (attempts >= 80 || document.getElementById('cosmic-wrapper-controls')) clearInterval(timer);
  }, 250);

  if (!window.__COSMIC_WRAPPER_OBSERVER__) {
    window.__COSMIC_WRAPPER_OBSERVER__ = true;
    const observer = new MutationObserver(() => {
      if (!document.getElementById('cosmic-wrapper-controls')) install();
    });
    const observe = () => document.documentElement && observer.observe(document.documentElement, { childList: true, subtree: true });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observe, { once: true });
    else observe();
  }
})();