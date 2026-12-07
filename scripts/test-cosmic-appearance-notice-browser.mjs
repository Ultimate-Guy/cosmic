import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

let state={ok:true,global:{}};
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/site-state'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(state));return;}
  if(url.pathname==='/pages/lessons/updates.html'){res.end('<html></html>');return;}
  if(url.pathname==='/fixture') {res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>Fixture</title><script defer src="/scripts/cosmic-notification-toasts.js"></script>');return;}
  if(url.pathname==='/cloak') {res.end('<iframe id="cosmic-frame" src="/fixture" style="width:100%;height:600px"></iframe>');return;}
  const file=path.resolve('.','.'+url.pathname);
  if(!file.startsWith(process.cwd()+path.sep)){res.writeHead(403).end();return;}
  try {const data=await fs.readFile(file);res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream');res.end(data);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox']});
try {
 const ctx=await browser.newContext({viewport:{width:1200,height:800}});
 // Keep account/admin scripts out of this isolated fixture. Real settings engine/UI run.
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==origin || (u.pathname.startsWith('/scripts/')&&!u.pathname.endsWith('/cosmic-notification-toasts.js')))return route.abort();return route.continue();});
 const settings=await ctx.newPage();await settings.goto(origin+'/settings/settings.html');
 await settings.waitForFunction(()=>!!window.CosmicSettings);
 assert.equal(await settings.locator('#colorModeSelect').inputValue(),'dark');
 assert.equal(await settings.locator('html').getAttribute('data-cosmic-color-mode'),'dark');
 await settings.locator('#colorModeSelect').selectOption('light');
 assert.equal(await settings.locator('html').getAttribute('data-cosmic-color-mode'),'light');
 assert.equal(await settings.locator('.setting-section').first().evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(255, 255, 255, 0.95)');
 const other=await ctx.newPage();await other.goto(origin+'/settings/settings.html');await other.waitForFunction(()=>!!window.CosmicSettings);
 assert.equal(await other.locator('#colorModeSelect').inputValue(),'light');
 await settings.locator('#colorModeSelect').selectOption('dark');
 await other.waitForFunction(()=>document.documentElement.dataset.cosmicColorMode==='dark');
 assert.equal(await other.locator('#colorModeSelect').inputValue(),'dark');
 await settings.locator('#colorModeSelect').selectOption('light');
 await settings.locator('#resetCustomizationBtn').click();
 assert.equal(await settings.locator('#colorModeSelect').inputValue(),'dark');
 await settings.close();await other.close();

 const page=await ctx.newPage();await page.goto(origin+'/fixture');
 await page.waitForFunction(()=>window.__COSMIC_NOTIFICATION_TOASTS_V2__);
 const update=async(p,global)=>p.evaluate(global=>window.dispatchEvent(new CustomEvent('cosmic-site-state-updated',{detail:{ok:true,global}})),global);
 const message='<img src=x onerror=alert(1)> Hello';
 const first={global_notice:{text:message,created_at:101},site_banner:{text:'Another notification',created_at:101}};
 await update(page,first);
 const banner=page.locator('#cosmic-global-notice-banner');await banner.waitFor();
 assert.equal(await banner.locator('.cosmic-global-notice-text').textContent(),message);
 assert.equal(await banner.locator('img').count(),0);
 const box=await banner.boundingBox();assert.equal(box.x,14);assert.equal(box.width,1172);
 const small=await page.locator('.cosmic-site-toast').first().boundingBox();assert.ok(small.y>=box.y+box.height,'other toasts remain visible below the banner');
 const tab=await ctx.newPage();state={ok:true,global:first};await tab.goto(origin+'/fixture');await tab.locator('#cosmic-global-notice-banner').waitFor();
 await banner.getByRole('button',{name:'Dismiss global notice'}).click();
 await tab.waitForFunction(()=>!document.querySelector('#cosmic-global-notice-banner'));
 await page.reload();await page.waitForTimeout(1200);assert.equal(await page.locator('#cosmic-global-notice-banner').count(),0);
 const second={global_notice:{text:'New notice',created_at:102}};
 await update(page,second);await page.locator('#cosmic-global-notice-banner').waitFor();
 assert.equal(await page.locator('.cosmic-global-notice-text').textContent(),'New notice');
 await update(page,{});await page.waitForFunction(()=>!document.querySelector('#cosmic-global-notice-banner'));
 state={ok:true,global:second};const cloak=await ctx.newPage();await cloak.goto(origin+'/cloak');
 const frame=cloak.frameLocator('#cosmic-frame');await frame.locator('#cosmic-global-notice-banner').waitFor();
 assert.equal(await frame.locator('.cosmic-global-notice-text').textContent(),'New notice');
 await ctx.close();console.log('Local Chromium: settings default/persist/reset/cross-tab and notice content/dismissal/replacement/clear/cloak passed.');
} finally {await browser.close();server.close();}
