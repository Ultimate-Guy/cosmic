// Opt-in: verifies the deployed launcher and real game bytes in Chromium,
// then builds a disposable browser-local pack and starts it without a network.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {attachLiveSession} from './cosmic-live-session.mjs';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const host=origin+'/__cosmic_ultrakill_probe__';
const gamePath='/pages/lessons/Ultrakill/index.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:[
  '--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'
]});
try{
  const context=await browser.newContext({viewport:{width:670,height:510}});
  await attachLiveSession(context,origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
  await context.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  // Only the test parent is synthetic. The game page, scripts, Worker-proxied
  // assets, pack builder and service worker all come from production.
  await context.route(host,route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
    <iframe id="game" width="640" height="480" allow="fullscreen; gamepad; pointer-lock"></iframe>`}));
  const page=await context.newPage();
  page.on('console',msg=>{if(msg.text().startsWith('ULTRAKILL startup failed:'))console.log(msg.text());});
  await page.goto(host);
  const frame=page.frameLocator('#game');
  const canvas=frame.locator('#unity-canvas');
  async function assertRendered(mode,url){
    await page.locator('#game').evaluate((frame,url)=>frame.src=url,url);
    await frame.locator('#loading-panel').waitFor({state:'visible',timeout:30000});
    await frame.locator('#loading-panel').waitFor({state:'detached',timeout:180000});
    assert.equal(await canvas.evaluate(()=>Boolean(window.__COSMIC_OFFLINE_PACK_ACTIVE__)),mode==='offline');
    for(let i=0;i<20;i++){
      const png=await canvas.screenshot({timeout:20000});
      const rendered=await page.evaluate(async data=>{
        const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,64,48);
        const pixels=ctx.getImageData(0,0,64,48).data;
        let bright=0,dark=0;
        // Inspect the central game area, excluding Cosmic's toolbar buttons.
        for(let y=10;y<42;y++)for(let x=10;x<54;x++){
          const i=(y*64+x)*4,max=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
          if(max>100)bright++;if(max<45)dark++;
        }
        return bright>24&&dark>24;
      },png.toString('base64'));
      if(rendered){console.log(`ULTRAKILL rendered in Chromium (${mode}).`);return;}
      await page.waitForTimeout(1500);
    }
    assert.fail(`${mode}: Unity started but the game area stayed blank.`);
  }
  await assertRendered('online',origin+gamePath);
  await page.locator('#game').evaluate(frame=>frame.src='about:blank');
  await page.addScriptTag({url:'/scripts/cosmic-offline-packs.js?v=cosmic-offline-packs-v5-dependencies'});
  const pack=await page.evaluate(async entry=>{
    const url=location.origin+entry;
    const pack=await CosmicOfflinePacks.buildStandaloneOfflinePack(url,{name:'Ultrakill'},{
      origin:location.origin,apiOrigin:location.origin,basePath:'/',cacheAssets:true
    });
    const cache=await caches.open('cosmic-offline-packs-v1');
    for(const item of pack.cacheEntries)await cache.put(item.url,new Response(item.blob,{headers:{'Content-Type':item.contentType}}));
    await cache.put(url,new Response(pack.blob,{headers:{'Content-Type':'text/html','X-Cosmic-Pack-Entry':'1'}}));
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
    return {parts:pack.cacheEntries.filter(item=>/\/ultrakill\/.+\.unityweb(?:\.part\d+)?$/i.test(item.url)).length,bytes:pack.totalBytes};
  },gamePath);
  assert.equal(pack.parts,7,'the six split chunks and framework were cached');
  assert.ok(pack.bytes>95000000,'the pack contains the real build');
  await context.setOffline(true);
  await assertRendered('offline',origin+gamePath+'?cosmicOfflinePack=1');
} finally{
  await browser.close();
}
