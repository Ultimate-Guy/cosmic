const WORKER = 'https://cosmicv2.v75ultimate.workers.dev';

export function buildYouTubePrxyFallback(id, pageUrl, {shorts=false}={}) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new TypeError('A valid 11-character YouTube ID is required.');
  const page = new URL(pageUrl);
  const launcher = new URL('/apps/cosmic-pr-xy/embed', page.hostname.endsWith('.github.io') ? WORKER : page.origin);
  // DogeHub does not expose a destination parameter. Do not change its sign-in return URL.
  return {launchUrl:launcher.href,videoUrl:'https://www.youtube.com/'+(shorts?'shorts/':'watch?v=')+id};
}
