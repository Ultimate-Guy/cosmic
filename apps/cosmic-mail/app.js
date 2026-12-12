/* Cosmic Mail — internal mail and DuckMail/Mail.tm receiving. Local
   mailboxes use an AES-GCM vault. Optional external sending is handled by
   the Cosmic Worker; provider credentials never reach the browser. */
(function () {
  'use strict';

  var VAULT_KEY = 'nullmail.vault.v1';
  var COSMIC_WORKER_MAIL_API = (function () {
    try {
      if (/\.workers\.dev$/i.test(window.location.hostname || '')) {
        return window.location.origin + '/api/mail-relay';
      }
    } catch (error) { /* ignore */ }
    return 'https://cosmicv2.v75ultimate.workers.dev/api/mail-relay';
  })();
  var COSMIC_MAIL_API_BASE = (function () {
    try {
      if (/\.workers\.dev$/i.test(window.location.hostname || '')) {
        return window.location.origin + '/api/mail';
      }
    } catch (error) { /* ignore */ }
    return 'https://cosmicv2.v75ultimate.workers.dev/api/mail';
  })();
  var DIRECT_PROVIDER_APIS = {
    duck: 'https://api.duckmail.sbs',
    tm: 'https://api.mail.tm'
  };
  var MAIL_PROVIDERS = { duck: '/duck', tm: '' };
  var DUCKMAIL_DOMAIN = 'duckmail.sbs';
  function providerEndpoints(provider) {
    var suffix = MAIL_PROVIDERS[provider] === '/duck' ? '/duck' : '';
    var direct = provider === 'duck' ? DIRECT_PROVIDER_APIS.duck : DIRECT_PROVIDER_APIS.tm;
    return [COSMIC_WORKER_MAIL_API + suffix, direct];
  }
  function accountProvider(account) { return account && account.api && account.api.provider === 'duck' ? 'duck' : 'tm'; }
  function pickDomain(list) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      if (String(list[i] && list[i].domain || '').toLowerCase() === DUCKMAIL_DOMAIN) return list[i];
    }
    return null;
  }

  var MAX_ACCOUNTS = 5;
  var KEY_ITERATIONS = 180000;
  var POLL_MS = 60000;
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = {
    vault: null,
    key: null,
    salt: null,
    iterations: KEY_ITERATIONS,
    folder: 'inbox',
    messageId: null,
    search: '',
    filterUnread: false,
    filterAttachment: false,
    selectedIds: new Set(),
    shownImages: new Set(),
    expandedThreadIds: new Set(),
    inlineReply: null,
    compose: {
      open: false,
      minimized: false,
      expanded: false,
      draftId: null,
      threadId: '',
      attachments: [],
      sending: false,
      draftTimer: 0
    },
    saveChain: Promise.resolve(),
    busy: false,
    domains: null,
    domain: '',
    polling: false,
    pollingAccountId: null,
    pollAgain: false,
    lastPollByAccount: Object.create(null),
    downloadingAttachmentKey: null,
    pollTimer: 0,
    statusTimer: 0
  };

  var toastTimer = 0;
  var cryptoReady = !!(window.crypto && window.crypto.subtle && window.crypto.getRandomValues);

  /* --------------------------------------------------------------- utilities */
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return 'm-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function toB64(buffer) {
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var out = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(out);
  }

  function fromB64(value) {
    var binary = atob(value);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function randomBytes(length) {
    return window.crypto.getRandomValues(new Uint8Array(length));
  }

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    var letters = parts.slice(0, 2).map(function (part) { return part.charAt(0); }).join('');
    return (letters || '?').toUpperCase();
  }

  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function shortDate(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    var now = new Date();
    if (sameDay(date, now)) return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (date.getFullYear() === now.getFullYear()) return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function fullDate(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function delay(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  var REQUEST_TIMEOUT_MS = 15000;

  async function fetchWithTimeout(url, options) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var requestOptions = Object.assign({}, options || {});
    var timeoutMs = Number(requestOptions.timeoutMs) || REQUEST_TIMEOUT_MS;
    delete requestOptions.timeoutMs;
    var timer = 0;
    if (controller) {
      requestOptions.signal = controller.signal;
      timer = window.setTimeout(function () { controller.abort(); }, timeoutMs);
    }
    try {
      return await fetch(url, requestOptions);
    } catch (error) {
      if (error && error.name === 'AbortError') {
        var timeout = new Error('timeout');
        timeout.code = 'timeout';
        throw timeout;
      }
      throw error;
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async function fetchRelay(provider, path, options) {
    var bases = providerEndpoints(provider);
    var lastError = null;
    var lastResponse = null;
    for (var i = 0; i < bases.length; i++) {
      var targetUrl = bases[i] + path;
      try {
        var res = await fetchWithTimeout(targetUrl, options);
        if (i < bases.length - 1 && (res.status >= 500 || res.status === 404 || res.status === 403)) {
          lastResponse = res;
          continue;
        }
        return res;
      } catch (error) {
        lastError = error;
      }
    }
    if (lastResponse) return lastResponse;
    throw lastError || new Error('network');
  }

  async function readProviderError(response) {
    var raw = '';
    try { raw = await response.text(); } catch (error) { raw = ''; }
    var payload = null;
    try { payload = raw ? JSON.parse(raw) : null; } catch (error) { payload = null; }
    var detail = payload && (payload.message || payload.error_description || payload.error || payload.detail);
    if (!detail && raw && !payload) detail = raw;
    detail = String(detail || '').replace(/<[^>]*>/g, ' ').replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').trim().slice(0, 180);
    return { status: response.status, detail: detail };
  }

  function makeProviderError(code, status, detail) {
    var error = new Error(code || 'provider');
    error.code = code || 'provider';
    error.status = Number(status) || 0;
    error.detail = detail || '';
    return error;
  }

  function showToast(message) {
    var toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3600);
  }

  function setError(id, message) {
    var el = $(id);
    if (el) el.textContent = message || '';
  }

  function setBusy(button, busy, busyText, normalText) {
    if (!button) return;
    button.disabled = busy;
    var span = button.querySelector('span');
    if (span) {
      if (busy) {
        if (!span.getAttribute('data-normal')) span.setAttribute('data-normal', span.textContent);
        span.textContent = busyText || 'Working…';
      } else {
        span.textContent = normalText || span.getAttribute('data-normal') || span.textContent;
      }
    }
  }

  function cleanLocal(value) {
    var raw = String(value == null ? '' : value).trim().toLowerCase();
    if (raw.indexOf('@') !== -1) raw = raw.split('@')[0];
    return raw.replace(/[^a-z0-9._-]/g, '').replace(/^[._-]+|[._-]+$/g, '');
  }

  function validLocal(local) {
    // DuckMail requires at least three characters before the @ sign.
    return local.length >= 3 && local.length <= 24 &&
      /^[a-z0-9][a-z0-9._-]*$/.test(local) &&
      !/[._-]$/.test(local) &&
      local.indexOf('..') === -1;
  }

  function validEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
  }

  function safeImageSrc(value) {
    var src = String(value || '');
    if (/^https:\/\/[^\s"'<>]+$/i.test(src)) return src;
    if (/^assets\/[a-z0-9._/-]+$/i.test(src)) return src;
    if (/^data:image\//i.test(src)) return src;
    return '';
  }

  function safeAttachmentFilename(value) {
    var name = String(value || 'attachment');
    ['/', '\\', ':', '*', '?', '"', '<', '>', '|'].forEach(function (character) {
      name = name.split(character).join('_');
    });
    name = name.replace(/[\x00-\x1f\x7f]/g, '_').replace(/\s+/g, ' ').trim();
    name = name.replace(/[. ]+$/g, '').slice(0, 120);
    if (!name || name === '.' || name === '..') name = 'attachment';
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) name = '_' + name;
    return name;
  }

  function normalizeAttachment(item, index) {
    if (!item || typeof item !== 'object') return null;
    var rawId = item.id == null ? item.attachmentId : item.id;
    var id = rawId == null ? '' : String(rawId).trim();
    var downloadUrl = String(item.downloadUrl || '').trim().slice(0, 2048);
    var dataBase64 = typeof item.dataBase64 === 'string' ? item.dataBase64 : '';
    if (!id && !downloadUrl && !dataBase64) return null;
    return {
      id: id || ('att-' + (index + 1)),
      filename: safeAttachmentFilename(item.filename || item.name || ('attachment-' + (index + 1))),
      contentType: String(item.contentType || item.mimeType || 'application/octet-stream').slice(0, 160),
      disposition: String(item.disposition || '').slice(0, 32),
      transferEncoding: String(item.transferEncoding || '').slice(0, 32),
      related: !!item.related,
      size: Math.max(0, Number(item.size) || (dataBase64 ? Math.floor(dataBase64.length * 0.75) : 0)),
      downloadUrl: downloadUrl,
      dataBase64: dataBase64
    };
  }

  function attachmentRequestPath(account, message, attachment) {
    var provider = accountProvider(account);
    var origin = provider === 'duck' ? 'https://api.duckmail.sbs' : 'https://api.mail.tm';
    var raw = String(attachment && attachment.downloadUrl || '').trim();
    if (!raw && provider === 'tm' && attachment && attachment.id !== '') {
      return '/messages/' + encodeURIComponent(message.id) + '/attachment/' + encodeURIComponent(attachment.id);
    }
    if (!raw) return '';
    try {
      var url = new URL(raw, origin);
      if (url.protocol !== 'https:' || url.origin !== origin || url.username || url.password) return '';
      return url.pathname + url.search;
    } catch (error) {
      return '';
    }
  }

  function formatBytes(value) {
    var size = Math.max(0, Number(value) || 0);
    if (!size) return 'File';
    if (size < 1024) return size + ' B';
    var units = ['KB', 'MB', 'GB'];
    var amount = size / 1024;
    var unit = units[0];
    for (var i = 1; i < units.length && amount >= 1024; i++) {
      amount /= 1024;
      unit = units[i];
    }
    return amount.toFixed(amount >= 10 ? 0 : 1) + ' ' + unit;
  }


  /* --------------------------------------------------------------- encryption */
  async function deriveKey(passphrase, salt, iterations) {
    var material = await window.crypto.subtle.importKey(
      'raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: iterations || KEY_ITERATIONS, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptVault(vault, key, salt, iterations) {
    var iv = randomBytes(12);
    var cipher = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv },
      key,
      enc.encode(JSON.stringify(vault))
    );
    return {
      v: 1,
      kdf: 'PBKDF2-SHA256',
      iterations: iterations || KEY_ITERATIONS,
      salt: toB64(salt),
      iv: toB64(iv),
      data: toB64(new Uint8Array(cipher))
    };
  }

  async function decryptVault(record, key) {
    var plain = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(record.iv) },
      key,
      fromB64(record.data)
    );
    return JSON.parse(dec.decode(new Uint8Array(plain)));
  }

  /* The locked mailbox lives in the browser's larger store (IndexedDB) instead
     of the small one (about 5 MB). A mailbox saved by an older version is moved
     over on the first visit, so no mail is lost. */
  var DB_NAME = 'nullmail';
  var DB_STORE = 'vault';
  var DB_KEY = 'mailbox';
  var DB_PROBE_KEY = 'mailbox-write-probe';
  var dbPromise = null;

  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no-idb')); return; }
      var request = window.indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains(DB_STORE)) database.createObjectStore(DB_STORE);
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error('idb')); };
    });
  }

  function db() {
    if (!dbPromise) {
      dbPromise = openDb().catch(function (error) {
        dbPromise = null;
        throw error;
      });
    }
    return dbPromise;
  }

  function readDb() {
    return db().then(function (database) {
      return new Promise(function (resolve, reject) {
        var tx = database.transaction(DB_STORE, 'readonly');
        var request = tx.objectStore(DB_STORE).get(DB_KEY);
        request.onsuccess = function () { resolve(request.result || null); };
        request.onerror = function () { reject(request.error || new Error('idb-read')); };
      });
    });
  }

  function writeDb(record) {
    return db().then(function (database) {
      return new Promise(function (resolve, reject) {
        var tx = database.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(record, DB_KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error('idb-write')); };
        tx.onabort = function () { reject(tx.error || new Error('idb-abort')); };
      });
    });
  }

  function probeDbWrite() {
    var probe = db().then(function (database) {
      return new Promise(function (resolve, reject) {
        var tx = database.transaction(DB_STORE, 'readwrite');
        var store = tx.objectStore(DB_STORE);
        store.put({ probe: true }, DB_PROBE_KEY);
        store.delete(DB_PROBE_KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error('idb-probe')); };
        tx.onabort = function () { reject(tx.error || new Error('idb-probe-abort')); };
      });
    });
    return Promise.race([
      probe,
      new Promise(function (_resolve, reject) {
        window.setTimeout(function () { reject(new Error('idb-probe-timeout')); }, 2500);
      })
    ]);
  }

  async function ensureStorageAvailable() {
    try {
      await probeDbWrite();
      return;
    } catch (error) { /* try the legacy storage fallback before account creation */ }
    try {
      var key = 'cosmic-mail-storage-probe';
      window.localStorage.setItem(key, '1');
      window.localStorage.removeItem(key);
    } catch (error) {
      var unavailable = new Error('storage-unavailable');
      unavailable.code = 'storage-unavailable';
      throw unavailable;
    }
  }

  function readLegacyRecord() {
    try {
      var raw = window.localStorage.getItem(VAULT_KEY);
      if (!raw) return null;
      var record = JSON.parse(raw);
      if (!record || !record.data || !record.salt || !record.iv) return null;
      return record;
    } catch (error) {
      return null;
    }
  }

  async function readRecord() {
    var record = null;
    try {
      record = await readDb();
    } catch (error) {
      record = null;
    }
    if (!record) {
      var legacy = readLegacyRecord();
      if (legacy) {
        try {
          await writeDb(legacy);
          try { window.localStorage.removeItem(VAULT_KEY); } catch (error) { /* keep a copy */ }
          record = legacy;
        } catch (error) {
          return legacy;
        }
      }
    }
    return record;
  }

  async function persistVault(vault, key, salt, iterations) {
    var record = await encryptVault(vault, key, salt, iterations);
    try {
      await writeDb(record);
      try { window.localStorage.removeItem(VAULT_KEY); } catch (error) { /* nothing */ }
    } catch (error) {
      // Very old browser: save in the small store rather than lose the mail.
      window.localStorage.setItem(VAULT_KEY, JSON.stringify(record));
    }
    checkStorageSpace();
    return record;
  }

  function showStorageNote(text) {
    var el = $('#storage-note');
    if (!el) return;
    if (text) {
      el.textContent = text;
      el.hidden = false;
    } else {
      el.hidden = true;
      el.textContent = '';
    }
  }

  function checkStorageSpace() {
    if (!navigator.storage || typeof navigator.storage.estimate !== 'function') return;
    navigator.storage.estimate().then(function (info) {
      if (!info || !info.quota || !info.usage) return;
      var share = info.usage / info.quota;
      if (share >= 0.85) {
        showStorageNote('This browser is almost full, so new mail may stop saving. Delete messages you do not need.');
      } else if (share >= 0.7) {
        showStorageNote('This browser is filling up. Delete messages you do not need so new mail keeps saving.');
      } else {
        showStorageNote('');
      }
    }).catch(function () { /* the browser cannot tell us; stay quiet */ });
  }

  function keepStorage() {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(function () { /* not a problem */ });
    }
  }

  function queueSave() {
    if (!state.vault || !state.key || !state.salt) return Promise.resolve();
    var vault = state.vault;
    var key = state.key;
    var salt = state.salt;
    state.saveChain = state.saveChain.then(async function () {
      try {
        await persistVault(vault, key, salt, state.iterations);
      } catch (error) {
        showToast('This browser could not save the mailbox. Check that site storage is allowed.');
      }
    });
    return state.saveChain;
  }

  async function flushSave() {
    try { await state.saveChain; } catch (error) { /* already surfaced */ }
  }

  /* --------------------------------------------------------------- real mail */
  function setDomain(domain) {
    state.domain = domain || DUCKMAIL_DOMAIN;
    ['#create-domain', '#new-domain'].forEach(function (selector) {
      var el = $(selector);
      if (el) el.textContent = '@' + state.domain;
    });
    var note = $('#domain-note');
    if (note) {
      note.textContent = 'Cosmic Mail creates addresses on DuckMail’s @' + state.domain + ' domain. The mail service is operated by DuckMail, not Cosmic.';
    }
    $$('[data-demo-address]').forEach(function (el) {
      el.textContent = el.getAttribute('data-demo-address') + '@' + state.domain;
    });
  }

  async function ensureDomains() {
    if (state.domains && state.domains.length) return state.domains;
    var res = await fetchRelay('duck', '/domains', { headers: { Accept: 'application/json' } });
    if (!res.ok) {
      var domainFailure = await readProviderError(res);
      throw makeProviderError('domains', res.status, domainFailure.detail);
    }
    var data;
    try { data = await res.json(); } catch (error) {
      throw makeProviderError('domains', res.status, 'DuckMail returned an unreadable domain list.');
    }
    var raw = Array.isArray(data) ? data : (data && Array.isArray(data['hydra:member']) ? data['hydra:member'] : []);
    var list = raw.filter(function (item) {
      return item && item.domain &&
        item.isActive !== false &&
        item.isVerified !== false &&
        item.isPrivate !== true &&
        (item.ownerId === undefined || item.ownerId === null || item.ownerId === '');
    }).map(function (item) {
      return { id: item.id, domain: String(item.domain).toLowerCase() };
    });
    var preferred = pickDomain(list);
    if (!preferred) {
      throw makeProviderError('domain-unavailable', 0, 'DuckMail is not currently listing its public ' + DUCKMAIL_DOMAIN + ' domain.');
    }
    state.domains = [preferred];
    setDomain(DUCKMAIL_DOMAIN);
    return state.domains;
  }

  function makePassword() {
    var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    var bytes = randomBytes(24);
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += alphabet.charAt(bytes[i] % alphabet.length);
    return out;
  }

  async function loginRaw(address, password, provider, timeoutMs) {
    var res = await fetchRelay(provider, '/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ address: address, password: password }),
      timeoutMs: timeoutMs || 30000
    });
    if (!res.ok) {
      var failure = await readProviderError(res);
      throw makeProviderError('login', res.status, failure.detail);
    }
    var data;
    try { data = await res.json(); } catch (error) { data = null; }
    if (!data || !data.token) {
      throw makeProviderError('login', res.status, 'DuckMail did not return a mailbox token.');
    }
    return data.token;
  }

  async function createRealAccount(local) {
    var provider = 'duck';
    var domains = await ensureDomains();
    if (!pickDomain(domains)) {
      throw makeProviderError('domain-unavailable', 0, 'No fallback domains are used. Cosmic Mail is set to @' + DUCKMAIL_DOMAIN + '.');
    }
    var domain = DUCKMAIL_DOMAIN;
    var address = local + '@' + domain;
    var password = makePassword();
    var res;
    try {
      res = await fetchRelay(provider, '/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ address: address, password: password, expiresIn: -1 }),
        // Account provisioning can take longer than normal mailbox requests,
        // especially when the relay or provider is waking from idle.
        timeoutMs: 30000
      });
    } catch (requestError) {
      // A relay timeout can happen after DuckMail has committed the account.
      // Verify with the generated credentials before reporting failure; this
      // avoids stranding a newly-created address that the user cannot recover.
      var recoveredToken = await recoverCreatedAccount();
      if (recoveredToken) return makeAccount(recoveredToken);
      throw requestError;
    }
    if (!res.ok) {
      var failure = await readProviderError(res);
      if (res.status === 429) throw makeProviderError('slow', res.status, failure.detail);
      if (res.status === 409 || (res.status === 422 && /already exists|already registered|already in use|taken/i.test(failure.detail))) {
        throw makeProviderError('taken', res.status, failure.detail);
      }
      if (res.status === 422 || res.status === 400) {
        throw makeProviderError('validation', res.status, failure.detail);
      }
      if (res.status >= 500) {
        // The upstream may have created the mailbox even if its response was
        // lost while the relay was returning an error.
        var recoveredTokenAfterError = await recoverCreatedAccount();
        if (recoveredTokenAfterError) return makeAccount(recoveredTokenAfterError);
      }
      throw makeProviderError('create', res.status, failure.detail);
    }
    var token = await loginRaw(address, password, provider);
    return makeAccount(token);

    async function recoverCreatedAccount() {
      // The create request can still be settling upstream after a relay error.
      // A second login after a short pause handles that race without asking the
      // user to retry and accidentally claim the address is already taken.
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          return await loginRaw(address, password, provider, 12000);
        } catch (loginError) {
          if (attempt === 0) await delay(1000);
        }
      }
      return null;
    }

    function makeAccount(token) {
      return {
        id: uid(),
        localPart: local,
        address: address,
        createdAt: new Date().toISOString(),
        api: { password: password, token: token, tokenAt: Date.now(), domain: domain, provider: provider },
        messages: []
      };
    }
  }

  async function mailRequest(account, path, options) {
    var opts = options || {};
    var headers = { Accept: 'application/json' };
    if (opts.headers) {
      Object.keys(opts.headers).forEach(function (key) { headers[key] = opts.headers[key]; });
    }
    var provider = accountProvider(account);
    if (account.api && account.api.token) headers.Authorization = 'Bearer ' + account.api.token;
    var res = await fetchRelay(provider, path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body
    });
    if (res.status === 401 && !opts.retried && account.api && account.api.password) {
      var token = await loginRaw(account.address, account.api.password, provider);
      account.api.token = token;
      account.api.tokenAt = Date.now();
      queueSave();
      return mailRequest(account, path, Object.assign({}, opts, { retried: true }));
    }
    return res;
  }

  function parseHtml(html) {
    var out = { text: '', images: [] };
    if (!html) return out;
    try {
      var doc = new DOMParser().parseFromString(String(html), 'text/html');
      $$('script, style, noscript, head', doc).forEach(function (node) { node.remove(); });
      out.text = (doc.body ? doc.body.textContent : '')
        .replace(/\r/g, '')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      var seen = {};
      $$('img[src]', doc).forEach(function (img) {
        var src = img.getAttribute('src') || '';
        if (!/^https?:\/\/[^\s"'<>]+$/i.test(src)) return;
        if (seen[src]) return;
        seen[src] = true;
        out.images.push(src);
      });
    } catch (error) { /* keep whatever we have */ }
    return out;
  }

  async function loadDetail(account, message) {
    var res = await mailRequest(account, '/messages/' + encodeURIComponent(message.id));
    if (res.status === 404 || res.status === 400) {
      message.needDetail = false;
      message.detailError = '';
      return true;
    }
    if (!res.ok) {
      // DuckMail is busy. Keep the first part and let them try again.
      message.detailError = res.status === 429 ? 'busy' : 'error';
      return false;
    }
    var data = await res.json();
    var html = Array.isArray(data.html) ? data.html.join('\n') : (data.html || '');
    var parsed = parseHtml(html);
    message.text = String(data.text || parsed.text || data.intro || message.text || '').trim();
    message.images = parsed.images;
    message.attachments = (Array.isArray(data.attachments) ? data.attachments : [])
      .map(normalizeAttachment)
      .filter(Boolean);
    message.attachmentCount = message.attachments.length || (data.hasAttachments ? 1 : 0);
    message.needDetail = false;
    message.detailError = '';
    return true;
  }

  async function ensureDetail(account, message) {
    if (!message || !message.needDetail || message.loadingDetail) return;
    message.loadingDetail = true;
    message.detailError = '';
    renderReader();
    var ok = false;
    try {
      ok = await loadDetail(account, message);
    } catch (error) {
      message.detailError = 'error';
    }
    message.loadingDetail = false;
    if (ok) queueSave();
    renderReader();
  }

  async function downloadAttachment(messageId, attachmentIndex) {
    var account = activeAccount();
    var message = account ? findMessage(account, messageId) : null;
    if (!account || !message) {
      showToast('This attachment is not available.');
      return;
    }
    var index = Number(attachmentIndex);
    var attachments = Array.isArray(message.attachments) ? message.attachments : [];
    if (!Number.isInteger(index) || index < 0 || index >= attachments.length) return;
    var attachment = attachments[index];
    if (attachment && attachment.dataBase64) {
      try {
        var bytes = fromB64(attachment.dataBase64);
        var localBlob = new Blob([bytes], { type: attachment.contentType || 'application/octet-stream' });
        var localUrl = URL.createObjectURL(localBlob);
        var dl = document.createElement('a');
        dl.href = localUrl;
        dl.download = safeAttachmentFilename(attachment.filename);
        dl.rel = 'noopener';
        dl.style.display = 'none';
        document.body.appendChild(dl);
        dl.click();
        dl.remove();
        window.setTimeout(function () { URL.revokeObjectURL(localUrl); }, 60000);
        showToast('Download started: ' + dl.download);
      } catch (err) {
        showToast('Could not decode this attachment.');
      }
      return;
    }
    if (!account.api || !message.real) {
      showToast('This attachment is not available from the mail provider.');
      return;
    }
    var path = attachmentRequestPath(account, message, attachment);
    if (!path) {
      showToast('The provider did not supply a safe download link for this file.');
      return;
    }
    var key = String(message.id) + ':' + index;
    if (state.downloadingAttachmentKey) return;
    state.downloadingAttachmentKey = key;
    renderReader();
    try {
      var response = await mailRequest(account, path, {
        headers: { Accept: 'application/octet-stream, application/pdf, image/*, text/plain, */*' }
      });
      if (!response.ok) {
        if (response.status === 404 || response.status === 410) throw new Error('This attachment has expired or was removed by the provider.');
        if (response.status === 429) throw new Error('The mail provider is busy. Wait a moment and try again.');
        throw new Error('The attachment could not be downloaded (HTTP ' + response.status + ').');
      }
      var responseType = response.headers.get('Content-Type') || '';
      if (/application\/json/i.test(responseType)) {
        var apiError = await response.json().catch(function () { return {}; });
        throw new Error(apiError.message || apiError.error || 'The provider returned metadata instead of a file.');
      }
      var blob = await response.blob();
      if (!blob || !blob.size) throw new Error('The provider returned an empty attachment.');
      var contentType = attachment.contentType || responseType || 'application/octet-stream';
      var fileBlob = new Blob([blob], { type: contentType });
      var objectUrl = URL.createObjectURL(fileBlob);
      var link = document.createElement('a');
      link.href = objectUrl;
      link.download = safeAttachmentFilename(attachment.filename);
      link.rel = 'noopener';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 60000);
      showToast('Download started: ' + link.download);
    } catch (error) {
      showToast(error && error.message ? error.message : 'The attachment could not be downloaded.');
    } finally {
      state.downloadingAttachmentKey = null;
      if (state.vault) renderReader();
    }
  }

  // Save the whole message, not just the first lines, so the locked copy in
  // this browser stays complete after the DuckMail's short window.
  async function saveBodies(account) {
    var pending = account.messages.filter(function (message) {
      return message.real && message.needDetail && !message.loadingDetail && !message.autoFailed && message.folder === 'inbox';
    });
    if (!pending.length) return;
    var saved = 0;
    for (var i = 0; i < pending.length && saved < 3; i++) {
      var message = pending[i];
      message.loadingDetail = true;
      var ok = false;
      try {
        ok = await loadDetail(account, message);
      } catch (error) {
        message.detailError = 'error';
      }
      message.loadingDetail = false;
      if (ok) {
        saved++;
        queueSave();
      } else if (message.detailError === 'busy') {
        break;
      } else {
        message.autoFailed = true;
      }
    }
    if (saved) render();
  }

  function findMessage(account, id) {
    for (var i = 0; i < account.messages.length; i++) {
      if (account.messages[i].id === id) return account.messages[i];
    }
    return null;
  }

  async function refreshAccount(account) {
    if (!account.api) return false;
    var res = await mailRequest(account, '/messages?page=1');
    if (res.status === 429) {
      var slow = new Error('slow');
      slow.code = 'slow';
      throw slow;
    }
    if (!res.ok) throw new Error('list');
    var data = await res.json();
    var items = Array.isArray(data) ? data : (data['hydra:member'] || []);
    var changed = false;
    items.forEach(function (item) {
      var existing = findMessage(account, item.id);
      var from = item.from || {};
      if (existing) {
        if (!existing.read && item.seen) {
          existing.read = true;
          changed = true;
        }
        return;
      }
      account.messages.push({
        id: item.id,
        folder: 'inbox',
        threadId: threadKeyFromSubject(item.subject || ''),
        fromName: from.name || from.address || 'Unknown sender',
        fromAddress: from.address || '',
        to: (item.to && item.to[0] && item.to[0].address) || account.address,
        toList: Array.isArray(item.to) ? item.to.map(function (t) { return t && t.address; }).filter(Boolean) : [account.address],
        subject: item.subject || '(no subject)',
        text: item.intro || '',
        images: [],
        attachments: [],
        attachmentCount: item.hasAttachments ? 1 : 0,
        read: !!item.seen,
        starred: false,
        date: item.createdAt || new Date().toISOString(),
        needDetail: true,
        real: true
      });
      changed = true;
    });

    if (changed) {
      queueSave();
      render();
    }
    return true;
  }

  function threadKeyFromSubject(subject) {
    var base = String(subject || '').replace(/^(?:re|fwd?):\s*/gi, '').trim().toLowerCase();
    return 'subj-' + (base || '(no subject)').slice(0, 80);
  }

  function ensureCosmicSecret(account) {
    if (!account) return '';
    if (!account.cosmicSecret || String(account.cosmicSecret).length < 16) {
      account.cosmicSecret = toB64(randomBytes(24));
      queueSave();
    }
    return account.cosmicSecret;
  }

  async function ensureCosmicMailboxRegistered(account) {
    if (!account || !account.address) return false;
    var secret = ensureCosmicSecret(account);
    if (account.cosmicRegistered) return true;
    try {
      var res = await fetchWithTimeout(COSMIC_MAIL_API_BASE + '/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          address: account.address,
          secret: secret,
          displayName: account.localPart || account.address.split('@')[0]
        }),
        timeoutMs: 12000
      });
      if (res.ok) {
        account.cosmicRegistered = true;
        queueSave();
        return true;
      }
    } catch (error) { /* non-fatal */ }
    return false;
  }

  async function refreshCosmicInternalMail(account) {
    if (!account || !account.address) return false;
    await ensureCosmicMailboxRegistered(account);
    var secret = ensureCosmicSecret(account);
    try {
      var res = await fetchWithTimeout(COSMIC_MAIL_API_BASE + '/messages?address=' + encodeURIComponent(account.address) + '&limit=120', {
        method: 'GET',
        headers: { Accept: 'application/json', 'X-Cosmic-Mail-Secret': secret },
        timeoutMs: 12000
      });
      if (!res.ok) return false;
      var data = await res.json().catch(function () { return null; });
      if (!data || !Array.isArray(data.messages)) return false;
      var changed = false;
      data.messages.forEach(function (item) {
        if (!item || !item.id) return;
        var existing = findMessage(account, item.id);
        var attachments = Array.isArray(item.attachments) ? item.attachments.map(normalizeAttachment).filter(Boolean) : [];
        if (existing) {
          if (existing.folder !== item.folder && !existing.localFolderOverride) {
            existing.folder = item.folder;
            changed = true;
          }
          if (existing.read !== !!item.read) {
            existing.read = !!item.read;
            changed = true;
          }
          if (existing.starred !== !!item.starred) {
            existing.starred = !!item.starred;
            changed = true;
          }
          if (existing.externalStatus !== (item.externalStatus || '')) {
            existing.externalStatus = item.externalStatus || '';
            changed = true;
          }
          return;
        }
        var parsed = item.html ? parseHtml(item.html) : { text: '', images: [] };
        account.messages.push({
          id: item.id,
          folder: item.folder || 'inbox',
          threadId: item.threadId || threadKeyFromSubject(item.subject),
          fromName: item.fromName || item.fromAddress || 'Cosmic Mail',
          fromAddress: item.fromAddress || '',
          to: (Array.isArray(item.toList) && item.toList[0]) || account.address,
          toList: Array.isArray(item.toList) ? item.toList : [],
          ccList: Array.isArray(item.ccList) ? item.ccList : [],
          bccList: Array.isArray(item.bccList) ? item.bccList : [],
          subject: item.subject || '(no subject)',
          text: item.text || parsed.text || '',
          html: item.html || '',
          images: parsed.images || [],
          attachments: attachments,
          attachmentCount: attachments.length,
          read: !!item.read,
          starred: !!item.starred,
          date: item.date || new Date().toISOString(),
          externalStatus: item.externalStatus || '',
          needDetail: false,
          real: false,
          cosmicInternal: true
        });
        changed = true;
      });
      if (changed) {
        queueSave();
        render();
      }
      return true;
    } catch (error) {
      return false;
    }
  }

  function cosmicMailSyncUpdate(account, ids, patch) {
    if (!account || !ids || !ids.length) return;
    var secret = ensureCosmicSecret(account);
    fetchWithTimeout(COSMIC_MAIL_API_BASE + '/messages', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Cosmic-Mail-Secret': secret },
      body: JSON.stringify(Object.assign({ address: account.address, ids: ids }, patch)),
      timeoutMs: 10000
    }).then(function (response) {
      if (!response.ok) throw new Error('mail-update-unavailable');
    }).catch(function () {
      showToast('Cosmic Mail could not sync this change. It may only be saved on this device.');
    });
  }

  function cosmicMailSyncDelete(account, ids, folder) {
    if (!account) return;
    var secret = ensureCosmicSecret(account);
    fetchWithTimeout(COSMIC_MAIL_API_BASE + '/messages', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'X-Cosmic-Mail-Secret': secret },
      body: JSON.stringify(folder ? { address: account.address, folder: folder } : { address: account.address, ids: ids || [] }),
      timeoutMs: 10000
    }).then(function (response) {
      if (!response.ok) throw new Error('mail-delete-unavailable');
    }).catch(function () {
      showToast('Cosmic Mail could not confirm deletion. The message may reappear.');
    });
  }

  async function lookupMailDirectory(query) {
    var clean = String(query || '').trim().toLowerCase();
    if (clean.length < 2) return [];
    try {
      var res = await fetchWithTimeout(COSMIC_MAIL_API_BASE + '/directory?q=' + encodeURIComponent(clean), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        timeoutMs: 6000
      });
      if (!res.ok) return [];
      var data = await res.json().catch(function () { return null; });
      return data && Array.isArray(data.accounts) ? data.accounts : [];
    } catch (error) {
      return [];
    }
  }

  function setStatus(text, live) {
    var el = $('#sync-status');
    if (!el) return;
    window.clearTimeout(state.statusTimer);
    el.textContent = text || '';
    el.classList.toggle('live', !!live);
    if (text) {
      state.statusTimer = window.setTimeout(function () {
        el.textContent = '';
        el.classList.remove('live');
      }, 4500);
    }
  }

  function setRefreshing(on) {
    $$('#refresh-btn, #refresh-top').forEach(function (button) { button.disabled = !!on; });
  }

  async function pollAll(manual) {
    if (!state.vault) return;
    var account = activeAccount();
    if (!account) return;

    if (state.polling) {
      if (account.id !== state.pollingAccountId) state.pollAgain = true;
      return;
    }
    if (navigator.onLine === false) {
      if (manual) setStatus('You are offline. Reconnect before checking for mail.');
      return;
    }
    var lastPollAt = state.lastPollByAccount[account.id] || 0;
    if (!manual && Date.now() - lastPollAt < 20000) return;
    state.lastPollByAccount[account.id] = Date.now();

    state.polling = true;
    state.pollingAccountId = account.id;
    setRefreshing(true);
    if (manual) setStatus('Syncing Cosmic Mail & DuckMail…');
    var cosmicOk = false;
    var externalOk = !account.api;
    try {
      cosmicOk = await refreshCosmicInternalMail(account);
      if (account.api) {
        await refreshAccount(account);
        await saveBodies(account);
        externalOk = true;
      }
    } catch (error) {
      // Determine the message from the actual outcomes, not from the fact
      // that the other provider was attempted.
    } finally {
      state.polling = false;
      state.pollingAccountId = null;
      setRefreshing(false);
    }
    var label = cosmicOk && externalOk ? 'Up to date.' :
      (!cosmicOk && !externalOk ? 'Could not sync Cosmic Mail or the external provider. Retrying soon.' :
       (!cosmicOk ? 'Cosmic Mail could not sync. Local mail may be out of date.' : 'Cosmic Mail synced; the external provider could not sync.'));
    setStatus(label, cosmicOk && externalOk);
    if (state.pollAgain && state.vault) {
      state.pollAgain = false;
      pollAll(false);
    }
  }

  function startPolling() {
    window.clearInterval(state.pollTimer);
    state.pollTimer = window.setInterval(function () {
      if (!document.hidden) pollAll(false);
    }, POLL_MS);
  }

  /* --------------------------------------------------------------- mailbox data */
  function normalizeVault(vault) {
    if (!vault || !Array.isArray(vault.accounts)) throw new Error('bad vault');
    var accounts = vault.accounts.filter(function (account) {
      return account && typeof account === 'object' && account.id && account.address && Array.isArray(account.messages);
    }).slice(0, MAX_ACCOUNTS);
    if (!accounts.length) throw new Error('empty vault');
    accounts.forEach(function (account) {
      if (!account.localPart) account.localPart = String(account.address).split('@')[0];
      if (!account.cosmicSecret || String(account.cosmicSecret).length < 16) {
        account.cosmicSecret = toB64(randomBytes(24));
      }
      account.messages.forEach(function (message) {
        if (!message.id) message.id = uid();
        if (!message.folder) message.folder = 'inbox';
        if (!message.threadId) message.threadId = threadKeyFromSubject(message.subject);
        if (!message.date) message.date = new Date().toISOString();
        message.read = !!message.read;
        message.starred = !!message.starred;
        if (!message.images) message.images = [];
        if (Array.isArray(message.attachments)) {
          message.attachments = message.attachments.map(normalizeAttachment).filter(Boolean);
          message.attachmentCount = message.attachments.length || (Number(message.attachmentCount) || 0);
        } else {
          var oldAttachmentCount = Math.max(0, Number(message.attachments) || Number(message.attachmentCount) || 0);
          message.attachments = [];
          message.attachmentCount = oldAttachmentCount;
          if (oldAttachmentCount > 0 && message.real) message.needDetail = true;
        }
      });
    });
    if (!accounts.some(function (account) { return account.id === vault.activeId; })) {
      vault.activeId = accounts[0].id;
    }
    vault.accounts = accounts;
    return vault;
  }

  function activeAccount() {
    if (!state.vault || !state.vault.accounts.length) return null;
    var found = state.vault.accounts.filter(function (account) { return account.id === state.vault.activeId; })[0];
    return found || state.vault.accounts[0];
  }

  function activeMessage() {
    var account = activeAccount();
    if (!account || !state.messageId) return null;
    return findMessage(account, state.messageId);
  }

  function unreadCount(account) {
    if (!account) return 0;
    return account.messages.filter(function (message) {
      return message.folder === 'inbox' && !message.read;
    }).length;
  }

  function folderMessages(account, folder) {
    if (!account) return [];
    var query = state.search.trim().toLowerCase();
    return account.messages.filter(function (message) {
      var inFolder = false;
      if (folder === 'starred') inFolder = message.starred && message.folder !== 'trash';
      else if (folder === 'all') inFolder = message.folder !== 'trash' && message.folder !== 'drafts';
      else inFolder = message.folder === folder;
      if (!inFolder) return false;
      if (state.filterUnread && (message.read || message.folder !== 'inbox')) return false;
      if (state.filterAttachment && !((message.attachments && message.attachments.length) || Number(message.attachmentCount) > 0)) return false;
      if (!query) return true;
      return [
        message.fromName,
        message.fromAddress,
        message.to,
        (message.toList || []).join(' '),
        subjectText(message),
        message.text
      ].join(' ').toLowerCase().indexOf(query) !== -1;
    }).sort(function (a, b) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
  }

  function subjectText(message) {
    return String((message && message.subject) || '(no subject)');
  }

  function folderThreads(account, folder) {
    var list = folderMessages(account, folder);
    if (folder === 'drafts' || folder === 'trash') {
      return list.map(function (msg) { return { key: msg.id, latest: msg, messages: [msg] }; });
    }
    var map = Object.create(null);
    var threads = [];
    list.forEach(function (msg) {
      var key = msg.threadId || threadKeyFromSubject(msg.subject);
      if (!map[key]) {
        map[key] = { key: key, latest: msg, messages: [msg] };
        threads.push(map[key]);
      } else {
        map[key].messages.push(msg);
      }
    });
    return threads;
  }

  function threadMessagesFor(account, message) {
    if (!account || !message) return [];
    if (message.folder === 'drafts' || message.folder === 'trash') return [message];
    var key = message.threadId || threadKeyFromSubject(message.subject);
    return account.messages.filter(function (m) {
      return m.folder !== 'trash' && m.folder !== 'drafts' && (m.threadId || threadKeyFromSubject(m.subject)) === key;
    }).sort(function (a, b) {
      return new Date(a.date).getTime() - new Date(b.date).getTime();
    });
  }

  /* --------------------------------------------------------------- auth screens */
  function setAuthCopy(kicker, title, sub) {
    $('#auth-kicker').textContent = kicker;
    $('#auth-title').textContent = title;
    $('#auth-sub').textContent = sub;
  }

  function showCreate() {
    $('#auth-view').hidden = false;
    $('#app-view').hidden = true;
    $('#create-form').hidden = false;
    $('#unlock-form').hidden = true;
    setAuthCopy(
      'YOUR FREE INBOX',
      'Create your private inbox',
      'Choose an address and a passcode. Send inside Cosmic Mail, receive DuckMail, and keep everything locked.'
    );
    setError('#create-error', '');
    setError('#unlock-error', '');
    document.title = 'Cosmic Mail — private email, free forever';
  }

  function showUnlock(message) {
    $('#auth-view').hidden = false;
    $('#app-view').hidden = true;
    $('#create-form').hidden = true;
    $('#unlock-form').hidden = false;
    $('#unlock-address').hidden = false;
    setAuthCopy(
      'WELCOME BACK',
      'Unlock your mailbox',
      message || 'Your inbox is encrypted in this browser. Enter your passcode to open it.'
    );
    setError('#unlock-error', '');
    setError('#create-error', '');
    document.title = 'Unlock — Cosmic Mail';
    window.setTimeout(function () {
      var input = $('#unlock-pass');
      if (input) input.focus();
    }, 60);
  }

  function showApp() {
    var account = activeAccount();
    if (!account) {
      showCreate();
      return;
    }
    $('#auth-view').hidden = true;
    $('#app-view').hidden = false;
    $('#app-view').classList.remove('reader-open');
    state.folder = 'inbox';
    state.messageId = null;
    state.search = '';
    state.filterUnread = false;
    state.filterAttachment = false;
    state.selectedIds.clear();
    state.shownImages.clear();
    state.inlineReply = null;
    var search = $('#search');
    if (search) search.value = '';
    $$('.filter-chip').forEach(function (chip) { chip.classList.remove('active'); });
    document.title = 'Inbox — Cosmic Mail';
    render();
    window.scrollTo(0, 0);
  }

  function openMailbox(vault, key, salt, iterations) {
    state.vault = vault;
    state.key = key;
    state.salt = salt;
    state.iterations = iterations || KEY_ITERATIONS;
    showApp();
    keepStorage();
    checkStorageSpace();
    startPolling();
    pollAll(true);
  }

  /* --------------------------------------------------------------- auth actions */
  function createErrorMessage(error) {
    if (navigator.onLine === false) return 'You are offline. Reconnect and try again.';
    if (error && error.code === 'domain-unavailable') return 'DuckMail is not currently listing @' + DUCKMAIL_DOMAIN + '. Cosmic Mail will not switch you to a different domain.';
    if (error && error.code === 'domains') return 'Could not load DuckMail domains' +
      (error.status ? ' (HTTP ' + error.status + ')' : '') +
      (error.detail ? ': ' + error.detail : '. Check your connection and try again.');
    if (error && error.code === 'taken') return 'That @' + DUCKMAIL_DOMAIN + ' address is already taken. Choose another name.';
    if (error && error.code === 'validation') return 'DuckMail rejected this address' +
      (error.status ? ' (HTTP ' + error.status + ')' : '') +
      (error.detail ? ': ' + error.detail : '. Use a name with at least 3 characters.');
    if (error && error.code === 'slow') return 'DuckMail is rate-limiting account creation. Wait a moment and try again.' +
      (error.detail ? ' ' + error.detail : '');
    if (error && error.code === 'timeout') return 'DuckMail did not respond within 30 seconds. The address may still have been created; wait before retrying this name.';
    if (error && error.code === 'storage-unavailable') return 'This browser is blocking mailbox storage. Allow site data for Cosmic Mail, then try again; no address has been created yet.';
    if (error && error.code === 'storage') return 'DuckMail created the address, but this browser could not save its encrypted mailbox. Allow site storage before trying another address.';
    if (error && error.code === 'login') return 'DuckMail created the address but sign-in failed' +
      (error.status ? ' (HTTP ' + error.status + ')' : '') +
      (error.detail ? ': ' + error.detail : '. The address may already exist; try another name if it repeats.');
    if (error && error.code === 'create') return 'DuckMail could not create that address' +
      (error.status ? ' (HTTP ' + error.status + ')' : '') +
      (error.detail ? ': ' + error.detail : '. Check the name and try again.');
    return 'Could not connect to DuckMail. Check your connection and try again.';
  }

  async function handleCreate(event) {
    event.preventDefault();
    if (state.busy) return;
    var local = cleanLocal($('#create-local').value);
    var pass = $('#create-pass').value;
    var pass2 = $('#create-pass2').value;
    setError('#create-error', '');
    if (!cryptoReady) {
      setError('#create-error', 'This browser cannot create the encrypted mailbox. Please use a current browser.');
      return;
    }
    if (!local) {
      setError('#create-error', 'Choose a name for your first address.');
      $('#create-local').focus();
      return;
    }
    if (!validLocal(local)) {
      setError('#create-error', 'Use 3–24 letters, numbers, dots or dashes for the address name.');
      $('#create-local').focus();
      return;
    }
    if (pass.length < 6) {
      setError('#create-error', 'Use at least 6 characters for your passcode.');
      $('#create-pass').focus();
      return;
    }
    if (pass !== pass2) {
      setError('#create-error', 'The two passcodes do not match.');
      $('#create-pass2').focus();
      return;
    }

    var button = $('#create-form button[type="submit"]');
    state.busy = true;
    setBusy(button, true, 'Creating your inbox…');
    try {
      await ensureStorageAvailable();
      var salt = randomBytes(16);
      var key = await deriveKey(pass, salt);
      var account = await createRealAccount(local);
      account.cosmicSecret = toB64(randomBytes(24));
      var vault = { version: 1, accounts: [account], activeId: account.id, createdAt: new Date().toISOString() };
      try {
        await persistVault(vault, key, salt);
      } catch (storageError) {
        storageError.code = 'storage';
        throw storageError;
      }
      state.busy = false;
      $('#create-form').reset();
      $('#create-local').value = 'you';
      openMailbox(vault, key, salt, KEY_ITERATIONS);
    } catch (error) {
      state.busy = false;
      setError('#create-error', createErrorMessage(error));
    } finally {
      setBusy(button, false, 'Creating your inbox…', 'Create my private inbox');
    }
  }

  async function handleUnlock(event) {
    event.preventDefault();
    if (state.busy) return;
    var pass = $('#unlock-pass').value;
    setError('#unlock-error', '');
    if (!cryptoReady) {
      setError('#unlock-error', 'This browser cannot unlock the encrypted mailbox. Please use a current browser.');
      return;
    }
    var record = await readRecord();
    if (!record) {
      showCreate();
      setError('#create-error', 'No mailbox was found in this browser. Create a new one below.');
      return;
    }
    if (!pass) {
      setError('#unlock-error', 'Enter your passcode.');
      $('#unlock-pass').focus();
      return;
    }

    var button = $('#unlock-form button[type="submit"]');
    state.busy = true;
    setBusy(button, true, 'Unlocking…');
    try {
      var salt = fromB64(record.salt);
      var iterations = Number(record.iterations) || KEY_ITERATIONS;
      var key = await deriveKey(pass, salt, iterations);
      var vault = normalizeVault(await decryptVault(record, key));
      state.busy = false;
      $('#unlock-form').reset();
      openMailbox(vault, key, salt, iterations);
    } catch (error) {
      state.busy = false;
      setError('#unlock-error', 'That passcode did not unlock this mailbox. Try again.');
      $('#unlock-pass').select();
    } finally {
      setBusy(button, false, 'Unlocking…', 'Unlock my mailbox');
    }
  }

  /* --------------------------------------------------------------- rendering */
  function setCountBadge(id, count) {
    var el = $(id);
    if (!el) return;
    el.textContent = String(count);
    el.hidden = count === 0 && id !== '#inbox-count';
  }

  function render() {
    var account = activeAccount();
    if (!account) return;
    $('#current-address').textContent = account.address;
    $('#address-count').textContent = state.vault.accounts.length + ' / ' + MAX_ACCOUNTS;
    setCountBadge('#inbox-count', unreadCount(account));
    setCountBadge('#starred-count', account.messages.filter(function (m) { return m.starred && m.folder !== 'trash'; }).length);
    setCountBadge('#sent-count', account.messages.filter(function (m) { return m.folder === 'sent'; }).length);
    setCountBadge('#drafts-count', account.messages.filter(function (m) { return m.folder === 'drafts'; }).length);
    setCountBadge('#archive-count', account.messages.filter(function (m) { return m.folder === 'archive'; }).length);
    setCountBadge('#all-count', account.messages.filter(function (m) { return m.folder !== 'trash' && m.folder !== 'drafts'; }).length);
    setCountBadge('#trash-count', account.messages.filter(function (m) { return m.folder === 'trash'; }).length);
    var tag = $('.local-demo-tag');
    if (tag) tag.textContent = account.api ? 'COSMIC + DUCK' : 'COSMIC MAIL';
    renderAccounts();
    renderFolder();
    renderList();
    renderReader();
    updateAddressButtons();
  }

  function renderAccounts() {
    var account = activeAccount();
    var list = $('#account-list');
    list.innerHTML = state.vault.accounts.map(function (item) {
      var active = account && item.id === account.id;
      var unread = unreadCount(item);
      return '<button type="button" class="account-chip' + (active ? ' active' : '') + '" data-account="' + escapeHtml(item.id) + '"' +
        (active ? ' aria-current="true"' : '') + ' title="' + escapeHtml(item.address) + '">' +
        '<span class="account-avatar">' + escapeHtml(item.localPart.charAt(0)) + '</span>' +
        '<span class="account-name">' + escapeHtml(item.localPart) + '</span>' +
        (unread ? '<span class="account-unread">' + unread + '</span>' : '') +
        '</button>';
    }).join('');
  }

  function renderFolder() {
    var account = activeAccount();
    var folder = state.folder;
    var titles = {
      inbox: ['PRIMARY INBOX', 'Inbox', 'Incoming Cosmic Mail and DuckMail messages.'],
      starred: ['SAVED MESSAGES', 'Starred', 'Conversations you starred for quick access.'],
      sent: ['OUTBOX & SENT', 'Sent', 'Messages sent from this Cosmic Mail address.'],
      drafts: ['SAVED DRAFTS', 'Drafts', 'Unfinished emails ready to edit and send.'],
      archive: ['ARCHIVED MAIL', 'Archive', 'Conversations moved out of Inbox.'],
      all: ['COMPLETE MAILBOX', 'All Mail', 'All active conversations across Inbox, Sent, and Archive.'],
      trash: ['RECENTLY DELETED', 'Trash', 'Messages moved to Trash.']
    };
    var copy = titles[folder] || titles.inbox;
    $('#folder-kicker').textContent = copy[0];
    $('#folder-title').textContent = copy[1];
    $('#folder-sub').textContent = copy[2];
    $$('.folder-btn').forEach(function (button) {
      var selected = button.getAttribute('data-folder') === folder;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    var addressHint = $('#address-hint-text');
    if (addressHint && account) {
      addressHint.innerHTML = 'Your address: <strong>' + escapeHtml(account.address) + '</strong>';
    }
    var emptyTrash = $('#empty-trash');
    var trashCount = account ? account.messages.filter(function (message) { return message.folder === 'trash'; }).length : 0;
    if (emptyTrash) emptyTrash.hidden = !(folder === 'trash' && trashCount > 0);
  }

  function updateBulkToolbar(threads) {
    var visibleIds = threads.map(function (t) { return t.latest.id; });
    var selectedCount = visibleIds.filter(function (id) { return state.selectedIds.has(id); }).length;
    var selectAll = $('#select-all');
    if (selectAll) {
      selectAll.checked = visibleIds.length > 0 && selectedCount === visibleIds.length;
      selectAll.indeterminate = selectedCount > 0 && selectedCount < visibleIds.length;
    }
    var bulkActions = $('#bulk-actions');
    var bulkCount = $('#bulk-count');
    var summary = $('#toolbar-summary');
    if (bulkActions) bulkActions.hidden = selectedCount === 0;
    if (bulkCount) bulkCount.textContent = selectedCount ? selectedCount + ' selected' : '';
    if (summary) summary.textContent = threads.length + ' conversation' + (threads.length === 1 ? '' : 's');
  }

  function renderList() {
    var account = activeAccount();
    var list = $('#message-list');
    if (!account) { list.innerHTML = ''; return; }
    var threads = folderThreads(account, state.folder);
    updateBulkToolbar(threads);

    if (!threads.length) {
      var emptyCopy = {
        inbox: ['Your Inbox is empty', state.search ? 'No messages match that search.' : 'Click Compose to send an email or share your address to receive mail.'],
        starred: ['Nothing starred yet', 'Click the star icon on any message to save it here.'],
        sent: ['No sent messages yet', 'Emails you send through Cosmic Mail appear here.'],
        drafts: ['No drafts saved', 'Start composing an email and close it to save a draft automatically.'],
        archive: ['Nothing archived', 'Archive conversations to keep your Inbox clean.'],
        all: ['No mail yet', 'Your Inbox, Sent, and Archive messages will appear here.'],
        trash: ['Trash is empty', 'Deleted messages stay here until you empty the trash.']
      };
      var empty = emptyCopy[state.folder] || emptyCopy.inbox;
      var icon = state.folder === 'trash' ? '#i-trash' : (state.folder === 'sent' ? '#i-send' : '#i-inbox');
      list.innerHTML = '<div class="empty-list"><div class="empty-icon"><svg class="icon"><use href="' + icon + '"/></svg></div>' +
        '<h2>' + escapeHtml(empty[0]) + '</h2><p>' + escapeHtml(empty[1]) + '</p></div>';
      return;
    }

    list.innerHTML = threads.map(function (thread) {
      var message = thread.latest;
      var isSent = message.folder === 'sent';
      var isDraft = message.folder === 'drafts';
      var who = isDraft
        ? 'Draft' + (message.to ? ' · To: ' + message.to : '')
        : (isSent ? 'To: ' + ((message.toList && message.toList.join(', ')) || message.to || '(recipient)') : (message.fromName || message.fromAddress));
      var avatarName = isSent ? ((message.toList && message.toList[0]) || message.to || 'S') : (message.fromName || message.fromAddress || 'C');
      var unread = thread.messages.some(function (m) { return m.folder === 'inbox' && !m.read; });
      var selected = thread.messages.some(function (m) { return m.id === state.messageId; });
      var checked = state.selectedIds.has(message.id);
      var anyStarred = thread.messages.some(function (m) { return m.starred; });
      var hasAttach = thread.messages.some(function (m) { return (m.attachments && m.attachments.length) || Number(m.attachmentCount) > 0; });
      var snippet = String(message.text || '').replace(/\s+/g, ' ').trim().slice(0, 95);
      return '<div class="message-item' + (unread ? ' unread' : '') + (selected ? ' selected' : '') + '" role="listitem">' +
        '<div class="message-item-controls">' +
          '<input type="checkbox" class="row-check" data-select="' + escapeHtml(message.id) + '" aria-label="Select conversation"' + (checked ? ' checked' : '') + '>' +
          '<button type="button" class="row-star' + (anyStarred ? ' starred' : '') + '" data-star="' + escapeHtml(message.id) + '" aria-label="Star conversation" title="Star">' +
            '<svg class="icon"><use href="#i-star"/></svg></button>' +
        '</div>' +
        '<button type="button" class="message-row-main" data-message="' + escapeHtml(message.id) + '" aria-label="' + escapeHtml((unread ? 'Unread: ' : '') + subjectText(message)) + '">' +
          '<span class="message-avatar">' + escapeHtml(initials(avatarName)) + '</span>' +
          '<span class="message-content">' +
            '<span class="message-top"><span class="message-from">' + escapeHtml(who) + '</span><span class="message-date">' + escapeHtml(shortDate(message.date)) + '</span></span>' +
            '<span class="message-subject">' + escapeHtml(subjectText(message)) +
              (thread.messages.length > 1 ? '<span class="thread-badge">' + thread.messages.length + '</span>' : '') +
            '</span>' +
            '<span class="message-snippet">' + escapeHtml(snippet || 'No message text.') + '</span>' +
            (hasAttach ? '<span class="row-attach-pill"><svg class="icon"><use href="#i-paperclip"/></svg> Attachment</span>' : '') +
          '</span>' +
        '</button>' +
        '<div class="row-quick-actions">' +
          (message.folder === 'inbox' ? '<button type="button" class="icon-btn" data-quick-archive="' + escapeHtml(message.id) + '" title="Archive" aria-label="Archive"><svg class="icon"><use href="#i-archive"/></svg></button>' : '') +
          '<button type="button" class="icon-btn danger" data-delete="' + escapeHtml(message.id) + '" title="Delete" aria-label="Delete"><svg class="icon"><use href="#i-trash"/></svg></button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderAttachmentSection(account, message) {
    var attachments = Array.isArray(message.attachments) ? message.attachments : [];
    if (attachments.length) {
      return '<section class="reader-attachments" aria-label="Message attachments">' +
        '<div class="reader-attachments-title">Attachments · ' + attachments.length + '</div>' +
        attachments.map(function (attachment, index) {
          var key = String(message.id) + ':' + index;
          var downloading = state.downloadingAttachmentKey === key;
          var available = !!(attachment.dataBase64 || attachmentRequestPath(account, message, attachment));
          return '<div class="reader-attachment-row">' +
            '<span class="attachment-icon"><svg class="icon"><use href="#i-paperclip"/></svg></span>' +
            '<span class="attachment-file"><strong>' + escapeHtml(attachment.filename) + '</strong><small>' +
              escapeHtml(attachment.contentType || 'File') + ' · ' + escapeHtml(formatBytes(attachment.size)) +
            '</small></span>' +
            '<button type="button" class="text-btn attachment-download" data-download-msg="' + escapeHtml(message.id) + '" data-download-attachment="' + index + '"' +
              (downloading || !available ? ' disabled' : '') + '>' +
              (downloading ? 'Downloading…' : (available ? 'Download' : 'Unavailable')) +
            '</button></div>';
        }).join('') + '</section>';
    }
    if ((Number(message.attachmentCount) || 0) > 0) {
      return '<p class="reader-attachment-note">This message says it has an attachment, but the provider did not return downloadable file details. Try loading the whole message again.</p>';
    }
    return '';
  }

  function renderSingleThreadCard(account, message, isLatest, totalCount) {
    var expanded = isLatest || totalCount === 1 || state.expandedThreadIds.has(message.id);
    if (!expanded) {
      var snippet = String(message.text || '').replace(/\s+/g, ' ').trim().slice(0, 100);
      return '<div class="thread-card collapsed" data-toggle-thread-card="' + escapeHtml(message.id) + '">' +
        '<div class="thread-card-head">' +
          '<div class="reader-avatar">' + escapeHtml(initials(message.fromName || message.fromAddress)) + '</div>' +
          '<div class="reader-meta-text"><strong>' + escapeHtml(message.fromName || message.fromAddress) + '</strong><span>' + escapeHtml(snippet || '(No text)') + '</span></div>' +
          '<div class="reader-date"><span>' + escapeHtml(shortDate(message.date)) + '</span></div>' +
        '</div>' +
      '</div>';
    }

    var paragraphs = String(message.text || '').split(/\n{2,}/).filter(function (part) { return part.trim(); });
    if (!paragraphs.length) paragraphs = ['(No message text.)'];
    var pics = (message.images && message.images.length) ? message.images : (message.image && message.image.src ? [message.image.src] : []);
    pics = pics.map(safeImageSrc).filter(Boolean).slice(0, 8);
    var imageHtml = '';
    if (pics.length && state.shownImages.has(message.id)) {
      imageHtml = pics.map(function (src) {
        return '<figure class="mail-image"><img src="' + escapeHtml(src) + '" alt="Picture from this email" loading="lazy" referrerpolicy="no-referrer"><figcaption>Picture shown because you asked.</figcaption></figure>';
      }).join('');
    } else if (pics.length) {
      imageHtml = '<div class="image-shield"><div class="image-shield-icon"><svg class="icon"><use href="#i-image-off"/></svg></div>' +
        '<div class="image-shield-copy"><strong>Images hidden</strong>' +
        '<p>This message contains ' + pics.length + ' picture' + (pics.length === 1 ? '' : 's') + '. Loading ' + (pics.length === 1 ? 'it' : 'them') + ' could reveal when you opened this email.</p>' +
        '<button type="button" class="show-images-btn" data-show-images="' + escapeHtml(message.id) + '"><svg class="icon"><use href="#i-eye-off"/></svg> Show images</button>' +
        '</div></div>';
    }
    var detailNote = '';
    if (message.needDetail) {
      var detailCopy = message.loadingDetail
        ? 'Loading the rest of this message…'
        : (message.detailError === 'busy' ? 'DuckMail is busy. Wait a minute, then try again.' : 'Showing the first part of this message.');
      detailNote = '<div class="reader-loading"><span>' + escapeHtml(detailCopy) + '</span>' +
        (message.loadingDetail ? '' : '<button type="button" class="text-btn" data-load-detail="' + escapeHtml(message.id) + '">Load the whole message</button>') +
        '</div>';
    }

    var toDisplay = (message.toList && message.toList.length ? message.toList.join(', ') : message.to) || account.address;
    var ccDisplay = message.ccList && message.ccList.length ? ' · cc ' + message.ccList.join(', ') : '';
    var statusLabel = message.folder === 'sent' ? sentDeliveryLabel(message.externalStatus) : 'Received';
    var diagnosticCode = /^external-failed:(agentmail-[a-z-]+)$/.exec(message.externalStatus || '')?.[1];
    var diagnostic = message.folder === 'sent' && diagnosticCode ? externalSendProblem(diagnosticCode) : '';

    return '<div class="thread-card">' +
      '<div class="thread-card-head" data-toggle-thread-card="' + escapeHtml(message.id) + '">' +
        '<div class="reader-avatar">' + escapeHtml(initials(message.fromName || message.fromAddress)) + '</div>' +
        '<div class="reader-meta-text"><strong>' + escapeHtml(message.fromName || message.fromAddress) + '</strong><span>' +
          escapeHtml((message.fromAddress || '') + ' · to ' + toDisplay + ccDisplay) + '</span></div>' +
        '<div class="reader-date"><span>' + escapeHtml(fullDate(message.date)) + '</span><span>' + escapeHtml(statusLabel) + '</span></div>' +
      '</div>' +
      '<div class="thread-card-body">' +
        '<div class="reader-body">' + paragraphs.map(function (part) {
          return '<p>' + escapeHtml(part).replace(/\n/g, '<br>') + '</p>';
        }).join('') + '</div>' +
        (diagnostic ? '<p class="reader-loading">' + escapeHtml(diagnostic) + ' Check AgentMail Sent before trying again.</p>' : '') +
        detailNote +
        renderAttachmentSection(account, message) +
        imageHtml +
      '</div>' +
    '</div>';
  }

  function renderReader() {
    var account = activeAccount();
    var article = $('#reader-article');
    var empty = $('#reader-empty');
    var appView = $('#app-view');
    var message = activeMessage();
    if (!account || !message) {
      state.messageId = null;
      article.hidden = true;
      empty.hidden = false;
      appView.classList.remove('reader-open');
      return;
    }
    empty.hidden = true;
    article.hidden = false;
    appView.classList.add('reader-open');

    var thread = threadMessagesFor(account, message);
    if (!thread.length) thread = [message];
    var latest = thread[thread.length - 1];
    var isTrash = latest.folder === 'trash';
    var kicker = isTrash ? 'IN TRASH' : (latest.folder === 'sent' ? 'SENT THREAD' : 'CONVERSATION');

    var inlineHtml = '';
    if (state.inlineReply && state.inlineReply.targetId === latest.id) {
      inlineHtml = '<section class="inline-reply-box" aria-label="Inline reply">' +
        '<div class="inline-reply-head">' +
          '<span><strong>' + escapeHtml(state.inlineReply.modeLabel) + '</strong> to ' + escapeHtml(state.inlineReply.to || '(choose recipient)') + '</span>' +
          '<button type="button" class="text-btn" data-inline-reply-popout>Pop out to Compose</button>' +
        '</div>' +
        '<textarea id="inline-reply-text" class="inline-reply-textarea" placeholder="Write your reply...">' + escapeHtml(state.inlineReply.body || '') + '</textarea>' +
        '<div class="inline-reply-foot">' +
          '<button type="button" class="gmail-send-btn" data-inline-reply-send><svg class="icon"><use href="#i-send"/></svg><span>Send</span></button>' +
          '<button type="button" class="outline-btn" data-inline-reply-cancel>Discard</button>' +
        '</div>' +
      '</section>';
    }

    article.innerHTML =
      '<button type="button" class="reader-back" data-close-reader><svg class="icon"><use href="#i-arrow"/></svg> Back to mail</button>' +
      '<div class="thread-head-bar">' +
        '<div><div class="reader-kicker">' + escapeHtml(kicker) + '</div><h2 class="reader-subject">' + escapeHtml(subjectText(latest)) +
          (thread.length > 1 ? '<span class="thread-count-pill">' + thread.length + ' messages</span>' : '') +
        '</h2></div>' +
        '<div class="reader-actions">' +
          (latest.folder === 'inbox' ? '<button type="button" class="icon-btn" data-quick-archive="' + escapeHtml(latest.id) + '" title="Archive" aria-label="Archive"><svg class="icon"><use href="#i-archive"/></svg></button>' : '') +
          '<button type="button" class="icon-btn' + (latest.starred ? ' starred' : '') + '" data-star="' + escapeHtml(latest.id) + '" title="' + (latest.starred ? 'Unstar' : 'Star') + '" aria-label="Star"><svg class="icon"><use href="#i-star"/></svg></button>' +
          '<button type="button" class="icon-btn danger" data-delete="' + escapeHtml(latest.id) + '" title="' + (isTrash ? 'Delete forever' : 'Move to trash') + '" aria-label="Delete"><svg class="icon"><use href="#i-trash"/></svg></button>' +
        '</div>' +
      '</div>' +
      '<div class="thread-cards">' +
        thread.map(function (item, idx) {
          return renderSingleThreadCard(account, item, idx === thread.length - 1, thread.length);
        }).join('') +
      '</div>' +
      '<div class="thread-action-bar">' +
        '<button type="button" class="reader-reply" data-reply="' + escapeHtml(latest.id) + '"><svg class="icon"><use href="#i-reply"/></svg> Reply</button>' +
        '<button type="button" class="reader-reply" data-reply-all="' + escapeHtml(latest.id) + '"><svg class="icon"><use href="#i-reply"/></svg> Reply all</button>' +
        '<button type="button" class="reader-reply" data-forward="' + escapeHtml(latest.id) + '"><svg class="icon"><use href="#i-forward"/></svg> Forward</button>' +
        '<span class="reader-foot-note"><svg class="icon"><use href="#i-shield"/></svg> Pictures blocked by default</span>' +
      '</div>' +
      inlineHtml;
  }

  function updateAddressButtons() {
    var atMax = state.vault && state.vault.accounts.length >= MAX_ACCOUNTS;
    ['#new-address-top', '#side-new-address', '#new-address-hint'].forEach(function (selector) {
      var button = $(selector);
      if (!button) return;
      button.disabled = !!atMax;
      button.title = atMax ? 'You can keep 5 addresses open at once.' : '';
    });
    var left = $('#new-address-left');
    if (left && state.vault) {
      left.textContent = state.vault.accounts.length + ' of ' + MAX_ACCOUNTS + ' addresses used.';
    }
  }

  /* --------------------------------------------------------------- actions */
  function markSeen(account, message) {
    if (message.cosmicInternal) {
      cosmicMailSyncUpdate(account, [message.id], { read: true });
      return;
    }
    if (!message.real || !account.api) return;
    mailRequest(account, '/messages/' + encodeURIComponent(message.id), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/merge-patch+json' },
      body: JSON.stringify({ seen: true })
    }).catch(function () { /* local state still shows it read */ });
  }

  function openMessage(id) {
    var account = activeAccount();
    if (!account) return;
    var message = findMessage(account, id);
    if (!message) return;
    if (message.folder === 'drafts') {
      openComposeDock({
        draftId: message.id,
        to: (message.toList && message.toList.join(', ')) || message.to || '',
        cc: (message.ccList && message.ccList.join(', ')) || '',
        bcc: (message.bccList && message.bccList.join(', ')) || '',
        subject: message.subject || '',
        text: message.text || '',
        html: message.html || '',
        threadId: message.threadId || '',
        attachments: message.attachments || []
      });
      return;
    }
    state.inlineReply = null;
    if (message.folder === 'inbox' && !message.read) {
      message.read = true;
      markSeen(account, message);
      queueSave();
    }
    state.messageId = id;
    render();
    var reader = $('#reader');
    if (reader) reader.scrollTop = 0;
    ensureDetail(account, message);
  }

  function closeReader() {
    state.messageId = null;
    state.inlineReply = null;
    renderList();
    renderReader();
  }

  function toggleStar(id) {
    var account = activeAccount();
    if (!account) return;
    var message = findMessage(account, id);
    if (!message) return;
    message.starred = !message.starred;
    if (message.cosmicInternal) cosmicMailSyncUpdate(account, [message.id], { starred: message.starred });
    if (state.folder === 'starred' && !message.starred) state.messageId = null;
    queueSave();
    render();
  }

  function archiveMessage(id) {
    var account = activeAccount();
    if (!account) return;
    var message = findMessage(account, id);
    if (!message) return;
    message.folder = 'archive';
    message.localFolderOverride = true;
    if (message.cosmicInternal) cosmicMailSyncUpdate(account, [message.id], { folder: 'archive' });
    if (state.messageId === id) state.messageId = null;
    state.selectedIds.delete(id);
    queueSave();
    render();
    showToast('Conversation archived.');
  }

  function deleteOnServer(account, message) {
    if (message.cosmicInternal) {
      cosmicMailSyncDelete(account, [message.id]);
      return;
    }
    if (!message.real || !account.api) return;
    mailRequest(account, '/messages/' + encodeURIComponent(message.id), { method: 'DELETE' })
      .catch(function () { /* the copy on this device is already gone */ });
  }

  function deleteMessage(id) {
    var account = activeAccount();
    if (!account) return;
    var message = findMessage(account, id);
    if (!message) return;
    var wasTrash = message.folder === 'trash';
    if (wasTrash) {
      if (!window.confirm('Delete this message forever? This cannot be undone.')) return;
      account.messages = account.messages.filter(function (item) { return item.id !== id; });
      deleteOnServer(account, message);
    } else {
      message.folder = 'trash';
      message.localFolderOverride = true;
      if (message.cosmicInternal) cosmicMailSyncUpdate(account, [message.id], { folder: 'trash' });
    }
    state.selectedIds.delete(id);
    if (state.messageId === id) state.messageId = null;
    queueSave();
    render();
    showToast(wasTrash ? 'Deleted forever.' : 'Moved to Trash.');
  }

  function applyBulkAction(action) {
    var account = activeAccount();
    if (!account || !state.selectedIds.size) return;
    var ids = Array.from(state.selectedIds);
    var cosmicIds = [];
    ids.forEach(function (id) {
      var m = findMessage(account, id);
      if (!m) return;
      if (m.cosmicInternal) cosmicIds.push(id);
      if (action === 'archive') { m.folder = 'archive'; m.localFolderOverride = true; }
      else if (action === 'trash') {
        if (m.folder === 'trash') {
          account.messages = account.messages.filter(function (item) { return item.id !== id; });
          deleteOnServer(account, m);
        } else {
          m.folder = 'trash';
          m.localFolderOverride = true;
        }
      } else if (action === 'read') { m.read = true; markSeen(account, m); }
      else if (action === 'unread') { m.read = false; }
    });
    if (cosmicIds.length) {
      if (action === 'archive') cosmicMailSyncUpdate(account, cosmicIds, { folder: 'archive' });
      else if (action === 'trash' && state.folder !== 'trash') cosmicMailSyncUpdate(account, cosmicIds, { folder: 'trash' });
      else if (action === 'read') cosmicMailSyncUpdate(account, cosmicIds, { read: true });
      else if (action === 'unread') cosmicMailSyncUpdate(account, cosmicIds, { read: false });
    }
    state.selectedIds.clear();
    if (action === 'archive' || action === 'trash') state.messageId = null;
    queueSave();
    render();
    showToast('Updated ' + ids.length + ' conversation' + (ids.length === 1 ? '' : 's') + '.');
  }

  function emptyTrash() {
    var account = activeAccount();
    if (!account) return;
    var trashed = account.messages.filter(function (message) { return message.folder === 'trash'; });
    if (!trashed.length) return;
    if (!window.confirm('Empty the trash? ' + trashed.length + ' message' + (trashed.length === 1 ? '' : 's') + ' will be deleted forever.')) return;
    trashed.forEach(function (message) { deleteOnServer(account, message); });
    cosmicMailSyncDelete(account, [], 'trash');
    account.messages = account.messages.filter(function (message) { return message.folder !== 'trash'; });
    state.messageId = null;
    state.selectedIds.clear();
    queueSave();
    render();
    showToast('Trash emptied.');
  }

  function switchAccount(id) {
    if (!state.vault || id === state.vault.activeId) return;
    if (!state.vault.accounts.some(function (account) { return account.id === id; })) return;
    state.vault.activeId = id;
    state.folder = 'inbox';
    state.messageId = null;
    state.search = '';
    state.selectedIds.clear();
    state.shownImages.clear();
    state.inlineReply = null;
    var search = $('#search');
    if (search) search.value = '';
    queueSave();
    render();
    var account = activeAccount();
    if (account) showToast('Now reading ' + account.address + '.');
    pollAll(false);
  }

  function switchFolder(folder) {
    if (!['inbox', 'starred', 'sent', 'drafts', 'archive', 'all', 'trash'].includes(folder)) return;
    state.folder = folder;
    state.messageId = null;
    state.inlineReply = null;
    state.selectedIds.clear();
    render();
  }

  /* --------------------------------------------------------------- modals */
  function openModal(id) {
    var modal = $('#' + id);
    if (!modal) return;
    modal.hidden = false;
    window.setTimeout(function () {
      var first = modal.querySelector('input, textarea, button');
      if (first) first.focus();
    }, 40);
  }

  function closeModal(id) {
    var modal = $('#' + id);
    if (modal) modal.hidden = true;
  }

  function closeAnyModal() {
    var open = $$('.modal').filter(function (modal) { return !modal.hidden; });
    if (open.length) {
      closeModal(open[open.length - 1].id);
      return true;
    }
    return false;
  }

  function openNewAddress() {
    if (!state.vault) return;
    if (state.vault.accounts.length >= MAX_ACCOUNTS) {
      showToast('You can keep 5 addresses open at once. Remove one before adding another.');
      return;
    }
    setError('#new-address-error', '');
    $('#new-local').value = '';
    updateAddressButtons();
    openModal('new-address-modal');
    ensureDomains().catch(function () { /* checked when they press create */ });
  }

  async function handleNewAddress(event) {
    event.preventDefault();
    if (!state.vault || state.busy) return;
    var local = cleanLocal($('#new-local').value);
    setError('#new-address-error', '');
    if (!local) {
      setError('#new-address-error', 'Choose a name for the new address.');
      $('#new-local').focus();
      return;
    }
    if (!validLocal(local)) {
      setError('#new-address-error', 'Use 3–24 letters, numbers, dots or dashes for the address name.');
      $('#new-local').focus();
      return;
    }
    if (state.vault.accounts.some(function (account) { return account.localPart === local; })) {
      setError('#new-address-error', 'That address is already open in this mailbox.');
      $('#new-local').focus();
      return;
    }
    if (state.vault.accounts.length >= MAX_ACCOUNTS) {
      setError('#new-address-error', 'You can keep 5 addresses open at once.');
      return;
    }
    var button = $('#new-address-form button[type="submit"]');
    state.busy = true;
    setBusy(button, true, 'Creating address…');
    try {
      await ensureStorageAvailable();
      var account = await createRealAccount(local);
      account.cosmicSecret = toB64(randomBytes(24));
      state.vault.accounts.push(account);
      state.vault.activeId = account.id;
      state.folder = 'inbox';
      state.messageId = null;
      state.search = '';
      state.shownImages.clear();
      queueSave();
      closeModal('new-address-modal');
      render();
      var search = $('#search');
      if (search) search.value = '';
      showToast(account.address + ' is ready.');
      pollAll(false);
    } catch (error) {
      setError('#new-address-error', createErrorMessage(error));
    } finally {
      state.busy = false;
      setBusy(button, false, 'Creating address…', 'Create address');
    }
  }

  /* --------------------------------------------------------------- Compose & In-App Sending */
  function parseAddressInput(raw) {
    return String(raw || '').split(/[,;\n]+/).map(function (s) { return s.trim().toLowerCase(); }).filter(validEmail);
  }

  function renderComposeAttachments() {
    var box = $('#compose-attachments-list');
    if (!box) return;
    var files = state.compose.attachments || [];
    if (!files.length) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.innerHTML = files.map(function (att, idx) {
      return '<span class="compose-attach-chip">' +
        '<span>' + escapeHtml(att.filename) + ' (' + escapeHtml(formatBytes(att.size)) + ')</span>' +
        '<button type="button" data-remove-attach="' + idx + '" aria-label="Remove attachment">&times;</button>' +
      '</span>';
    }).join('');
  }

  function populateComposeFromSelect(selectedId) {
    var sel = $('#compose-from');
    if (!sel || !state.vault) return;
    sel.innerHTML = state.vault.accounts.map(function (acc) {
      return '<option value="' + escapeHtml(acc.id) + '"' + (acc.id === selectedId ? ' selected' : '') + '>' + escapeHtml(acc.address) + '</option>';
    }).join('');
  }

  function openComposeDock(opts) {
    if (!state.vault) return;
    var o = opts || {};
    var dock = $('#compose-dock');
    if (!dock) return;
    var active = activeAccount();
    populateComposeFromSelect(o.fromId || (active && active.id));
    $('#compose-to').value = o.to || '';
    $('#compose-cc').value = o.cc || '';
    $('#compose-bcc').value = o.bcc || '';
    $('#compose-cc-row').hidden = !(o.cc || o.bcc);
    $('#compose-bcc-row').hidden = !(o.cc || o.bcc);
    $('#compose-subject').value = o.subject || '';
    var editor = $('#compose-editor');
    if (o.html) {
      editor.innerHTML = o.html;
    } else if (o.text) {
      editor.textContent = o.text;
    } else {
      editor.innerHTML = '';
    }
    state.compose.open = true;
    state.compose.minimized = false;
    state.compose.draftId = o.draftId || null;
    state.compose.threadId = o.threadId || '';
    state.compose.attachments = Array.isArray(o.attachments) ? o.attachments.slice() : [];
    renderComposeAttachments();
    setError('#compose-error', '');
    $('#compose-agentmail-status').textContent = '';
    $('#compose-draft-status').textContent = o.draftId ? 'Draft loaded' : '';
    $('#compose-dock-title').textContent = o.subject ? o.subject : 'New Message';
    $('#compose-suggestions').hidden = true;
    dock.classList.remove('minimized');
    dock.hidden = false;
    window.setTimeout(function () {
      if (!o.to) $('#compose-to').focus();
      else editor.focus();
    }, 40);
  }

  function saveComposeDraft() {
    if (!state.vault || !state.compose.open) return;
    var fromId = $('#compose-from').value;
    var account = state.vault.accounts.find(function (item) { return item.id === fromId; }) || activeAccount();
    if (!account) return;
    var to = $('#compose-to').value.trim();
    var cc = $('#compose-cc').value.trim();
    var bcc = $('#compose-bcc').value.trim();
    var subject = $('#compose-subject').value.trim();
    var editor = $('#compose-editor');
    var text = (editor.innerText || editor.textContent || '').trim();
    var html = editor.innerHTML || '';
    if (!to && !cc && !bcc && !subject && !text && !state.compose.attachments.length) return;

    var draft = state.compose.draftId ? findMessage(account, state.compose.draftId) : null;
    if (!draft) {
      draft = {
        id: uid(),
        folder: 'drafts',
        threadId: state.compose.threadId || threadKeyFromSubject(subject),
        fromName: account.localPart,
        fromAddress: account.address,
        to: to,
        toList: parseAddressInput(to),
        ccList: parseAddressInput(cc),
        bccList: parseAddressInput(bcc),
        subject: subject || '(no subject)',
        text: text,
        html: html,
        attachments: state.compose.attachments.slice(),
        attachmentCount: state.compose.attachments.length,
        images: [],
        read: true,
        starred: false,
        date: new Date().toISOString()
      };
      account.messages.push(draft);
      state.compose.draftId = draft.id;
    } else {
      draft.to = to;
      draft.toList = parseAddressInput(to);
      draft.ccList = parseAddressInput(cc);
      draft.bccList = parseAddressInput(bcc);
      draft.subject = subject || '(no subject)';
      draft.text = text;
      draft.html = html;
      draft.attachments = state.compose.attachments.slice();
      draft.attachmentCount = draft.attachments.length;
      draft.date = new Date().toISOString();
    }
    $('#compose-draft-status').textContent = 'Draft saved';
    queueSave();
    render();
  }

  function closeComposeDock(discard) {
    var dock = $('#compose-dock');
    if (!dock) return;
    window.clearTimeout(state.compose.draftTimer);
    if (discard) {
      var account = activeAccount();
      if (account && state.compose.draftId) {
        account.messages = account.messages.filter(function (m) { return m.id !== state.compose.draftId; });
        queueSave();
        render();
      }
      showToast('Draft discarded.');
    } else {
      saveComposeDraft();
    }
    state.compose.open = false;
    state.compose.minimized = false;
    state.compose.expanded = false;
    state.compose.draftId = null;
    state.compose.threadId = '';
    state.compose.attachments = [];
    dock.classList.remove('minimized', 'expanded');
    dock.hidden = true;
  }

  function sentDeliveryLabel(status) {
    status = String(status || '');
    if (status === 'sent-internal') return 'Delivered in Cosmic Mail';
    if (/^(?:accepted-external|sent-external):/.test(status)) return 'Accepted by mail provider';
    if (status === 'external-relay-not-configured') return 'External delivery unavailable';
    if (status) return 'External delivery not confirmed';
    return 'Delivery status unknown';
  }

  function externalSendProblem(code) {
    var messages = {
      'external-relay-not-configured': 'External sending is not configured.',
      'agentmail-not-configured': 'AgentMail setup is incomplete. Ask the owner to check the Worker settings.',
      'agentmail-sign-in-required': 'Sign in to your approved Cosmic Cloud account on this site, then try again.',
      'agentmail-sender-not-allowed': 'This Cosmic account and mailbox are not approved for AgentMail sending.',
      'agentmail-recipient-limit': 'Send to no more than five external recipients at a time.',
      'agentmail-daily-limit': 'The AgentMail daily recipient limit was reached. Try again after midnight UTC.',
      'agentmail-provider-limit': 'AgentMail returned a provider limit. Check the AgentMail dashboard before retrying.',
      'agentmail-provider-auth': 'AgentMail could not authenticate the configured key. Ask the owner to check it.',
      'agentmail-inbox-deactivated': 'The configured inbox is deactivated in AgentMail.',
      'agentmail-inbox-not-found': 'AgentMail could not find the configured sender inbox. Ask the owner to check it.',
      'agentmail-provider-rejected': 'AgentMail rejected this message. Check sender permissions and any recipient restrictions in AgentMail.',
      'agentmail-inbox-access-denied': 'The configured AgentMail key does not have access to that inbox.',
      'agentmail-unexpected-redirect': 'AgentMail unexpectedly redirected the request. Cosmic did not forward your key.',
      'agentmail-unexpected-response': 'AgentMail returned an unexpected response.',
      'agentmail-network-error': 'The Cosmic Worker could not connect to AgentMail’s public or regional endpoints.',
      'agentmail-timeout': 'AgentMail did not answer before the connection timed out.',
      'agentmail-provider-unavailable': 'AgentMail returned a temporary service error.',
      'agentmail-invalid-message': 'AgentMail could not accept this message. Check the recipient addresses and attachments.',
      'invalid-mailbox-secret': 'This browser could not verify ownership of the selected Cosmic Mail mailbox.',
      'mailbox-not-registered': 'This mailbox is not registered for Cosmic Mail sending.',
      'cosmic-mail-unavailable': 'The Cosmic Mail server is unavailable. Try again in a moment.'
    };
    return Object.hasOwn(messages, code) ? messages[code] : '';
  }

  function cosmicMailSendHeaders(secret) {
    var headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Cosmic-Mail-Secret': secret };
    try {
      // Never send the Cosmic Cloud token from a mirror to another origin.
      if (window.location.protocol === 'https:' && new URL(COSMIC_MAIL_API_BASE).origin === window.location.origin) {
        var account = JSON.parse(localStorage.getItem('cosmicCloudAccountV1') || 'null');
        var token = account && (account.account_token || account.accountToken);
        if (typeof token === 'string' && /^\S{1,512}$/.test(token) && typeof account.username === 'string' && account.username.length <= 256) {
          headers.Authorization = 'Bearer ' + token;
          headers['X-Cosmic-Username'] = 'uri:' + encodeURIComponent(account.username.toWellFormed());
        }
      }
    } catch (_) { /* internal mail can still use the mailbox secret */ }
    return headers;
  }

  async function checkAgentMailConnection() {
    if (!state.vault || !state.compose.open) return;
    var account = state.vault.accounts.find(function (item) { return item.id === $('#compose-from').value; }) || activeAccount();
    if (!account) return;
    var button = $('#compose-agentmail-check');
    var status = $('#compose-agentmail-status');
    button.disabled = true;
    status.textContent = 'Checking AgentMail without sending…';
    try {
      await ensureCosmicMailboxRegistered(account);
      var response = await fetchWithTimeout(COSMIC_MAIL_API_BASE + '/agentmail-check', {
        method: 'POST', headers: cosmicMailSendHeaders(ensureCosmicSecret(account)),
        body: JSON.stringify({address:account.address}), timeoutMs:12000
      });
      var data = await response.json().catch(function(){return {};});
      status.textContent = response.ok && data.ok ? ('AgentMail found the configured inbox' + (data.route && data.route !== 'primary' ? ' via ' + data.route : '') + '. No email was sent.') : (externalSendProblem(data.error) || 'The AgentMail check could not complete.');
    } catch (_) { status.textContent = 'Could not reach Cosmic Mail to run the connection check.'; }
    finally { button.disabled = false; }
  }

  async function dispatchMailThroughCosmic(fromAccount, payload) {
    await ensureCosmicMailboxRegistered(fromAccount);
    var secret = ensureCosmicSecret(fromAccount);
    var res = await fetchWithTimeout(COSMIC_MAIL_API_BASE + '/send', {
      method: 'POST',
      headers: cosmicMailSendHeaders(secret),
      body: JSON.stringify({
        from: fromAccount.address,
        fromName: fromAccount.localPart || fromAccount.address.split('@')[0],
        to: payload.to,
        cc: payload.cc,
        bcc: payload.bcc,
        subject: payload.subject || '(no subject)',
        text: payload.text || '',
        html: payload.html || '',
        threadId: payload.threadId || '',
        attachments: payload.attachments || []
      }),
      timeoutMs: 20000
    });
    var data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.ok) {
      throw new Error((externalSendProblem(data.error) || ('Mail server did not confirm the send (HTTP ' + res.status + ').')));
    }

    var sentMsg = {
      id: data.id || uid(),
      folder: 'sent',
      threadId: data.threadId || payload.threadId || threadKeyFromSubject(payload.subject),
      fromName: fromAccount.localPart || fromAccount.address,
      fromAddress: fromAccount.address,
      to: payload.to[0] || payload.cc[0] || payload.bcc[0] || '',
      toList: payload.to,
      ccList: payload.cc,
      bccList: payload.bcc,
      subject: payload.subject || '(no subject)',
      text: payload.text || '',
      html: payload.html || '',
      attachments: (payload.attachments || []).map(normalizeAttachment).filter(Boolean),
      attachmentCount: (payload.attachments || []).length,
      images: [],
      read: true,
      starred: false,
      date: new Date(data.createdAt || Date.now()).toISOString(),
      externalStatus: data.externalDelivery && data.externalDelivery.delivered ? 'accepted-external:' + (data.externalDelivery.provider || 'provider') : ((data.externalRecipients || []).length ? (data.externalDelivery && (data.externalDelivery.reason || (data.externalDelivery.provider === 'agentmail' && data.externalDelivery.error ? 'external-failed:' + data.externalDelivery.error : '')) || 'external-failed') : 'sent-internal'),
      cosmicInternal: true
    };
    fromAccount.messages.push(sentMsg);
    if (payload.draftId) {
      fromAccount.messages = fromAccount.messages.filter(function (m) { return m.id !== payload.draftId; });
    }
    queueSave();
    return data;
  }

  async function handleComposeSend(event) {
    event.preventDefault();
    if (!state.vault || state.compose.sending) return;
    var fromId = $('#compose-from').value;
    var fromAccount = state.vault.accounts.filter(function (a) { return a.id === fromId; })[0] || activeAccount();
    if (!fromAccount) return;

    var to = parseAddressInput($('#compose-to').value);
    var cc = parseAddressInput($('#compose-cc').value);
    var bcc = parseAddressInput($('#compose-bcc').value);
    var subject = $('#compose-subject').value.trim() || '(no subject)';
    var editor = $('#compose-editor');
    var text = (editor.innerText || editor.textContent || '').trim();
    var html = editor.innerHTML || '';

    setError('#compose-error', '');
    if (!to.length && !cc.length && !bcc.length) {
      setError('#compose-error', 'Enter at least one valid recipient email address.');
      $('#compose-to').focus();
      return;
    }
    if (!text && !state.compose.attachments.length) {
      setError('#compose-error', 'Write a message or attach a file before sending.');
      editor.focus();
      return;
    }

    var sendBtn = $('#compose-send');
    state.compose.sending = true;
    setBusy(sendBtn, true, 'Sending…');
    try {
      var result = await dispatchMailThroughCosmic(fromAccount, {
        to: to,
        cc: cc,
        bcc: bcc,
        subject: subject,
        text: text,
        html: html,
        threadId: state.compose.threadId,
        draftId: state.compose.draftId,
        attachments: state.compose.attachments
      });
      state.compose.draftId = null;
      closeComposeDock(false);
      render();
      var internalCount = Array.isArray(result.deliveredInternal) ? result.deliveredInternal.length : 0;
      var ext = result.externalDelivery || {};
      if (ext.delivered) {
        showToast('Accepted by the mail provider. Final delivery is not yet confirmed.');
      } else if (internalCount > 0 && (!result.externalRecipients || !result.externalRecipients.length)) {
        showToast('Sent via Cosmic Mail to ' + internalCount + ' recipient' + (internalCount === 1 ? '' : 's') + '.');
      } else if (externalSendProblem(ext.reason || ext.error)) {
        showToast('Delivered to Cosmic recipients only. ' + externalSendProblem(ext.reason || ext.error));
      } else if (ext.error) {
        showToast('External delivery was not confirmed. Check the provider before retrying; Cosmic recipients may have received it.');
      } else {
        showToast('Delivery was not confirmed. Check the message status before retrying.');
      }
      pollAll(false);
    } catch (error) {
      saveComposeDraft();
      setError('#compose-error', (error && error.message ? error.message : 'Could not send email right now.') + ' Your draft was kept.');
    } finally {
      state.compose.sending = false;
      setBusy(sendBtn, false, 'Sending…', 'Send');
    }
  }

  function composeNewEmail() {
    openComposeDock({});
  }

  function startReplyFlow(message, mode) {
    var account = activeAccount();
    if (!account || !message) return;
    var subject = String(message.subject || '');
    var isForward = mode === 'forward';
    if (isForward && !/^fwd?:/i.test(subject)) subject = 'Fwd: ' + subject;
    if (!isForward && !/^re:/i.test(subject)) subject = 'Re: ' + subject;

    var toList = [];
    var ccList = [];
    if (!isForward) {
      if (validEmail(message.fromAddress) && message.fromAddress.toLowerCase() !== account.address.toLowerCase()) {
        toList.push(message.fromAddress);
      } else if (message.toList && message.toList.length) {
        toList = message.toList.slice();
      } else if (validEmail(message.to)) {
        toList.push(message.to);
      }
      if (mode === 'reply-all') {
        [].concat(message.toList || [], message.ccList || []).forEach(function (addr) {
          var lower = String(addr || '').toLowerCase();
          if (lower && lower !== account.address.toLowerCase() && toList.indexOf(lower) === -1 && ccList.indexOf(lower) === -1) {
            ccList.push(lower);
          }
        });
      }
    }

    var quoted = String(message.text || '').trim().slice(0, 1800);
    var headerLine = '\n\n--- ' + (isForward ? 'Forwarded message' : 'Original message') + ' ---\nFrom: ' +
      String(message.fromName || message.fromAddress) + '\nDate: ' + fullDate(message.date) + '\nSubject: ' + subjectText(message) + '\n\n' + quoted;

    if (isForward) {
      openComposeDock({
        to: '',
        subject: subject,
        text: headerLine,
        threadId: '',
        attachments: (message.attachments || []).filter(function (a) { return !!a.dataBase64; })
      });
      return;
    }

    state.inlineReply = {
      targetId: message.id,
      threadId: message.threadId || threadKeyFromSubject(message.subject),
      modeLabel: mode === 'reply-all' ? 'Reply all' : 'Reply',
      to: toList.join(', '),
      cc: ccList.join(', '),
      subject: subject,
      quoted: headerLine,
      body: ''
    };
    renderReader();
    window.setTimeout(function () {
      var area = $('#inline-reply-text');
      if (area) area.focus();
    }, 30);
  }

  async function sendInlineReply() {
    var account = activeAccount();
    var ir = state.inlineReply;
    if (!account || !ir) return;
    var area = $('#inline-reply-text');
    var bodyText = area ? area.value.trim() : '';
    if (!bodyText) {
      showToast('Write a reply message first.');
      if (area) area.focus();
      return;
    }
    var to = parseAddressInput(ir.to);
    var cc = parseAddressInput(ir.cc);
    if (!to.length && !cc.length) {
      openComposeDock({ to: ir.to, cc: ir.cc, subject: ir.subject, text: bodyText + ir.quoted, threadId: ir.threadId });
      state.inlineReply = null;
      renderReader();
      return;
    }
    var sendBtn = $('[data-inline-reply-send]');
    setBusy(sendBtn, true, 'Sending…');
    try {
      var res = await dispatchMailThroughCosmic(account, {
        to: to,
        cc: cc,
        bcc: [],
        subject: ir.subject,
        text: bodyText + ir.quoted,
        html: '',
        threadId: ir.threadId,
        attachments: []
      });
      state.inlineReply = null;
      render();
      var ext = res.externalDelivery || {};
      if (res.externalRecipients && res.externalRecipients.length && !ext.delivered) {
        showToast('External reply delivery was not confirmed. Cosmic recipients may have received it.');
      } else if (ext.delivered) {
        showToast('Reply accepted by the mail provider; final delivery is not confirmed.');
      } else {
        showToast('Reply delivered in Cosmic Mail.');
      }
      pollAll(false);
    } catch (error) {
      showToast(error && error.message ? error.message : 'Could not send reply.');
    } finally {
      setBusy(sendBtn, false, 'Sending…', 'Send');
    }
  }

  function copyAddress() {
    var account = activeAccount();
    if (!account) return;
    var address = account.address;
    function done() { showToast('Address copied.'); }
    function fallback() {
      try {
        var field = document.createElement('textarea');
        field.value = address;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        document.execCommand('copy');
        field.remove();
        done();
      } catch (error) {
        showToast('Copy the address from the top of the inbox.');
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(address).then(done).catch(fallback);
    } else {
      fallback();
    }
  }

  async function lockMailbox() {
    var button = $('#lock-btn');
    if (button) button.disabled = true;
    await flushSave();
    window.clearInterval(state.pollTimer);
    state.vault = null;
    state.key = null;
    state.salt = null;
    state.messageId = null;
    state.inlineReply = null;
    state.shownImages.clear();
    if (button) button.disabled = false;
    showUnlock('Mailbox locked. Enter your passcode to open it again.');
  }

  /* --------------------------------------------------------------- events */
  function bind() {
    $('#create-form').addEventListener('submit', handleCreate);
    $('#unlock-form').addEventListener('submit', handleUnlock);
    $('#new-address-form').addEventListener('submit', handleNewAddress);
    $('#compose-form').addEventListener('submit', handleComposeSend);
    $('#compose-agentmail-check').addEventListener('click', checkAgentMailConnection);
    $('#compose-from').addEventListener('change', function () { $('#compose-agentmail-status').textContent = ''; });

    $$('.folder-btn').forEach(function (button) {
      button.addEventListener('click', function () { switchFolder(button.getAttribute('data-folder')); });
    });
    $$('.filter-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var kind = chip.getAttribute('data-filter');
        if (kind === 'unread') state.filterUnread = !state.filterUnread;
        if (kind === 'has:attachment') state.filterAttachment = !state.filterAttachment;
        chip.classList.toggle('active', kind === 'unread' ? state.filterUnread : state.filterAttachment);
        renderList();
      });
    });
    $('#select-all').addEventListener('change', function (event) {
      var account = activeAccount();
      if (!account) return;
      var threads = folderThreads(account, state.folder);
      if (event.target.checked) {
        threads.forEach(function (t) { state.selectedIds.add(t.latest.id); });
      } else {
        threads.forEach(function (t) { state.selectedIds.delete(t.latest.id); });
      }
      renderList();
    });
    $('#bulk-actions').addEventListener('click', function (event) {
      var btn = event.target.closest('[data-bulk]');
      if (btn) applyBulkAction(btn.getAttribute('data-bulk'));
    });

    $('#account-list').addEventListener('click', function (event) {
      var button = event.target.closest('[data-account]');
      if (button) switchAccount(button.getAttribute('data-account'));
    });
    $('#message-list').addEventListener('click', function (event) {
      var chk = event.target.closest('[data-select]');
      if (chk) {
        var id = chk.getAttribute('data-select');
        if (chk.checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        updateBulkToolbar(folderThreads(activeAccount(), state.folder));
        return;
      }
      var star = event.target.closest('[data-star]');
      if (star) { toggleStar(star.getAttribute('data-star')); return; }
      var arch = event.target.closest('[data-quick-archive]');
      if (arch) { archiveMessage(arch.getAttribute('data-quick-archive')); return; }
      var del = event.target.closest('[data-delete]');
      if (del) { deleteMessage(del.getAttribute('data-delete')); return; }
      var button = event.target.closest('[data-message]');
      if (button) openMessage(button.getAttribute('data-message'));
    });

    $('#reader-article').addEventListener('click', function (event) {
      var toggleCard = event.target.closest('[data-toggle-thread-card]');
      if (toggleCard && !event.target.closest('button, a')) {
        var cardId = toggleCard.getAttribute('data-toggle-thread-card');
        if (state.expandedThreadIds.has(cardId)) state.expandedThreadIds.delete(cardId);
        else state.expandedThreadIds.add(cardId);
        renderReader();
        return;
      }
      var reply = event.target.closest('[data-reply]');
      if (reply) {
        var acc = activeAccount();
        var msg = acc ? findMessage(acc, reply.getAttribute('data-reply')) : activeMessage();
        if (msg) startReplyFlow(msg, 'reply');
        return;
      }
      var replyAll = event.target.closest('[data-reply-all]');
      if (replyAll) {
        var accAll = activeAccount();
        var msgAll = accAll ? findMessage(accAll, replyAll.getAttribute('data-reply-all')) : activeMessage();
        if (msgAll) startReplyFlow(msgAll, 'reply-all');
        return;
      }
      var fwd = event.target.closest('[data-forward]');
      if (fwd) {
        var accFwd = activeAccount();
        var msgFwd = accFwd ? findMessage(accFwd, fwd.getAttribute('data-forward')) : activeMessage();
        if (msgFwd) startReplyFlow(msgFwd, 'forward');
        return;
      }
      if (event.target.closest('[data-inline-reply-send]')) { sendInlineReply(); return; }
      if (event.target.closest('[data-inline-reply-cancel]')) { state.inlineReply = null; renderReader(); return; }
      if (event.target.closest('[data-inline-reply-popout]')) {
        var ir = state.inlineReply;
        var area = $('#inline-reply-text');
        var text = (area ? area.value : '') + (ir ? ir.quoted : '');
        state.inlineReply = null;
        renderReader();
        if (ir) openComposeDock({ to: ir.to, cc: ir.cc, subject: ir.subject, text: text, threadId: ir.threadId });
        return;
      }
      var attachment = event.target.closest('[data-download-attachment]');
      if (attachment) {
        downloadAttachment(attachment.getAttribute('data-download-msg') || state.messageId, attachment.getAttribute('data-download-attachment'));
        return;
      }
      var show = event.target.closest('[data-show-images]');
      if (show) { state.shownImages.add(show.getAttribute('data-show-images')); renderReader(); return; }
      var star = event.target.closest('[data-star]');
      if (star) { toggleStar(star.getAttribute('data-star')); return; }
      var arch = event.target.closest('[data-quick-archive]');
      if (arch) { archiveMessage(arch.getAttribute('data-quick-archive')); return; }
      var del = event.target.closest('[data-delete]');
      if (del) { deleteMessage(del.getAttribute('data-delete')); return; }
      var load = event.target.closest('[data-load-detail]');
      if (load) {
        var account = activeAccount();
        var message = account ? findMessage(account, load.getAttribute('data-load-detail')) : null;
        if (account && message) ensureDetail(account, message);
        return;
      }
      if (event.target.closest('[data-close-reader]')) closeReader();
    });

    $('#search').addEventListener('input', function (event) {
      state.search = event.target.value;
      renderList();
    });
    $('#copy-address').addEventListener('click', copyAddress);
    $('#compose-btn').addEventListener('click', composeNewEmail);
    $('#compose-top').addEventListener('click', composeNewEmail);
    $('#compose-cc-toggle').addEventListener('click', function () {
      var ccHidden = $('#compose-cc-row').hidden;
      $('#compose-cc-row').hidden = !ccHidden;
      $('#compose-bcc-row').hidden = !ccHidden;
    });
    $('#compose-minimize').addEventListener('click', function (e) {
      e.stopPropagation();
      state.compose.minimized = !state.compose.minimized;
      $('#compose-dock').classList.toggle('minimized', state.compose.minimized);
    });
    $('#compose-dock-head').addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      if (state.compose.minimized) {
        state.compose.minimized = false;
        $('#compose-dock').classList.remove('minimized');
      }
    });
    $('#compose-expand').addEventListener('click', function (e) {
      e.stopPropagation();
      state.compose.expanded = !state.compose.expanded;
      state.compose.minimized = false;
      $('#compose-dock').classList.remove('minimized');
      $('#compose-dock').classList.toggle('expanded', state.compose.expanded);
    });
    $('#compose-close').addEventListener('click', function (e) { e.stopPropagation(); closeComposeDock(false); });
    $('#compose-discard').addEventListener('click', function () { closeComposeDock(true); });

    $$('.compose-format-bar [data-fmt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cmd = btn.getAttribute('data-fmt');
        $('#compose-editor').focus();
        if (cmd === 'createLink') {
          var url = window.prompt('Enter link URL (https://...)');
          if (url && /^https?:\/\//i.test(url.trim())) document.execCommand('createLink', false, url.trim());
        } else {
          document.execCommand(cmd, false, null);
        }
      });
    });

    $('#compose-attach-input').addEventListener('change', function (event) {
      var files = Array.prototype.slice.call(event.target.files || []);
      event.target.value = '';
      files.forEach(function (file) {
        if (state.compose.attachments.length >= 5) { showToast('Maximum 5 attachments per message.'); return; }
        if (file.size > 1500000) { showToast(file.name + ' is larger than 1.5 MB.'); return; }
        var reader = new FileReader();
        reader.onload = function () {
          var result = String(reader.result || '');
          var comma = result.indexOf(',');
          var b64 = comma >= 0 ? result.slice(comma + 1) : '';
          if (!b64) return;
          state.compose.attachments.push({
            filename: safeAttachmentFilename(file.name),
            contentType: file.type || 'application/octet-stream',
            size: file.size,
            dataBase64: b64
          });
          renderComposeAttachments();
        };
        reader.readAsDataURL(file);
      });
    });

    $('#compose-attachments-list').addEventListener('click', function (event) {
      var rem = event.target.closest('[data-remove-attach]');
      if (!rem) return;
      var idx = Number(rem.getAttribute('data-remove-attach'));
      if (Number.isInteger(idx)) {
        state.compose.attachments.splice(idx, 1);
        renderComposeAttachments();
      }
    });

    var dirTimer = 0;
    $('#compose-to').addEventListener('input', function (event) {
      var raw = String(event.target.value || '');
      var token = raw.split(',').pop().trim();
      window.clearTimeout(dirTimer);
      if (token.length < 2) { $('#compose-suggestions').hidden = true; return; }
      dirTimer = window.setTimeout(async function () {
        var matches = await lookupMailDirectory(token);
        var box = $('#compose-suggestions');
        if (!box) return;
        if (!matches.length) { box.hidden = true; return; }
        box.hidden = false;
        box.innerHTML = matches.map(function (m) {
          return '<button type="button" class="suggestion-pill" data-pick-to="' + escapeHtml(m.address) + '">' +
            escapeHtml((m.displayName ? m.displayName + ' — ' : '') + m.address) + '</button>';
        }).join('');
      }, 220);
    });

    $('#compose-suggestions').addEventListener('click', function (event) {
      var pill = event.target.closest('[data-pick-to]');
      if (!pill) return;
      var addr = pill.getAttribute('data-pick-to');
      var parts = $('#compose-to').value.split(',');
      parts[parts.length - 1] = ' ' + addr;
      $('#compose-to').value = parts.join(',').replace(/^[\s,]+/, '') + ', ';
      $('#compose-suggestions').hidden = true;
      $('#compose-to').focus();
    });

    ['#compose-subject', '#compose-editor', '#compose-to'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('input', function () {
        if (sel === '#compose-subject') {
          $('#compose-dock-title').textContent = el.value.trim() || 'New Message';
        }
        window.clearTimeout(state.compose.draftTimer);
        state.compose.draftTimer = window.setTimeout(saveComposeDraft, 1500);
      });
    });

    ['#refresh-btn', '#refresh-top'].forEach(function (selector) {
      var button = $(selector);
      if (button) button.addEventListener('click', function () { pollAll(true); });
    });
    ['#new-address-top', '#new-address-hint', '#side-new-address'].forEach(function (selector) {
      var button = $(selector);
      if (button) button.addEventListener('click', openNewAddress);
    });
    $('#empty-trash').addEventListener('click', emptyTrash);
    $('#privacy-btn').addEventListener('click', function () { openModal('privacy-modal'); });
    $('#lock-btn').addEventListener('click', lockMailbox);

    window.addEventListener('focus', function () { if (state.vault) pollAll(false); });
    window.addEventListener('offline', function () {
      if (state.vault) setStatus('You are offline. Reconnect to check for mail.');
    });
    window.addEventListener('online', function () {
      if (state.vault) {
        setStatus('Connection restored. Checking mail…');
        pollAll(true);
      }
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.vault) pollAll(false);
    });

    document.addEventListener('click', function (event) {
      var closer = event.target.closest('[data-close]');
      if (closer) closeModal(closer.getAttribute('data-close'));
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (closeAnyModal()) return;
        if (state.compose.open) { closeComposeDock(false); return; }
        if ($('#app-view').classList.contains('reader-open')) closeReader();
        return;
      }
      if (!state.vault || $('#auth-view').hidden === false) return;
      var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (event.target && event.target.isContentEditable)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'c' || event.key === 'C') { event.preventDefault(); composeNewEmail(); }
      else if (event.key === '/') { event.preventDefault(); $('#search').focus(); }
      else if ((event.key === 'r' || event.key === 'R') && activeMessage()) {
        event.preventDefault();
        startReplyFlow(activeMessage(), 'reply');
      }
    });
    // Clear the inline error as soon as the person starts correcting it.
    ['#create-form', '#unlock-form', '#new-address-form', '#compose-form'].forEach(function (selector) {
      var form = $(selector);
      if (!form) return;
      form.addEventListener('input', function () {
        var error = form.querySelector('.form-error');
        if (error) error.textContent = '';
      });
    });
  }

  async function init() {
    bind();
    var record = null;
    try {
      record = await readRecord();
    } catch (error) {
      record = readLegacyRecord();
    }
    if (record) {
      showUnlock();
    } else {
      showCreate();
    }
    ensureDomains().catch(function () {
      setDomain('');
    });
    if (!cryptoReady) {
      setError('#create-error', 'This browser cannot create the encrypted mailbox. Please use a current browser.');
      var createButton = $('#create-form button[type="submit"]');
      if (createButton) createButton.disabled = true;
      var unlockButton = $('#unlock-form button[type="submit"]');
      if (unlockButton) unlockButton.disabled = true;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
