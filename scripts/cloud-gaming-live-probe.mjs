// Temporary, anonymous provider diagnostic. Never sends account credentials.
import { chromium } from 'playwright-core';
import { toProxyOptionUrl } from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
import { HOME_URL, ROBLOX_URL } from '../apps/cosmic-cloud-gaming/catalog.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try {
  for (const route of ['futurniture','mnm']) {
    const context=await browser.newContext();
    const page=await context.newPage();
    const result={route};
    for (const [name,target] of [['home',HOME_URL],['roblox',ROBLOX_URL]]) {
      try {
        const response=await page.goto(toProxyOptionUrl(route,target),{waitUntil:'domcontentloaded',timeout:25000});
        await page.waitForTimeout(6000);
        const text=await page.locator('body').innerText({timeout:4000}).catch(()=>'');
        result[name]={http:response?.status()||null,rtcError:/WebRTC.*disabled|disabled WebRTC/i.test(text),preparing:/preparing to launch|getting things ready/i.test(text),videoElements:await page.locator('video').count()};
      } catch(e) {result[name]={error:String(e.message).split('\n')[0].slice(0,100)};}
    }
    // An HTTP response or a video element is not evidence of playable video.
    console.log('::notice title=Anonymous cloud provider probe::'+JSON.stringify(result).replace(/%/g,'%25'));
    await context.close();
  }
} finally {await browser.close();}
