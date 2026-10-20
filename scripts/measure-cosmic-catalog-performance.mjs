#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const ORIGIN=(process.env.COSMIC_UI_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
const CHROME_PATH=process.env.CHROME_PATH||'';
const EXPECTED_COMMIT=process.env.COSMIC_EXPECTED_COMMIT||'';
const REPORT_PATH=process.env.COSMIC_PERF_REPORT||'catalog-performance-report.json';
const report={schemaVersion:1,kind:'cosmic-game-catalog-performance',measuredAt:new Date().toISOString(),origin:ORIGIN,expectedCommit:EXPECTED_COMMIT||null,deployment:null,visits:[],search:null,pageErrors:[],warnings:[]};
const save=()=>fs.writeFileSync(REPORT_PATH,JSON.stringify(report,null,2)+'\n','utf8');

async function waitForDeployment(){
  if(!EXPECTED_COMMIT)return;
  const deadline=Date.now()+Number(process.env.COSMIC_DEPLOYMENT_WAIT||180000);
  let last=null;
  while(Date.now()<deadline){
    try{
      const response=await fetch(ORIGIN+'/deployment.json?verify='+encodeURIComponent(EXPECTED_COMMIT)+'&t='+Date.now(),{cache:'no-store',headers:{'Cache-Control':'no-cache','Pragma':'no-cache'}});
      if(response.ok){last=await response.json();if(last.source_commit===EXPECTED_COMMIT){report.deployment={sourceCommit:last.source_commit,buildTag:last.build_tag||null,hubRelease:last.hub_release||null};return;}}
    }catch(_){}
    await new Promise(resolve=>setTimeout(resolve,1500));
  }
  throw new Error('Live deployment identity did not match '+EXPECTED_COMMIT+'; last marker: '+JSON.stringify(last));
}

function searchText(game){
  const tags=Array.isArray(game?.tags)?game.tags:game?.tags==null?[]:[game.tags];
  return [game?.name,game?.category,...tags,game?.searchText].filter(v=>v!=null).join(' ').toLocaleLowerCase();
}

function normalizeText(value){return String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').replace(/\s+/g,' ').trim();}

async function main(){
  assert.ok(CHROME_PATH,'CHROME_PATH must point to Chromium');
  await waitForDeployment();
  const browser=await chromium.launch({headless:true,executablePath:CHROME_PATH,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=swiftshader']});
  try{
    const context=await browser.newContext({viewport:{width:1365,height:768},serviceWorkers:'allow'});
    const page=await context.newPage();
    const captured={cold:[],warm:[]}, tasks={cold:[],warm:[]};
    let activeVisit='cold';
    await page.addInitScript(()=>{
      const p=window.__cosmicPerformanceProbe={entryStartedAt:null,firstCardAt:null,maxRenderedCards:0,longTasks:[]};
      try{new MutationObserver(records=>{
        let added=false;
        for(const record of records)for(const node of record.addedNodes||[]){if(node.nodeType===1&&(node.matches?.('.game-card')||node.querySelector?.('.game-card')))added=true;}
        const grid=document.getElementById('gamesgrid');
        if(grid)p.maxRenderedCards=Math.max(p.maxRenderedCards,grid.querySelectorAll('.game-card').length);
        if(added&&p.firstCardAt===null)p.firstCardAt=performance.now();
      }).observe(document,{childList:true,subtree:true});}catch(_){}
      try{new PerformanceObserver(list=>{for(const e of list.getEntries())p.longTasks.push({startTime:e.startTime,duration:e.duration});}).observe({type:'longtask',buffered:true});}catch(_){}
    });
    page.on('pageerror',e=>report.pageErrors.push(String(e?.stack||e?.message||e)));
    page.on('response',response=>{
      let u;try{u=new URL(response.url());}catch(_){return;}
      const asset=u.pathname.split('/').pop();
      if(!['games.json','ugs-games.json','games-search-index.json'].includes(asset))return;
      const label=activeVisit;
      const task=(async()=>{
        const d={asset,url:response.url(),status:response.status(),bodyBytes:null,records:null,parseError:null};
        try{
          const body=await response.body();d.bodyBytes=body.byteLength;
          const parsed=JSON.parse(body.toString('utf8'));
          if(Array.isArray(parsed))d.records=parsed;else if(Array.isArray(parsed?.games))d.records=parsed.games;else d.parseError='No game array in JSON response';
        }catch(e){d.parseError=String(e);}
        captured[label].push(d);
      })();
      tasks[label].push(task);
    });

    async function visit(label,reload){
      activeVisit=label;const wallStart=Date.now();
      if(reload)await page.reload({waitUntil:'domcontentloaded',timeout:60000});
      else await page.goto(ORIGIN+'/pages/lessons/lessons.html?cosmicPerf=1',{waitUntil:'domcontentloaded',timeout:60000});
      await page.waitForFunction(()=>typeof window.finishEntry==='function'&&document.getElementById('gamesgrid')&&document.getElementById('game-count'),null,{timeout:30000});
      const entryStart=Date.now();
      await page.evaluate(async()=>{
        if(window.__cosmicPerformanceProbe)window.__cosmicPerformanceProbe.entryStartedAt=performance.now();
        await window.finishEntry();
        // Test-only simulation of the existing account-ready event; this does not test password authentication.
        window.__COSMIC_ACCOUNT_AUTHENTICATED__=true;
        window.dispatchEvent(new Event('cosmic-account-authenticated'));
      });
      await page.waitForFunction(()=>/[\d,]+\s+games?/i.test(document.getElementById('game-count')?.textContent||'')&&!!document.querySelector('#gamesgrid .game-card'),null,{timeout:60000});
      await Promise.all(tasks[label]);
      const view=await page.evaluate(()=>{
        const label=document.getElementById('game-count')?.textContent||'';
        const cards=[...document.querySelectorAll('#gamesgrid .game-card')];
        const visible=cards.filter(card=>getComputedStyle(card).display!=='none');
        const nav=performance.getEntriesByType('navigation')[0];
        const resources=performance.getEntriesByType('resource').filter(e=>/\/(?:games\.json|ugs-games\.json|games-search-index\.json)(?:\?|$)/i.test(e.name)).map(e=>({asset:new URL(e.name).pathname.split('/').pop(),durationMs:Math.round(e.duration*100)/100,transferSize:e.transferSize,encodedBodySize:e.encodedBodySize,decodedBodySize:e.decodedBodySize}));
        const p=window.__cosmicPerformanceProbe||{},long=p.longTasks||[],match=label.match(/([\d,]+)\s+games?/i);
        return {totalFromUi:match?Number(match[1].replace(/,/g,'')):null,gameCountLabel:label,renderedCards:cards.length,visibleCards:visible.length,domNodeCount:document.querySelectorAll('*').length,firstCardAfterEntryMs:p.firstCardAt==null||p.entryStartedAt==null?null:Math.round((p.firstCardAt-p.entryStartedAt)*100)/100,maxRenderedCardsObserved:p.maxRenderedCards||cards.length,navigation:nav?{domContentLoadedMs:Math.round(nav.domContentLoadedEventEnd*100)/100,loadEventMs:Math.round(nav.loadEventEnd*100)/100,transferSize:nav.transferSize,encodedBodySize:nav.encodedBodySize}:null,resourceTimings:resources,longTaskCount:long.length,maxLongTaskMs:long.length?Math.round(Math.max(...long.map(x=>x.duration))*100)/100:0,totalLongTaskMs:Math.round(long.reduce((s,x)=>s+x.duration,0)*100)/100,serviceWorkerControlled:!!navigator.serviceWorker?.controller,elapsedToFirstCardsMs:Date.now()-entryStart};
      });
      const responses=captured[label],indexed=responses.find(x=>x.asset==='games-search-index.json'&&Array.isArray(x.records));
      const records=indexed?indexed.records:responses.filter(x=>['games.json','ugs-games.json'].includes(x.asset)&&Array.isArray(x.records)).flatMap(x=>x.records);
      if(!records.length)throw new Error(label+' visit captured no catalog records: '+JSON.stringify(responses.map(({asset,status,parseError})=>({asset,status,parseError}))));
      if(view.totalFromUi!==records.length)throw new Error(label+' catalog count mismatch: UI='+view.totalFromUi+', assets='+records.length);
      const result={label,navigationWallMs:Date.now()-wallStart,entryToFirstCardsMs:view.elapsedToFirstCardsMs,catalogEntryCount:records.length,catalogRequestCount:responses.length,catalogBodyBytes:responses.reduce((sum,x)=>sum+(x.bodyBytes||0),0),catalogRequests:responses.map(({asset,url,status,bodyBytes,parseError})=>({asset,url,status,bodyBytes,parseError})),...view};
      report.visits.push(result);return records;
    }

    const records=await visit('cold',false);
    await visit('warm',true);
    const candidates=[...records].reverse().filter(game=>normalizeText(game?.name||'').length>=5);
    let sample=null;
    for(const game of candidates){
      const query=normalizeText(game.name);
      const byName=records.filter(item=>normalizeText(item?.name||'').includes(query)).length;
      const allFields=records.filter(item=>normalizeText([item?.name,item?.category,...(Array.isArray(item?.tags)?item.tags:item?.tags==null?[]:[item.tags]),item?.searchText].filter(value=>value!=null).join(' ')).includes(query)).length;
      if(byName>0&&byName<=72&&byName===allFields){sample={query,expected:allFields,byName,strict:true};break;}
    }
    if(!sample){
      const game=candidates.find(item=>{const query=normalizeText(item.name);const matches=records.filter(record=>normalizeText([record?.name,record?.category,...(Array.isArray(record?.tags)?record.tags:record?.tags==null?[]:[record.tags]),record?.searchText].filter(value=>value!=null).join(' ')).includes(query)).length;return matches>0&&matches<=72;});
      if(game){const query=normalizeText(game.name);sample={query,expected:records.filter(record=>normalizeText([record?.name,record?.category,...(Array.isArray(record?.tags)?record.tags:record?.tags==null?[]:[record.tags]),record?.searchText].filter(value=>value!=null).join(' ')).includes(query)).length,byName:records.filter(record=>normalizeText(record?.name||'').includes(query)).length,strict:false};}
    }

    if(sample){
      const start=Date.now();
      await page.locator('#gamesearchinput').fill(sample.query,{timeout:10000});
      await page.waitForFunction(expected=>{
        if(!document.getElementById('gamesearchinput')?.value)return false;
        const visible=[...document.querySelectorAll('#gamesgrid .game-card')].filter(c=>getComputedStyle(c).display!=='none').length;
        return visible===expected;
      },sample.expected,{timeout:15000});
      const observed=await page.evaluate(()=>{const cards=[...document.querySelectorAll('#gamesgrid .game-card')];return {visibleCount:cards.filter(c=>getComputedStyle(c).display!=='none').length,renderedCardCount:cards.length,domNodeCount:document.querySelectorAll('*').length};});
      report.search={query:sample.query,expectedMatchesAcrossSearchFields:sample.expected,expectedMatchesByName:sample.byName,strictQuery:sample.strict,latencyMs:Date.now()-start,...observed,matchesExpected:observed.visibleCount===sample.expected};
    }else report.warnings.push('Could not find a catalog name suitable for a focused search probe.');

    try{
      const total=report.visits[1].catalogEntryCount;
      await page.locator('#gamesearchinput').fill('',{timeout:10000});
      await page.waitForFunction(total=>document.querySelectorAll('#gamesgrid .game-card').length===Math.min(80,total),total,{timeout:15000});
      const firstBatch=await page.evaluate(()=>({
        rendered:document.querySelectorAll('#gamesgrid .game-card').length,
        ids:[...document.querySelectorAll('#gamesgrid .game-card')].map(card=>card.dataset.gameId||null),
        imageCount:document.querySelectorAll('#gamesgrid img.game-thumb').length,
        lazyImageCount:[...document.querySelectorAll('#gamesgrid img.game-thumb')].filter(image=>image.loading==='lazy'&&image.decoding==='async'&&image.width===320&&image.height===320).length,
        domNodeCount:document.querySelectorAll('*').length
      }));
      await page.locator('#game-load-more').click({timeout:10000});
      await page.waitForFunction(previous=>document.querySelectorAll('#gamesgrid .game-card').length>previous,firstBatch.rendered,{timeout:10000});
      const afterBatch=await page.evaluate(()=>({
        rendered:document.querySelectorAll('#gamesgrid .game-card').length,
        ids:[...document.querySelectorAll('#gamesgrid .game-card')].map(card=>card.dataset.gameId||null),
        imageCount:document.querySelectorAll('#gamesgrid img.game-thumb').length,
        lazyImageCount:[...document.querySelectorAll('#gamesgrid img.game-thumb')].filter(image=>image.loading==='lazy'&&image.decoding==='async'&&image.width===320&&image.height===320).length,
        domNodeCount:document.querySelectorAll('*').length
      }));
      report.incremental={initialRenderedCards:firstBatch.rendered,afterLoadMoreCards:afterBatch.rendered,firstBatchUniqueIds:firstBatch.ids.length===new Set(firstBatch.ids).size&&firstBatch.ids.every(Boolean),afterBatchUniqueIds:afterBatch.ids.length===new Set(afterBatch.ids).size&&afterBatch.ids.every(Boolean),lazyImagesCorrect:firstBatch.imageCount===firstBatch.lazyImageCount&&afterBatch.imageCount===afterBatch.lazyImageCount,initialDomNodes:firstBatch.domNodeCount,afterBatchDomNodes:afterBatch.domNodeCount,passed:firstBatch.rendered<=100&&afterBatch.rendered>firstBatch.rendered&&firstBatch.ids.length===new Set(firstBatch.ids).size&&afterBatch.ids.length===new Set(afterBatch.ids).size&&firstBatch.imageCount===firstBatch.lazyImageCount&&afterBatch.imageCount===afterBatch.lazyImageCount};
    }catch(error){
      report.incremental={passed:false,error:String(error?.stack||error)};
      if(process.env.COSMIC_ENFORCE_INCREMENTAL_CATALOG==='1')throw error;
      report.warnings.push('Incremental-render verification failed on this pre-optimization baseline: '+String(error?.message||error));
    }

    const enforce=process.env.COSMIC_ENFORCE_INCREMENTAL_CATALOG==='1';
    if(enforce){
      assert.ok(report.visits[0].renderedCards<=100,'Initial render must be <=100 cards; got '+report.visits[0].renderedCards);
      assert.ok(report.incremental?.passed,'Incremental-render, unique-ID, and lazy-image checks must pass: '+JSON.stringify(report.incremental));
      assert.ok(report.search,'Search latency probe must run');
      assert.equal(report.search.matchesExpected,true,'Search must find the expected full-catalog matches');
      assert.ok(report.search.latencyMs<=Number(process.env.COSMIC_SEARCH_BUDGET_MS||1000),'Search latency exceeded budget: '+report.search.latencyMs+'ms');
    }
    report.outcome='passed';report.enforcementEnabled=enforce;save();
    console.log('COSMIC_CATALOG_PERFORMANCE_REPORT='+JSON.stringify(report,null,2));
    await context.close();
  }finally{await browser.close();}
}

main().catch(error=>{report.outcome='failed';report.failure=String(error?.stack||error);try{save();}catch(_){}console.error('Cosmic catalog measurement failed:',error);process.exitCode=1;});
