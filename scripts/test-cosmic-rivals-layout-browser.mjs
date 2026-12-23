// Render the real wrapper without making a network request or booting Rivals.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmicv2.v75ultimate.workers.dev';
const repo='/ugs-cdn/gh/Ultimate-Guy/rivals@'+'a'.repeat(40)+'/';
const shellPath='/pages/lessons/game-shell.html';
const shell=await readFile('.'+shellPath,'utf8');
const assets=new Map(await Promise.all(['cosmic-wrapper-controls','cosmic-game-audio'].map(async name=>[
  '/scripts/'+name+'.js', await readFile('scripts/'+name+'.js','utf8'),
])));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try {
  const page=await browser.newPage({viewport:{width:1366,height:768},serviceWorkers:'block'});
  await page.addInitScript(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin && url.pathname===shellPath)return route.fulfill({contentType:'text/html',body:shell});
    if(url.origin===origin && assets.has(url.pathname))return route.fulfill({contentType:'text/javascript',body:assets.get(url.pathname)});
    if(route.request().resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Game fixture</title>'});
    return route.abort();
  });
  const toolbar=page.locator('#cosmic-wrapper-controls');
  async function open(game,name='Rivals'){
    await page.goto(origin+shellPath+'?'+new URLSearchParams({game,name}),{waitUntil:'domcontentloaded'});
    await toolbar.waitFor({state:'visible'});
  }
  async function checkRivals(width){
    const bar=await toolbar.boundingBox();
    const touch=await page.locator('#touch-toggle').boundingBox();
    assert.equal(touch.y,58);
    assert.equal(bar.y,98);
    assert.ok(touch.y+touch.height<=bar.y,'Touch controls sit above the toolbar');
    assert.ok(Math.abs(bar.x+bar.width-(width-2))<1,'the toolbar is flush to the right');
    assert.equal(await toolbar.getByRole('button').count(),6);
    assert.equal((await page.locator('#game').boundingBox()).y,0,'the game still fills the screen');
    return bar;
  }
  await open(origin+repo+'Rivals/index.html');
  const start=await checkRivals(1366);
  await page.locator('#cosmic-game-loading').waitFor({state:'hidden'});
  await page.mouse.move(start.x+4,start.y+4);
  await page.mouse.down();
  await page.mouse.move(start.x-26,start.y+38,{steps:4});
  await page.mouse.up();
  const moved=await toolbar.boundingBox();
  assert.ok(moved.x<start.x-20 && moved.y>start.y+25,'the toolbar is still draggable');
  await page.reload();
  await checkRivals(1366);
  await page.setViewportSize({width:320,height:568});
  await open(origin+repo+'site/index.html','Old bookmark');
  await checkRivals(320);
  for(const game of [origin+'/pages/lessons/example/index.html','https://other.example'+repo+'Rivals/index.html']){
    await open(game);
    const bar=await toolbar.boundingBox();
    assert.equal(bar.y,12,'another game named Rivals does not move the toolbar');
    assert.ok(Math.abs(bar.x+bar.width-308)<1,'other games keep the standard right margin');
  }
  console.log('Rivals toolbar defaults: desktop, narrow screen, legacy shortcut, dragging and reload passed. Other games are unchanged.');
} finally {
  await browser.close();
}
