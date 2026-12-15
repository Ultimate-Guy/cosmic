import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const cdn='https://cdn.jsdelivr.net';
const loginPath='/apps/cosmic-pr-xy/login.html';
const appPath='/apps/cosmic-pr-xy/';
const allowed=cdn+'/gh/Ultimate-Guy/dogehub-staticv2@47a1cfd/index.svg';
const username='Cosmic fixture', password='fixture-only-password', token='fixture-only-account-token';
const workerSource=await readFile('worker.js');
const worker=(await import('data:text/javascript;base64,'+workerSource.toString('base64'))).default;
const publicFiles=new Set([loginPath,'/apps/cosmic-pr-xy/login.js','/apps/cosmic-pr-xy/login.css']);
const calls=[];
const env={
  ASSETS:{async fetch(request){
    const path=new URL(request.url).pathname;
    assert.ok(publicFiles.has(path),'no other protected asset is served from the login exception');
    const type=path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html';
    return new Response(await readFile('.'+path),{headers:{'Content-Type':type}});
  }},
  USERNAME_REGISTRY:{idFromName:()=>0,get:()=>({async fetch(request){
    const url=new URL(request.url);
    assert.equal(url.origin,origin);
    assert.match(request.headers.get('X-Cosmic-Device'),/^[a-f0-9]{32}$/);
    calls.push(url.pathname);
    if(url.pathname==='/login'){
      const body=await request.json();
      assert.deepEqual(Object.keys(body).sort(),['password','username']);
      if(body.username==='Awaiting approval') return Response.json({ok:true,pending:true},{status:202});
      if(body.username!==username || body.password!==password) return Response.json({ok:false,error:'invalid-credentials'},{status:401});
      return Response.json({ok:true,username,account_token:token});
    }
    assert.equal(url.pathname,'/profile');
    assert.equal(url.searchParams.get('username'),username);
    assert.equal(request.headers.get('Authorization'),'Bearer '+token);
    return Response.json({ok:true,profile:{}});
  }})}
};
for(const path of ['/api/accounts/login','/api/cosmic-profile']){
  const preflight=await worker.fetch(new Request(origin+path,{method:'OPTIONS',headers:{Origin:cdn}}),env);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),null);
}
const gatedApps=await worker.fetch(new Request(origin+'/apps/apps.html'),env);
assert.match(await gatedApps.text(),/Calculus/,'Apps stays behind the existing Entry gate');
const gatedLegacy=await worker.fetch(new Request(origin+appPath),env);
assert.doesNotMatch(await gatedLegacy.text(),/cn-browser/,'login does not make the protected app public');

const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});
try {
  let nonCosmicCredentialRequests=0;
  async function open(){
    const page=await browser.newPage();
    await page.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url()), body=req.postData();
      if(url.origin!==origin){
        if(body?.includes(password) || (await req.allHeaders()).authorization) nonCosmicCredentialRequests++;
        if(url.href===allowed||url.href==='https://ultimate-guy.github.io/dogehub-staticv2/index.svg') return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
        if(url.href===cdn+'/sandbox-test') return route.fulfill({contentType:'text/html',body:`<iframe sandbox="allow-top-navigation-by-user-activation" src="/button"></iframe>`});
        if(url.href===cdn+'/button') return route.fulfill({contentType:'text/html',body:`<a target="_top" href="${origin+loginPath}">Continue with Cosmic</a>`});
        return route.abort();
      }
      const result=await worker.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),...(body?{body}:{})}),env);
      return route.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});
    });
    return page;
  }
  const submit=async(page,user,pass)=>{
    await page.getByLabel('Username').fill(user);
    await page.getByLabel('Password').fill(pass);
    await page.getByRole('button',{name:'Log in',exact:true}).click();
  };
  const fresh=await open();
  await fresh.goto(origin+loginPath);
  assert.equal(await fresh.getByRole('button').count(),1);
  await submit(fresh,username,'wrong');
  await fresh.getByText('Username or password is incorrect.').waitFor();
  await submit(fresh,'Awaiting approval',password);
  await fresh.getByText('This browser is waiting for owner approval.',{exact:false}).waitFor();
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('cosmicCloudAccountV1')),null);
  await submit(fresh,username,password);
  await fresh.waitForURL(origin+appPath);
  assert.deepEqual(await fresh.evaluate(()=>JSON.parse(localStorage.getItem('cosmicCloudAccountV1'))),{username,account_token:token});
  assert.equal(await fresh.evaluate(()=>sessionStorage.getItem('cosmicGamesAccessGrantedV1')),null);
  assert.deepEqual(calls,['/login','/login','/login','/profile']);
  await fresh.close();

  const frameTest=await open();
  await frameTest.goto(cdn+'/sandbox-test');
  await frameTest.frameLocator('iframe').getByRole('link',{name:'Continue with Cosmic'}).click();
  await frameTest.waitForURL(origin+loginPath);
  await frameTest.getByLabel('Password').waitFor();
  assert.equal(frameTest.frames().length,1);
  await frameTest.close();

  for (const [value,want] of [[allowed,allowed],['https://ultimate-guy.github.io/dogehub-staticv2/index.svg','https://ultimate-guy.github.io/dogehub-staticv2/index.svg'],
    ['https://cdn.jsdelivr.net/gh/Other/dogehub-staticv2@main/index.svg',origin+appPath],
    ['https://ultimate-guy.github.io/other/index.svg',origin+appPath],
    ['https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/index.svg?next=https://evil.test',origin+appPath],
    ['https://cdn.jsdelivr.net.evil.test/',origin+appPath],['javascript:alert(1)',origin+appPath]]) {
    const page=await open();
    await page.goto(origin+loginPath+'?return='+encodeURIComponent(value));
    await submit(page,username,password);
    await page.waitForURL(want,{waitUntil:'domcontentloaded'});
    await page.close();
  }
  assert.equal(nonCosmicCredentialRequests,0);
  console.log('Pr-xy login browser checks passed: first-party fixture login, pending and wrong password, top-level iframe handoff, restricted returns, and unchanged Entry/CORS.');
} finally { await browser.close(); }
