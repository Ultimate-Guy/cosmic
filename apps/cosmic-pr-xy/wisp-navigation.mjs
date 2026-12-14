export const WISP_ROUTE_KEY = 'cosmicPrxyMemberRouteV1';

export function parseWispRoute(runtimeValue, relayValue, appOrigin) {
  try {
    if (!/^https:\/\/[^/?#@\s\\]+\/?$/.test(runtimeValue) || !/^wss:\/\/[^/?#@\s\\]+\/wisp\/$/.test(relayValue)) return null;
    const runtime = new URL(runtimeValue), relay = new URL(relayValue), app = new URL(appOrigin);
    const originOnly = url => !url.username && !url.password && !url.search && !url.hash;
    if (!originOnly(runtime) || runtime.pathname !== '/' || runtime.protocol !== 'https:' ||
        runtime.hostname === app.hostname || !originOnly(relay) || relay.protocol !== 'wss:' ||
        relay.pathname !== '/wisp/' || relay.hostname === runtime.hostname) return null;
    return {runtime: runtime.origin, relay: relay.href};
  } catch { return null; }
}

// The exact subprotocol is defined by the relay, including any prefix. The
// credential is neither an endpoint parameter nor part of any destination URL.
export function validMemberProtocol(value) {
  return typeof value === 'string' && value.length >= 43 && value.length <= 160 && /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(value);
}

// Three attempts total per proxy engine. No mixed interleaving or silent
// direct access when the member route has not been set up.
export const PROXY_ATTEMPT_ORDER = Object.freeze(['scramjet','scramjet','scramjet','ultraviolet','ultraviolet','ultraviolet']);

export function publicWebHostname(value) {
  try {
    const url = new URL(value);
    if (!['https:','http:'].includes(url.protocol) || (url.port && !['80','443'].includes(url.port)) || url.username || url.password) return null;
    const host = url.hostname.replace(/\.$/, '');
    // Reject literals and special-use/non-public DNS names. This syntactic
    // guard cannot replace public DNS/IP checks and a pinned dial at the relay.
    if (!/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*$/i.test(host) ||
        /(?:^|\.)(?:local|localhost|localdomain|internal|intranet|corp|lan|home|test|example|invalid|onion|arpa)$/i.test(host)) return null;
    return url;
  } catch { return null; }
}

export function directFrameTarget(value) {
  const url = publicWebHostname(value);
  // Direct embeds do not use non-default ports, even a web port.
  return url && !url.port ? url : null;
}

export function createWispNavigation({attempt, direct, state, timeout = 11000}) {
  const runs = new WeakMap();
  function stop(tab) {
    runs.get(tab)?.abort();
    runs.delete(tab);
  }
  async function open(tab, url, route, protocol) {
    stop(tab);
    const run = new AbortController();
    runs.set(tab, run);
    if (!route || !validMemberProtocol(protocol)) {
      state(tab, 'setup');
      return;
    }
    for (const [index, engine] of PROXY_ATTEMPT_ORDER.entries()) {
      const scope = new AbortController();
      const abort = () => scope.abort();
      run.signal.addEventListener('abort', abort, {once:true});
      let timer;
      try {
        state(tab, 'loading', engine, index % 3 + 1);
        await Promise.race([
          new Promise((_, reject) => {
            scope.signal.addEventListener('abort', () => reject(new Error('Attempt stopped')), {once:true});
            timer = setTimeout(abort, timeout);
          }),
          Promise.resolve().then(() => {
            if (scope.signal.aborted) throw new Error('Attempt stopped');
            return attempt(tab, {url, route, protocol, engine, signal: scope.signal});
          }),
        ]);
        if (!run.signal.aborted) state(tab, 'ready', engine);
        return;
      } catch {
        abort();
        if (run.signal.aborted) return;
      } finally {
        clearTimeout(timer);
        // Keep the successful attempt alive until the next navigation.
        if (scope.signal.aborted) run.signal.removeEventListener('abort', abort);
      }
    }
    if (run.signal.aborted) return;
    const target = directFrameTarget(url);
    if (target && direct) {
      try {
        direct(tab, target, run.signal);
        if (!run.signal.aborted) state(tab, 'direct');
        return;
      } catch { /* no second direct attempt */ }
    }
    if (!run.signal.aborted) state(tab, 'blocked');
  }
  return {open, stop};
}
