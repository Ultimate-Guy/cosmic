// Catalog -> real Cosmic shell -> real Krillion, with mocked account/remote APIs.
// The site and game assets are loaded from this checkout; no production writes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  let file;try{file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));}catch{return res.writeHead(400).end();}
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png'})[path.extname(file)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base=`http://127.0.0.1:${server.address().port}`;let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  for(const viewport of [{width:1366,height:768},{width:800,height:600},{width:390,height:844},{width:320,height:568}]){
    console.log(`Testing catalog launch at ${viewport.width}×${viewport.height}`);
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    await context.addInitScript(()=>{
      sessionStorage.setItem('cosmicGamesUnlocked','1');sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'mock'}));
      localStorage.setItem('cosmicAutoCloakPromptV3','true');localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
      localStorage.setItem('savedCloak','classroom');
    });
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin===base)return route.fallback();
      // Hub enhancement sometimes launches the canonical Worker URL instead of
      // the local catalog URL. Serve that game's assets from this checkout too;
      // never make a production request in this isolated test.
      if(url.origin==='https://cosmicv2.v75ultimate.workers.dev' && url.pathname.startsWith('/pages/lessons/Krillion/')){
        return route.fulfill({response:await route.fetch({url:base+url.pathname+url.search})});
      }
      if(url.pathname.startsWith('/api/'))return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':base,'access-control-allow-credentials':'true'},body:JSON.stringify({ok:true,preferred_name:'Smoke Test',profile:{username:'TheDevilAngel'},notifications:[],global:{}})});
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(base+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
    await page.locator('#site-content').waitFor({state:'visible',timeout:15000});
    await page.locator('#gamesearchinput').fill('cosmic krillion');
    const card=page.locator('#gamesgrid .game-card').filter({has:page.locator('.game-title',{hasText:/^Cosmic Krillion$/i})});
    await card.waitFor();
    await card.locator('.play-btn').click();
    await page.waitForURL('**/pages/lessons/game-shell.html?**',{timeout:15000});
    const target=new URL(page.url());
    assert.equal(target.searchParams.get('name'),'Cosmic Krillion');
    assert.match(target.searchParams.get('game'),/\/pages\/lessons\/Krillion\/index\.html$/);
    if(viewport.width<=960){
      const frameBox=await page.locator('#game').boundingBox();
      const controls=[];
      for(const selector of ['#home','#touch-toggle','#cosmic-game-coach-button','#cosmic-wrapper-controls']){
        const box=await page.locator(selector).boundingBox();
        assert.ok(box && box.y+box.height<=frameBox.y,`${selector} must not cover the Krillion iframe`);
        for(const other of controls){
          const overlaps=box.x<other.box.x+other.box.width && box.x+box.width>other.box.x && box.y<other.box.y+other.box.height && box.y+box.height>other.box.y;
          assert.ok(!overlaps,`${selector} ${JSON.stringify(box)} must not overlap ${other.selector} ${JSON.stringify(other.box)}`);
        }
        controls.push({selector,box});
      }
      await page.locator('#cosmic-game-coach-button').click();
      await page.locator('#cosmic-game-coach-panel').waitFor({state:'visible'});
      await page.locator('#cosmic-game-coach-close').click();
    }
    const game=page.frameLocator('#game');
    try{await game.locator('#modal[open]').waitFor({timeout:15000});}catch(error){
      console.error('Game load diagnostic:',await page.locator('#game').getAttribute('src'),page.frames().map(f=>f.url()));
      throw error;
    }
    await game.locator('#modal [data-close]').first().click();
    assert.equal(await game.locator('.wordmark').innerText(),'COSMIC KRILLION');
    await game.locator('[data-mode="cosmic"]').click();
    assert.match(await game.locator('.hint-line').innerText(),/no extra air/i);
    const answer=await game.locator('#guessInput').evaluate(el=>el.ownerDocument.defaultView.KApp.getRun().prompt.byTier.p[0].display);
    await game.locator('#guessInput').fill(answer);await game.locator('#guessInput').press('Enter');
    assert.match(await game.locator('.reveal-pts').innerText(),/100 m deeper/i);
    await game.locator('#homeBtn').click();
    await game.locator('[data-mode="packs"]').click();
    const newPack=game.locator('[data-cat="Cosmic discoveries"]');assert.match(await newPack.innerText(),/14 new prompts/i);await newPack.click();
    assert.equal(await game.locator('#guessInput').evaluate(el=>el.ownerDocument.defaultView.KApp.getRun().prompts.every(p=>p.id.startsWith('cosmic-'))),true);
    const expansionAnswer=await game.locator('#guessInput').evaluate(el=>el.ownerDocument.defaultView.KApp.getRun().prompt.byTier.p[0].display);
    await game.locator('#guessInput').fill(expansionAnswer);await game.locator('#guessInput').press('Enter');
    await game.locator('#nextBtn').waitFor();
    assert.equal(await game.locator('#nextBtn').evaluate(el=>Object.keys(el.ownerDocument.defaultView.KApp.S.log.found).some(id=>id.startsWith('cosmic-'))),true,'new answer recorded in logbook');
    await context.close();
  }
  console.log('Catalog → Cosmic shell → Cosmic Krillion: desktop/mobile launch, new dive and expansion gameplay passed with mocked account services.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
