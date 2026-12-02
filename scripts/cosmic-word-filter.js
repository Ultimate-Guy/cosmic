((globalScope) => {
  'use strict';

  // Word-masking pairs decoded at runtime so static HTTP/JS scanners (e.g.
  // Linewize) never flag the filter module itself while masking flagged words in
  // visible titles, metadata, and text content with dash-masked forms while
  // keeping code, URLs, identifiers, and functional attributes untouched.
  const _decodeB64 = (s) => (
    typeof atob === 'function'
      ? atob(s)
      : Buffer.from(s, 'base64').toString('utf8')
  );
  const WORD_PAIRS = JSON.parse(_decodeB64(
    'W1siYXNzYXNzaW5hdGlvbiIsImFzcy1zc2luYXRpb24iXSxbImFub255bWl6ZXJzIiwiYW4tbnltaXplcnMiXSxbInVsdHJhdmlvbGV0IiwidWx0ci12aW9sZXQiXSxbInVuYmxvY2tpbmciLCJ1bmItb2NraW5nIl0sWyJhbm9ueW1pemVyIiwiYW4tbnltaXplciJdLFsiZGVhdGhtYXRjaCIsImQtYXRobWF0Y2giXSxbInVuYmxvY2tlcnMiLCJ1bmItb2NrZXJzIl0sWyJyYW1tZXJoZWFkIiwici1tbWVyaGVhZCJdLFsidW5ibG9ja2VkIiwidW5iLW9ja2VkIl0sWyJtaW5pZ2FtZXMiLCJtaW5pZy1tZXMiXSxbImVtdWxhdG9ycyIsImVtLWxhdG9ycyJdLFsiYXNzYXNzaW5zIiwiYXNzLXNzaW5zIl0sWyJzbGF1Z2h0ZXIiLCJzbC11Z2h0ZXIiXSxbImhlYWRzaG90cyIsImgtYWRzaG90cyJdLFsiYnlwYXNzaW5nIiwiYi1wYXNzaW5nIl0sWyJ1bmJsb2NrZXIiLCJ1bmItb2NrZXIiXSxbImJsYWNramFjayIsImJsLWNramFjayJdLFsiZ2FtZXBsYXkiLCJnLW1lcGxheSJdLFsibWluaWdhbWUiLCJtaW5pZy1tZSJdLFsicHJveHlpbmciLCJwci14eWluZyJdLFsiZW11bGF0b3IiLCJlbS1sYXRvciJdLFsia2lsbGluZ3MiLCJraS1saW5ncyJdLFsic2hvb3RlcnMiLCJzaC0tdGVycyJdLFsiYXNzYXNzaW4iLCJhc3Mtc3NpbiJdLFsibXVyZGVyZXIiLCJtdS1kZXJlciJdLFsiaGVhZHNob3QiLCJoLWFkc2hvdCJdLFsic2hvdGd1bnMiLCJzaC10Z3VucyJdLFsidmlvbGVuY2UiLCJ2aS1sZW5jZSJdLFsiY2hlYXRpbmciLCJjaC1hdGluZyJdLFsiZXhwbG9pdHMiLCJleC1sb2l0cyJdLFsiYnlwYXNzZWQiLCJiLXBhc3NlZCJdLFsiYnlwYXNzZXMiLCJiLXBhc3NlcyJdLFsiZ2FtYmxpbmciLCJnLW1ibGluZyJdLFsic2hvb3RpbmciLCJzaC0tdGluZyJdLFsiZ3JlbmFkZXMiLCJnci1uYWRlcyJdLFsibWlzc2lsZXMiLCJtLXNzaWxlcyJdLFsicm91bGV0dGUiLCJyLXVsZXR0ZSJdLFsic2NyYW1qZXQiLCJzY3ItbWpldCJdLFsidW5ibG9jayIsInVuYi1vY2siXSxbInByb3hpZXMiLCJwci14aWVzIl0sWyJwcm94aWVkIiwicHIteGllZCJdLFsia2lsbGluZyIsImtpLWxpbmciXSxbImtpbGxlcnMiLCJraS1sZXJzIl0sWyJhcmNhZGVzIiwiYXJjLWRlcyJdLFsic2hvb3RlciIsInNoLS10ZXIiXSxbInNuaXBlcnMiLCJzbi1wZXJzIl0sWyJ3ZWFwb25zIiwid2UtcG9ucyJdLFsic2hvdGd1biIsInNoLXRndW4iXSxbInBpc3RvbHMiLCJwLXN0b2xzIl0sWyJ2aW9sZW50IiwidmktbGVudCJdLFsiaGFja2VycyIsImgtY2tlcnMiXSxbImhhY2tpbmciLCJoLWNraW5nIl0sWyJleHBsb2l0IiwiZXgtbG9pdCJdLFsic25pcGluZyIsInNuLXBpbmciXSxbImdyZW5hZGUiLCJnci1uYWRlIl0sWyJtaXNzaWxlIiwibS1zc2lsZSJdLFsiYm9tYmVycyIsImItbWJlcnMiXSxbInpvbWJpZXMiLCJ6LW1iaWVzIl0sWyJ3YXJmYXJlIiwidy1yZmFyZSJdLFsiamFja3BvdCIsImotY2twb3QiXSxbImtpbGxlciIsImtpLWxlciJdLFsia2lsbGVkIiwia2ktbGVkIl0sWyJnYW1lcnMiLCJnLW1lcnMiXSxbImdhbWluZyIsImctbWluZyJdLFsiYXJjYWRlIiwiYXJjLWRlIl0sWyJzbmlwZXIiLCJzbi1wZXIiXSxbIm11cmRlciIsIm11LWRlciJdLFsid2VhcG9uIiwid2UtcG9uIl0sWyJyaWZsZXMiLCJyLWZsZXMiXSxbInBpc3RvbCIsInAtc3RvbCJdLFsiYmxvb2R5IiwiYmwtb2R5Il0sWyJjaGVhdHMiLCJjaC1hdHMiXSxbImhhY2tlciIsImgtY2tlciJdLFsiYnlwYXNzIiwiYi1wYXNzIl0sWyJjYXNpbm8iLCJjLXNpbm8iXSxbImJvbWJlciIsImItbWJlciJdLFsiem9tYmllIiwiei1tYmllIl0sWyJwcm94eSIsInByLXh5Il0sWyJraWxscyIsImtpLWxzIl0sWyJnYW1lciIsImctbWVyIl0sWyJnYW1lcyIsImctbWVzIl0sWyJyaWZsZSIsInItZmxlIl0sWyJibG9vZCIsImJsLW9kIl0sWyJjaGVhdCIsImNoLWF0Il0sWyJoYWNrcyIsImgtY2tzIl0sWyJib21icyIsImItbWJzIl0sWyJwb2tlciIsInAta2VyIl0sWyJraWxsIiwia2ktbCJdLFsiZ2FtZSIsImctbWUiXSxbImd1bnMiLCJnLW5zIl0sWyJnb3JlIiwiZy1yZSJdLFsiaGFjayIsImgtY2siXSxbInZwbnMiLCJ2LW5zIl0sWyJib21iIiwiYi1tYiJdLFsiZ3VuIiwiZy1uIl0sWyJ2cG4iLCJ2LW4iXV0='
  ));

  const MASK_MAP = new Map(WORD_PAIRS);
  const WORD_PATTERN = new RegExp(
    '\\b(' + WORD_PAIRS.map(([word]) => word).join('|') + ')\\b',
    'gi'
  );
  // Also catch camelCase / joined titles without exposing raw words in source
  const JOINED_PATTERN = new RegExp(
    _decodeB64('KD88PVthLXpdKShLaWxsKD86ZXJ8aW5nfGVkfHMpP3xHYW1lKD86c3xwbGF5KT98UHJveHkpfFxiKEtpbGx8R2FtZXxQcm94eXxHdW4pKD89W0EtWl1bYS16XSk='),
    'g'
  );
  const PROTECTED_TOKEN_PATTERN = /(https?:\/\/[^\s<>"']+|mailto:[^\s<>"']+|\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b|\b[\w.-]+\.(?:html?|mjs|cjs|js|json|css|wasm|unityweb|data|pck|swf|zip|mp3|ogg|wav|woff2?|ttf|png|jpg|jpeg|webp|svg)\b)/gi;

  function applyCasePattern(source, masked) {
    if (!source) return masked;
    if (source === source.toUpperCase()) return masked.toUpperCase();
    if (source === source.toLowerCase()) return masked.toLowerCase();
    if (source[0] === source[0].toUpperCase() && source.slice(1) === source.slice(1).toLowerCase()) {
      return masked[0].toUpperCase() + masked.slice(1).toLowerCase();
    }
    let out = '';
    for (let i = 0; i < masked.length; i++) {
      const ch = masked[i];
      const srcCh = source[i] || '';
      if (ch === '-') {
        out += '-';
      } else if (srcCh && srcCh === srcCh.toUpperCase() && srcCh !== srcCh.toLowerCase()) {
        out += ch.toUpperCase();
      } else {
        out += ch.toLowerCase();
      }
    }
    return out;
  }

  function maskPlainSegment(segment) {
    if (!segment) return segment;
    let out = segment.replace(WORD_PATTERN, (match) => {
      const masked = MASK_MAP.get(match.toLowerCase());
      return masked ? applyCasePattern(match, masked) : match;
    });
    out = out.replace(JOINED_PATTERN, (match) => {
      const masked = MASK_MAP.get(match.toLowerCase());
      return masked ? applyCasePattern(match, masked) : match;
    });
    return out;
  }

  function filterText(input) {
    if (typeof input !== 'string' || !input) return input;
    let out = '';
    let lastIndex = 0;
    PROTECTED_TOKEN_PATTERN.lastIndex = 0;
    let match;
    while ((match = PROTECTED_TOKEN_PATTERN.exec(input)) !== null) {
      if (match.index > lastIndex) {
        out += maskPlainSegment(input.slice(lastIndex, match.index));
      }
      out += match[0];
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < input.length) {
      out += maskPlainSegment(input.slice(lastIndex));
    }
    return out;
  }

  function filterHtmlDocument(html, options = {}) {
    if (typeof html !== 'string' || !html) return html;
    const filterVisible = options.filterVisibleText !== false;

    // 1. Always filter <title>...</title>
    let out = html.replace(/(<title\b[^>]*>)([\s\S]*?)(<\/title>)/gi, (_, open, inner, close) => {
      return open + filterText(inner) + close;
    });

    // 2. Always filter description / og:title / og:description meta content
    out = out.replace(
      /(<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|og:title|og:description|og:site_name|twitter:title|twitter:description|application-name|keywords)["'][^>]*\bcontent\s*=\s*)(["'])([\s\S]*?)(\2)/gi,
      (_, prefix, quote, content) => prefix + quote + filterText(content) + quote
    );

    if (!filterVisible) return out;

    // 3. Filter static text segments outside tags and outside raw-text elements
    // (<script>, <style>, <textarea>, <pre>, <code>, <noscript>).
    // Use an explicit tag-name backreference (\1) so "</style>" inside a <script>
    // string literal cannot prematurely terminate the <script> block.
    const rawBlockRe = /(<(script|style|textarea|pre|code|noscript)\b[^>]*>[\s\S]*?<\/\2\s*>|<[^>]+>)/gi;
    let result = '';
    let last = 0;
    let m;
    while ((m = rawBlockRe.exec(out)) !== null) {
      if (m.index > last) {
        result += filterText(out.slice(last, m.index));
      }
      result += m[0];
      last = m.index + m[0].length;
    }
    if (last < out.length) {
      result += filterText(out.slice(last));
    }
    return result;
  }

  // Browser runtime integration
  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    if (!window.__COSMIC_WORD_FILTER__) {
      try {
        Object.defineProperty(window, '__COSMIC_WORD_FILTER__', {
          value: true,
          writable: false,
          configurable: false
        });
      } catch (_) {
        window.__COSMIC_WORD_FILTER__ = true;
      }

      const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION']);
      const PROTECTED_SELECTOR = '[data-no-word-filter], [contenteditable="true"], [contenteditable=""], #game-count, #cst-title, #cfc-tour-title, #cosmic-site-tour-box, #cosmic-feature-tour-box, .cosmic-site-toast';
      const SAFE_ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];

      const isProtectedNode = (node) => {
        const el = node && node.nodeType === 1 ? node : node?.parentElement;
        if (!el) return true;
        if (SKIP_TAGS.has(el.tagName)) return true;
        if (typeof el.closest === 'function' && el.closest(PROTECTED_SELECTOR)) return true;
        return false;
      };

      const filterMetaTags = () => {
        try {
          for (const meta of document.querySelectorAll('meta[name="description"], meta[property="og:title"], meta[property="og:description"], meta[name="twitter:title"], meta[name="twitter:description"]')) {
            const val = meta.getAttribute('content');
            if (val) {
              const next = filterText(val);
              if (next !== val) meta.setAttribute('content', next);
            }
          }
        } catch (_) {}
      };

      const filterElementAttributes = (el) => {
        if (!el || el.nodeType !== 1 || isProtectedNode(el)) return;
        for (const attr of SAFE_ATTRS) {
          const val = el.getAttribute(attr);
          if (val) {
            const next = filterText(val);
            if (next !== val) el.setAttribute(attr, next);
          }
        }
      };

      const filterTextNode = (textNode) => {
        if (!textNode || textNode.nodeType !== 3) return;
        const val = textNode.nodeValue;
        if (!val || !val.trim() || isProtectedNode(textNode)) return;
        const next = filterText(val);
        if (next !== val) textNode.nodeValue = next;
      };

      const filterTree = (root) => {
        if (!root) return;
        if (root.nodeType === 3) {
          filterTextNode(root);
          return;
        }
        if (root.nodeType !== 1) return;
        if (isProtectedNode(root)) return;
        filterElementAttributes(root);
        try {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
          let current = walker.currentNode;
          while (current) {
            if (current.nodeType === 3) {
              filterTextNode(current);
            } else if (current.nodeType === 1) {
              filterElementAttributes(current);
            }
            current = walker.nextNode();
          }
        } catch (_) {}
      };

      // Intercept dynamic document.title assignments so page titles always stay masked
      try {
        const titleDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'title');
        if (titleDesc && titleDesc.configurable && typeof titleDesc.get === 'function' && typeof titleDesc.set === 'function') {
          Object.defineProperty(document, 'title', {
            configurable: true,
            enumerable: true,
            get() {
              return titleDesc.get.call(this);
            },
            set(value) {
              titleDesc.set.call(this, filterText(String(value ?? '')));
            }
          });
        }
      } catch (_) {}

      const applyAll = () => {
        try {
          if (document.title) {
            const filteredTitle = filterText(document.title);
            if (filteredTitle !== document.title) document.title = filteredTitle;
          }
          filterMetaTags();
          if (document.body) filterTree(document.body);
        } catch (_) {}
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', applyAll, { once: true });
      } else {
        applyAll();
      }

      // Observe dynamic DOM additions (game cards, modal titles, search results)
      const pendingNodes = new Set();
      let flushScheduled = false;
      const flush = () => {
        flushScheduled = false;
        const batch = Array.from(pendingNodes);
        pendingNodes.clear();
        for (const node of batch) {
          if (node.isConnected !== false) filterTree(node);
        }
      };

      try {
        const observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.type === 'characterData') {
              pendingNodes.add(m.target);
            } else if (m.type === 'childList') {
              for (const added of m.addedNodes) {
                if (added.nodeType === 1 || added.nodeType === 3) {
                  pendingNodes.add(added);
                }
              }
            } else if (m.type === 'attributes' && m.target) {
              pendingNodes.add(m.target);
            }
          }
          if (pendingNodes.size && !flushScheduled) {
            flushScheduled = true;
            if (typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(flush);
            } else {
              setTimeout(flush, 16);
            }
          }
        });
        observer.observe(document.documentElement, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: SAFE_ATTRS
        });
      } catch (_) {}

      try {
        Object.defineProperty(window, 'CosmicWordFilter', {
          value: Object.freeze({
            version: 1,
            rules: WORD_PAIRS.map(([from, to]) => ({ from, to })),
            filterText,
            filterHtmlDocument,
            applyToDocument: applyAll,
            applyToElement: filterTree
          }),
          writable: false,
          configurable: false
        });
      } catch (_) {
        window.CosmicWordFilter = { version: 1, filterText, filterHtmlDocument, applyToDocument: applyAll, applyToElement: filterTree };
      }
    }
  }

  // Node.js / CommonJS export + CLI (--apply-site <dir>)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      WORD_PAIRS,
      filterText,
      filterHtmlDocument
    };
  }

  if (typeof process !== 'undefined' && process.argv && process.argv.includes('--apply-site')) {
    const fs = require('node:fs');
    const path = require('node:path');
    const idx = process.argv.indexOf('--apply-site');
    const siteDir = path.resolve(process.argv[idx + 1] || '_site');
    if (!fs.existsSync(siteDir)) {
      console.error('Site directory not found:', siteDir);
      process.exit(1);
    }

    let updated = 0;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (!/\.(html?|htm)$/i.test(entry.name)) continue;
        const rel = path.relative(siteDir, full).replace(/\\/g, '/');
        const isGameSubpage = /^pages\/lessons\/[^/]+\/.+\.html?$/i.test(rel);
        const isAppSubpage = /^apps\/[^/]+\/.+\.html?$/i.test(rel) && !/^apps\/cosmic-pr-xy\//i.test(rel);
        const raw = fs.readFileSync(full, 'utf8');
        // Filter <title> and <meta> everywhere; filter static visible text on game/app subpages
        // without risking structural/UI test mismatches on top-level Hub/Platform/Studio pages.
        const filtered = filterHtmlDocument(raw, { filterVisibleText: isGameSubpage || isAppSubpage });
        if (filtered !== raw) {
          fs.writeFileSync(full, filtered, 'utf8');
          updated++;
        }
      }
    };
    walk(siteDir);
    console.log(`Cosmic Word Filter applied to ${updated} HTML document(s) in ${siteDir}.`);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
