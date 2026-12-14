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
  let internalNavigation=null;
  function markInternalNavigation(raw, signal) {
    internalNavigation=null;
    try {
      const to=new URL(raw,location.href);
      if (to.origin!==location.origin || !/^https?:$/.test(to.protocol)) return;
      const pending={signal};
      internalNavigation=pending;
      // beforeunload runs during the transition. Don't leave a stale bypass
      // if another listener cancels the click or navigation.
      setTimeout(()=>{if(internalNavigation===pending)internalNavigation=null;},0);
    } catch {}
  }
  if (window.navigation?.addEventListener) {
    window.navigation.addEventListener('navigate',event=>{
      if(event.destination.sameDocument || event.downloadRequest!=null) return;
      markInternalNavigation(event.destination.url,event.signal);
    });
  } else {
    function sameTab(target) { return !target || target.toLowerCase()==='_self'; }
    window.addEventListener('click',event=>{
      if(event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const link=event.target?.closest?.('a[href],area[href]');
      if(link && !link.hasAttribute('download') && sameTab(link.target || document.querySelector('base[target]')?.target)) markInternalNavigation(link.href);
    });
    window.addEventListener('submit',event=>{
      const form=event.target, button=event.submitter;
      if(!event.defaultPrevented && sameTab(button?.getAttribute('formtarget') || form.target || document.querySelector('base[target]')?.target)) markInternalNavigation(button?.getAttribute('formaction') || form.action);
    });
  }
  function warn(event) {
    try {
      const sincePanic=Date.now()-Number(localStorage.getItem('cosmicLastPanicAt'));
      if (internalNavigation && !internalNavigation.signal?.aborted) return;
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
