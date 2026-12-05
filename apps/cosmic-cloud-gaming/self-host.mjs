// Optional public HTTPS URL of YOUR authenticated browser-streaming service.
// Empty means disabled. Never put passwords, tokens, or private URLs here: this
// file is publicly served. See docs/cosmic-cloud-gaming-self-host.md.
export const SELF_HOSTED_STREAM_URL = '';

export function selfHostedTarget(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
    return url.href;
  } catch (_) { return null; }
}
