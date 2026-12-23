// Real catalog and standalone game, with account services isolated from production.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const root=process.cwd();
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try {
  for(const viewport of [{width:1366,height:768},{width:390,height:844}]){
    const context=await browser.newContext({viewport,serviceWorkers:'block'});
    await context.addInitScript(()=>{
      sessionStorage.setItem('cosmicGamesUnlocked','1');
      sessionStorage.setItem('cosmicGamesAccessGrantedV1','1');
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({username:'TheDevilAngel',account_token:'fixture'}));
      localStorage.setItem('cosmicOwnerAutoCloakV1',JSON.stringify({enabled:false,type:'blank'}));
    });
    await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,preferred_name:'Fixture',profile:{username:'TheDevilAngel'},notifications:[],global:{}}});
      const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
      if(!file.startsWith(root+path.sep))return route.abort();
      const contentType={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml'}[path.extname(file)]||'application/octet-stream';
      try{return await route.fulfill({body:await fs.readFile(file),contentType});}
      catch{return route.fulfill({status:404,body:'Fixture not found'});}
    });
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/pages/lessons/lessons.html',{waitUntil:'domcontentloaded'});
    await page.locator('#site-content').waitFor({state:'visible'});
    await page.locator('#gamesearchinput').fill('nokrillion');
    const card=page.locator('#gamesgrid .game-card').filter({has:page.locator('.game-title',{hasText:/^NoKrillion$/i})});
    await card.locator('.play-btn').click();
    await page.waitForURL('**/pages/lessons/game-shell.html?**');
    assert.match(new URL(page.url()).searchParams.get('game'),/\/NoKrillion\/index\.html$/);
    const frame=page.frameLocator('#game');
    await frame.getByRole('heading',{name:'NoKrillion',exact:true}).waitFor();
    if(viewport.width<960)assert.equal((await page.locator('#game').boundingBox()).y,116);
    const bank=await frame.locator('body').evaluate(()=>{
      const b=window.NoKrillionBank;
      return {ids:b.daily('2026-12-01').map(p=>p.id),count:b.boards.length,scores:[b.points(0),b.points(1)],unique:b.boards.every(p=>p.board.every((aliases,rank)=>aliases.every(alias=>b.match(p,alias)===rank)))};
    });
    assert.equal(bank.count,47);
    assert.equal(bank.unique,true);
    assert.equal(new Set(bank.ids).size,7);
    assert.deepEqual(bank.scores,[100,75]);
    await frame.getByRole('button',{name:'How to play'}).click();
    await frame.getByRole('dialog').waitFor();
    await frame.getByRole('button',{name:'Close guide'}).click();
    await frame.getByRole('button',{name:'Begin ascent'}).click();
    const answerFor=(rank)=>frame.locator('h1').evaluate((h,rank)=>{
      const b=window.NoKrillionBank;
      const board=b.boards.find(p=>p.text.replace(/\.?$/,'.')===h.textContent);
      return board.board[rank][1]||board.board[rank][0];
    },rank);
    async function answer(rank){
      await frame.getByRole('textbox',{name:'Your answer'}).fill(await answerFor(rank));
      await frame.getByRole('button',{name:'Climb'}).click();
    }
    await frame.getByRole('textbox',{name:'Your answer'}).fill('zzzzzzqqqqq');
    await frame.getByRole('button',{name:'Climb'}).click();
    await frame.getByRole('status').getByText(/not on this board/i).waitFor();
    await answer(0);
    await frame.getByRole('heading',{name:'You found the #1 answer!'}).waitFor();
    await page.reload();
    await frame.getByRole('button',{name:'Resume daily climb'}).click();
    await frame.getByRole('heading',{name:'You found the #1 answer!'}).waitFor();
    await frame.getByRole('button',{name:'Next prompt'}).click();
    await answer(1);
    await frame.getByRole('heading',{name:/You found #2/}).waitFor();
    await frame.getByRole('button',{name:'Next prompt'}).click();
    for(let i=2;i<7;i++){
      await frame.getByRole('button',{name:'Skip round'}).click();
      await frame.getByRole('button',{name:i===6?'See results':'Next prompt'}).click();
    }
    await frame.getByRole('heading',{name:'175 / 700 points'}).waitFor();
    assert.equal(await frame.locator('details').count(),7);
    await frame.locator('#home').click();
    await page.clock.install();
    await frame.getByRole('button',{name:'Unlimited',exact:true}).click();
    await frame.getByRole('button',{name:'Begin ascent'}).click();
    await frame.getByRole('timer').getByText('25 s',{exact:true}).waitFor();
    const correction=await frame.locator('h1').evaluate(h=>{
      const b=window.NoKrillionBank;
      const p=b.boards.find(p=>p.text.replace(/\.?$/,'.')===h.textContent);
      for(const [answer] of p.board){
        const typo=answer+'x';
        if(b.match(p,typo)===-1&&b.suggest(p,typo)===answer)return {typo,answer};
      }
      return null;
    });
    assert.ok(correction);
    const guess=frame.getByRole('textbox',{name:'Your answer'}),climb=frame.getByRole('button',{name:'Climb',exact:true});
    await guess.fill(correction.typo);await climb.click();
    await frame.getByRole('status').getByText(/did you mean/i).waitFor();
    assert.equal(await guess.inputValue(),correction.answer);
    assert.equal(await frame.getByRole('button',{name:'Next prompt'}).count(),0,'a suggestion cannot score on the first click');
    await page.clock.fastForward(5000);
    assert.ok(parseInt(await frame.locator('#clock').innerText())<=20,'the clock continues during confirmation');
    await climb.click();
    await frame.getByRole('button',{name:'Next prompt'}).click();
    await guess.fill('zzzzzzz');
    await page.clock.fastForward(25000);
    await frame.getByRole('heading',{name:'No points this round.'}).waitFor();
    await frame.getByRole('button',{name:'Next prompt'}).click();
    for(let i=3;i<=7;i++){
      await frame.getByRole('button',{name:'Skip round'}).click();
      await frame.getByRole('button',{name:'Next prompt'}).click();
    }
    await frame.getByText('Round 8',{exact:true}).waitFor();
    await frame.getByRole('button',{name:'Finish climb'}).click();
    assert.equal(await frame.locator('details').count(),7,'only completed rounds appear in the report');
    assert.equal(await frame.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('NoKrillion: distinct Cosmic Games tile, desktop/mobile launch, rank scoring, daily resume/review, and timed Unlimited play with typo confirmation passed.');
}finally{await browser.close();}
