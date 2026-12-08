/* Lightweight mode loader for the Command Center: do not start music, cloak,
   or modify game assets. Settings remains authoritative in localStorage. */
(() => {
  const script = document.currentScript;
  const apply = () => {
    let mode='dark';
    try { if(localStorage.getItem('cosmic-color-mode')==='light')mode='light'; } catch (_) {}
    document.documentElement.dataset.cosmicColorMode=mode;
  };
  apply();
  const link=document.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('settings-light.css?v=2',script.src).href;
  document.head.appendChild(link);
  window.addEventListener('storage',event=>{if(!event.key||event.key==='cosmic-color-mode')apply();});
})();
