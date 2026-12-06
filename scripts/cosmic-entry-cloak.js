(() => {
  'use strict';
  if (window.__COSMIC_ENTRY_CLOAK__) return;
  window.__COSMIC_ENTRY_CLOAK__ = true;

  const PREF_KEY = 'cosmicAutoCloakV3';
  const PROMPT_KEY = 'cosmicAutoCloakPromptV3';
  const CLOAK_SESSION_KEY = 'cosmicCloakSessionV1';
  const SKIP_SESSION_KEY = 'cosmicAutoCloakSkipSessionV1';
  const params = new URLSearchParams(location.search);

  // The cloak shell loads the target Cosmic page in an iframe. Mark the iframe
  // session as cloaked only when inside a real nested frame or ?cosmicCloakShell=1.
  const isCloakShell = params.get('cosmicCloakShell') === '1';
  if (isCloakShell) {
    try { sessionStorage.setItem(CLOAK_SESSION_KEY, '1'); } catch (_) {}
    document.getElementById('pass-field')?.focus();
  }
  if (window.top !== window.self || isCloakShell) return;

  // A top-level tab without ?cosmicCloakShell=1 is never a cloak shell.
  // Clear any leftover session flag (e.g. after using the panic key or Back)
  // so reopening Cosmic always re-applies Auto Cloak cleanly.
  try { sessionStorage.removeItem(CLOAK_SESSION_KEY); } catch (_) {}

  const readPref = () => {
    try {
      const pref = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      const seen = localStorage.getItem(PROMPT_KEY) === 'true';
      const skip = sessionStorage.getItem(SKIP_SESSION_KEY) === '1';
      return { pref, seen, skip };
    } catch (_) {
      return { pref: null, seen: false, skip: false };
    }
  };

  const initial = readPref();
  let preference = initial.pref;
  let promptSeen = initial.seen;
  const enabled = !!(preference && preference.enabled &&
    (preference.type === 'blank' || preference.type === 'blob'));

  if (!enabled && initial.skip) return;

  window.__COSMIC_ENTRY_CLOAK_HANDLED__ = enabled;

  let panel = null;
  const entryUrl = new URL(location.href);
  entryUrl.searchParams.set('cosmicCloakShell', '1');
  if (enabled && preference?.type) {
    entryUrl.searchParams.set('cosmicCloakMode', preference.type);
  }

  function shellHtml() {
    const target = JSON.stringify(entryUrl.href);
    const parsedTarget = new URL(entryUrl.href);
    const trustedOrigin = JSON.stringify(parsedTarget.origin);
    const siteBase = parsedTarget.hostname.endsWith('.github.io') ? '/cosmic/' : '/';
    const panicSrc = parsedTarget.origin + siteBase + 'scripts/cosmic-panic.js?v=panic-v1';
    const calculusSrc = parsedTarget.origin + siteBase + 'scripts/calculus-learning.js?v=3';
    const dashboardHref = JSON.stringify(parsedTarget.origin + siteBase + 'pages/lessons/lessons.html?cosmicCloakShell=1');
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic</title>' +
      '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#02070b}iframe{display:block;width:100%;height:100%;border:0}</style>' +
      '</head><body><iframe id="cosmic-entry-frame" allow="fullscreen; autoplay; gamepad"></iframe>' +
      '<script>(function(){var frame=document.getElementById("cosmic-entry-frame");if(typeof document.addEventListener==="function"){var blockKey=function(e){var k=String(e.key||"").toUpperCase(),c=String(e.code||"").toUpperCase(),cm=Boolean(e.ctrlKey||e.metaKey),sh=Boolean(e.shiftKey),al=Boolean(e.altKey);if(k==="F12"||c==="F12"||k==="F7"||c==="F7"||(cm&&sh&&"IJCKEMSPUA".indexOf(k)>=0)||(e.metaKey&&al&&"IJCUKS".indexOf(k)>=0)||(cm&&!al&&(k==="U"||k==="S"))){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;}};var blockCtx=function(e){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;};var blockRight=function(e){if(e.button===2)return blockCtx(e);};document.addEventListener("keydown",blockKey,true);document.addEventListener("keypress",blockKey,true);document.addEventListener("contextmenu",blockCtx,true);document.addEventListener("mousedown",blockRight,true);if(typeof window.addEventListener==="function"){window.addEventListener("keydown",blockKey,true);window.addEventListener("contextmenu",blockCtx,true);}}var trustedOrigin=' + trustedOrigin + ';var target=' + target + ';var dashboard=' + dashboardHref + ';var panicUrl=' + JSON.stringify(panicSrc) + ';var calcUrl=' + JSON.stringify(calculusSrc) + ';var iconSequence=0;var lastShellIconKey="";var readySent=false;var pendingScripts=2;var frameLoaded=false;var fallbackStarted=false;function notifyOpenerReady(){if(readySent)return;readySent=true;try{if(window.opener&&window.opener!==window&&!window.opener.closed){window.opener.postMessage({type:"cosmic-cloak-shell-ready"},trustedOrigin);}}catch(e){}}function maybeNotifyOpenerReady(){if(frameLoaded&&pendingScripts<=0)notifyOpenerReady();}window.__COSMIC_SHELL_SCRIPT_DONE__=function(){pendingScripts=Math.max(0,pendingScripts-1);maybeNotifyOpenerReady();};function injectFromFrame(){if(fallbackStarted)return;if(window.__COSMIC_PANIC__&&window.__COSMIC_DEVTOOLS_GUARD__)return;var fw=null;try{fw=frame&&frame.contentWindow;if(!fw||typeof fw.fetch!=="function")return;}catch(e){return;}fallbackStarted=true;var tasks=[];if(!window.__COSMIC_PANIC__){tasks.push(fw.fetch(panicUrl,{credentials:"same-origin"}).then(function(r){return r.ok?r.text():"";}).then(function(code){if(!code||window.__COSMIC_PANIC__)return;var s=document.createElement("script");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(function(){}));}if(!window.__COSMIC_DEVTOOLS_GUARD__){tasks.push(fw.fetch(calcUrl,{credentials:"same-origin"}).then(function(r){return r.ok?r.text():"";}).then(function(code){if(!code||window.__COSMIC_DEVTOOLS_GUARD__)return;var s=document.createElement("script");s.setAttribute("data-calculus-learning","");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(function(){}));}if(tasks.length&&typeof Promise!=="undefined"){Promise.all(tasks).then(function(){pendingScripts=0;maybeNotifyOpenerReady();});}}function applyShellIcon(href,fallback){var key=JSON.stringify([href,fallback]);if(key===lastShellIconKey)return;lastShellIconKey=key;var sequence=++iconSequence;var icon=document.getElementById("cosmic-entry-shell-cloak-icon");if(!icon){icon=document.createElement("link");icon.id="cosmic-entry-shell-cloak-icon";icon.rel="icon";icon.sizes="32x32";document.head.appendChild(icon);}var safeFallback=typeof fallback==="string"&&fallback.startsWith("data:image/")?fallback:"";icon.onerror=function(){if(sequence===iconSequence&&safeFallback)icon.href=safeFallback;};if(safeFallback)icon.href=safeFallback;if(href.startsWith("data:image/")){icon.href=href;return;}if(!href.startsWith("https://")&&!href.startsWith("http://"))return;try{var freshHref=href;var probe=new Image();probe.onload=function(){if(sequence===iconSequence)icon.href=freshHref;};probe.onerror=function(){if(sequence===iconSequence&&safeFallback)icon.href=safeFallback;};probe.src=freshHref;}catch(e){if(safeFallback)icon.href=safeFallback;}}function requestCloak(){try{if(frame&&frame.contentWindow)frame.contentWindow.postMessage({type:"cosmic-request-tab-cloak"},trustedOrigin);}catch(e){}}window.addEventListener("message",function(event){if(!frame||event.source!==frame.contentWindow||event.origin!==trustedOrigin)return;var data=event.data||{};if(data.type==="cosmic-dashboard"){frame.src=dashboard;return;}if(data.type!=="cosmic-tab-cloak")return;var enabled=data.enabled===true;document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic";if(!enabled){lastShellIconKey="";iconSequence++;var icon=document.getElementById("cosmic-entry-shell-cloak-icon");if(icon)icon.remove();return;}var href=String(data.icon||"");applyShellIcon(href,String(data.fallbackIcon||""));});frame.addEventListener("load",function(){frameLoaded=true;requestCloak();injectFromFrame();notifyOpenerReady();if(typeof setTimeout==="function"){setTimeout(requestCloak,250);setTimeout(requestCloak,900);}});frame.src=target;if(typeof setTimeout==="function"){setTimeout(notifyOpenerReady,0);}})();</scr' + 'ipt>' +
      '<script>(function(){function done(el,st){try{if(el)el.setAttribute("data-shell-status",st);if(typeof window.__COSMIC_SHELL_SCRIPT_DONE__==="function")window.__COSMIC_SHELL_SCRIPT_DONE__();}catch(e){}}function loadShellScript(src,attr){var s=document.createElement("script");s.src=src;s.async=false;s.setAttribute("data-shell-status","pending");s.onload=function(){done(s,"load");};s.onerror=function(){done(s,"error");};if(attr)s.setAttribute(attr,"");(document.body||document.head||document.documentElement).appendChild(s);}function bootShellScripts(){loadShellScript(' + JSON.stringify(panicSrc) + ');loadShellScript(' + JSON.stringify(calculusSrc) + ',"data-calculus-learning");}bootShellScripts();})();</scr' + 'ipt>' +
      '</body></html>';
  }

  function openCloaked(type) {
    const mode = type === 'blob' ? 'blob' : 'blank';
    entryUrl.searchParams.set('cosmicCloakMode', mode);
    let popup = null;
    try {
      if (mode === 'blank') {
        popup = window.open('about:blank', '_blank');
        if (!popup || popup.closed) throw new Error('popup-blocked');
        popup.document.open();
        popup.document.write(shellHtml());
        popup.document.close();
        if (popup.closed || (typeof popup.document?.getElementById === 'function' && !popup.document.getElementById('cosmic-entry-frame'))) {
          throw new Error('shell-write-failed');
        }
      } else {
        const blobUrl = URL.createObjectURL(new Blob([shellHtml()], {type:'text/html'}));
        popup = window.open(blobUrl, '_blank');
        if (!popup || popup.closed) {
          URL.revokeObjectURL(blobUrl);
          throw new Error('popup-blocked');
        }
        if (typeof setTimeout === 'function') setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
      }
      try {
        localStorage.setItem(PROMPT_KEY, 'true');
        localStorage.setItem(PREF_KEY, JSON.stringify({enabled:true,type:mode}));
        sessionStorage.removeItem(SKIP_SESSION_KEY);
      } catch (_) {}
      window.__COSMIC_ENTRY_CLOAK_LAUNCHED__ = true;
      try { document.getElementById('cosmic-auto-cloak-status')?.remove?.(); } catch (_) {}
      // Wait for the popup shell to commit and begin loading its iframe before
      // navigating the opener away (unloading immediately revokes blob: URLs and
      // can race about:blank subframe initialization).
      let openerRedirected = false;
      let fallbackTimer = null;
      let closePoll = null;
      const cleanupHandshake = () => {
        if (typeof window.removeEventListener === 'function') {
          window.removeEventListener('message', onShellReady);
        }
        if (fallbackTimer !== null && typeof clearTimeout === 'function') {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        if (closePoll !== null && typeof clearInterval === 'function') {
          clearInterval(closePoll);
          closePoll = null;
        }
      };
      const redirectOpener = () => {
        if (openerRedirected) return;
        openerRedirected = true;
        cleanupHandshake();
        location.replace('https://www.google.com');
      };
      const onShellReady = (event) => {
        if (!event || event.source !== popup) return;
        if (event.origin !== location.origin && event.origin !== 'null') return;
        if (event.data?.type !== 'cosmic-cloak-shell-ready') return;
        redirectOpener();
      };
      if (typeof setTimeout !== 'function' || typeof window.addEventListener !== 'function') {
        redirectOpener();
      } else {
        window.addEventListener('message', onShellReady);
        fallbackTimer = setTimeout(redirectOpener, mode === 'blob' ? 600 : 350);
        if (typeof setInterval === 'function') {
          closePoll = setInterval(() => {
            try {
              if (popup.closed) redirectOpener();
            } catch (_) {
              redirectOpener();
            }
          }, 100);
        }
      }
      return true;
    } catch (_) {
      if (panel) {
        const error = panel.querySelector('.cec-error');
        if (error) {
          error.style.display = 'block';
          error.textContent = 'Your browser blocked the new window. Allow pop-ups for Cosmic and retry, or continue normally below.';
        }
      } else {
        let note = document.getElementById('cosmic-auto-cloak-status');
        if (!note) {
          note = document.createElement('p');
          note.id = 'cosmic-auto-cloak-status';
          note.setAttribute('role','button');
          note.setAttribute('tabindex','0');
          note.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483645;margin:0;padding:11px 16px;max-width:min(92vw,520px);border:1px solid #2dccff;border-radius:12px;background:rgba(5,19,29,.96);color:#ffd39a;text-align:center;font:600 13px/1.4 system-ui,sans-serif;box-shadow:0 12px 34px rgba(0,0,0,.6);cursor:pointer';
          note.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (!window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) openCloaked(preference?.type || mode);
          });
          const attach = () => {
            if (note.isConnected) return;
            const gate = document.getElementById('password-gate');
            const gateVisible = !!gate && (typeof getComputedStyle !== 'function' || getComputedStyle(gate).display !== 'none');
            if (gateVisible) {
              note.style.position = 'static';
              note.style.transform = 'none';
              note.style.margin = '12px auto';
              gate.appendChild(note);
            } else {
              (document.body || document.documentElement).appendChild(note);
            }
          };
          if (document.body || document.getElementById('password-gate')) attach();
          else document.addEventListener('DOMContentLoaded', attach, { once: true });
        }
        note.textContent = 'Your browser blocked Auto Cloak. Click anywhere to launch your cloak, allow pop-ups, or turn Auto Cloak off in Settings.';
      }
      return false;
    }
  }

  // Re-run Auto Cloak if the browser restores this page from bfcache (e.g. Back button after Panic Key)
  window.addEventListener('pageshow', (event) => {
    if (window.top !== window.self || window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) return;
    if (!event.persisted && typeof navigator !== 'undefined' && navigator.onLine !== false) return;
    try { sessionStorage.removeItem(CLOAK_SESSION_KEY); } catch (_) {}
    const fresh = readPref();
    if (fresh.pref?.enabled && (fresh.pref.type === 'blank' || fresh.pref.type === 'blob')) {
      openCloaked(fresh.pref.type);
    }
  });

  // Try immediately; browsers that block automatic popups can retry from the
  // first user interaction on Entry or any Cosmic page, supplying user activation.
  if (enabled) {
    if (openCloaked(preference.type)) return;
    document.addEventListener('DOMContentLoaded', () => {
      if (!window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) openCloaked(preference.type);
    }, { once: true });

    let keyboardLaunchAttempted = false;
    const launchFromEntry = event => {
      if (window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      const gateEl = document.getElementById('password-gate');
      const hasGate = !!gateEl && (typeof getComputedStyle !== 'function' || getComputedStyle(gateEl).display !== 'none');
      const entryClick = event.type === 'click' &&
        (hasGate ? (!!event.target?.closest?.('#password-gate') || !!event.target?.closest?.('#cosmic-auto-cloak-status')) : true);
      const isModifierOnly = event.type === 'keydown' &&
        ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab', 'Escape'].includes(event.key);
      const passwordKey = event.type === 'keydown' && !isModifierOnly &&
        (hasGate
          ? (event.target?.id === 'pass-field' && (!keyboardLaunchAttempted || event.key === 'Enter'))
          : true);
      if (!entryClick && !passwordKey) return;
      if (passwordKey && event.target?.id === 'pass-field') keyboardLaunchAttempted = true;
      if (openCloaked(preference.type)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    document.addEventListener('click', launchFromEntry, true);
    document.addEventListener('keydown', launchFromEntry, true);
    return;
  }

  // Keep embedded game wrappers and game-shell unobstructed when Auto Cloak is off
  const pathname = String(location.pathname || '');
  const isGameWrapperPage = /\/pages\/lessons\/game-shell(?:\.html)?$/i.test(pathname) ||
    (/\/pages\/lessons\/[^/]+\//i.test(pathname) && !/\/pages\/lessons\/lessons(?:\.html)?$/i.test(pathname));
  if (promptSeen || isGameWrapperPage) return;

  const mountPrompt = () => {
    if (document.getElementById('cosmic-entry-cloak')) return;
    const style = document.createElement('style');
    style.textContent = `
      #cosmic-entry-cloak{position:fixed;inset:0;z-index:2147483640;display:grid;place-items:center;padding:18px;background:rgba(2,8,13,.96);color:#eefaff;font:15px system-ui,sans-serif}
      #cosmic-entry-cloak .cec-card{width:min(520px,94vw);padding:24px;border:1px solid #2dccff;border-radius:20px;background:linear-gradient(145deg,#0b1b25,#071018);box-shadow:0 24px 80px #000b}
      #cosmic-entry-cloak h2{margin:0 0 9px;color:#8fe7ff;font-size:23px}
      #cosmic-entry-cloak p{color:#c2d4df;line-height:1.5;margin:0 0 16px}
      #cosmic-entry-cloak .cec-actions{display:grid;grid-template-columns:1fr;gap:9px}
      #cosmic-entry-cloak button{min-height:43px;padding:10px 14px;border:1px solid #2dccff;border-radius:11px;background:#102a37;color:#eafaff;font:700 14px system-ui,sans-serif;cursor:pointer}
      #cosmic-entry-cloak button.primary{background:#2dccff;color:#03131c}
      #cosmic-entry-cloak button.secondary{border-color:#526675;background:transparent;color:#c7d6df}
      #cosmic-entry-cloak .cec-error{display:none;margin-top:12px;color:#ffcf8b;font-size:13px}
      #cosmic-entry-cloak .cec-note{margin-top:12px;color:#91a8b5;font-size:12px}
    `;
    (document.head || document.documentElement).appendChild(style);

    panel = document.createElement('section');
    panel.id = 'cosmic-entry-cloak';
    const heading = enabled ? 'Auto Cloak is enabled' : 'Choose how Cosmic opens';
    const description = enabled
      ? 'Open Cosmic in your saved cloak first. Cosmic Entry and account setup will appear inside that window.'
      : 'Choose a cloak before Cosmic Entry, or continue normally. Your choice is saved on this device.';
    const primaryType = enabled ? preference.type : 'blank';
    const primaryLabel = primaryType === 'blank' ? 'Open in About:Blank' : 'Open in Blob';
    panel.innerHTML = '<div class="cec-card"><h2>' + heading + '</h2><p>' + description + '</p><div class="cec-actions">' +
      '<button class="primary" type="button" data-cloak="' + primaryType + '">' + primaryLabel + '</button>' +
      (enabled ? '<button type="button" data-cloak="' + (primaryType === 'blank' ? 'blob' : 'blank') + '">Use ' + (primaryType === 'blank' ? 'Blob' : 'About:Blank') + ' instead</button>' :
        '<button type="button" data-cloak="blob">Open in Blob</button>') +
      '<button class="secondary" type="button" data-continue>Continue without cloaking</button>' +
      '</div><div class="cec-error" role="status" aria-live="polite"></div><div class="cec-note">Your browser may require a click to open a new window. Cosmic Entry will not be blocked if you choose to continue normally.</div></div>';
    (document.body || document.documentElement).appendChild(panel);

    panel.querySelectorAll('[data-cloak]').forEach(button => {
      button.addEventListener('click', () => openCloaked(button.getAttribute('data-cloak')));
    });
    panel.querySelector('[data-continue]').addEventListener('click', () => {
      try {
        localStorage.setItem(PROMPT_KEY, 'true');
        if (!enabled) localStorage.setItem(PREF_KEY, JSON.stringify({enabled:false,type:'blank'}));
        sessionStorage.setItem(SKIP_SESSION_KEY, '1');
      } catch (_) {}
      panel.remove();
      style.remove();
    });
  };

  if (document.body) mountPrompt();
  else document.addEventListener('DOMContentLoaded', mountPrompt, { once: true });
})();
