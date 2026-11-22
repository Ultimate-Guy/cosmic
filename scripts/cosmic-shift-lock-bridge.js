// Cosmic shift-lock bridge for cross-origin games (Rivals, Veck.io, etc.)
// Injected into the game page by the Cosmic worker. Requests pointer lock
// on the canvas element when the user interacts with the game.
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

    var lastInGame = Date.now();

    function isShiftLockMode() {
      var computed = '';
      try { computed = getComputedStyle(canvas).cursor; } catch (e) {}
      var bodyCursor = '';
      try { bodyCursor = getComputedStyle(document.body).cursor; } catch (e) {}
      var docCursor = '';
      try { docCursor = getComputedStyle(document.documentElement).cursor; } catch (e) {}
      return (canvas.style.cursor === 'none' || computed === 'none' ||
        bodyCursor === 'none' || docCursor === 'none');
    }

    function syncState() {
      if (isShiftLockMode()) {
        lastInGame = Date.now();
      } else {
        if (document.pointerLockElement === canvas && typeof document.exitPointerLock === 'function') {
          if (Date.now() - lastInGame > 2000) {
            try { document.exitPointerLock(); } catch (e) {}
          }
        }
      }
    }

    if (typeof MutationObserver === 'function') {
      new MutationObserver(syncState).observe(canvas, {
        attributes: true, attributeFilter: ['style', 'class']
      });
    }
    setInterval(syncState, 200);

    function tryLock() {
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
      syncState();
      if (!isShiftLockMode() || document.pointerLockElement === canvas) {
        lockBtn.style.display = 'none';
      } else {
        lockBtn.style.display = 'block';
      }
    }
    document.addEventListener('pointerlockchange', updateLockBtn);
    document.addEventListener('pointerlockerror', updateLockBtn);
    if (typeof MutationObserver === 'function') {
      new MutationObserver(updateLockBtn).observe(canvas, {
        attributes: true, attributeFilter: ['style', 'class']
      });
    }
    setInterval(updateLockBtn, 300);
    updateLockBtn();

    window.addEventListener('message', function (event) {
      if (!event.data || event.data.type !== 'cosmic-request-pointer-lock') return;
      tryLock();
    });
  }
})();
