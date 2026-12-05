// Mocked providers: verify routing and the viewport crop without claiming a live proxy works.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
const root = process.cwd();
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + decodeURIComponent(pathname));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  try {
    const body = await fs.readFile(file);
    const type = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, {'Content-Type':type}); res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROME_PATH, headless:true, args:['--no-sandbox']});
  const page = await browser.newPage({viewport:{width:1280,height:900}});
  await page.route('**/sjv2/browse.html?**', route => route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><style>html,body{margin:0;height:100%}#toolbar{height:100px;background:#a00}#content{height:calc(100% - 100px);background:#0a0}</style><div id="toolbar">provider tabs</div><div id="content" tabindex="0">destination</div>`}));
  await page.goto(`http://127.0.0.1:${server.address().port}/apps/cosmic-pr-xy/index.html`);
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('[data-proxy-option=xylora]').click();
  await page.waitForFunction(() => window.COSMIC_PRXY?.state.proxyOption === 'xylora' && window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.locator('#cn-address').fill('https://example.com/');
  await page.locator('#cn-address').press('Enter');
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  async function checkCrop(label) {
    const view = await page.locator('#cn-view').boundingBox();
    const content = await page.frameLocator('iframe.cn-frame:visible').locator('#content').boundingBox();
    const toolbar = await page.frameLocator('iframe.cn-frame:visible').locator('#toolbar').boundingBox();
    assert.ok(Math.abs(content.y - view.y) < 1, `${label}: destination must start at viewport top`);
    assert.ok(Math.abs(toolbar.y + toolbar.height - view.y) < 1, `${label}: provider toolbar must be above viewport`);
    assert.equal(await page.locator('.cn-proxy-fallback').isVisible(), false, `${label}: provider description must be hidden`);
  }
  await checkCrop('desktop');
  const firstSrc = await page.locator('iframe.cn-frame:visible').getAttribute('src');
  await page.locator('#cn-address').fill('https://example.com/');
  await page.locator('#cn-address').press('Enter');
  await page.waitForFunction(old => document.querySelector('iframe.cn-frame[style*="block"]')?.getAttribute('src') !== old, firstSrc);
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  await checkCrop('repeat navigation');
  await page.locator('#cn-devtools-toggle').click();
  await checkCrop('desktop devtools');
  await page.locator('#cn-devtools-close').click();
  await page.setViewportSize({width:390,height:844});
  await checkCrop('mobile');
  await page.locator('#cn-devtools-toggle').click();
  await checkCrop('mobile devtools');
  await page.locator('#cn-devtools-close').click();
  await page.locator('#cn-proxy-settings-toggle').click();
  await page.locator('[data-proxy-option=xylora2]').click();
  await page.waitForFunction(() => window.COSMIC_PRXY?.state.proxyOption === 'xylora2' && window.COSMIC_PRXY?.state.available);
  await page.locator('#cn-settings-back').click();
  await page.frameLocator('iframe.cn-frame:visible').locator('#content').waitFor();
  await checkCrop('second mirror');
  assert.match(await page.locator('iframe.cn-frame:visible').getAttribute('src'), /^https:\/\/znb5tgl0ns\.nutra-it\.co\.kr\//);
  console.log('Cosmic Pr-xy mirror crop and navigation passed with mocked provider.');
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
