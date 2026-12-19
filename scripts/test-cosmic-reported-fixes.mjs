#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

const read = path => fs.readFileSync(path, 'utf8');
const wrapper = fs.readFileSync('scripts/cosmic-wrapper-controls.js', 'utf8');
const bridge = fs.readFileSync('scripts/cosmic-shift-lock-bridge.js', 'utf8');
const shell = fs.readFileSync('pages/lessons/game-shell.html', 'utf8');
const studio = fs.readFileSync('cosmic-studio.html', 'utf8');
const worker = fs.readFileSync('worker.js', 'utf8');
const cloudSource = fs.readFileSync('scripts/cosmic-cloud-profile.js', 'utf8');
const hub = fs.readFileSync('scripts/cosmic-hub.js', 'utf8');
const cc = fs.readFileSync('scripts/cosmic-command-center.js', 'utf8');
const indexHtml = fs.readFileSync('index.html', 'utf8');
const settingsHtml = fs.readFileSync('settings/settings.html', 'utf8');
const settingsJs = fs.readFileSync('settings/settings.js', 'utf8');

// 1. Single Report this game button in wrapper controls
{
  const matches = wrapper.match(/add\('⚠',\s*'Report this game'/g) || [];
  assert.equal(matches.length, 1, 'in-game toolbar must render exactly one Report this game button');
}

// 2. Rivals Shift Lock must only trigger via the Re-enter Shift Lock button
{
  assert.ok(!shell.includes('cosmic-request-pointer-lock'), 'game-shell must not auto-post cosmic-request-pointer-lock on clicks');
  assert.ok(!bridge.includes('cosmic-request-pointer-lock'), 'shift-lock bridge must not auto-lock via postMessage');
  assert.ok(!/document\.addEventListener\(['"](?:pointerdown|mousedown|click)['"],\s*tryLock/.test(bridge),
    'shift-lock bridge must not bind tryLock to document pointerdown/mousedown/click');

  let lockCalls = 0;
  let focusCalls = 0;
  const docListeners = new Map();
  const btnListeners = new Map();
  const lockBtn = {
    style: {},
    addEventListener(type, fn) { btnListeners.set(type, fn); }
  };
  const canvas = {
    focus() { focusCalls++; },
    requestPointerLock() { lockCalls++; return Promise.resolve(); }
  };
  const documentMock = {
    readyState: 'complete',
    pointerLockElement: null,
    body: { appendChild() {} },
    querySelector(sel) { return sel.includes('canvas') ? canvas : null; },
    createElement(tag) { assert.equal(tag, 'button'); return lockBtn; },
    addEventListener(type, fn) { docListeners.set(type, fn); }
  };
  const windowMock = { addEventListener() {}, setTimeout, clearTimeout };
  vm.runInNewContext(bridge, {
    window: windowMock,
    document: documentMock,
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => 0
  }, { filename: 'cosmic-shift-lock-bridge.js' });

  assert.equal(lockCalls, 0, 'loading the shift-lock bridge must not auto-lock pointer');
  assert.equal(docListeners.has('pointerdown'), false, 'no document pointerdown listener for auto shift lock');
  assert.equal(docListeners.has('mousedown'), false, 'no document mousedown listener for auto shift lock');
  assert.equal(docListeners.has('click'), false, 'no document click listener for auto shift lock');

  let prevented = false, stopped = false;
  btnListeners.get('click')({
    preventDefault() { prevented = true; },
    stopPropagation() { stopped = true; }
  });
  assert.ok(prevented && stopped, 'Re-enter Shift Lock button click cancels bubbling');
  assert.equal(focusCalls, 1, 'Re-enter Shift Lock button focuses canvas');
  assert.equal(lockCalls, 1, 'Re-enter Shift Lock button enters pointer lock');
}

// 3. Reported games visible in Cosmic Studio for TheDevilAngel
{
  assert.ok(studio.includes('id="moderator-console" hidden'), 'moderator console stays hidden in initial static markup');
  assert.ok(studio.includes("name==='thedevilangel'") && studio.includes('ownerAccountAuthAvailable()'),
    'Cosmic Studio identifies TheDevilAngel case-insensitively across session and Cloud account');
  assert.ok(studio.includes('if(isOwnerUser())loadAdminQueue({silent:true})'),
    'Cosmic Studio automatically loads reported games for TheDevilAngel');
  assert.ok(worker.includes("auth.key!=='thedevilangel'") && worker.includes('X-Cosmic-Admin-Verified'),
    'Worker permits server-verified TheDevilAngel Cloud sessions on moderation routes without trusting client headers');
  assert.ok(worker.includes("featureNotify(\n        'thedevilangel','game_report'"),
    'Submitting a game report notifies TheDevilAngel');
}

// 4. Cosmic Cloud & Logout progress persistence
{
  function makeCloudHarness({ username = 'alice', accountToken = 'tok-1', initial = {}, remote = {} } = {}) {
    const values = new Map(Object.entries({
      cosmicCloudAccountV1: JSON.stringify({ username, account_token: accountToken }),
      cosmicCurrentUserV1: username,
      ...initial
    }));
    let remoteProfile = remote;
    const events = [];
    const storage = {
      get length() { return values.size; },
      key(i) { return Array.from(values.keys())[i] ?? null; },
      getItem(k) { return values.has(k) ? values.get(k) : null; },
      setItem(k, v) { values.set(String(k), String(v)); },
      removeItem(k) { values.delete(k); },
      clear() { values.clear(); }
    };
    const jsonResp = (data, status = 200) => ({
      ok: status >= 200 && status < 300,
      status,
      headers: { get: name => name.toLowerCase() === 'content-type' ? 'application/json' : null },
      text: async () => JSON.stringify(data)
    });
    const fetchMock = async (url, options = {}) => {
      const method = String(options.method || 'GET').toUpperCase();
      const body = options.body ? JSON.parse(options.body) : null;
      if (method === 'GET') return jsonResp({ ok: true, profile: remoteProfile });
      if (String(url).includes('/api/cosmic-features')) return jsonResp({ ok: true, newly_unlocked: [] });
      if (String(url).includes('/api/cosmic-profile/resolve')) {
        if (body.choice === 'keep-local') {
          remoteProfile = { ...remoteProfile, syncBundle: body.local_bundle, syncUpdatedAt: Number(body.expected_updated_at || 0) + 10 };
        }
        return jsonResp({ ok: true, choice: body.choice, profile: remoteProfile, resolved_at: remoteProfile.syncUpdatedAt });
      }
      remoteProfile = body.profile;
      return jsonResp({ ok: true, profile: remoteProfile, syncConflict: false });
    };
    const windowObj = {
      setTimeout, clearTimeout,
      addEventListener() {},
      dispatchEvent(ev) { events.push(ev?.type || String(ev)); }
    };
    vm.runInNewContext(cloudSource, {
      window: windowObj,
      Event: class Event { constructor(type) { this.type = type; } },
      location: { hostname: 'cosmic.test', origin: 'https://cosmic.test', pathname: '/pages/lessons/lessons.html' },
      localStorage: storage,
      fetch: fetchMock,
      URL, Headers, encodeURIComponent, console, AbortController, crypto: webcrypto, TextEncoder, setTimeout, clearTimeout
    }, { filename: 'cosmic-cloud-profile.js' });
    return { api: windowObj.CosmicCloudProfile, values, events, getRemote: () => remoteProfile };
  }

  // 4a. Fresh browser with Cloak prompt + empty Guest profile + another user's profile STILL restores Cloud save!
  {
    const h = makeCloudHarness({
      username: 'alice',
      initial: {
        cosmicAutoCloakPromptV3: 'true',
        cosmicAutoCloakV3: JSON.stringify({ enabled: true, type: 'blank' }),
        'cosmicProfile:Guest': JSON.stringify({ favorites: [], recent: [], notes: {}, stats: {}, backlog: {} }),
        'cosmicProfile:Bob': JSON.stringify({ favorites: ['game:bob-fav'], stats: { 'game:bob-fav': { opens: 9 } } })
      },
      remote: {
        syncUpdatedAt: 1000,
        syncBundle: {
          cosmicOwnerAutoCloakV1: JSON.stringify({enabled:false,type:'blank'}),
          'cosmicProfile:Alice': JSON.stringify({ favorites: ['game:2048'], recent: ['game:2048'], stats: { 'game:2048': { opens: 4 } } })
        }
      }
    });
    const res = await h.api.syncAfterAuthentication();
    assert.equal(res.direction, 'download', 'Cloud save restores on a fresh browser even with cloak/empty-Guest/other-user keys');
    assert.equal(h.values.has('cosmicOwnerAutoCloakV1'),false,'downloaded profiles cannot change the local owner opt-out');
    const restored = JSON.parse(h.values.get('cosmicProfile:alice'));
    assert.deepEqual(restored.favorites, ['game:2048'], 'case-insensitive Cloud profile maps to active lowercase username');
    assert.equal(restored.stats['game:2048'].opens, 4);
    assert.ok(h.events.includes('cosmic-cloud-sync-complete'), 'sync completion event fires for Hub/UI refresh');
  }

  // 4b. Other user keys are NOT leaked into Alice's snapshotLocal
  {
    const h = makeCloudHarness({
      username: 'alice',
      initial: {
        'cosmicProfile:alice': JSON.stringify({ favorites: ['game:slope'] }),
        'cosmicProfile:bob': JSON.stringify({ favorites: ['game:chess'] }),
        'cosmicHubActivityV1:bob:game%3Achess': JSON.stringify({ opens: 5 }),
        cosmicLastPanicAt: '12345',
        cosmicOwnerAutoCloakV1: JSON.stringify({enabled:false,type:'blank'})
      }
    });
    const snap = h.api.snapshotLocal();
    assert.ok(Object.hasOwn(snap, 'cosmicProfile:alice'), 'active user profile is included');
    assert.equal(Object.hasOwn(snap, 'cosmicProfile:bob'), false, 'other user profile must not pollute active Cloud snapshot');
    assert.equal(Object.hasOwn(snap, 'cosmicHubActivityV1:bob:game%3Achess'), false, 'other user activity journal must not pollute active snapshot');
    assert.equal(Object.hasOwn(snap, 'cosmicLastPanicAt'), false, 'transient panic timestamp must not pollute Cloud snapshot');
    assert.equal(Object.hasOwn(snap, 'cosmicOwnerAutoCloakV1'), false, 'owner opt-out is local to this browser');
  }

  // 4c. Smart merge preserves progress from BOTH local and Cloud without losing anything
  {
    const cloudCopy = { 'cosmicProfile:alice': JSON.stringify({ favorites: ['game:2048'], recent: ['game:2048'], stats: { 'game:2048': { opens: 2 } } }) };
    const h = makeCloudHarness({
      username: 'alice',
      initial: {
        'cosmicCloudSyncMetaV1:alice': JSON.stringify({ syncedAt: 100, localHash: 'old-hash' }),
        'cosmicProfile:alice': JSON.stringify({ favorites: ['game:slope'], recent: ['game:slope'], stats: { 'game:2048': { opens: 7, playtime: 5000 }, 'game:slope': { opens: 3 } } })
      },
      remote: {
        syncUpdatedAt: 200,
        syncBundle: {
          'cosmicProfile:alice': JSON.stringify({ favorites: ['game:2048', 'game:tetris'], recent: ['game:2048'], stats: { 'game:2048': { opens: 4, highScore: '999' }, 'game:tetris': { opens: 5 } } })
        }
      }
    });
    const syncRes = await h.api.sync();
    assert.equal(syncRes.direction, 'conflict');
    const detail = await h.api.inspectConflict();
    const resolved = await h.api.resolveConflict('merge', detail);
    assert.equal(resolved.choice, 'merge');
    const merged = JSON.parse(h.values.get('cosmicProfile:alice'));
    assert.deepEqual(merged.favorites.sort(), ['game:2048', 'game:slope', 'game:tetris']);
    assert.equal(merged.stats['game:2048'].opens, 7);
    assert.equal(merged.stats['game:2048'].playtime, 5000);
    assert.equal(merged.stats['game:2048'].highScore, '999');
    assert.equal(merged.stats['game:slope'].opens, 3);
    assert.equal(merged.stats['game:tetris'].opens, 5);
    assert.equal(JSON.parse(h.getRemote().syncBundle['cosmicProfile:alice']).stats['game:slope'].opens, 3);
  }

  // 4d. Hub, Command Center, Game Shell, Settings, and Index wire Cloud sync refresh & continuous scheduling
  assert.ok(hub.includes("window.addEventListener('cosmic-cloud-sync-complete',refreshSyncedHubState)"),
    'Cosmic Hub must refresh its cached profile and cards after Cloud download');
  assert.ok(hub.includes('window.CosmicCloudProfile?.scheduleSync?.()'),
    'Cosmic Hub must schedule Cloud sync after profile/activity saves');
  assert.ok(hub.includes('await window.CosmicCloudProfile?.syncAfterAuthentication?.()'),
    'Cosmic Hub loginForm must await Cloud sync before reloading the page');
  assert.ok(cc.includes("window.addEventListener('cosmic-cloud-sync-complete',refreshSyncedCommandCenter)"),
    'Command Center must refresh after Cloud sync');
  assert.ok(cc.includes('window.CosmicCloudProfile?.scheduleSync?.()'),
    'Command Center must schedule Cloud sync after writes');
  assert.ok(indexHtml.includes('scripts/cosmic-cloud-profile.js') &&
    shell.includes('scripts/cosmic-cloud-profile.js') &&
    settingsHtml.includes('scripts/cosmic-cloud-profile.js'),
    'Index, Game Shell, and Settings must load Cosmic Cloud Profile');
  assert.ok(settingsJs.includes('window.CosmicCloudProfile?.scheduleSync?.('),
    'Settings changes must schedule Cloud sync');

  // 4e. snapshot-too-large fix: oversized custom media is compacted before Cloud upload/merge & Worker accepts up to 4.5MB
  {
    const hugeBg = 'data:image/png;base64,' + 'A'.repeat(1_200_000);
    const hugeAudio = 'data:audio/mp3;base64,' + 'B'.repeat(1_200_000);
    const h = makeCloudHarness({
      username: 'TheDevilAngel',
      initial: {
        'cosmicCloudSyncMetaV1:thedevilangel': JSON.stringify({ syncedAt: 100, localHash: 'old-hash' }),
        'cosmic-bg-image': hugeBg,
        'cosmic-music-custom': hugeAudio,
        'cosmicProfile:TheDevilAngel': JSON.stringify({ favorites: ['game:1v1.lol'], recent: ['game:1v1.lol'], stats: { 'game:1v1.lol': { opens: 5 } } })
      },
      remote: {
        syncUpdatedAt: 200,
        syncBundle: {
          'cosmicProfile:TheDevilAngel': JSON.stringify({ favorites: ['game:slope'], recent: ['game:slope'], stats: { 'game:slope': { opens: 2 } } })
        }
      }
    });
    const detail = await h.api.inspectConflict();
    const resolved = await h.api.resolveConflict('merge', detail);
    assert.equal(resolved.choice, 'merge');
    const uploadedBundle = h.getRemote().syncBundle;
    assert.equal(Object.hasOwn(uploadedBundle, 'cosmic-bg-image'), false,
      'oversized cosmic-bg-image data URL must be omitted from Cloud sync bundle');
    assert.equal(Object.hasOwn(uploadedBundle, 'cosmic-music-custom'), false,
      'oversized cosmic-music-custom data URL must be omitted from Cloud sync bundle');
    const mergedRemote = JSON.parse(uploadedBundle['cosmicProfile:TheDevilAngel']);
    assert.deepEqual(mergedRemote.favorites.sort(), ['game:1v1.lol', 'game:slope']);
    assert.ok(h.values.get('cosmic-bg-image') === hugeBg,
      'compacting for Cloud upload must keep local browser wallpaper intact');
  }
  assert.ok(worker.includes('readLimitedJson(request,4.5*1024*1024)') &&
    worker.includes('serialized.length>3.5*1024*1024'),
    'Worker cloudProfileWrite and cloudProfileResolve allow safe larger snapshots instead of failing at 680KB');
}

// 5. Cosmic Platform & Feature Center fixes
{
  const platformJs = read('scripts/cosmic-platform.js');
  const platformHtml = read('cosmic-platform.html');
  const foundryJs = read('scripts/cosmic-foundry.js');
  const roomsJs = read('scripts/cosmic-rooms.js');
  const featuresHtml = read('cosmic-features.html');
  const expandedCommunity = read('scripts/cosmic-expanded-community.js');

  assert.ok(platformJs.includes("result.direction==='conflict'"),
    'Cosmic Platform connect and sync buttons must surface conflict banners instead of claiming upload success');
  assert.ok(platformJs.includes("name==='thedevilangel'"),
    'Cosmic Platform developer check must be case-insensitive');
  assert.ok(platformHtml.includes('id="platform-open-space-games"') &&
    platformHtml.includes('id="platform-create-room"') &&
    platformHtml.includes('id="platform-load-event"') &&
    platformHtml.includes('id="platform-sync-now"') &&
    platformHtml.includes('id="platform-export-data"'),
    'Cosmic Platform page exposes interactive Spaces, Rooms, Arcade Event, Sync, and Export controls');
  assert.ok(!featuresHtml.includes('<div id="community-events-section" hidden>') &&
    !featuresHtml.includes('<div id="community-polls-section" hidden>'),
    'Community Events and Community Polls sections on Feature Center must not be permanently hidden');
  assert.ok(expandedCommunity.includes('function bindOnce(') &&
    !expandedCommunity.includes('card.innerHTML=`<strong>${e.title}'),
    'Expanded community scripts avoid duplicate listener binding and escape event text safely');

  // Foundry scan runtime test
  const foundryCtx = { window: {}, URL };
  foundryCtx.window = foundryCtx;
  vm.runInNewContext(foundryJs, foundryCtx, { filename: 'cosmic-foundry.js' });
  const cleanScan = foundryCtx.CosmicFoundry.scan('pages/lessons/slope/index.html');
  assert.equal(cleanScan.ok, true);
  assert.equal(cleanScan.compatibility.service_worker, true,
    'Foundry scan must report service_worker=true when no serviceWorker reference exists');
  const swScan = foundryCtx.CosmicFoundry.scan('navigator.serviceWorker.register("sw.js")');
  assert.equal(swScan.compatibility.service_worker, false);
  const badUrlScan = foundryCtx.CosmicFoundry.scan('https://[::1');
  assert.equal(badUrlScan.ok, false);

  // Room creation preserves custom room name on both client and Worker
  assert.ok(roomsJs.includes('name:room?.name') && worker.includes("typeof body?.room?.name==='string'"),
    'Cosmic Rooms and Worker preserve custom room names on create');
}

// 6. Account & Developer identity fixes across Hub, Admin Guard, Doctor, Command Center, and Enhancements
{
  const hub = read('scripts/cosmic-hub.js');
  const adminGuard = read('scripts/cosmic-admin-guard.js');
  const doctor = read('scripts/cosmic-doctor.js');
  const cc = read('scripts/cosmic-command-center.js');
  const enhancements = read('scripts/cosmic-platform-enhancements.js');

  assert.ok(!hub.includes('if(!isDeveloper)'),
    'Cosmic Hub must invoke isDeveloper() rather than testing the function reference');
  assert.ok(hub.includes('username:ADMIN_NAME,password'),
    'Cosmic Hub developerSession must send username alongside password to /api/admin/session');
  assert.ok(hub.includes('id="cosmic-sync-now"'),
    'Cosmic Hub Account modal includes a Sync Cloud Now button');
  assert.ok(adminGuard.includes('.toLowerCase() === ADMIN.toLowerCase()') &&
    doctor.includes('.toLowerCase()!==ADMIN.toLowerCase()') &&
    cc.includes("=== 'thedevilangel'") || cc.includes("==='thedevilangel'") &&
    enhancements.includes("==='thedevilangel'"),
    'Admin Guard, Doctor, Command Center, and Platform Enhancements identify TheDevilAngel case-insensitively from Cloud account');
}

// 7. YouTube fallback, f.ayoni.net removal, Panic decoys, Settings upgrades, Navigation consistency, and DevTools guard hardening
{
  const ytHtml = read('youtube/youtube.html');
  const ytJs = read('youtube/youtube.js');
  const ytCommunity = read('scripts/cosmic-youtube-community.js');
  const ytFallback = read('scripts/cosmic-youtube-prxy-fallback.mjs');
  const prxyHtml = read('apps/cosmic-pr-xy/index.html');
  const prxyContract = read('apps/cosmic-pr-xy/notes-proxy-contract.mjs');
  const futurnitureHtml = read('apps/futurniture/index.html');
  const panicJs = read('scripts/cosmic-panic.js');
  const settingsHtml = read('settings/settings.html');
  const settingsEngine = read('settings/settings-engine.js');
  const wrapperControls = read('scripts/cosmic-wrapper-controls.js');
  const learningGuard = read('scripts/calculus-learning.js');

  assert.ok(!prxyHtml.includes('ayoni') && !prxyContract.includes('f.ayoni.net') && !ytFallback.includes('ayoni') && !futurnitureHtml.includes('f.ayoni.net'),
    'f.ayoni.net / ayoni must be removed from Cosmic Pr-xy, YouTube fallback, and Futurniture');
  assert.ok(ytCommunity.includes('Boolean(state.player&&state.ready)') && ytCommunity.includes('openVideoThroughPrxy'),
    'YouTube community player must require ready state before reusing player and trigger proxy fallback on API/init failures');
  assert.ok(ytHtml.includes('id="watchProxyBtn"') && ytHtml.includes('id="watchStandardEmbedBtn"') && ytJs.includes('watchProxyBtn'),
    'YouTube watch view exposes manual Proxy and Alt Player recovery buttons');
  assert.ok(Object.keys(JSON.parse(JSON.stringify(
    vm.runInNewContext(panicJs + '; window.CosmicPanic.templates', {
      window: { addEventListener() {} },
      document: { getElementById: () => null, querySelectorAll: () => [], documentElement: {}, body: null },
      localStorage: { getItem: () => null, setItem() {} },
      sessionStorage: { removeItem() {} },
      location: { assign() {} }
    })
  ))).length === 20, 'Panic module must expose all 20 decoy filter templates');
  assert.ok(panicJs.includes("event.key === 'b' || event.key === 'B'") && panicJs.includes("event.key === 'Escape'"),
    'Panic decoy screen must support Alt+B and double-Escape dismissal');
  assert.ok(settingsHtml.includes('id="customAccentPicker"') && settingsHtml.includes('id="textSizeSelect"') &&
    settingsHtml.includes('id="fontFamilySelect"') && settingsHtml.includes('id="resetCustomizationBtn"') &&
    settingsHtml.includes('id="closeGuardToggle"') && settingsHtml.includes('id="panicModeSelect"') &&
    settingsHtml.includes('id="panicDecoySelect"') && settingsHtml.includes('id="previewDecoyBtn"'),
    'Settings UI must expose accent color, text size, font family, reset customization, site exit warning, and panic decoy controls');
  assert.ok(settingsEngine.includes('clever') && settingsEngine.includes('khan') && settingsEngine.includes('desmos') && settingsEngine.includes('applyCustomization'),
    'Settings engine must provide expanded Tab Cloak presets and customization helper');
  assert.ok(settingsHtml.includes('Site exit warning') && worker.includes('data-cosmic-site-exit') &&
    read('scripts/cosmic-site-exit.js').includes('beforeunload') && !wrapperControls.includes('beforeunload'),
    'The optional Site exit warning is shared, not duplicated on game wrappers');
  assert.ok(!learningGuard.includes('runInteractiveProbes') && learningGuard.includes('e.button === 2') && learningGuard.includes("key === 'F7'"),
    'The guard keeps shortcut handling without unreliable automatic page-cover heuristics');

  for (const [page, checks] of [
    ['apps/apps.html', ['youtube.html', 'chat.html', 'settings.html']],
    ['youtube/youtube.html', ['topAppsBtn', 'topChatBtn', 'topGamesBtn', 'topSettingsBtn']],
    ['settings/settings.html', ['lessons.html', 'apps.html', 'youtube.html', 'chat.html']],
    ['cosmic-platform.html', ['apps/apps.html', 'youtube/youtube.html', 'settings/settings.html']],
    ['cosmic-features.html', ['apps/apps.html', 'youtube/youtube.html', 'chat.html', 'settings/settings.html']],
    ['cosmic-studio.html', ['apps/apps.html', 'youtube/youtube.html', 'chat.html', 'settings/settings.html']],
    ['cosmic-repair.html', ['apps/apps.html', 'youtube/youtube.html', 'chat.html', 'settings/settings.html']],
    ['chat.html', ['settings/settings.html', 'cosmic-platform.html']]
  ]) {
    const html = read(page);
    for (const needle of checks) {
      assert.ok(html.includes(needle), `${page} navigation must include ${needle}`);
    }
  }
}

console.log('Cosmic reported fixes regression tests passed: single report button, manual-only Rivals Shift Lock, TheDevilAngel Studio moderation visibility, Cloud/logout/compaction persistence, Cosmic Platform features, and Hub developer/account checks.');
