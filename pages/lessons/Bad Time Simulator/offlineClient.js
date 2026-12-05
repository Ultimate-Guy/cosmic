// Construct's optional offline client: buffer service-worker messages until
// the game registers its callback. This does not claim offline save support.
(() => {
  'use strict';
  const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('offline');
  const queued = [];
  let callback = null;
  if (channel) channel.onmessage = event => {
    if (callback) callback(event);
    else queued.push(event);
  };
  window.OfflineClientInfo = {
    SetMessageCallback(handler) {
      callback = handler;
      while (queued.length) callback(queued.shift());
    }
  };
})();
