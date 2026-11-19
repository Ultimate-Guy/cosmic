(() => {
  'use strict';
  if (window.__COSMIC_ENTRY_CLOAK__) return;
  window.__COSMIC_ENTRY_CLOAK__ = true;

  const PREF_KEY = 'cosmicAutoCloakV3';
  const PROMPT_KEY = 'cosmicAutoCloakPromptV3';
  const CLOAK_SESSION_KEY = 'cosmicCloakSessionV1';
  const SKIP_SESSION_KEY = 'cosmicAutoCloakSkipSessionV1';
  const params = new URLSearchParams(location.search);

  // The cloak shell loads this same Entry page in an iframe. Mark the tab as
  // cloaked before the account/Entry scripts run, then avoid launching again.
  const isCloakShell = params.get('cosmicCloakShell') === '1';
  if (isCloakShell) {
    try { sessionStorage.setItem(CLOAK_SESSION_KEY, '1'); } catch (_) {}
    document.getElementById('pass-field')?.focus();
  }
  if (window.top !== window.self || isCloakShell) return;

  let preference = null;
  let promptSeen = false;
  try {
    preference = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    promptSeen = localStorage.getItem(PROMPT_KEY) === 'true';
    if (sessionStorage.getItem(SKIP_SESSION_KEY) === '1') return;
  } catch (_) {}

  const enabled = !!(preference && preference.enabled &&
    (preference.type === 'blank' || preference.type === 'blob'));
  let panel = null;
  const entryUrl = new URL('lessons.html', location.href);
  entryUrl.searchParams.set('cosmicCloakShell', '1');

  function shellHtml() {
    const target = JSON.stringify(entryUrl.href);
    const trustedOrigin = JSON.stringify(new URL(entryUrl.href).origin);
    return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic</title>' +
      '<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#02070b}iframe{display:block;width:100%;height:100%;border:0}</style>' +
      '</head><body><iframe id="cosmic-entry-frame" allow="fullscreen; autoplay; gamepad"></iframe>' +
      '<script>(function(){var frame=document.getElementById("cosmic-entry-frame");var trustedOrigin=' + trustedOrigin + ';var target=' + target + ';var iconSequence=0;function applyShellIcon(href,fallback){var sequence=++iconSequence;var icon=document.getElementById("cosmic-entry-shell-cloak-icon");if(!icon){icon=document.createElement("link");icon.id="cosmic-entry-shell-cloak-icon";icon.rel="icon";icon.sizes="32x32";document.head.appendChild(icon);}var safeFallback=typeof fallback==="string"&&fallback.startsWith("data:image/")?fallback:"";icon.onerror=function(){if(sequence===iconSequence&&safeFallback)icon.href=safeFallback;};if(safeFallback)icon.href=safeFallback;if(href.startsWith("data:image/")){icon.href=href;return;}if(!href.startsWith("https://")&&!href.startsWith("http://"))return;try{var freshHref=href+(href.includes("?")?"&":"?")+"_cosmic_favicon="+Date.now()+"-"+sequence;var probe=new Image();probe.onload=function(){if(sequence===iconSequence)icon.href=freshHref;};probe.onerror=function(){if(sequence===iconSequence&&safeFallback)icon.href=safeFallback;};probe.src=freshHref;}catch(e){if(safeFallback)icon.href=safeFallback;}}window.addEventListener("message",function(event){if(!frame||event.source!==frame.contentWindow||event.origin!==trustedOrigin)return;var data=event.data||{};if(data.type==="cosmic-dashboard"){frame.src=target;return;}if(data.type!=="cosmic-tab-cloak")return;var enabled=data.enabled===true;document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic";if(!enabled){iconSequence++;var icon=document.getElementById("cosmic-entry-shell-cloak-icon");if(icon)icon.remove();return;}var href=String(data.icon||"");applyShellIcon(href,String(data.fallbackIcon||""));});frame.addEventListener("load",function(){try{frame.contentWindow.postMessage({type:"cosmic-request-tab-cloak"},trustedOrigin);}catch(e){}});frame.src=target;})();</scr' + 'ipt></body></html>';
  }

  function openCloaked(type) {
    let popup = null;
    try {
      if (type === 'blank') {
        popup = window.open('about:blank', '_blank');
        if (!popup) throw new Error('popup-blocked');
        popup.document.open();
        popup.document.write(shellHtml());
        popup.document.close();
      } else {
        const blobUrl = URL.createObjectURL(new Blob([shellHtml()], {type:'text/html'}));
        popup = window.open(blobUrl, '_blank');
        if (!popup) {
          URL.revokeObjectURL(blobUrl);
          throw new Error('popup-blocked');
        }
        setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
      }
      try {
        localStorage.setItem(PROMPT_KEY, 'true');
        localStorage.setItem(PREF_KEY, JSON.stringify({enabled:true,type}));
        sessionStorage.setItem(CLOAK_SESSION_KEY, '1');
      } catch (_) {}
      location.replace('https://www.google.com');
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
          note.setAttribute('role','status');
          note.style.cssText = 'margin:12px auto;padding:10px;max-width:420px;color:#ffd39a;text-align:center;font:13px system-ui,sans-serif';
          (document.getElementById('password-gate') || document.body || document.documentElement).appendChild(note);
        }
        note.textContent = 'Your browser blocked Auto Cloak. Cosmic Entry can still continue normally; allow pop-ups or turn Auto Cloak off in Settings.';
      }
      return false;
    }
  }

  // Try immediately; browsers that block automatic popups can retry from the
  // first Entry interaction, which supplies the required user gesture.
  if (enabled) {
    if (openCloaked(preference.type)) return;

    let keyboardLaunchAttempted = false;
    const launchFromEntry = event => {
      const entryClick = event.type === 'click' &&
        !!event.target?.closest?.('#password-gate');
      const passwordKey = event.type === 'keydown' &&
        event.target?.id === 'pass-field' &&
        (!keyboardLaunchAttempted || event.key === 'Enter');
      if (!entryClick && !passwordKey) return;
      if (passwordKey) keyboardLaunchAttempted = true;
      if (openCloaked(preference.type)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    document.addEventListener('click', launchFromEntry, true);
    document.addEventListener('keydown', launchFromEntry, true);
    return;
  }
  if (promptSeen) return;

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
})();
