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

  // Remove any old UI-injected links from cached versions of the game picker.
  // Current feedback entry points live in Cosmic Studio, not beside game cards.
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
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
})();
