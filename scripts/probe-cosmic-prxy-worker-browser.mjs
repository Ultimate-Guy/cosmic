// Read-only signed-out diagnostic. Serve the candidate Cosmic launcher and
// session CSP only in this isolated browser; all downstream frames are live.
// Do not log browser URLs or any response bodies.
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
const cosmic='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net';
const pages='https://ultimate-guy.github.io';
const pin=cdn+'/gh/Ultimate-Guy/dogehub-staticv2@ed711ffd25eac12377e9b64b7a4d463291600981/index.svg';
const main=pin.replace('@ed711ffd25eac12377e9b64b7a4d463291600981','@main');
const loginScript=cosmic+'/apps/cosmic-pr-xy/login.js';
const launcher=cosmic+'/apps/app.html?'+new URLSearchParams({url:main,name:'Cosmic Pr-xy'});
const worker=new URL(process.env.COSMIC_PRXY_WORKER_URL);
if(worker.protocol!=='https:'||worker.username||worker.password||worker.hash||worker.origin===cosmic)throw Error('Invalid probe configuration');
const candidate=(await import('data:text/javascript;base64,'+(await readFile('worker.js')).toString('base64'))).default;
const binding={COSMIC_PRXY_WORKER_URL:worker.href};
const statusUrl=cosmic+'/apps/cosmic-pr-xy/session-check.html';
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.CHROME_PATH});
try{
  // Trace the actual direct Worker -> Continue link with no Cosmic launcher,
  // scripts, cookies, or remembered return injected into this browser.
  const direct=await browser.newContext();
  try {
    const tab=await direct.newPage();
    await tab.goto(worker.href,{waitUntil:'domcontentloaded',timeout:15000});
    const deadline=Date.now()+10000;
    let link;
    while(!link && Date.now()<deadline){
      for(const frame of tab.frames()){
        const locator=frame.locator('#cg-continue');
        if(await locator.isVisible().catch(()=>false)){link=locator;break;}
      }
      if(!link)await new Promise(resolve=>setTimeout(resolve,150));
    }
    if(!link)throw Error('The direct Worker did not expose the live Continue button');
    const next=new URL(await link.getAttribute('href'));
    const target=next.searchParams.getAll('return');
    const targetType=target.length===0?'none':target.length!==1?'duplicate':target[0]===main?'exact @main':target[0]===worker.href?'exact Worker':'other';
    if(next.origin!==cosmic||next.pathname!=='/apps/cosmic-pr-xy/login.html'||!['exact @main','exact Worker'].includes(targetType))throw Error('The direct Worker Continue link has the wrong destination');
    await Promise.all([tab.waitForURL(url=>url.origin===cosmic&&url.pathname===next.pathname,{timeout:8000}),link.click()]);
    console.log(`::notice::Direct live Worker Continue (empty tab storage): first-party login loaded; return parameter=${targetType}.`);
  }finally{await direct.close();}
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
  let outerPolicy=false, workerStatus, mainResponse, statusFrame, pagesFrame=false, continueLink=false, strictOrigin=false;
  const blocked=new Set();
  page.on('response',response=>{
    const url=response.url();
    if(!response.request().isNavigationRequest())return;
    if(url===worker.href)workerStatus=response.status();
    const delivered=new URL(url);
    const hint=delivered.searchParams.getAll('cosmic_wrapper_return');
    delivered.search='';
    if(delivered.href===main && (!new URL(url).search || (hint.length===1 && new URL(url).searchParams.size===1 && hint[0]===worker.href))) {
      const headers=response.headers();
      mainResponse={status:response.status(),cache:headers['x-cache']?.match(/^(?:HIT|MISS)/i)?.[0]??'not reported',age:/^\d+$/.test(headers.age||'')?headers.age:'not reported'};
    }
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
    const res=await candidate.fetch(new Request(launcher),binding);
    const headers=Object.fromEntries(res.headers);
    const csp=headers['content-security-policy']||'';
    if(res.status!==200||!csp.includes(`frame-src ${worker.origin};`)||!csp.includes("frame-ancestors 'self';"))return route.abort();
    outerPolicy=true;
    let html=await res.text();
    if(strictOrigin)html=html.replace('referrerpolicy="no-referrer"','referrerpolicy="strict-origin"');
    return route.fulfill({status:200,headers,body:html});
  });
  await context.route(statusUrl,async route=>{
    const res=await candidate.fetch(new Request(statusUrl),binding);
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
  });
  const loginSource=await readFile('apps/cosmic-pr-xy/login.js','utf8');
  await context.route(loginScript,route=>route.fulfill({contentType:'application/javascript',body:loginSource}));
  const configUrl=cosmic+'/api/cosmic-pr-xy/return-config';
  await context.route(configUrl,async route=>{
    const res=await candidate.fetch(new Request(configUrl),binding);
    return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
  });
  for(strictOrigin of [false,true]){
    workerStatus=mainResponse=statusFrame=undefined;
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
    console.log(`::notice::Candidate under Cosmic (${strictOrigin?'origin-only referrer':'existing no-referrer'}): outer policy preserved=${outerPolicy}; exact Worker HTTP=${workerStatus??'not observed'}; exact @main iframe HTTP=${mainResponse?.status??'not observed'}; CDN cache=${mainResponse?.cache??'not observed'}; age seconds=${mainResponse?.age??'not observed'}; Pages iframe=${pagesFrame}; signed-out Continue visible=${continueLink}; nested Cosmic session HTTP=${statusFrame?.status??'not observed'}; session CSP explicitly allows Worker=${statusFrame?.workerAllowed??'not observed'}; blocked=${[...blocked].join(', ')||'none observed'}.`);
    if(continueLink){
      const checked=(await Promise.all(page.frames().map(async frame=>{
        const link=frame.locator('#cg-continue');
        if(!await link.isVisible().catch(()=>false))return null;
        return {frame,link};
      }))).find(Boolean);
      if(!checked)throw Error('Continue disappeared');
      const {frame,link}=checked;
      const source=new URL(frame.url());
      source.search='';
      const fromMain=source.href===main;
      const href=await link.getAttribute('href');
      let loginPath=false, returnType='missing';
      try{
        const login=new URL(href,frame.url());
        loginPath=login.origin===cosmic&&login.pathname==='/apps/cosmic-pr-xy/login.html';
        const raw=login.searchParams.getAll('return');
        if(raw.length===1){
          const ret=new URL(raw[0]);
          returnType=ret.href===worker.href?'exact Worker URL':ret.href===main?'exact @main CDN URL':ret.href===pin?'former pinned CDN URL':ret.origin===worker.origin?'different Worker URL':ret.origin===cdn?(ret.pathname.startsWith('/gh/Ultimate-Guy/dogehub-staticv2@')?'different revision or path in the reviewed CDN repository':'different CDN repository or route'):ret.origin===cosmic?'Cosmic URL':'other URL';
        }
      }catch(_){}
      let loaded=false, rejected=false, exactReturn=false;
      if(loginPath){
        try{
          await Promise.all([
            page.waitForURL(url=>url.origin===cosmic&&url.pathname==='/apps/cosmic-pr-xy/login.html',{waitUntil:'load'}),
            link.click()
          ]);
          loaded=true;
          rejected=await page.getByText('The return link could not be verified.',{exact:false}).isVisible();
          exactReturn=await page.waitForURL(url=>url.searchParams.get('return')===worker.href,{timeout:5000}).then(()=>true,()=>false);
        }catch(_){}
      }
      console.log(`::notice::Observed nested origins: ${[...seen].join(', ')||'none'}; Continue originates at exact @main=${fromMain}; first-party sign-in link=${loginPath}; return target=${returnType}; top-level sign-in loaded=${loaded}; live return rejection=${rejected}; exact Worker return selected=${exactReturn}; nested Cosmic session response=${statusFrame?.status??'not observed'}; candidate nested CSP allows Worker=${statusFrame?.workerAllowed??'not observed'}.`);
      if(!fromMain||mainResponse?.status!==200||!loaded||rejected||!exactReturn||!statusFrame||!statusFrame.workerAllowed)process.exitCode=1;
      break;
    }
  }
  if(!outerPolicy||workerStatus!==200||!continueLink)process.exitCode=1;
}catch(_){
  console.error('::error::Browser probe could not complete. URL and browser errors withheld.');process.exitCode=1;
}finally{await browser.close();}
