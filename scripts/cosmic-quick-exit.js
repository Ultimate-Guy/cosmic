(() => {
  'use strict';
  if (window.__COSMIC_QUICK_EXIT__) return;
  window.__COSMIC_QUICK_EXIT__ = true;
  window.addEventListener('keydown',event=>{
    if (window.CosmicPanic || event.defaultPrevented || event.repeat || event.isComposing) return;
    const target=event.composedPath?.()[0] || event.target;
    if (target?.isContentEditable || target?.closest?.('input,textarea,select,[role="textbox"]')) return;
    let destination;
    try {
      const key=localStorage.getItem('cosmic-panic-key');
      const url=localStorage.getItem('cosmic-panic-url');
      if (!key || event.key!==key || !url || localStorage.getItem('cosmic-panic-mode')==='decoy') return;
      destination=new URL(url);
      if (!['http:','https:'].includes(destination.protocol) || destination.username || destination.password) return;
    } catch { return; }
    event.preventDefault();event.stopImmediatePropagation();
    try { localStorage.setItem('cosmicLastPanicAt',String(Date.now())); } catch {}
    try { window.top.location.assign(destination.href); }
    catch { window.location.assign(destination.href); }
  },true);
})();
