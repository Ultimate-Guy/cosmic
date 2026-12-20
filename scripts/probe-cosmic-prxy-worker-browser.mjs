// Read-only signed-out diagnostic. Intercept only the public Cosmic launcher
// in this isolated browser. Do not log browser URLs or any response bodies.
import {chromium} from 'playwright-core';
const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net';
const pages='https://ultimate-guy.github.io';
const pin=cdn+'/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const launcher=cosmic+'/apps/app.html?'+new URLSearchParams({url:pin,name:'Cosmic Pr-xy'});
const worker=new URL(process.env.COSMIC_PRXY_WORKER_URL);
if(worker.protocol!=='https:'||worker.username||worker.password||worker.hash||worker.origin===cosmic)throw Error('Invalid probe configuration');
const escaped=worker.href.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const statusUrl=cosmic+'/apps/cosmic-pr-xy/session-check.html';
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.CHROME_PATH});
try{
  const context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  const seen=new Set();
  page.on('framenavigated',frame=>{
    if(!frame.parentFrame())return;
    try{
      const url=new URL(frame.url());
      if(url.protocol==='https:')seen.add(url.origin===worker.origin?'Worker':url.origin===cdn?'CDN':url.origin===pages?'Pages':url.origin===cosmic?'Cosmic':'other HTTPS');
    }catch(_){}
  });
  let outerPolicy=false, workerStatus, cdnStatus, statusFrame, pagesFrame=false, continueLink=false, strictOrigin=false;
  const blocked=new Set();
  page.on('response',response=>{
    const url=response.url();
    if(!response.request().isNavigationRequest())return;
    if(url===worker.href)workerStatus=response.status();
    if(url===pin)cdnStatus=response.status();
    if(url===statusUrl){
      const csp=response.headers()['content-security-policy']||'';
      const directive=csp.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i)?.[1].split(/\s+/)||[];
      statusFrame={status:response.status(),workerAllowed:directive.includes(worker.origin)};
    }
  });
  page.on('console',msg=>{
    const text=msg.text();
    if(!/frame-ancestors|X-Frame-Options|frame-src/i.test(text))return;
    const who=text.includes(statusUrl)?'nested Cosmic session check':text.includes(worker.origin)?'configured Worker':text.includes(cdn)?'CDN frame':text.includes(pages)?'Pages frame':'unclassified frame';
    blocked.add(who);
  });
  await context.route(launcher,async route=>{
    const live=await route.fetch({maxRedirects:0});
    const original=await live.text();
    const headers={...live.headers()};
    const csp=headers['content-security-policy']||'';
    if(live.status()!==200 || !csp.includes(`frame-src ${cdn};`) || !original.includes(`src="${pin}"`))return route.abort();
    outerPolicy=true;
    headers['content-security-policy']=csp.replace(`frame-src ${cdn};`,`frame-src ${worker.origin};`);
    delete headers['content-length'];delete headers['content-encoding'];
    let html=original.replace(`src="${pin}"`,`src="${escaped}"`);
    if(strictOrigin)html=html.replace('referrerpolicy="no-referrer"','referrerpolicy="strict-origin"');
    return route.fulfill({status:200,headers,body:html});
  });
  for(strictOrigin of [false,true]){
    workerStatus=cdnStatus=statusFrame=undefined;
    blocked.clear();seen.clear();
    await page.goto(launcher,{waitUntil:'domcontentloaded',timeout:20000}).catch(()=>{});
    const deadline=Date.now()+9000;
    while(Date.now()<deadline){
      const frames=page.frames();
      pagesFrame=frames.some(frame=>frame.url().startsWith(pages+'/'));
      continueLink=(await Promise.all(frames.map(frame=>frame.locator('#cg-continue').isVisible().catch(()=>false)))).some(Boolean);
      if(workerStatus && (workerStatus>=400 || continueLink))break;
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    console.log(`::notice::Candidate under Cosmic (${strictOrigin?'origin-only referrer':'existing no-referrer'}): outer policy preserved=${outerPolicy}; exact Worker HTTP=${workerStatus??'not observed'}; pinned CDN iframe HTTP=${cdnStatus??'not observed'}; Pages iframe=${pagesFrame}; signed-out Continue visible=${continueLink}; nested Cosmic session HTTP=${statusFrame?.status??'not observed'}; session CSP explicitly allows Worker=${statusFrame?.workerAllowed??'not observed'}; blocked=${[...blocked].join(', ')||'none observed'}.`);
    if(continueLink){
      const checked=(await Promise.all(page.frames().map(async frame=>{
        const link=frame.locator('#cg-continue');
        if(!await link.isVisible().catch(()=>false))return null;
        return {frame,link};
      }))).find(Boolean);
      if(!checked)throw Error('Continue disappeared');
      const {frame,link}=checked;
      const href=await link.getAttribute('href');
      let loginPath=false, returnType='missing';
      try{
        const login=new URL(href,frame.url());
        loginPath=login.origin===cosmic&&login.pathname==='/apps/cosmic-pr-xy/login.html';
        const raw=login.searchParams.getAll('return');
        if(raw.length===1){
          const ret=new URL(raw[0]);
          returnType=ret.href===worker.href?'exact Worker URL':ret.href===pin?'reviewed pinned CDN URL':ret.origin===worker.origin?'different Worker URL':ret.origin===cdn?'other CDN URL':ret.origin===cosmic?'Cosmic URL':'other URL';
        }
      }catch(_){}
      let loaded=false, rejected=false;
      if(loginPath){
        try{
          await Promise.all([
            page.waitForURL(url=>url.origin===cosmic&&url.pathname==='/apps/cosmic-pr-xy/login.html',{waitUntil:'load'}),
            link.click()
          ]);
          loaded=true;
          rejected=await page.getByText('The return link could not be verified.',{exact:false}).isVisible();
        }catch(_){}
      }
      console.log(`::notice::Observed nested origins: ${[...seen].join(', ')||'none'}; first-party sign-in link=${loginPath}; return target=${returnType}; top-level sign-in loaded=${loaded}; live return rejection=${rejected}; nested Cosmic session response=${statusFrame?.status??'not observed'}.`);
      if(!loaded||rejected||!statusFrame||!statusFrame.workerAllowed)process.exitCode=1;
      break;
    }
  }
  if(!outerPolicy||workerStatus!==200||!continueLink)process.exitCode=1;
}catch(_){
  console.error('::error::Browser probe could not complete. URL and browser errors withheld.');process.exitCode=1;
}finally{await browser.close();}
