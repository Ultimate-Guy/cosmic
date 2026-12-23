// Real browser: classic save compatibility and isolated Cosmic Dive rules.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright-core';
const root=process.cwd();
const server=http.createServer(async(req,res)=>{
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
  for(const viewport of [{width:1280,height:900},{width:375,height:812}]){
    const page=await browser.newPage({viewport,serviceWorkers:'block'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.route('https://**',r=>r.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}/pages/lessons/Krillion/index.html`);
    await page.getByRole('heading',{name:'Cosmic Krillion',exact:true}).waitFor();
    assert.equal(await page.locator('#modal[open]').count(),0,'the title scene starts unobscured');
    await page.locator('#howTo').click();
    await page.locator('#modal[open]').waitFor();await page.locator('#modal [data-close]').first().click();
    assert.equal(await page.title(),'Cosmic Krillion');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'no page overflow');
    await page.locator('#begin').click();
    assert.match(await page.locator('.hint-line').innerText(),/cost 3 seconds/);
    const dailyIds=await page.evaluate(()=>window.KApp.getRun().rec.prompts.slice());
    const answer=await page.evaluate(()=>window.KApp.getRun().prompt.byTier.p[0].display);
    await page.locator('#guessInput').fill(answer);await page.locator('#guessInput').press('Enter');
    assert.match(await page.locator('.reveal-pts').innerText(),/40 m deeper/);
    await page.reload();
    assert.match(await page.locator('#begin').innerText(),/Resume dive, prompt 2/i);
    await page.locator('#begin').click();
    assert.deepEqual(await page.evaluate(()=>window.KApp.getRun().rec.prompts),dailyIds);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#homeBtn').click();
    await page.locator('[data-mode="cosmic"]').click();
    assert.match(await page.locator('.hint-line').innerText(),/no extra air/);
    assert.equal(await page.evaluate(()=>window.KApp.getRun().prompts.filter(p=>p.precise).length),4);
    await page.locator('#guessInput').fill('xyzzyqwerty12345');
    const before=await page.evaluate(()=>window.KApp.getRun().rec.remaining);
    await page.locator('#guessInput').press('Enter');
    const after=await page.evaluate(()=>window.KApp.getRun().rec.remaining);
    assert.ok(before-after<1.5,'wrong guess does not lose three seconds');
    const typo=await page.evaluate(()=>{
      const p=window.KApp.getRun().prompt;
      // Probe a unique one-edit miss without invoking the UI/logbook wrapper.
      for(const {display,tier} of p.byTier.p){
        const typed=display+'x';
        if(window.KBank.match(p,typed)?.near?.display===display)return {display,typed,tier};
      }
      return null;
    });
    assert.ok(typo);
    await page.locator('#guessInput').fill(typo.typed);
    await page.getByRole('button',{name:'Dive',exact:true}).click();
    await page.getByRole('status').getByText(/did you mean/i).waitFor();
    assert.equal(await page.locator('#guessInput').inputValue(),typo.display);
    assert.equal(await page.locator('.reveal-answer').count(),0);
    assert.equal(await page.evaluate(()=>window.KApp.getRun().rec.results.length),0);
    await page.getByRole('button',{name:'Dive',exact:true}).click();
    assert.match(await page.locator('.reveal-answer').innerText(),new RegExp(typo.display.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'));
    assert.match(await page.locator('.reveal-pts').innerText(),/100 m deeper/);
    await page.locator('#nextBtn').click();
    for(let i=1;i<7;i++){
      const hit=await page.evaluate(()=>window.KApp.getRun().prompt.byTier.p[0].display);
      await page.locator('#guessInput').fill(hit);await page.locator('#guessInput').press('Enter');
      assert.match(await page.locator('.reveal-pts').innerText(),/100 m deeper/);
      assert.equal(await page.locator('#soundingReadout').innerText(),`${(i+1)*100} m`, 'sounding depth matches Cosmic rules');
      await page.locator('#nextBtn').click();
    }
    assert.match(await page.locator('.sum-depth').innerText(),/m/);
    assert.match(await page.locator('.profile').getAttribute('aria-label'),/700 metres/, 'bonus profile uses ten metres per point');
    assert.equal(await page.evaluate(()=>window.KApp.S.daily[window.KApp.today()].results.length),1,'bonus run does not overwrite daily save');
    assert.equal(await page.evaluate(()=>window.KApp.S.practice.played),1);
    await page.locator('#again').click();
    assert.match(await page.locator('.hint-line').innerText(),/no extra air/, 'replay retains Cosmic rules');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#homeBtn').click();
    await page.locator('[data-mode="packs"]').click();
    await page.locator('[data-cat="Cosmic discoveries"]').click();
    assert.equal(await page.evaluate(()=>window.KApp.getRun().prompts.every(p=>p.id.startsWith('cosmic-'))),true,'new-question pack uses only the expansion');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#homeBtn').click();
    await page.locator('[data-mode="cosmic"]').click();assert.match(await page.locator('.hint-line').innerText(),/no extra air/);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#homeBtn').click();
    await page.locator('[data-mode="facts"]').click();
    const factIds=await page.evaluate(()=>window.KApp.getRun().prompts.map(p=>p.id));
    assert.equal(factIds.length,7);
    assert.equal(await page.evaluate(()=>new Set(window.KApp.getRun().prompts.map(p=>p.cat)).size),7);
    for(let i=0;i<7;i++){
      const answer=await page.evaluate(()=>window.KApp.getRun().prompt.answers[0].display);
      if(i===0){
        await page.getByRole('button',{name:'Reveal answer',exact:true}).click();
        assert.equal(await page.locator('.reveal-answer').innerText(),answer);
        assert.match(await page.locator('.tier-badge').innerText(),/no points/i);
      }else{
        await page.locator('#guessInput').fill(answer);await page.locator('#guessInput').press('Enter');
        assert.match(await page.locator('.tier-badge').innerText(),/Correct/i);
      }
      assert.ok((await page.locator('.reveal-blurb').innerText()).length>25,'every fact gives context');
      await page.locator('#nextBtn').click();
    }
    assert.match(await page.locator('.profile').getAttribute('aria-label'),/6,000 metres/);
    await page.locator('#again').click();
    assert.equal(await page.evaluate(ids=>window.KApp.getRun().prompts.some(p=>ids.includes(p.id)),factIds),false,'Fact Dive replay gives fresh questions');
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#homeBtn').click();
    await page.locator('[data-mode="nokrillion"]').click();
    assert.match(await page.locator('.pc-sub').innerText(),/most obvious/i);
    for(let i=0;i<7;i++){
      const tier=i===1?'k':'p';
      const answer=await page.evaluate(tier=>window.KApp.getRun().prompt.byTier[tier][0].display,tier);
      await page.locator('#guessInput').fill(answer);await page.locator('#guessInput').press('Enter');
      assert.match(await page.locator('.reveal-pts').innerText(),tier==='p'?/\+100 points/:/\+10 points/);
      assert.match(await page.locator('.reveal-extra').innerText(),/Top answers/i);
      await page.locator('#nextBtn').click();
    }
    assert.match(await page.locator('.sum-hero').innerText(),/610 \/ 700 points/);
    assert.equal(await page.evaluate(()=>window.KApp.S.daily[window.KApp.today()].results.length),1);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  console.log('Cosmic Krillion desktop and mobile: classic save, isolated bonus rules, seven rounds and replay passed.');
} finally {await browser?.close();await new Promise(resolve=>server.close(resolve));}
