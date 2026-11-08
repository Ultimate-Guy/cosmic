'use strict';

/**
 * A 5xx from a third-party game host or from one of Cosmic's dedicated
 * upstream-proxy routes is an external availability warning, not proof that
 * Cosmic's own assets/UI are broken. It must stay visible as inconclusive.
 *
 * A 503 from /gfiles/ is deliberately NOT classified as upstream: the Worker
 * uses that status when its required read token/configuration is missing.
 */
function isUpstreamProxyFailure(targetUrl, firstPartyOrigin, status) {
  const code = Number(status);
  if (!Number.isInteger(code) || code < 500 || code > 599) return false;

  let target;
  let firstParty;
  try {
    target = new URL(String(targetUrl));
    firstParty = new URL(String(firstPartyOrigin));
  } catch (_) {
    return false;
  }

  if (target.origin !== firstParty.origin) return true;

  const path = target.pathname.toLowerCase();
  if (
    path.startsWith('/ugs/') ||
    path.startsWith('/ugs-cdn/') ||
    path.startsWith('/ugs-repo/')
  ) return true;

  // /gfiles/ returns upstream GitHub HTTP 502 responses verbatim, but 503
  // means Cosmic's GFILES_READ_TOKEN/repository configuration is unavailable.
  const gfilesPrefixes = [
    '/gfiles/gfiles/',
    '/gfiles/gfiles2/',
    '/gfiles/gfiles3/',
    '/gfiles/gfiles4/',
    '/gfiles/gfiles5/'
  ];
  return code === 502 && gfilesPrefixes.some(prefix => path.startsWith(prefix));
}

module.exports = { isUpstreamProxyFailure };
