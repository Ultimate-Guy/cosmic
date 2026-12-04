#!/usr/bin/env node
// Entry gate vs a REAL cookieless headless browser.
//
// Matches how an external "inspect this site" tool (e.g. Base44) reads a page:
// render it in a real browser and read the DOM. A browser with NO session
// cookie must render the AP Calculus facade, never the real hub. If any real-hub
// marker appears in the rendered DOM, the gate is bypassable without the code.
//
// The facade-presence assertion guards against a trivial pass (a blank/broken
// render would fail it), so a PASS means the browser genuinely rendered the
// facade response.
import { chromium } from 'playwright-core';

const API = (process.env.COSMIC_API_ORIGIN || 'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/, '');
const CHROME = process.env.CHROME_PATH;
if (!CHROME) { console.error('CHROME_PATH is not set'); process.exit(2); }

const FACADE = 'AP Calculus AB — Interactive Study Studio';
const HUB = [
  'cc-root',
  'WORKSPACE ACCESS',
  'Choose how Cosmic opens',
  'Open in About:Blank',
  'Open in Blob',
  'Cosmic Handoff',
  'Blumgi Rocket',
  'Bad Time Simulator',
];

const failures = [];
const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

try {
  // Fresh context: no cookies, real (non-headless-telling) Chrome fingerprint.
  const ctx = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  const resp = await page.goto(API + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const html = await page.content();
  const text = (await page.evaluate(() => (document.body && document.body.innerText) || '').catch(() => ''));
  const title = await page.title().catch(() => '');
  console.log('entry-gate(browser,no-cookie): http=' + (resp ? resp.status() : 'none') + ' title=' + title);

  if (html.includes(FACADE)) console.log('ok: facade rendered in DOM');
  else { console.log('FAIL: facade marker missing from rendered DOM'); failures.push('no facade marker'); }

  for (const m of HUB) {
    if (html.includes(m) || text.includes(m)) {
      console.log('FAIL: real-hub marker present in rendered DOM: ' + m);
      failures.push('hub leak: ' + m);
    } else {
      console.log('ok: no hub marker: ' + m);
    }
  }
  await ctx.close();
} catch (e) {
  failures.push('error: ' + (e && e.message || e));
  console.log('FAIL: ' + (e && e.message || e));
} finally {
  await browser.close();
}

if (failures.length) {
  console.error('ENTRY GATE (real browser, no cookie) FAILED: ' + failures.join('; '));
  process.exit(1);
}
console.log('ENTRY GATE (real browser, no cookie) PASS: a cookieless browser renders only the facade.');
