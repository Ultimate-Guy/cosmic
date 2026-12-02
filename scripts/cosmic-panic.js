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
      title: 'Restricted',
      heading: 'Restricted',
      body: 'This website has been blocked by your administrator.',
      code: 'Reason: Category Policy · GoGuardian'
    },
    securly: {
      label: 'Securly',
      brand: 'Securly',
      title: 'Blocked by Securly',
      heading: "Looks like this page isn't allowed",
      body: "This page has been blocked by your school's filter policy",
      code: 'Policy: District Student Filter'
    },
    lightspeed: {
      label: 'Lightspeed Filter',
      brand: 'Lightspeed Systems',
      title: 'Access Restricted',
      heading: 'Oops,',
      body: 'is not available because of inappropriate content.',
      code: 'Lightspeed Filter · Academic Policy'
    },
    linewize: {
      label: 'Linewize',
      brand: 'Linewize by Qoria',
      title: 'Content Blocked',
      heading: 'Content Blocked',
      body: 'Access to this website has been restricted by your school network policy.',
      code: 'Rule: Gaming · Linewize'
    },
    blocksi: {
      label: 'Blocksi',
      brand: 'Blocksi',
      title: 'Blocked by Blocksi',
      heading: 'This page is blocked',
      body: "Access to this website is restricted by your school's Blocksi policy.",
      code: 'Policy: Managed Education Policy'
    },
    fortinet: {
      label: 'FortiGuard',
      brand: 'Fortinet FortiGuard',
      title: 'Web Page Blocked',
      heading: 'Web Page Blocked',
      body: 'You have tried to access a web page that is in violation of your Internet usage policy.',
      code: 'Category: Games'
    },
    cisco: {
      label: 'Cisco Umbrella',
      brand: 'Cisco Umbrella',
      title: 'Cisco Umbrella',
      heading: 'This site is blocked due to content filtering.',
      body: 'If you think this shouldn’t be blocked, please contact your network administrator.',
      code: 'Diagnostic: Policy Block (DNS)'
    },
    paloalto: {
      label: 'Palo Alto Networks',
      brand: 'Palo Alto Networks',
      title: 'Web Page Blocked',
      heading: 'Web Page Blocked',
      body: 'Access to the web page you were trying to visit has been blocked in accordance with company policy. Please contact your system administrator if you believe this is in error.',
      code: 'Category: games'
    },
    sonicwall: {
      label: 'SonicWall',
      brand: 'SonicWall CFS',
      title: 'SonicWALL - Web Site Blocked',
      heading: 'This site has been blocked by the network administrator.',
      body: 'If you believe the below web site is rated incorrectly click here',
      code: 'Block reason: Forbidden Category'
    },
    sophos: {
      label: 'Sophos',
      brand: 'Sophos',
      title: 'Website Blocked',
      heading: 'Website Blocked',
      body: 'To keep you secure online, access is blocked to websites categorized as Restricted. This setting can be changed in the Sophos Dashboard.',
      code: 'Category: Restricted'
    },
    contentkeeper: {
      label: 'ContentKeeper',
      brand: 'ContentKeeper',
      title: 'RESTRICTED',
      heading: 'RESTRICTED',
      body: "You have been restricted by the district's internet filter policy.",
      code: 'Policy: Policy=default'
    },
    smoothwall: {
      label: 'Smoothwall',
      brand: 'Smoothwall',
      title: 'Blocked by Smoothwall',
      heading: 'This content has been blocked because it does not comply with the acceptable usage policy.',
      body: 'The request was logged.',
      code: 'Reason: Content filtering'
    },
    iboss: {
      label: 'iboss Cloud',
      brand: 'iboss Cybersecurity',
      title: 'Page Blocked',
      heading: 'Page Blocked',
      body: 'Access to the requested site has been restricted.',
      code: 'Block Reason: Content Filter Policy'
    },
    zscaler: {
      label: 'Zscaler',
      brand: 'Zscaler Internet Security',
      title: 'Internet Access Notification',
      heading: 'Internet Access Notification',
      body: 'Access to this site is blocked due to company policy.',
      code: 'Not allowed to browse Restricted category'
    },
    barracuda: {
      label: 'Barracuda',
      brand: 'Barracuda Web Filter',
      title: 'Access Denied',
      heading: 'Access Denied',
      body: 'The link you are accessing has been blocked by the Barracuda Web Filter because it contains content belonging to the category of: Restricted',
      code: 'Category: Restricted'
    },
    lanschool: {
      label: 'LanSchool',
      brand: 'LanSchool',
      title: 'LanSchool Web Limiting',
      heading: 'Web Limiting Active',
      body: 'Your teacher has enabled Web Limiting for this class session. Only approved websites can be opened right now.',
      code: 'Classroom Session: Active'
    },
    impero: {
      label: 'Impero',
      brand: 'Impero Education Pro',
      title: 'Website Blocked',
      heading: 'Website Blocked',
      body: 'Access to this website has been blocked by Impero classroom management rules.',
      code: 'Rule: Classroom Policy'
    },
    aristotle: {
      label: 'AristotleK12',
      brand: 'AristotleK12',
      title: 'AristotleK12 Filter',
      heading: 'Access Restricted',
      body: 'Access to this website is filtered during instructional hours under district policy.',
      code: 'Policy: Student Filtering'
    },
    chrome_blocked: {
      label: 'Chrome Blocked',
      brand: 'Chromium',
      title: 'Site blocked',
      heading: 'is blocked',
      body: 'The person who set up this computer has chosen to block this site.',
      code: 'ERR_BLOCKED_BY_ADMINISTRATOR'
    },
    generic_404: {
      label: '404 Not Found',
      brand: 'Web Server',
      title: '404 Not Found',
      heading: '404.',
      body: 'The requested URL was not found on this server. That’s all we know.',
      code: 'HTTP 404'
    }
  });

  let installed = false;
  let lastEscapeAt = 0;
  let mutedElements = [];
  let savedDocumentTitle = null;

  function safeLocation() {
    try {
      const host = (typeof location !== 'undefined' && location && location.hostname) ? location.hostname : 'example.org';
      const href = (typeof location !== 'undefined' && location && location.href) ? location.href : 'https://example.org/';
      const origin = (typeof location !== 'undefined' && location && location.origin) ? location.origin : '';
      const pathname = (typeof location !== 'undefined' && location && location.pathname) ? location.pathname : '/';
      return { host, href, origin, pathname };
    } catch (_) {
      return { host: 'example.org', href: 'https://example.org/', origin: '', pathname: '/' };
    }
  }

  function assetBase() {
    const loc = safeLocation();
    if (loc.host && loc.host.endsWith('.github.io')) return '/cosmic/';
    return '/';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTimestamp() {
    try {
      return new Date().toUTCString().replace('GMT', '').trim();
    } catch (_) {
      return 'Tue Dec 01 14:22:09 2026';
    }
  }

  function buildLinewizeFallbackHtml(host, href) {
    return `
      <div style="min-height:100%;width:100%;background:#f5f6f8;color:#1f2937;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;display:flex;flex-direction:column;">
        <div style="height:52px;background:#ffffff;border-bottom:1px solid #e5e7eb;display:flex;align-items:center;padding:0 24px;justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:10px;">
            <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="14" fill="#e6f7f5" stroke="#16a394" stroke-width="2"/>
              <path d="M10 16l4 4 8-8" fill="none" stroke="#16a394" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span style="font-weight:700;font-size:16px;color:#0f172a;">Linewize</span>
            <span style="font-size:12px;color:#64748b;">by Qoria</span>
          </div>
          <span style="font-size:12px;color:#64748b;">School Filter Policy</span>
        </div>
        <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:32px 20px;">
          <div style="width:min(540px,100%);background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:32px;box-shadow:0 4px 20px rgba(15,23,42,.06);">
            <div style="display:inline-flex;align-items:center;gap:8px;padding:5px 12px;border-radius:999px;background:#fef2f2;color:#dc2626;font-size:12px;font-weight:700;margin-bottom:16px;">Content Blocked</div>
            <h1 style="margin:0 0 10px;font-size:24px;font-weight:700;color:#0f172a;">This website is blocked</h1>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#475569;">Access to <strong>${escapeHtml(host)}</strong> has been restricted by your school's Linewize filtering rule.</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;font-size:12px;color:#475569;line-height:1.7;">
              <div><strong>URL:</strong> ${escapeHtml(href)}</div>
              <div><strong>Rule:</strong> Gaming</div>
              <div><strong>Method:</strong> Rule Match</div>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderDecoyContent(overlay, key, tpl) {
    const { host, href, origin, pathname } = safeLocation();
    const safeHost = escapeHtml(host);
    const safeHref = escapeHtml(href);
    const safePath = escapeHtml(pathname || '/');
    const safeTs = escapeHtml(formatTimestamp());

    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;margin:0;padding:0;overflow:auto;';

    if (key === 'linewize') {
      const imgUrl = (origin || '') + assetBase() + 'imgs/decoys/linewize.png';
      overlay.style.background = '#f5f6f8';
      overlay.style.display = 'flex';
      overlay.style.flexDirection = 'column';
      overlay.style.alignItems = 'center';
      overlay.style.justifyContent = 'flex-start';

      const topStrip = document.createElement('div');
      topStrip.style.cssText = 'position:absolute;top:0;left:0;right:0;height:52px;background:#ffffff;border-bottom:1px solid #e5e7eb;z-index:0;';
      const img = document.createElement('img');
      img.alt = 'Content Blocked';
      img.src = imgUrl;
      img.style.cssText = 'position:relative;z-index:1;max-width:100%;max-height:100vh;width:auto;height:auto;object-fit:contain;display:block;';
      img.addEventListener('error', () => {
        overlay.innerHTML = buildLinewizeFallbackHtml(host, href);
      }, { once: true });
      overlay.append(topStrip, img);
      return;
    }

    if (key === 'goguardian') {
      overlay.style.background = 'linear-gradient(180deg, #545454 0%, #303030 100%)';
      overlay.style.display = 'flex';
      overlay.style.alignItems = 'center';
      overlay.style.justifyContent = 'center';
      overlay.style.fontFamily = "'Roboto','Segoe UI',system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="text-align:center;padding:32px 24px;max-width:600px;">
          <h1 style="margin:0 0 14px;font-size:48px;font-weight:700;letter-spacing:-0.01em;color:#27b5e8;">Restricted</h1>
          <p style="margin:0 0 38px;font-size:19px;font-weight:400;color:#e5e7eb;">This website has been blocked by your administrator.</p>
          <div style="display:inline-flex;align-items:center;justify-content:center;filter:drop-shadow(0 12px 24px rgba(0,0,0,.35));">
            <svg width="132" height="162" viewBox="0 0 132 162" aria-hidden="true">
              <path d="M36 66V44c0-16.6 13.4-30 30-30s30 13.4 30 30v22" fill="none" stroke="#9aa0a6" stroke-width="14" stroke-linecap="round"/>
              <rect x="14" y="64" width="104" height="86" rx="14" fill="#27b5e8"/>
              <path d="M66 84l24 10v16c0 14.5-10.2 26.8-24 31-13.8-4.2-24-16.5-24-31V94l24-10z" fill="#ffffff"/>
              <path d="M66 90l18 7.5V110c0 10.8-7.4 20.1-18 23.6-10.6-3.5-18-12.8-18-23.6V97.5L66 90z" fill="#1888b8"/>
            </svg>
          </div>
        </div>`;
      return;
    }

    if (key === 'securly') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#1e293b';
      overlay.style.fontFamily = "'Inter','Segoe UI',system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="min-height:100%;display:flex;flex-direction:column;padding:22px 28px 36px;box-sizing:border-box;">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:24px;">
            <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
              <path d="M14 3L3 12h3v12h16V12h3L14 3z" fill="#2563eb"/>
              <rect x="11" y="16" width="6" height="8" fill="#ffffff"/>
            </svg>
            <span style="font-size:13px;font-weight:700;color:#64748b;">securly</span>
          </div>
          <div style="text-align:center;max-width:680px;margin:0 auto 42px;">
            <h1 style="margin:0 0 8px;font-size:28px;font-weight:700;color:#111827;">Looks like this page isn't allowed</h1>
            <p style="margin:0;font-size:15px;color:#6b7280;">This page has been blocked by your school's filter policy</p>
          </div>
          <div style="max-width:780px;width:100%;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:36px;align-items:center;">
            <div style="display:flex;justify-content:center;">
              <svg width="250" height="220" viewBox="0 0 250 220" aria-hidden="true">
                <path d="M40 120c-10-46 28-88 84-92 58-4 102 30 96 82-5 44-42 78-96 80-48 2-74-24-84-70z" fill="#b4efe6"/>
                <ellipse cx="122" cy="186" rx="68" ry="10" fill="#7cd8cb"/>
                <path d="M120 34l32 58H88l32-58z" fill="#0066e6"/>
                <circle cx="120" cy="98" r="24" fill="#fde2c8"/>
                <path d="M96 104c4 22 44 22 48 0-8 10-40 10-48 0z" fill="#ffffff"/>
                <path d="M92 124h56l8 50H84l8-50z" fill="#1d4ed8"/>
                <path d="M48 164c20 0 28-14 44-14" fill="none" stroke="#1e293b" stroke-width="5" stroke-linecap="round"/>
                <rect x="34" y="156" width="16" height="14" rx="2" fill="#334155"/>
              </svg>
            </div>
            <div>
              <h2 style="margin:0 0 14px;font-size:15px;font-weight:700;color:#111827;">Blocking details</h2>
              <div style="font-size:13px;line-height:1.9;color:#374151;margin-bottom:20px;">
                <div><strong>URL:</strong> ${safeHost}</div>
                <div><strong>Reason:</strong> Blocked by Category</div>
                <div><strong>Category:</strong> Games</div>
                <div><strong>Policy:</strong> District Student Policy</div>
                <div><strong>Filtering method:</strong> Securly Filter</div>
              </div>
              <button type="button" style="border:0;border-radius:999px;background:#0066e6;color:#ffffff;font-size:13px;font-weight:600;padding:10px 22px;cursor:default;">Ask for permission</button>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'lightspeed') {
      overlay.style.background = '#2e3238';
      overlay.style.color = '#ffffff';
      overlay.style.display = 'flex';
      overlay.style.flexDirection = 'column';
      overlay.style.justifyContent = 'center';
      overlay.style.fontFamily = "'Segoe UI',Roboto,system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="text-align:center;padding:24px 0 18px;">
          <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true" style="margin-bottom:10px;">
            <circle cx="32" cy="36" r="24" fill="none" stroke="#0077c8" stroke-width="2.5"/>
            <circle cx="32" cy="28" r="8" fill="none" stroke="#0077c8" stroke-width="2.5"/>
            <path d="M17 51c3-8 10-12 15-12s12 4 15 12" fill="none" stroke="#0077c8" stroke-width="2.5" stroke-linecap="round"/>
            <rect x="47" y="16" width="13" height="11" rx="2" fill="none" stroke="#0077c8" stroke-width="2.2"/>
            <path d="M50 16v-3.5a3.5 3.5 0 017 0V16" fill="none" stroke="#0077c8" stroke-width="2.2"/>
          </svg>
          <div style="font-size:20px;font-weight:500;color:#e5e7eb;">District Network Filter</div>
        </div>
        <div style="width:100%;background:#0077c8;padding:34px 20px;text-align:center;box-sizing:border-box;">
          <div style="font-size:15px;color:#e0f2fe;margin-bottom:6px;">Oops,</div>
          <div style="font-size:32px;font-weight:500;color:#ffffff;margin-bottom:8px;word-break:break-word;">${safeHost}</div>
          <div style="font-size:15px;color:#e0f2fe;">is not available because of inappropriate content.</div>
        </div>
        <div style="text-align:center;padding:26px 20px;font-size:13px;color:#9ca3af;">
          Lightspeed Systems Filter · Policy Enforcement Active
        </div>`;
      return;
    }

    if (key === 'blocksi') {
      overlay.style.background = '#f8fafc';
      overlay.style.color = '#1e293b';
      overlay.style.fontFamily = "'Inter','Segoe UI',system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="min-height:100%;display:flex;flex-direction:column;">
          <div style="background:#e54837;color:#ffffff;padding:14px 24px;display:flex;align-items:center;gap:10px;font-size:18px;font-weight:600;">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="#ffffff" stroke-width="2.2"/>
              <path d="M6 18L18 6" stroke="#ffffff" stroke-width="2.2"/>
            </svg>
            <span>Blocksi Web Filter</span>
          </div>
          <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:28px 20px;">
            <div style="width:min(540px,100%);background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:30px;box-shadow:0 6px 22px rgba(15,23,42,.06);text-align:center;">
              <h1 style="margin:0 0 10px;font-size:24px;font-weight:700;color:#111827;">This page is blocked</h1>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#475569;">Access to <strong>${safeHost}</strong> has been blocked by your school's Blocksi administrator policy.</p>
              <div style="text-align:left;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;font-size:13px;color:#334155;line-height:1.75;margin-bottom:20px;">
                <div><strong>URL:</strong> ${safeHref}</div>
                <div><strong>Category:</strong> Filtered / Games</div>
                <div><strong>Policy:</strong> Managed Education Policy</div>
              </div>
              <button type="button" style="border:1px solid #2563eb;border-radius:999px;background:#eff6ff;color:#2563eb;font-size:13px;font-weight:600;padding:9px 22px;cursor:default;">Request Access</button>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'fortinet') {
      overlay.style.background = '#000000';
      overlay.style.color = '#ffffff';
      overlay.style.fontFamily = "'Segoe UI',Arial,Helvetica,sans-serif";
      overlay.innerHTML = `
        <div style="min-height:100%;display:flex;flex-direction:column;background:#000000;">
          <div style="background:#ffffff;padding:14px 28px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;">
            <div style="display:flex;align-items:center;gap:4px;font-family:Arial,sans-serif;font-weight:900;font-size:28px;letter-spacing:2px;color:#111827;">
              <span>FORTI</span>
              <span style="display:inline-grid;grid-template-columns:repeat(3,6px);gap:2px;margin:0 2px;" aria-hidden="true">
                <span style="height:6px;background:transparent;"></span><span style="height:6px;background:#d92323;"></span><span style="height:6px;background:transparent;"></span>
                <span style="height:6px;background:#d92323;"></span><span style="height:6px;background:transparent;"></span><span style="height:6px;background:#d92323;"></span>
                <span style="height:6px;background:transparent;"></span><span style="height:6px;background:#d92323;"></span><span style="height:6px;background:transparent;"></span>
              </span>
              <span>NET</span>
            </div>
            <div style="display:flex;height:44px;border:1px solid #e5e7eb;" aria-hidden="true">
              <div style="width:44px;background:#d92323;"></div>
              <div style="width:44px;background:#48a9a6;"></div>
              <div style="width:44px;background:#1e3a5f;"></div>
            </div>
          </div>
          <div style="height:6px;background:#d92323;"></div>
          <div style="flex:1;padding:34px 38px;max-width:860px;font-size:15px;line-height:1.6;">
            <div style="font-size:20px;font-weight:700;margin-bottom:26px;color:#e5e7eb;">FortiGuard Intrusion Prevention - Access Blocked</div>
            <h1 style="margin:0 0 14px;font-size:28px;font-weight:700;color:#ffffff;">Web Page Blocked</h1>
            <p style="margin:0 0 22px;color:#d1d5db;">You have tried to access a web page that is in violation of your Internet usage policy.</p>
            <table style="border-collapse:collapse;color:#e5e7eb;font-size:14px;margin-bottom:24px;">
              <tr><td style="padding:4px 20px 4px 0;font-weight:700;">Category</td><td style="padding:4px 0;">Games / Unrated</td></tr>
              <tr><td style="padding:4px 20px 4px 0;font-weight:700;">URL</td><td style="padding:4px 0;word-break:break-all;">${safeHref}</td></tr>
            </table>
            <p style="margin:0;color:#d1d5db;">To have the rating of this web page re-evaluated <span style="color:#60a5fa;text-decoration:underline;">please click here</span>.</p>
          </div>
        </div>`;
      return;
    }

    if (key === 'cisco') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#334155';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:680px;margin:52px auto;padding:0 24px;text-align:center;">
          <div style="display:inline-flex;align-items:center;gap:10px;margin-bottom:14px;">
            <svg width="36" height="22" viewBox="0 0 36 22" aria-hidden="true">
              <rect x="2" y="9" width="3" height="6" rx="1.5" fill="#049fd9"/>
              <rect x="7" y="5" width="3" height="12" rx="1.5" fill="#049fd9"/>
              <rect x="12" y="2" width="3" height="17" rx="1.5" fill="#049fd9"/>
              <rect x="17" y="5" width="3" height="12" rx="1.5" fill="#049fd9"/>
              <rect x="22" y="9" width="3" height="6" rx="1.5" fill="#049fd9"/>
              <rect x="27" y="5" width="3" height="12" rx="1.5" fill="#049fd9"/>
              <rect x="32" y="9" width="3" height="6" rx="1.5" fill="#049fd9"/>
            </svg>
            <span style="font-size:22px;font-weight:400;color:#049fd9;">Umbrella</span>
          </div>
          <div style="height:1px;background:#e2e8f0;margin-bottom:28px;"></div>
          <div style="background:#f7f7f7;border:1px solid #e2e2e2;border-radius:6px;padding:30px 26px;">
            <svg width="46" height="42" viewBox="0 0 46 42" aria-hidden="true" style="margin-bottom:14px;">
              <path d="M23 3L3 39h40L23 3z" fill="#f5b800"/>
              <rect x="21.5" y="15" width="3" height="12" fill="#ffffff"/>
              <circle cx="23" cy="32" r="2" fill="#ffffff"/>
            </svg>
            <h1 style="margin:0 0 18px;font-size:19px;font-weight:600;color:#333333;">This site is blocked due to content filtering.</h1>
            <div style="background:#ffffff;border:1px solid #d1d5db;border-radius:3px;padding:10px 14px;font-size:15px;color:#111827;max-width:440px;margin:0 auto 18px;word-break:break-word;">${safeHost}</div>
            <p style="margin:0;font-size:13px;color:#666666;">If you think this shouldn't be blocked, please contact your network administrator.</p>
          </div>
        </div>`;
      return;
    }

    if (key === 'paloalto') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = "'Segoe UI',Tahoma,Arial,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:680px;margin:48px auto;padding:24px 28px;border:1px solid #d4d4d4;background:#ffffff;">
          <h1 style="margin:0 0 14px;font-size:24px;font-weight:700;color:#1c5f94;">Web Page Blocked</h1>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#111827;">Access to the web page you were trying to visit has been blocked in accordance with company policy. Please contact your system administrator if you believe this is in error.</p>
          <div style="font-size:14px;line-height:2;color:#1c5f94;">
            <div><strong>User:</strong> student</div>
            <div><strong>URL:</strong> <span style="color:#111827;word-break:break-all;">${safeHref}</span></div>
            <div><strong>Category:</strong> <span style="color:#111827;">games</span></div>
          </div>
        </div>`;
      return;
    }

    if (key === 'sonicwall') {
      overlay.style.background = '#efefef';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = 'Arial,Verdana,Helvetica,sans-serif';
      overlay.innerHTML = `
        <div style="background:#011b4a;color:#ffffff;padding:12px 24px;display:flex;align-items:center;gap:14px;">
          <span style="font-size:18px;font-weight:800;letter-spacing:1px;">SONICWALL</span>
          <span style="opacity:.45;">|</span>
          <span style="font-size:14px;">Network Security Appliance</span>
        </div>
        <div style="max-width:560px;margin:36px auto;background:#ffffff;border:1px solid #cccccc;box-shadow:0 2px 6px rgba(0,0,0,.08);">
          <div style="background:#f3f3f3;border-bottom:1px solid #dddddd;padding:14px 18px;display:flex;align-items:center;gap:14px;">
            <svg width="30" height="28" viewBox="0 0 30 28" aria-hidden="true">
              <path d="M15 2L2 26h26L15 2z" fill="#facc15" stroke="#854d0e" stroke-width="1.5"/>
              <rect x="14" y="10" width="2" height="8" fill="#111827"/>
              <circle cx="15" cy="21.5" r="1.4" fill="#111827"/>
            </svg>
            <div style="font-size:15px;color:#111827;">This site has been blocked by the network administrator.</div>
          </div>
          <div style="padding:22px 24px;text-align:center;font-size:13px;line-height:1.9;">
            <div><strong>URL:</strong> ${safeHref}</div>
            <div><strong>Block reason:</strong> Forbidden Category "Games"</div>
            <div style="margin-top:12px;color:#374151;">If you believe the below web site is rated incorrectly click <span style="color:#1d4ed8;text-decoration:underline;">here</span></div>
          </div>
        </div>`;
      return;
    }

    if (key === 'sophos') {
      overlay.style.background = '#f3f4f6';
      overlay.style.color = '#1f2937';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:640px;margin:48px auto;background:#ffffff;border:1px solid #e5e7eb;box-shadow:0 4px 14px rgba(0,0,0,.08);">
          <div style="background:#f26d21;color:#ffffff;padding:24px 28px;display:flex;align-items:center;justify-content:center;gap:14px;">
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="16" fill="none" stroke="#ffffff" stroke-width="4"/>
              <path d="M9 31L31 9" stroke="#ffffff" stroke-width="4"/>
            </svg>
            <span style="font-size:32px;font-weight:500;">Website Blocked</span>
          </div>
          <div style="padding:30px 36px 26px;text-align:center;">
            <div style="font-size:11px;font-weight:700;letter-spacing:.08em;color:#9ca3af;margin-bottom:4px;">WEBSITE</div>
            <div style="font-size:20px;font-weight:600;color:#111827;margin-bottom:20px;">${safeHost}</div>
            <p style="margin:0 0 26px;font-size:14px;line-height:1.6;color:#6b7280;text-align:left;">To keep you secure online, access is blocked to websites categorized as Restricted. This setting can be changed in the Sophos Dashboard.</p>
            <button type="button" style="border:0;border-radius:5px;background:#6ea862;color:#ffffff;font-size:14px;font-weight:600;padding:11px 28px;cursor:default;">Return to Previous Page</button>
          </div>
        </div>
        <div style="text-align:center;font-size:24px;font-weight:800;letter-spacing:2px;color:#0072c6;margin-top:14px;">SOPHOS</div>`;
      return;
    }

    if (key === 'contentkeeper') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:680px;margin:40px auto;padding:0 24px;">
          <div style="text-align:center;font-size:24px;font-weight:700;color:#1f2937;margin-bottom:20px;">District Internet Filter</div>
          <div style="background:#84c5bd;color:#0f172a;text-align:center;font-size:20px;font-weight:700;letter-spacing:1px;padding:7px 14px;border-radius:3px;box-shadow:0 3px 6px rgba(0,0,0,.18);margin-bottom:22px;">RESTRICTED</div>
          <p style="margin:0 0 16px;font-size:14px;color:#111827;">You have been restricted by the district's internet filter policy.</p>
          <div style="font-size:14px;line-height:1.65;color:#111827;margin-bottom:18px;">
            <div><span style="color:#4b5563;">URL:</span> <strong>${safeHref}</strong></div>
            <div><span style="color:#4b5563;">URL Categories:</span> <strong>Games (Global)</strong></div>
            <div><span style="color:#4b5563;">Policy:</span> <strong>Policy=default</strong></div>
            <div><span style="color:#4b5563;">User:</span> <strong>student</strong></div>
            <div><span style="color:#4b5563;">Timestamp:</span> <strong>${safeTs}</strong></div>
          </div>
          <div style="text-align:center;margin-bottom:16px;">
            <button type="button" style="border:1px solid #9ca3af;border-radius:3px;background:#efefef;color:#111827;font-size:13px;padding:4px 12px;cursor:default;">Login</button>
          </div>
          <hr style="border:0;border-top:1px solid #1f2937;margin:14px 0 18px;"/>
          <div style="text-align:center;color:#84c5bd;font-weight:700;font-size:14px;margin-bottom:6px;">Acceptable Use Policy</div>
          <p style="margin:0 0 18px;font-size:13px;line-height:1.5;color:#111827;">The site you have requested has been blocked because it does not comply with the filtering requirements as described by the <u>Children's Internet Protection Act (CIPA)</u>.</p>
          <div style="height:26px;background:#84c5bd;border-radius:3px;box-shadow:0 3px 6px rgba(0,0,0,.16);"></div>
        </div>`;
      return;
    }

    if (key === 'smoothwall') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = 'Arial,Helvetica,sans-serif';
      overlay.innerHTML = `
        <div style="max-width:600px;margin:28px auto;padding:24px 28px;border:1px solid #93c5fd;">
          <div style="font-size:40px;font-weight:400;letter-spacing:-1px;margin-bottom:18px;">
            <span style="color:#0a3e6b;">smooth</span><span style="color:#2a83c8;">wall</span><sup style="font-size:12px;color:#2a83c8;">®</sup>
          </div>
          <div style="text-align:center;font-weight:700;font-size:15px;line-height:1.45;margin-bottom:22px;">
            This content has been blocked because it does not comply with the acceptable usage policy.<br/>
            <span style="font-size:13px;">The request was logged.</span>
          </div>
          <div style="position:relative;padding:12px 18px;background:radial-gradient(circle at center,rgba(203,213,225,.32),transparent 70%);border-radius:8px;font-size:13px;line-height:1.65;margin-bottom:20px;">
            <div><strong>Category</strong><div style="padding-left:36px;color:#1e3a8a;">Games, Entertainment</div></div>
            <div><strong>Group</strong><div style="padding-left:36px;color:#1e3a8a;">Student Devices</div></div>
            <div><strong>Reason</strong><div style="padding-left:36px;color:#1e3a8a;">Content blocked: Content filtering</div></div>
            <div><strong>URL</strong><div style="padding-left:36px;color:#1e3a8a;word-break:break-all;">${safeHref}</div></div>
          </div>
          <div style="background:#f8fafc;border:1px solid #dbeafe;padding:10px;text-align:center;font-size:12px;">
            <strong>Administrator bypass:</strong>
            <div style="margin-top:8px;display:flex;justify-content:center;gap:8px;">
              <span style="border:1px solid #94a3b8;border-radius:3px;padding:2px 8px;background:#ffffff;">5 minutes</span>
              <span style="border:1px solid #94a3b8;border-radius:3px;padding:2px 8px;background:#ffffff;">30 minutes</span>
              <span style="border:1px solid #94a3b8;border-radius:3px;padding:2px 8px;background:#ffffff;">1 hour</span>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'iboss') {
      overlay.style.background = '#f2f2f2';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.innerHTML = `
        <div style="min-height:100%;display:flex;flex-direction:column;">
          <div style="background:#ffffff;padding:18px 28px;border-bottom:1px solid #e5e7eb;text-align:center;">
            <div style="display:inline-flex;align-items:center;font-size:32px;font-weight:800;letter-spacing:-1px;color:#000000;">
              <span>ib</span>
              <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true" style="margin:0 1px;">
                <path d="M9 6.8A10 10 0 1019 6.8" fill="none" stroke="#5c913b" stroke-width="4" stroke-linecap="round"/>
                <line x1="14" y1="3" x2="14" y2="14" stroke="#5c913b" stroke-width="4" stroke-linecap="round"/>
              </svg>
              <span>ss</span>
            </div>
            <div style="font-size:10px;letter-spacing:4px;color:#374151;margin-top:2px;">CYBERSECURITY</div>
          </div>
          <div style="flex:1;max-width:740px;width:100%;margin:42px auto;padding:0 24px;display:flex;align-items:flex-start;gap:42px;flex-wrap:wrap;">
            <svg width="168" height="152" viewBox="0 0 168 152" aria-hidden="true">
              <path d="M84 14L14 138h140L84 14z" fill="none" stroke="#b3b3b3" stroke-width="18" stroke-linejoin="round"/>
              <rect x="77" y="54" width="14" height="42" rx="6" fill="#b3b3b3"/>
              <circle cx="84" cy="114" r="8" fill="#b3b3b3"/>
            </svg>
            <div style="padding-top:14px;">
              <h1 style="margin:0 0 10px;font-size:22px;font-weight:500;color:#111827;">Page Blocked</h1>
              <p style="margin:0 0 16px;font-size:13px;color:#374151;">Access to the requested site has been restricted.</p>
              <div style="font-size:13px;color:#111827;"><strong>Block Reason:</strong> <span style="color:#1d4ed8;text-decoration:underline;">Content Filter Policy</span></div>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'zscaler') {
      overlay.style.background = '#f5f5f5';
      overlay.style.color = '#1f2937';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.style.display = 'flex';
      overlay.style.alignItems = 'center';
      overlay.style.justifyContent = 'center';
      overlay.style.padding = '24px';
      overlay.innerHTML = `
        <div style="width:min(660px,100%);background:#ffffff;border:2px solid #ef4444;border-radius:10px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.08);">
          <div style="padding:14px 20px;border-bottom:1px solid #f1f5f9;display:flex;align-items:center;gap:10px;color:#ef4444;font-size:18px;font-weight:500;">
            <span>⊘</span><span>Sorry, you don't have permission to visit this site.</span>
          </div>
          <div style="padding:24px 26px 18px;font-size:14px;line-height:1.6;">
            <div style="text-align:center;font-size:22px;font-weight:700;color:#1f2937;margin-bottom:20px;">Internet Access Notification</div>
            <p style="text-align:center;font-weight:700;margin:0 0 16px;">Access to this site is blocked due to company policy.</p>
            <p style="margin:0 0 14px;"><strong>Note: Contact IT if you have any questions or concerns regarding this policy.</strong></p>
            <div style="margin-bottom:6px;">Not allowed to browse <strong>Games</strong> category</div>
            <div style="margin-bottom:18px;">You tried to visit: <span style="color:#0284c7;word-break:break-all;">${safeHref}</span></div>
            <div style="border-top:1px solid #e5e7eb;padding-top:14px;">
              <div style="color:#0284c7;font-size:13px;margin-bottom:10px;">If you believe you received this message in error, please contact your administrator.</div>
              <button type="button" style="border:0;border-radius:5px;background:#0088cc;color:#ffffff;font-size:14px;padding:8px 20px;cursor:default;">Continue</button>
            </div>
          </div>
          <div style="background:#f3f4f6;padding:10px 26px;font-size:12px;color:#6b7280;">Need help? Contact your local network support team.</div>
        </div>`;
      return;
    }

    if (key === 'barracuda') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#111827';
      overlay.style.fontFamily = "'Segoe UI',Arial,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:740px;margin:28px auto;padding:0 20px;">
          <div style="margin-bottom:12px;">
            <div style="font-size:22px;font-weight:900;font-style:italic;color:#0072bc;letter-spacing:-0.5px;">BARRACUDA <span style="font-style:normal;font-size:11px;color:#111827;letter-spacing:2px;">NETWORKS</span></div>
            <div style="font-size:16px;font-weight:800;font-style:italic;color:#00529b;">WEB FILTER</div>
          </div>
          <div style="border-top:3px solid #00529b;border-left:1px solid #93c5fd;border-right:1px solid #93c5fd;border-bottom:1px solid #93c5fd;background:#e6f2fc;padding:18px 22px;">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px;">
              <div></div>
              <h1 style="margin:0;font-size:22px;font-weight:700;color:#111827;">Access Denied</h1>
              <div style="text-align:right;">
                <button type="button" style="border:1px solid #2563eb;border-radius:2px;background:#4a89c8;color:#ffffff;font-size:12px;font-weight:600;padding:5px 12px;cursor:default;">Cancel/Go back</button>
              </div>
            </div>
            <div style="background:#eef7fe;border:1px solid #7aa6cc;border-radius:6px;padding:14px 16px;font-size:14px;line-height:1.55;margin-bottom:16px;">
              <div>The link you are accessing has been blocked by the Barracuda Web Filter because it contains content belonging to the category of: Games</div>
              <div style="margin-top:12px;">If you believe this is an error or need to access this link please contact your administrator.</div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:14px;">
              <div style="word-break:break-all;">URL: ${safeHref}</div>
              <select disabled style="padding:3px 8px;border:1px solid #94a3b8;background:#ffffff;color:#111827;"><option>English</option></select>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'lanschool' || key === 'impero' || key === 'aristotle') {
      const palette = {
        lanschool: { bar: '#007c89', bg: '#f8fafc', heading: 'Web Limiting Active', sub: 'LanSchool Classroom Management' },
        impero: { bar: '#2e3192', bg: '#eef2ff', heading: 'Website Blocked', sub: 'Impero Education Pro' },
        aristotle: { bar: '#0f766e', bg: '#f8fafc', heading: 'Access Restricted', sub: 'AristotleK12 Student Filter' }
      }[key];
      overlay.style.background = palette.bg;
      overlay.style.color = '#0f172a';
      overlay.style.fontFamily = "'Segoe UI',system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="min-height:100%;display:flex;flex-direction:column;">
          <div style="background:${palette.bar};color:#ffffff;padding:16px 26px;font-size:17px;font-weight:700;">${escapeHtml(palette.sub)}</div>
          <div style="flex:1;display:flex;align-items:center;justify-content:center;padding:28px 20px;">
            <div style="width:min(540px,100%);background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;padding:30px;box-shadow:0 6px 20px rgba(15,23,42,.07);">
              <h1 style="margin:0 0 12px;font-size:24px;font-weight:700;color:#0f172a;">${escapeHtml(palette.heading)}</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#475569;">${escapeHtml(tpl.body)}</p>
              <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;font-size:13px;color:#334155;line-height:1.7;">
                <div><strong>Site:</strong> ${safeHost}</div>
                <div><strong>Status:</strong> ${escapeHtml(tpl.code)}</div>
              </div>
            </div>
          </div>
        </div>`;
      return;
    }

    if (key === 'chrome_blocked') {
      overlay.style.background = '#ffffff';
      overlay.style.color = '#202124';
      overlay.style.fontFamily = "'Segoe UI',Roboto,system-ui,sans-serif";
      overlay.innerHTML = `
        <div style="max-width:600px;margin:12vh auto 0;padding:0 24px;">
          <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true" style="margin-bottom:22px;">
            <path d="M12 6h16l10 10v26H12V6z" fill="none" stroke="#5f6368" stroke-width="2.5"/>
            <path d="M28 6v10h10" fill="none" stroke="#5f6368" stroke-width="2.5"/>
            <circle cx="20" cy="24" r="1.8" fill="#5f6368"/>
            <circle cx="30" cy="24" r="1.8" fill="#5f6368"/>
            <path d="M19 33c3-3 9-3 12 0" fill="none" stroke="#5f6368" stroke-width="2.5" stroke-linecap="round"/>
          </svg>
          <h1 style="margin:0 0 16px;font-size:24px;font-weight:500;color:#202124;">${safeHost} is blocked</h1>
          <p style="margin:0 0 10px;font-size:15px;color:#5f6368;">The person who set up this computer has chosen to block this site.</p>
          <p style="margin:0 0 14px;font-size:15px;color:#5f6368;">Try contacting the system admin.</p>
          <div style="font-size:12px;color:#5f6368;letter-spacing:.02em;margin-bottom:26px;">ERR_BLOCKED_BY_ADMINISTRATOR</div>
          <button type="button" style="border:1px solid #dadce0;border-radius:4px;background:#ffffff;color:#1a73e8;font-size:13px;font-weight:500;padding:8px 18px;cursor:default;">Hide details</button>
        </div>`;
      return;
    }

    // generic_404
    overlay.style.background = '#ffffff';
    overlay.style.color = '#222222';
    overlay.style.fontFamily = 'arial,sans-serif';
    overlay.innerHTML = `
      <div style="max-width:580px;margin:10% auto 0;padding:30px 24px;">
        <p style="margin:0 0 14px;font-size:16px;"><strong style="font-size:22px;">404.</strong> <ins style="color:#777777;text-decoration:none;">That’s an error.</ins></p>
        <p style="margin:0;font-size:15px;line-height:1.5;">The requested URL <code style="font-family:monospace;">${safePath}</code> was not found on this server. <ins style="color:#777777;text-decoration:none;">That’s all we know.</ins></p>
      </div>`;
  }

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
    if (savedDocumentTitle !== null) {
      try { document.title = savedDocumentTitle; } catch (_) {}
      savedDocumentTitle = null;
    }
    if (document.body) document.body.style.overflow = '';
  }

  function showDecoy(templateId) {
    dismissDecoy();
    const key = Object.prototype.hasOwnProperty.call(DECOY_TEMPLATES, templateId) ? templateId : 'goguardian';
    const tpl = DECOY_TEMPLATES[key];
    muteMedia();

    try {
      if (savedDocumentTitle === null) savedDocumentTitle = document.title;
    } catch (_) {}

    const overlay = document.createElement('div');
    overlay.id = 'cosmic-panic-decoy';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', tpl.title);
    renderDecoyContent(overlay, key, tpl);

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
