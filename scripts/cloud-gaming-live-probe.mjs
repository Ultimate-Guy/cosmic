// Temporary anonymous diagnostic; never uses account credentials.
import { chromium } from 'playwright-core';
import { toProxyOptionUrl } from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
import { HOME_URL, ROBLOX_URL } from '../apps/cosmic-cloud-gaming/catalog.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
for (const route of ['futurniture','mnm']) {
  const result={route};
  let context;
  try {
    context=await browser.newContext();
    const page=await context.newPage();
    for (const [name,target] of [['home',HOME_URL],['roblox',ROBLOX_URL]]) {
      try {
        const response=await page.goto(toProxyOptionUrl(route,target),{waitUntil:'domcontentloaded',timeout:20000});
        await page.waitForTimeout(5000);
        result[name]={http:response?.status()||null};
        try {
          Object.assign(result[name], await page.evaluate(() => {
            const text=document.body?.innerText||'';
            return {hostname:location.hostname, title:document.title.slice(0,100), rtcError:/WebRTC.*disabled|disabled WebRTC/i.test(text),preparing:/preparing to launch|getting things ready/i.test(text),launchPrompt:/select.*resolution|launch/i.test(text),error:/session has ended|unofficial proxy|error occurred|access denied/i.test(text),videos:[...document.querySelectorAll('video')].map(v=>({state:v.readyState,width:v.videoWidth,height:v.videoHeight,time:v.currentTime})).slice(0,3)};
          }));
        } catch {result[name].detail='page navigated during inspection';}
      } catch(e) {result[name]={error:String(e.message).split('\n')[0].slice(0,100)};}
    }
  } catch(e) {result.error=String(e.message).split('\n')[0].slice(0,100);}
  finally {if(context) await context.close().catch(()=>{});}
  // Responses or video elements do not establish a playable session.
  console.log('::notice title=Anonymous cloud provider probe::'+JSON.stringify(result).replace(/%/g,'%25'));
}
await browser.close();
