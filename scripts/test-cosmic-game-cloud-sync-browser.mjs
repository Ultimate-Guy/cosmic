// Actual Krillion UI and Cosmic save client, in separate browser profiles.
// The server fixture models sessions and compare-and-swap; it never uses production.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const gamePath='/pages/lessons/Krillion/index.html';
const shell=origin+'/pages/lessons/game-shell.html?'+new URLSearchParams({game:origin+gamePath,name:'Cosmic Krillion'});
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml'};
let cloud={}, onRead=null;
const approved=new Set();
const countSave=profile=>Object.values(JSON.parse(profile.syncBundle?.['krillion.v1']||'{}').daily||{})[0]?.results.length||0;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try {
  async function device(id){
    const token='fixture-device-'+id;
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.addInitScript(token=>{
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'FixturePlayer',account_token:token}));
      localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
    },token);
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/api/cosmic-profile'){
        const body=req.method()==='POST'?req.postDataJSON():null;
        const credential=body?.account_token||req.headers().authorization?.replace(/^Bearer /,'');
        const username=body?.username||url.searchParams.get('username');
        if(credential!==token||username!=='FixturePlayer'||!approved.has(id))return route.fulfill({status:401,json:{ok:false,error:'unauthorized'}});
        if(body){
          if(body.profile.syncBaseUpdatedAt!==Number(cloud.syncUpdatedAt||0))return route.fulfill({json:{ok:true,profile:cloud,syncConflict:true}});
          const {syncBaseUpdatedAt,...snapshot}=body.profile;
          cloud=snapshot;
        }else if(onRead){await onRead(id);}
        return route.fulfill({json:{ok:true,profile:cloud}});
      }
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,notifications:[],global:{}}});
      const file=path.resolve('.'+url.pathname);
      if(!file.startsWith(process.cwd()+path.sep))return route.abort();
      try{return route.fulfill({body:await fs.readFile(file),contentType:mime[path.extname(file)]||'application/octet-stream'});}
      catch{return route.fulfill({status:404,body:''});}
    });
    const page=await context.newPage();
    await page.clock.install();
    return page;
  }
  async function play(page,expected){
    const game=page.frameLocator('#game');
    const begin=game.locator('#begin');
    if(expected>0)assert.match(await begin.innerText(),new RegExp(`Resume dive, prompt ${expected+1}`, 'i'));
    await begin.click();
    const guess=game.locator('#guessInput');
    await guess.fill(await guess.evaluate(el=>el.ownerDocument.defaultView.KApp.getRun().prompt.byTier.p[0].display));
    await guess.press('Enter');
    await game.locator('#nextBtn').waitFor();
    const uploading=page.waitForResponse(r=>r.url()===origin+'/api/cosmic-profile'&&r.request().method()==='POST');
    await page.clock.fastForward(60000);
    await uploading;
    assert.equal(countSave(cloud),expected+1,'one real round reaches Cloud without a sync button');
  }
  const a=await device('a');approved.add('a');
  await a.goto(shell);
  await play(a,0);

  const b=await device('b');
  const denied=b.waitForResponse(r=>r.url().startsWith(origin+'/api/cosmic-profile?')&&r.status()===401);
  await b.goto(shell);
  await denied;
  await b.waitForURL('**/pages/lessons/lessons.html');
  assert.equal(await b.evaluate(()=>localStorage.getItem('krillion.v1')),null,'an unapproved token neither restores Cloud progress nor boots the game');
  approved.add('b');
  let release, started;
  const hold=new Promise(resolve=>{release=resolve;});
  const waiting=new Promise(resolve=>{started=resolve;});
  onRead=id=>{if(id==='b'){started();return hold;}};
  const reload=b.goto(shell,{waitUntil:'domcontentloaded'});
  try {
    await waiting;
    assert.equal(await b.locator('#game').getAttribute('src'),null,'do not initialize the game while its approved account save is in flight');
  } finally {onRead=null;release();}
  await reload;
  await play(b,1);

  const c=await device('c');approved.add('c');
  await c.goto(shell);
  await play(c,2);
  await a.reload();
  assert.match(await a.frameLocator('#game').locator('#begin').innerText(),/Resume dive, prompt 4/i,'device A receives progress from device C');
  await play(a,3);
  await b.reload();
  assert.match(await b.frameLocator('#game').locator('#begin').innerText(),/Resume dive, prompt 5/i,'device B receives returning progress from device A');
  const noShell=origin+'/pages/lessons/game-shell.html?'+new URLSearchParams({game:origin+'/pages/lessons/NoKrillion/index.html',name:'NoKrillion'});
  await a.goto(noShell);
  let climb=a.frameLocator('#game');
  await climb.getByRole('button',{name:'Begin ascent'}).click();
  await climb.getByRole('button',{name:'Skip round'}).click();
  await climb.getByRole('button',{name:'Next prompt'}).waitFor();
  const uploadNo=a.waitForResponse(r=>r.url()===origin+'/api/cosmic-profile'&&r.request().method()==='POST');
  await a.clock.fastForward(60000);
  await uploadNo;
  const noSave=Object.entries(cloud.syncBundle).find(([key])=>key.startsWith('cosmicSaveSlotV1:')&&key.endsWith(':nokrillion:main'));
  assert.ok(noSave,'NoKrillion writes declared progress into an account-scoped slot');
  const noState=JSON.parse(noSave[1]).data;
  assert.ok(Object.values(noState.runs).some(run=>run.results.length===1));
  for(const page of [b,c]){
    await page.goto(noShell);
    climb=page.frameLocator('#game');
    await climb.getByRole('button',{name:'Resume daily climb'}).click();
    await climb.getByRole('heading',{name:'No points this round.'}).waitFor();
  }
  console.log('Three isolated approved browser profiles synced real Krillion runs in both directions and restored a NoKrillion run.');
} finally {await browser.close();}
