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
  if (/^\\/(?:ugs|ugs-cdn|ugs-repo)\\//.test(path)) return true;

  // /gfiles/ returns upstream GitHub HTTP 502 responses verbatim, but 503
  // means Cosmic's GFILES_READ_TOKEN/repository configuration is unavailable.
  return code === 502 && /^\\/gfiles\\/(?:gfiles|gfiles2|gfiles3|gfiles4|gfiles5)\\//.test(path);
}

module.exports = { isUpstreamProxyFailure };
