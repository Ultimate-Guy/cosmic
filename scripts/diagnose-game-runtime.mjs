// Focused, owner-authorized live browser diagnosis. Only public request paths
// and game runtime stacks are logged; never log session cookies or passwords.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import {acquireLiveSessionCookie} from './cosmic-live-session.mjs';
const origin='https://cosmicv2.v75ultimate.workers.dev';
const cookie=await acquireLiveSessionCookie(origin,process.env.COSMIC_ENTRY_ACCESS_CODE);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
for (const game of [
  ['Deadplate','/ugs/cldeadplate.html?ref=active'],
  ['Blumgi Rocket','/pages/lessons/Blumgi%20Rocket/index.html'],
  ['Bad Time Simulator','/pages/lessons/Bad%20Time%20Simulator/index.html']
]) {
  const context=await browser.newContext({viewport:{width:1365,height:768}});await context.addCookies([cookie]);
  const page=await context.newPage();page.on('dialog',d=>d.dismiss().catch(()=>{}));
  await page.route('**/pages/lessons/Blumgi%20Rocket/index.html*',route=>route.fulfill({status:200,contentType:'text/html',body:fs.readFileSync('pages/lessons/Blumgi Rocket/index.html','utf8')}));
  await page.route('**/pages/lessons/Bad%20Time%20Simulator/offlineClient.js*',route=>route.fulfill({status:200,contentType:'text/javascript',body:fs.readFileSync('pages/lessons/Bad Time Simulator/offlineClient.js','utf8')}));
  const errors=[],network=[];let initiator='not observed';
  page.on('pageerror',e=>errors.push(String(e.message).slice(0,180)));
  page.on('response',r=>{const u=new URL(r.url());if(u.origin===origin&&r.status()>=400&&network.length<8)network.push(u.pathname+' HTTP '+r.status());});
  const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');
  cdp.on('Network.requestWillBeSent',e=>{
    if(!e.request.url.includes('/deadplate-assets/undefined/pages/home.html'))return;
    let s=e.initiator?.stack;const frames=[];
    while(s&&frames.length<4){for(const f of s.callFrames||[]){let name='';try{name=new URL(f.url).pathname}catch{};if(name)frames.push(name+':'+(f.lineNumber+1));if(frames.length>=4)break;}s=s.parent;}
    initiator=frames.join(' | ')||String(e.initiator?.type||'unknown');
    console.log('::notice::Deadplate missing-home initiator: '+initiator);
  });
  let visual='unknown';
  try {
    await page.goto(origin+game[1],{waitUntil:'domcontentloaded',timeout:20000});
    await new Promise(resolve=>setTimeout(resolve,12000));
    visual=await Promise.race([
      page.evaluate(()=>JSON.stringify({canvas:document.querySelectorAll('canvas').length,body:!!document.body,title:document.title})),
      new Promise(resolve=>setTimeout(()=>resolve('renderer unresponsive'),5000))
    ]);
  }catch(e){errors.push(String(e.message).slice(0,180));}
  console.log('::notice::'+game[0]+' visual='+visual+' network='+JSON.stringify(network)+' errors='+JSON.stringify(errors.slice(0,3)));
  if(game[0]==='Deadplate')console.log('::notice::Deadplate missing-home initiator: '+initiator);
  await Promise.race([context.close(),new Promise(resolve=>setTimeout(resolve,5000))]);
}
await browser.close();
