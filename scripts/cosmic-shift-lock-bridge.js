// Cosmic shift-lock bridge for cross-origin games (Rivals, Veck.io, etc.)
// Injected into the game page by the Cosmic worker. Requests pointer lock
// on the canvas element when the game sets cursor:none and user interacts.
(function () {
  'use strict';
  function getCanvas() {
    return document.querySelector('#unity-canvas, canvas');
  }

  var canvas = getCanvas();
  if (!canvas || typeof canvas.requestPointerLock !== 'function') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
      setTimeout(init, 1000);
    }
    return;
  }
  init();

  function init() {
    canvas = getCanvas();
    if (!canvas || typeof canvas.requestPointerLock !== 'function') return;

    var wantsLock = false;

    function syncCursor() {
      var computed = '';
      try { computed = getComputedStyle(canvas).cursor; } catch (e) {}
      var bodyCursor = '';
      try { bodyCursor = getComputedStyle(document.body).cursor; } catch (e) {}
      var docCursor = '';
      try { docCursor = getComputedStyle(document.documentElement).cursor; } catch (e) {}
      var next = (canvas.style.cursor === 'none' || computed === 'none' ||
        bodyCursor === 'none' || docCursor === 'none');
      if (next === wantsLock) return;
      var wasLocked = (document.pointerLockElement === canvas);
      wantsLock = next;
      // Exit pointer lock when leaving shift-lock mode (e.g. back to lobby)
      if (!next && wasLocked && typeof document.exitPointerLock === 'function') {
        try { document.exitPointerLock(); } catch (e) {}
      }
    }

    if (typeof MutationObserver === 'function') {
      new MutationObserver(syncCursor).observe(canvas, {
        attributes: true, attributeFilter: ['style', 'class']
      });
      try {
        new MutationObserver(syncCursor).observe(document.body, {
          attributes: true, attributeFilter: ['style', 'class']
        });
      } catch (e) {}
    }
    setInterval(syncCursor, 100);

    function tryLock() {
      syncCursor();
      if (!wantsLock) return; // Only lock in-game (cursor:none)
      if (document.pointerLockElement === canvas) return;
      try {
        canvas.focus();
        var req = canvas.requestPointerLock();
        if (req && typeof req.then === 'function') {
          req.then(function () {}, function () {});
        }
      } catch (e) {}
    }

    document.addEventListener('pointerdown', tryLock, true);
    document.addEventListener('mousedown', tryLock, true);
    document.addEventListener('click', tryLock, true);

    // Create a "Re-enter Shift Lock" button that appears when not locked
    var lockBtn = document.createElement('button');
    lockBtn.textContent = '🔒 Re-enter Shift Lock';
    lockBtn.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:10px 18px;border-radius:12px;border:2px solid #2dccff;background:rgba(7,22,32,.95);color:#2dccff;font:700 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 24px #000c;display:none;';
    document.body.appendChild(lockBtn);
    lockBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      tryLock();
    });

    function updateLockBtn() {
      // Only show in-game (when cursor is none = shift-lock mode active)
      syncCursor();
      if (!wantsLock || document.pointerLockElement === canvas) {
        lockBtn.style.display = 'none';
      } else {
        lockBtn.style.display = 'block';
      }
    }
    document.addEventListener('pointerlockchange', updateLockBtn);
    document.addEventListener('pointerlockerror', updateLockBtn);
    // Also re-check when cursor changes (lobby vs in-game)
    if (typeof MutationObserver === 'function') {
      new MutationObserver(updateLockBtn).observe(canvas, {
        attributes: true, attributeFilter: ['style', 'class']
      });
    }
    setInterval(updateLockBtn, 500);
    updateLockBtn();

    window.addEventListener('message', function (event) {
      if (!event.data || event.data.type !== 'cosmic-request-pointer-lock') return;
      tryLock();
    });
  }
})();
