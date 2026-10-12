(() => {
  'use strict';
  if (window.__COSMIC_FEEDBACK_V2__) return;
  window.__COSMIC_FEEDBACK_V2__ = true;

  function studioRoot() {
    const path = location.pathname || '';
    const marker = ['/pages/lessons/', '/apps/', '/settings/', '/youtube/'].find(part => path.includes(part));
    if (marker) return path.slice(0, path.indexOf(marker) + 1);
    return location.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
  }

  function studioUrl(source, gameName = '') {
    const url = new URL(studioRoot() + 'cosmic-studio.html', location.origin);
    url.searchParams.set('source', source);
    if (gameName) url.searchParams.set('game', String(gameName).trim().slice(0, 100));
    return url;
  }

  function openStudio(source, gameName = '') {
    const url = studioUrl(source, gameName);
    const tab = window.open(url.href, '_blank');
    if (!tab) {
      location.assign(url.href);
      return;
    }
    try { tab.opener = null; } catch (_) {}
  }

  function itemNameFromDetail() {
    const modal = document.getElementById('cosmic-detail');
    return modal?.querySelector('.cosmic-stat b')?.textContent.trim().slice(0, 100) || '';
  }

  function addReportButton(modal) {
    if (!modal || modal.dataset.cosmicFeedbackAdded) return;
    const name = itemNameFromDetail();
    if (!name) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cosmic-feedback-report';
    button.textContent = 'Report broken';
    button.title = 'Report a problem with this game or app in Cosmic Studio';
    button.addEventListener('click', () => openStudio('game-report', name));
    const panel = modal.querySelector('.cosmic-panel');
    if (panel) {
      panel.appendChild(button);
      modal.dataset.cosmicFeedbackAdded = '1';
    }
  }

  // Catch any stale/cached picker buttons too: none should send players to a form.
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.classList.contains('cosmic-feedback-report')) return;
    const label = button.textContent.trim().replace(/^[^a-z]+/i, '').toLowerCase();
    if (label === 'suggest a game' || label === 'suggest game') {
      event.preventDefault();
      event.stopImmediatePropagation();
      openStudio('game-suggestion');
      return;
    }
    if (['report broken', 'report game', 'report a game', 'report this game'].includes(label)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      openStudio('game-report', itemNameFromDetail());
    }
  }, true);

  const style = document.createElement('style');
  style.textContent = '.cosmic-feedback-report{margin:10px 3px;border:1px solid var(--card-border,#2dccff);border-radius:9px;padding:9px 13px;background:rgba(255,80,80,.10);color:#ff8f8f;cursor:pointer;font-weight:700}.cosmic-feedback-report:hover{background:rgba(255,80,80,.18)}';
  document.head.appendChild(style);

  function scan() { addReportButton(document.getElementById('cosmic-detail')); }
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();
})();
