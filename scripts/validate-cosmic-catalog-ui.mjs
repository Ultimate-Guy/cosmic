#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { acquireLiveSessionCookie } from './cosmic-live-session.mjs';
import './cosmic-poki-catalog.js';

const ORIGIN=(process.env.COSMIC_UI_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const LIVE_SESSION=await acquireLiveSessionCookie(ORIGIN,process.env.COSMIC_ENTRY_ACCESS_CODE);
const CHROME_PATH=process.env.CHROME_PATH||'';
const REPORT_PATH=process.env.COSMIC_PERF_REPORT||'cosmic-catalog-smoke.json';
const local=JSON.parse(fs.readFileSync('pages/lessons/games.json','utf8'));
const imported=JSON.parse(fs.readFileSync('pages/lessons/ugs-games.json','utf8'));
const index=JSON.parse(fs.readFileSync('pages/lessons/games-search-index.json','utf8'));
assert.equal(index.games.length,local.length+imported.length,'repository index must contain the complete catalog');
const poki=JSON.parse(fs.readFileSync('pages/lessons/poki-games.json','utf8'));
const expectedCount=globalThis.CosmicPokiCatalog.merge(index.games,poki).length;
const target=index.games.find(game=>String(game.name).toLowerCase()==='thiefpuzzle')||index.games[index.games.length-1];
assert.ok(target&&target.name,'catalog must contain a deterministic deep-search probe');
const report={schemaVersion:1,kind:'cosmic-catalog-smoke',measuredAt:new Date().toISOString(),origin:ORIGIN,expectedCount,checks:{},errors:[]};
const persist=()=>fs.writeFileSync(REPORT_PATH,JSON.stringify(report,null,2)+'\n','utf8');

async function main(){
  assert.ok(CHROME_PATH,'CHROME_PATH must point to Chromium');
  const browser=await chromium.launch({headless:true,executablePath:CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
  try{
    const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'block'});
    await context.addCookies([LIVE_SESSION]);
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    // Use a fake account only inside this isolated browser context. Route its
    // profile checks locally so this smoke test exercises the authenticated
    // Entry flow without creating a real account or depending on live tokens.
    await page.addInitScript(()=>{
      localStorage.setItem('cosmicCloudAccountV1',JSON.stringify({
        username:'CosmicCatalogSmoke',
        account_token:'catalog-smoke-test-token'
      }));
      localStorage.setItem('cosmicAutoCloakPromptV3','true');
      localStorage.setItem('cosmicAutoCloakV3',JSON.stringify({enabled:false,type:'blank'}));
    });
    await page.route('https://cosmicv2.v75ultimate.workers.dev/api/cosmic-profile*',route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify({ok:true,profile:{username:'CosmicCatalogSmoke'}})
    }));
    await page.route('https://cosmicv2.v75ultimate.workers.dev/api/private-identity*',route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify({ok:true,preferred_name:'Catalog Smoke'})
    }));
    await page.route('https://cosmicv2.v75ultimate.workers.dev/api/site-ban-check*',route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify({ok:true,banned:false})
    }));
    await page.route('https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features*',route=>route.fulfill({
      status:200,contentType:'application/json',body:JSON.stringify({ok:true,notifications:[],quests:[],handoffs:[]})
    }));
    page.on('pageerror',e=>report.errors.push(String(e?.stack||e)));
    page.on('response',res=>{
      if(res.request().resourceType()==='script'&&res.status()>=400)report.errors.push('Script HTTP '+res.status()+' '+res.url());
    });
    let indexBytes=null;
    page.on('response',async res=>{
      try{
        if(new URL(res.url()).pathname.endsWith('/games-search-index.json')){
          const size=res.headers()['content-length'];
          indexBytes=size?Number(size):null;
        }
      }catch(_){}
    });
    const started=Date.now();
    await page.goto(ORIGIN+'/pages/lessons/lessons.html?catalogSmoke=1',{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(()=>typeof window.finishEntry==='function'&&document.getElementById('cosmic-platform-launch')&&document.getElementById('game-load-more'),null,{timeout:20000});
    const pre=await page.evaluate(()=>{
      const b=document.getElementById('cosmic-platform-launch'),r=b.getBoundingClientRect();
      return {hidden:b.hidden,width:r.width,height:r.height,path:location.pathname};
    });
    assert.equal(pre.hidden,true,'Platform launcher must remain hidden before accepted Entry');
    assert.equal(pre.width,0,'hidden launcher must have no hitbox before Entry');
    await page.evaluate(()=>window.finishEntry());
    const accountFlowStartedAt=Date.now();
    await page.waitForFunction(count=>{
      const label=document.getElementById('game-count')?.textContent||'';
      const m=label.match(/([\d,]+)\s+games?/i);
      return m&&Number(m[1].replace(/,/g,''))===count&&document.querySelectorAll('#gamesgrid .game-card').length===Math.min(80,count);
    },expectedCount,{timeout:15000});
    const initial=await page.evaluate(()=>{
      const cards=[...document.querySelectorAll('#gamesgrid .game-card')];
      const button=document.getElementById('cosmic-platform-launch'),r=button.getBoundingClientRect();
      return {countLabel:document.getElementById('game-count').textContent,renderedCards:cards.length,
        domNodeCount:document.querySelectorAll('*').length,launcherVisible:!button.hidden&&r.width>0&&r.height>0,
        ids:cards.map(card=>card.dataset.gameId||''),lazyImages:[...document.querySelectorAll('#gamesgrid img.game-thumb')].every(image=>image.loading==='lazy'&&image.decoding==='async'&&image.getAttribute('width')==='320'&&image.getAttribute('height')==='320')};
    });
    assert.equal(initial.renderedCards,Math.min(80,expectedCount),'initial render must be bounded to 80 cards');
    assert.equal(initial.launcherVisible,true,'accepted Entry plus a verified Cloud account must reveal the Platform button');
    assert.ok(initial.ids.every(Boolean)&&new Set(initial.ids).size===initial.ids.length,'initial card IDs must be present and unique');
    assert.equal(initial.lazyImages,true,'rendered thumbnails must be lazy and have reserved dimensions');

    const searchStarted=Date.now();
    await page.locator('#gamesearchinput').fill(target.name);
    await page.waitForFunction(name=>{
      const cards=[...document.querySelectorAll('#gamesgrid .game-card')];
      if(cards.length!==1)return false;
      const title=cards[0].querySelector('.game-title')?.textContent||'';
      const filtered=window.CosmicWordFilter?.filterText?.(name)||name;
      return title===name||title===filtered;
    },target.name,{timeout:10000});
    const searchMs=Date.now()-searchStarted;
    const deepSearch=await page.evaluate(()=>({
      resultCount:document.querySelectorAll('#gamesgrid .game-card').length,
      title:document.querySelector('#gamesgrid .game-title')?.textContent||'',
      playButton:!!document.querySelector('#gamesgrid .play-btn'),
      gameId:document.querySelector('#gamesgrid .game-card')?.dataset.gameId||''
    }));
    assert.equal(deepSearch.resultCount,1,'deep catalog search must find an unrendered game');
    assert.equal(deepSearch.title,target.name,'deep search must render the requested game');
    assert.ok(deepSearch.playButton&&deepSearch.gameId,'search result must retain its Play action and stable ID');

    await page.locator('#gamesearchinput').fill('');
    await page.waitForFunction(count=>document.querySelectorAll('#gamesgrid .game-card').length===Math.min(80,count),expectedCount,{timeout:10000});
    await page.locator('#game-load-more').click();
    await page.waitForFunction(count=>document.querySelectorAll('#gamesgrid .game-card').length===Math.min(160,count),expectedCount,{timeout:10000});
    const afterMore=await page.evaluate(()=>({
      rendered:document.querySelectorAll('#gamesgrid .game-card').length,
      ids:[...document.querySelectorAll('#gamesgrid .game-card')].map(card=>card.dataset.gameId||'')
    }));
    assert.equal(afterMore.rendered,Math.min(160,expectedCount),'Load more must append the next catalog batch');
    assert.ok(afterMore.ids.every(Boolean)&&new Set(afterMore.ids).size===afterMore.ids.length,'Load more must not duplicate cards');
    report.checks={passed:true,preEntry:pre,afterEntryMs:Date.now()-accountFlowStartedAt,elapsedMs:Date.now()-started,
      expectedCount,initialRenderedCards:initial.renderedCards,initialDomNodes:initial.domNodeCount,
      deepSearch:{...deepSearch,latencyMs:searchMs},afterLoadMore:afterMore.rendered,indexContentLength:indexBytes,
      launcherVisibleAfterEntry:initial.launcherVisible,lazyImages:initial.lazyImages,errors:report.errors};
    assert.deepEqual(report.errors,[],'live Games page should have no page errors or missing scripts');
    report.outcome='passed';persist();
    console.log('COSMIC_CATALOG_SMOKE='+JSON.stringify(report));
    await context.close();
  }finally{await browser.close();}
}
main().catch(error=>{report.outcome='failed';report.failure=String(error?.stack||error);try{persist();}catch(_){}console.error('Cosmic catalog smoke failed:',error);process.exitCode=1;});
