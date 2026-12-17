const DOGEHUB = 'https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@0b0da010966226a94147d6fcb54f6577d7a4c0eb/index.svg';
const WORKER = 'https://cosmicv2.v75ultimate.workers.dev';

export function buildYouTubePrxyFallback(id, pageUrl, {shorts=false}={}) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw new TypeError('A valid 11-character YouTube ID is required.');
  const page = new URL(pageUrl);
  const launcher = new URL('/apps/app.html', page.hostname.endsWith('.github.io') ? WORKER : page.origin);
  launcher.search = new URLSearchParams({url:DOGEHUB,name:'Cosmic Pr-xy'});
  // DogeHub does not expose a destination parameter. Do not change its sign-in return URL.
  return {launchUrl:launcher.href,videoUrl:'https://www.youtube.com/'+(shorts?'shorts/':'watch?v=')+id};
}
