// Exercises the actual game/app wrappers with browser-backed save formats they
// do not know about. The account service and sample content are isolated.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const thirdParty='https://third-party.example/';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json'};
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
  for(const kind of ['app','game']){
    const saveKey=`fixture-${kind}-save`;
    const childPath=kind==='app'?'/apps/fixture-state/index.html':'/pages/lessons/fixture-state/index.html';
    const pathName=kind==='app'?'/apps/app.html':'/pages/lessons/game-shell.html';
    const targetParam=kind==='app'?'url':'game';
    const frameSelector=kind==='app'?'#appframe':'#game';
    const shell=origin+pathName+'?'+new URLSearchParams({[targetParam]:origin+childPath});
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.addInitScript(()=>{
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'Fixture',account_token:'approved-device'}));
      localStorage.setItem('cosmic-color-mode','dark');
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
    });
    let reads=0,childLoads=0,release,started;
    const waiting=new Promise(resolve=>{started=resolve;});
    const waitForCloud=new Promise(resolve=>{release=resolve;});
    let snapshot={syncUpdatedAt:1000,syncBundle:{[saveKey]:'existing state'}};
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.href===thirdParty){
        assert.equal(request.headers().authorization,undefined,'external frames receive no Cloud credentials');
        return route.fulfill({contentType:'text/html',body:'<h1>External content</h1>'});
      }
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/api/cosmic-profile'){
        if(request.method()==='GET'){
          assert.equal(request.headers().authorization,'Bearer approved-device');
          reads++;started();await waitForCloud;
        }else{
          const body=request.postDataJSON();
          assert.equal(body.profile.syncBaseUpdatedAt,snapshot.syncUpdatedAt);
          snapshot=body.profile;
        }
        return route.fulfill({json:{ok:true,profile:snapshot}});
      }
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true}});
      if(url.pathname===childPath){
        childLoads++;
        const key=JSON.stringify(saveKey);
        return route.fulfill({contentType:'text/html',body:`<h1 id="state"></h1><button id="save">Save test state</button><script>document.querySelector('#state').textContent=localStorage.getItem(${key})||'empty';document.querySelector('#save').onclick=()=>localStorage.setItem(${key},'updated state');</script>`});
      }
      // Keep the wrapper's Entry gate intact; this fixture tests the Cloud
      // launch request separately from the account UI and its own verification.
      if(url.pathname==='/scripts/cosmic-required-account.js')return route.fulfill({contentType:'text/javascript',body:''});
      const file=path.resolve('.'+url.pathname);
      if(!file.startsWith(process.cwd()+path.sep))return route.abort();
      try{return route.fulfill({body:await fs.readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
      catch{return route.fulfill({status:404,body:''});}
    });
    const page=await context.newPage();
    const navigation=page.goto(shell,{waitUntil:'domcontentloaded'});
    try{
      await waiting;
      // Wait for the wrapper itself, not for the iframe that is still withheld.
      await navigation;
      assert.equal(childLoads,0);
      assert.equal(await page.locator(frameSelector).getAttribute('src'),null);
    }finally{release();}
    const child=page.frameLocator(frameSelector);
    await child.getByRole('heading',{name:'existing state'}).waitFor();
    const autoSave=page.waitForResponse(response=>response.url()===origin+'/api/cosmic-profile'&&response.request().method()==='POST');
    await child.getByRole('button',{name:'Save test state'}).click();
    await autoSave;
    assert.equal(snapshot.syncBundle[saveKey],'updated state');
    const expectedReads=reads;
    const external=await context.newPage();
    await external.goto(origin+pathName+'?'+new URLSearchParams({[targetParam]:thirdParty}));
    await external.frameLocator(frameSelector).getByRole('heading',{name:'External content'}).waitFor();
    assert.equal(reads,expectedReads,'wrapper does not hydrate an external target');
    await context.close();
  }
  console.log('Same-origin games and apps restore generic localStorage before mounting and keep external launchers separate.');
}finally{await browser.close();}
