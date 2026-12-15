(() => {
  'use strict';

  // Keep this exact launch URL in sync with the one Cosmic Pr-xy registry entry.
  const workerUrl = new URL('https://cosmicpr0xy.p-5778.workers.dev/');
  const app = 'cosmic-pr-xy';
  const audience = 'cosmic-pr-xy-relay';
  const validNonce = value => typeof value === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(value);

  window.bindCosmicPrxySession = (frame, target) => {
    if (target.href !== workerUrl.href) return false;
    const source = frame.contentWindow;
    if (!source) return false;
    const seen = new Set();
    const pending = new Map();

    const cancelPending = () => {
      for (const controller of pending.values()) controller.abort();
      pending.clear();
    };
    window.addEventListener('cosmic-account-logged-out', cancelPending);
    window.addEventListener('storage', event => {
      if (event.key === 'cosmicCloudAccountV1' || event.key === null) cancelPending();
    });
    window.addEventListener('pagehide', cancelPending);

    window.addEventListener('message', async event => {
      if (event.source !== source || frame.contentWindow !== source || event.origin !== workerUrl.origin) return;
      const data = event.data;
      if (data?.type !== 'cosmic-pr-xy:session-request' || data.app !== app || data.audience !== audience) return;
      const nonce = data.nonce;
      if (!validNonce(nonce) || seen.has(nonce) || seen.size >= 4096 || pending.size >= 4) return;

      // The Worker generates the nonce. Register it once after authenticating
      // the sender, then correlate the backend response to this exact request.
      seen.add(nonce);
      const controller = new AbortController();
      pending.set(nonce, controller);
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const reply = await window.CosmicAccount?.requestPrxyTicket(nonce, controller.signal);
        if (controller.signal.aborted || pending.get(nonce) !== controller || frame.contentWindow !== source ||
            reply?.nonce !== nonce || typeof reply.ticket !== 'string' || !reply.ticket) return;
        source.postMessage({type: 'cosmic-pr-xy:session-response', nonce, ticket: reply.ticket}, workerUrl.origin);
      } catch (_) {
        // No credentials or ticket details are reported to the iframe on failure.
      } finally {
        clearTimeout(timer);
        if (pending.get(nonce) === controller) pending.delete(nonce);
      }
    });
    // Do not load the legacy companion or expose it behind Cosmic's sign-in
    // prompt before the coordinated relay rollout is enabled on the backend.
    let starting = false;
    async function launch() {
      if (starting || window.__COSMIC_ACCOUNT_AUTHENTICATED__ !== true) return;
      starting = true;
      try {
        const config = await fetch('/api/cosmic-pr-xy/session-config', {
          credentials: 'same-origin', mode: 'same-origin', redirect: 'error', cache: 'no-store',
          signal: AbortSignal.timeout(8000)
        });
        if (!config.ok || (await config.json()).ready !== true) throw new Error('not-ready');
        if (window.__COSMIC_ACCOUNT_AUTHENTICATED__ === true && frame.contentWindow === source) frame.src = workerUrl.href;
      } catch (_) {
        const notice = document.createElement('div');
        notice.className = 'error';
        notice.textContent = 'Cosmic Pr-xy is temporarily unavailable while account access is being set up.';
        document.body.append(notice);
      }
    }
    window.addEventListener('cosmic-account-authenticated', launch);
    document.addEventListener('DOMContentLoaded', launch, {once: true});
    return true;
  };
})();
