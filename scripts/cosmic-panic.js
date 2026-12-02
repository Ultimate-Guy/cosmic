(() => {
  'use strict';
  if (window.__COSMIC_PANIC__) return;

  const API_KEY = 'cosmic-panic-key';
  const API_URL = 'cosmic-panic-url';
  const API_MODE = 'cosmic-panic-mode';
  const API_TEMPLATE = 'cosmic-panic-decoy-template';

  const DECOY_TEMPLATES = Object.freeze({
    goguardian: {
      label: 'GoGuardian',
      brand: 'GoGuardian',
      accent: '#1a73e8',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#1e293b',
      muted: '#64748b',
      title: 'Restricted Website',
      heading: 'Oh no! This page is blocked.',
      body: 'Access to this web resource has been restricted by your organization’s GoGuardian administrator.',
      code: 'Reason: Category Policy · Filtered URL'
    },
    securly: {
      label: 'Securly',
      brand: 'Securly',
      accent: '#2563eb',
      bg: '#f1f5f9',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#475569',
      title: 'Blocked by Securly',
      heading: 'This site is blocked',
      body: 'Your school district uses Securly to keep your browsing safe and focused during class hours.',
      code: 'Policy: District Student Filter'
    },
    lightspeed: {
      label: 'Lightspeed Filter',
      brand: 'Lightspeed Systems',
      accent: '#0284c7',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#111827',
      muted: '#6b7280',
      title: 'Lightspeed Filter',
      heading: 'Access Restricted',
      body: 'This webpage has been categorized as restricted under your school network policy.',
      code: 'Filter Rule: Academic Network Policy'
    },
    linewize: {
      label: 'Linewize',
      brand: 'Linewize',
      accent: '#0d9488',
      bg: '#f0fdfa',
      cardBg: '#ffffff',
      text: '#134e4a',
      muted: '#5eead4',
      bodyMuted: '#475569',
      title: 'Blocked by Linewize',
      heading: 'Website Unavailable',
      body: 'This website is blocked by your school’s Linewize Classwize policy.',
      code: 'Rule: Classroom Focus & Filtering'
    },
    blocksi: {
      label: 'Blocksi',
      brand: 'Blocksi',
      accent: '#dc2626',
      bg: '#fef2f2',
      cardBg: '#ffffff',
      text: '#1f2937',
      muted: '#6b7280',
      title: 'Blocked by Blocksi',
      heading: 'Content Filtered',
      body: 'Blocksi has prevented this page from loading based on your administrator’s settings.',
      code: 'Policy: Managed Education Policy'
    },
    fortinet: {
      label: 'FortiGuard',
      brand: 'Fortinet FortiGuard',
      accent: '#b91c1c',
      bg: '#f3f4f6',
      cardBg: '#ffffff',
      text: '#111827',
      muted: '#4b5563',
      title: 'FortiGuard Web Filtering',
      heading: 'Web Page Blocked!',
      body: 'You have tried to access a web page which is in violation of your internet usage policy.',
      code: 'Category: Restricted Web Resource'
    },
    cisco: {
      label: 'Cisco Umbrella',
      brand: 'Cisco Umbrella',
      accent: '#0369a1',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      title: 'Cisco Umbrella',
      heading: 'This site is blocked.',
      body: 'This domain is blocked due to content filtering rules configured by your network administrator.',
      code: 'Diagnostic: Policy Block (DNS)'
    },
    paloalto: {
      label: 'Palo Alto Networks',
      brand: 'Palo Alto Networks',
      accent: '#ea580c',
      bg: '#fff7ed',
      cardBg: '#ffffff',
      text: '#1e293b',
      muted: '#64748b',
      title: 'Web Page Blocked',
      heading: 'Application / Web Page Blocked',
      body: 'Access to the web page you were trying to visit has been blocked in accordance with organization policy.',
      code: 'URL Filtering Policy: Action Block'
    },
    sonicwall: {
      label: 'SonicWall',
      brand: 'SonicWall CFS',
      accent: '#e11d48',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#1f2937',
      muted: '#6b7280',
      title: 'SonicWall Content Filter',
      heading: 'This site has been blocked',
      body: 'Access to this webpage was blocked by SonicWall Content Filtering Service.',
      code: 'Rating: Restricted Category'
    },
    sophos: {
      label: 'Sophos',
      brand: 'Sophos Web Protection',
      accent: '#1d4ed8',
      bg: '#eff6ff',
      cardBg: '#ffffff',
      text: '#1e293b',
      muted: '#64748b',
      title: 'Sophos Web Filter',
      heading: 'Access to this webpage is blocked',
      body: 'Sophos Endpoint / Web Gateway has restricted this page per administrator rules.',
      code: 'Reason: Category Policy Enforcement'
    },
    contentkeeper: {
      label: 'ContentKeeper',
      brand: 'ContentKeeper',
      accent: '#0f766e',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      title: 'ContentKeeper Web Filter',
      heading: 'Blocked — Access Denied',
      body: 'Your request was denied because this content is restricted by ContentKeeper filtering.',
      code: 'Policy: Standard Filtering'
    },
    smoothwall: {
      label: 'Smoothwall',
      brand: 'Smoothwall',
      accent: '#7c3aed',
      bg: '#f5f3ff',
      cardBg: '#ffffff',
      text: '#1f2937',
      muted: '#6b7280',
      title: 'Smoothwall Filter',
      heading: 'This webpage has been filtered',
      body: 'Smoothwall has blocked access to this webpage under your school’s acceptable use policy.',
      code: 'Policy Group: Student Devices'
    },
    iboss: {
      label: 'iboss Cloud',
      brand: 'iboss Cloud Security',
      accent: '#0284c7',
      bg: '#f0f9ff',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#475569',
      title: 'iboss Access Denied',
      heading: 'Access Denied by Policy',
      body: 'This website is blocked by iboss Cloud web security policies.',
      code: 'Policy: District Content Filter'
    },
    zscaler: {
      label: 'Zscaler',
      brand: 'Zscaler Internet Access',
      accent: '#2563eb',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      title: 'Zscaler Internet Security',
      heading: 'Site Blocked',
      body: 'You are not allowed to visit this page because of your organization’s security policy.',
      code: 'Action: Blocked by URL Policy'
    },
    barracuda: {
      label: 'Barracuda',
      brand: 'Barracuda Content Shield',
      accent: '#0369a1',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#111827',
      muted: '#6b7280',
      title: 'Barracuda Web Filter',
      heading: 'Access to this site is blocked',
      body: 'Barracuda Content Shield blocked this page according to your network policy.',
      code: 'Category: Restricted'
    },
    lanschool: {
      label: 'LanSchool',
      brand: 'LanSchool',
      accent: '#0d9488',
      bg: '#ecfdf5',
      cardBg: '#ffffff',
      text: '#064e3b',
      muted: '#6b7280',
      title: 'LanSchool Web Limiting',
      heading: 'Web Limiting Active',
      body: 'Your teacher has enabled Focus Mode. Only approved classroom websites can be opened right now.',
      code: 'Classroom Session: Active'
    },
    impero: {
      label: 'Impero',
      brand: 'Impero Education Pro',
      accent: '#4f46e5',
      bg: '#eef2ff',
      cardBg: '#ffffff',
      text: '#1e1b4b',
      muted: '#6b7280',
      title: 'Impero Blocked',
      heading: 'Website Blocked',
      body: 'This website has been blocked by classroom management rules.',
      code: 'Rule: Classroom Policy'
    },
    aristotle: {
      label: 'AristotleK12',
      brand: 'AristotleK12',
      accent: '#0f766e',
      bg: '#f8fafc',
      cardBg: '#ffffff',
      text: '#0f172a',
      muted: '#64748b',
      title: 'AristotleK12 Filter',
      heading: 'Filtered by District Policy',
      body: 'Access to this site is restricted during school hours by AristotleK12.',
      code: 'Policy: Student Filtering'
    },
    chrome_blocked: {
      label: 'Chrome Blocked',
      brand: 'Chromium',
      accent: '#5f6368',
      bg: '#ffffff',
      cardBg: '#ffffff',
      text: '#202124',
      muted: '#5f6368',
      title: 'Site blocked',
      heading: 'This page has been blocked by Chrome',
      body: 'Requests to the server have been blocked by an administrator policy or extension.',
      code: 'ERR_BLOCKED_BY_ADMINISTRATOR'
    },
    generic_404: {
      label: '404 Not Found',
      brand: 'Web Server',
      accent: '#374151',
      bg: '#ffffff',
      cardBg: '#ffffff',
      text: '#111827',
      muted: '#6b7280',
      title: '404 Not Found',
      heading: '404. That’s an error.',
      body: 'The requested URL was not found on this server. That’s all we know.',
      code: 'HTTP 404 · Not Found'
    }
  });

  let installed = false;
  let lastEscapeAt = 0;
  let mutedElements = [];

  function getConfig() {
    try {
      const key = localStorage.getItem(API_KEY) || '';
      const url = localStorage.getItem(API_URL) || '';
      const mode = localStorage.getItem(API_MODE) || (url ? 'redirect' : 'decoy');
      const template = localStorage.getItem(API_TEMPLATE) || 'goguardian';
      return { key, url, mode, template };
    } catch (_) {
      return { key: '', url: '', mode: 'redirect', template: 'goguardian' };
    }
  }

  function clearCloakSessionOnPanic() {
    try {
      sessionStorage.removeItem('cosmicCloakSessionV1');
      sessionStorage.removeItem('cosmicAutoCloakSkipSessionV1');
    } catch (_) {}
    try {
      if (window.top && window.top !== window) {
        window.top.sessionStorage.removeItem('cosmicCloakSessionV1');
        window.top.sessionStorage.removeItem('cosmicAutoCloakSkipSessionV1');
      }
    } catch (_) {}
    try { localStorage.setItem('cosmicLastPanicAt', String(Date.now())); } catch (_) {}
  }

  function navigate(url) {
    clearCloakSessionOnPanic();
    try {
      if (window.top && window.top !== window) {
        window.top.location.assign(url);
      } else {
        window.location.assign(url);
      }
    } catch (_) {
      try { window.location.assign(url); } catch (__) {}
    }
  }

  function muteMedia() {
    mutedElements = [];
    try {
      document.querySelectorAll('audio,video').forEach(el => {
        if (!el.muted) {
          el.muted = true;
          mutedElements.push(el);
        }
      });
    } catch (_) {}
  }

  function restoreMedia() {
    try {
      mutedElements.forEach(el => { el.muted = false; });
    } catch (_) {}
    mutedElements = [];
  }

  function dismissDecoy() {
    const existing = document.getElementById('cosmic-panic-decoy');
    if (existing) existing.remove();
    restoreMedia();
    if (document.body) document.body.style.overflow = '';
  }

  function showDecoy(templateId) {
    dismissDecoy();
    const key = Object.prototype.hasOwnProperty.call(DECOY_TEMPLATES, templateId) ? templateId : 'goguardian';
    const tpl = DECOY_TEMPLATES[key];
    muteMedia();

    const overlay = document.createElement('div');
    overlay.id = 'cosmic-panic-decoy';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', tpl.title);
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:2147483647',
      'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
      'padding:24px', 'font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif',
      `background:${tpl.bg}`, `color:${tpl.text}`, 'overflow:auto'
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(540px,100%)', 'padding:32px', 'border-radius:14px',
      `background:${tpl.cardBg}`, 'border:1px solid rgba(15,23,42,.12)',
      'box-shadow:0 16px 40px rgba(15,23,42,.08)', 'text-align:left'
    ].join(';');

    const badge = document.createElement('div');
    badge.textContent = tpl.brand;
    badge.style.cssText = `display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:.04em;color:#fff;background:${tpl.accent};margin-bottom:16px`;

    const h1 = document.createElement('h1');
    h1.textContent = tpl.heading;
    h1.style.cssText = `margin:0 0 12px;font-size:24px;line-height:1.25;color:${tpl.text}`;

    const p = document.createElement('p');
    p.textContent = tpl.body;
    p.style.cssText = `margin:0 0 18px;font-size:15px;line-height:1.55;color:${tpl.bodyMuted || tpl.muted}`;

    const code = document.createElement('div');
    code.textContent = tpl.code;
    code.style.cssText = 'padding:10px 12px;border-radius:8px;background:rgba(15,23,42,.05);font:600 12px ui-monospace,SFMono-Regular,Consolas,monospace;color:#475569';

    card.append(badge, h1, p, code);
    overlay.appendChild(card);

    try {
      if (document.body) {
        document.body.style.overflow = 'hidden';
        document.body.appendChild(overlay);
      } else {
        document.documentElement.appendChild(overlay);
      }
      document.title = tpl.title;
    } catch (_) {}
  }

  function triggerPanic() {
    const config = getConfig();
    if (config.mode === 'decoy' || !config.url) {
      showDecoy(config.template);
      return;
    }
    navigate(config.url);
  }

  function install() {
    if (installed) return;
    installed = true;

    window.addEventListener('keydown', (event) => {
      const decoyActive = !!document.getElementById('cosmic-panic-decoy');
      if (decoyActive) {
        if (event.altKey && (event.key === 'b' || event.key === 'B')) {
          event.preventDefault();
          event.stopImmediatePropagation();
          dismissDecoy();
          return;
        }
        if (event.key === 'Escape') {
          const now = Date.now();
          if (now - lastEscapeAt <= 450) {
            lastEscapeAt = 0;
            event.preventDefault();
            event.stopImmediatePropagation();
            dismissDecoy();
            return;
          }
          lastEscapeAt = now;
        }
      }

      const config = getConfig();
      if (!config.key || event.key !== config.key) return;
      if (config.mode !== 'decoy' && !config.url) return;

      const target = event.target;
      if (target && (
        target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      )) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      triggerPanic();
    }, true);
  }

  window.__COSMIC_PANIC__ = true;
  window.CosmicPanic = {
    install,
    getConfig,
    trigger: triggerPanic,
    preview: showDecoy,
    dismiss: dismissDecoy,
    templates: DECOY_TEMPLATES
  };
  install();
})();
