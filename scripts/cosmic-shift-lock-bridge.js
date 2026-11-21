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
      wantsLock = next;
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
      if (document.pointerLockElement === canvas) return;
      // Request lock on user gesture regardless of cursor state.
      // The game (Unity) uses cursor:none to signal shift-lock mode,
      // but we also lock on click so the user can activate it manually.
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

    window.addEventListener('message', function (event) {
      if (!event.data || event.data.type !== 'cosmic-request-pointer-lock') return;
      tryLock();
    });
  }
})();
