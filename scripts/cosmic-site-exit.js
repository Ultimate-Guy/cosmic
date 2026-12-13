(() => {
  'use strict';
  if (window.__COSMIC_CLOSE_GUARD__ || /^\/(?:math|ban|calculus-study)(?:[/.]|$)/i.test(location.pathname)) return;
  if (window.top!==window) {
    try {
      if (window.parent!==window.top || window.frameElement?.id!=='cosmic-frame' ||
          !/^(?:about:blank|blob:)/.test(window.parent.location.href)) return;
    } catch { return; }
  }
  window.__COSMIC_CLOSE_GUARD__=true;
  const key='cosmic-close-guard';
  function warn(event) {
    try {
      const sincePanic=Date.now()-Number(localStorage.getItem('cosmicLastPanicAt'));
      if (localStorage.getItem(key)!=='true' || (sincePanic>=0 && sincePanic<2500)) return;
      event.preventDefault();
      event.returnValue=true;
    } catch {}
  }
  function sync() {
    window.removeEventListener('beforeunload',warn);
    try { if (localStorage.getItem(key)==='true') window.addEventListener('beforeunload',warn); } catch {}
  }
  window.addEventListener('storage',event=>{if (!event.key || event.key===key) sync();});
  window.addEventListener('cosmic-exit-warning-changed',sync);
  window.addEventListener('pageshow',sync);
  sync();
})();
