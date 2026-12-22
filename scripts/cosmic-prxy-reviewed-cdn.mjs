// Diagnostic only. These are not login-return rules or routing destinations.
// The companion can keep the exact @main path while rolling the browser's
// cache key on each verified release. Unknown/duplicate keys are not accepted.
export function reviewedPrxyCdnUrl(raw, main, companion) {
  try {
    const url = new URL(raw);
    const bare = new URL(url);
    bare.search = '';
    if (bare.href !== main) return false;
    const keys = new Set();
    for (const [name, value] of url.searchParams) {
      if (keys.has(name)) return false;
      keys.add(name);
      if (name === 'cosmic_wrapper_return' && value === companion) continue;
      if (name === 'cosmic_release' && /^[a-f0-9]{40}$/.test(value)) continue;
      return false;
    }
    return true;
  } catch (_) { return false; }
}
