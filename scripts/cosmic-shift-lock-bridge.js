// Cosmic shift-lock bridge for cross-origin games (Rivals, Veck.io, etc.)
// Injected into the game page by the Cosmic worker. Listens for postMessage
// from the parent Cosmic game shell and requests pointer lock on the canvas.
(function () {
  'use strict';
  var canvas = document.querySelector('#unity-canvas, canvas');
  if (!canvas || typeof canvas.requestPointerLock !== 'function') return;

  window.addEventListener('message', function (event) {
    // Accept messages from any origin (parent Cosmic shell)
    if (!event.data || event.data.type !== 'cosmic-request-pointer-lock') return;
    try {
      canvas.focus();
      var req = canvas.requestPointerLock();
      if (req && typeof req.then === 'function') {
        req.then(function () {}, function () {});
      }
    } catch (e) {}
  });

  // Also auto-request lock when the game's own cursor becomes 'none'
  // and a user gesture is detected inside the iframe (for direct play)
  var wantsLock = false;
  function sync() {
    var next = canvas.style.cursor === 'none';
    if (next === wantsLock) return;
    wantsLock = next;
    if (!wantsLock) return;
    // Don't auto-lock; wait for parent to send the message
  }
  if (typeof MutationObserver === 'function') {
    new MutationObserver(sync).observe(canvas, { attributes: true, attributeFilter: ['style'] });
  }
})();
