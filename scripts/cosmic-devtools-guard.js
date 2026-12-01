(() => {
  'use strict';
  if (window.__COSMIC_DEVTOOLS_GUARD__) return;
  window.__COSMIC_DEVTOOLS_GUARD__ = true;

  const isEditable = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return !!target.closest('input, textarea, select, [contenteditable="true"]');
  };

  // Block context menu on non-editable elements
  document.addEventListener('contextmenu', (e) => {
    if (!isEditable(e.target)) {
      e.preventDefault();
    }
  }, true);

  // Block common DevTools / View Source / Save shortcuts
  document.addEventListener('keydown', (e) => {
    const key = String(e.key || '').toUpperCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;
    if (key === 'F12') {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
    if (ctrlOrMeta && e.shiftKey && (key === 'I' || key === 'J' || key === 'C' || key === 'K')) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
    if (ctrlOrMeta && (key === 'U' || key === 'S')) {
      if (!isEditable(e.target) || key === 'U') {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }
    }
  }, true);
})();
