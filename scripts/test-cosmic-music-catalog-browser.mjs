import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const origin='https://cosmic.example';
const musicOrigin='https://cosmic-source-music.v75ultimate.workers.dev';
const url=origin+'/music/online.html';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
  const ctx=await browser.newContext({viewport:{width:360,height:800},serviceWorkers:'block'});
  const p=await ctx.newPage();const upstream=[];const external=[];const covers=[];
  const errors=[];p.on('pageerror',err=>errors.push(err.message));
  await ctx.route('**/*',async route=>{
    const target=new URL(route.request().url());
    if(target.origin==='https://apiv2.monochrome.st'){
      if(target.pathname==='/default/proxy/mi/AlbumArt_1.png'){
        covers.push(target.href);assert.ok(!route.request().headers().cookie);assert.ok(!route.request().headers().referer);
        return route.fulfill({headers:{'Access-Control-Allow-Origin':origin},contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFrsAAAAASUVORK5CYII=','base64')});
      }
      const q=target.searchParams.get('q');assert.equal(target.pathname,'/catalog/search/tracks');
      assert.ok(!route.request().headers()['cookie']);
      if(q==='direct works')return route.fulfill({headers:{'Access-Control-Allow-Origin':origin},json:{tracks:[{trackId:'x:Direct_123',title:'Direct result',artistNames:['Artist']}]}});
      return route.fulfill({status:502,headers:{'Access-Control-Allow-Origin':origin}});
    }
    if(target.origin===musicOrigin){
      external.push(target.href);
      return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':`frame-ancestors ${origin}`},body:`<!doctype html>
        <p>music source client fixture</p><button id="play">Play fixture</button>
        <script>document.querySelector('#play').onclick=async()=>{
          const context=new AudioContext();
          await context.resume();
          const tone=context.createOscillator(), gain=context.createGain();
          tone.connect(gain); gain.connect(context.destination); gain.gain.value=0.02;
          tone.start();tone.stop(context.currentTime+0.25);
          tone.onended=()=>document.body.dataset.audio=context.state;
        };</script>`});
    }
    if(target.origin!==origin){external.push(target.href);return route.fulfill({contentType:'text/html',body:''});}
    if(target.pathname==='/api/music/source'){
      assert.equal(target.searchParams.get('view'),'panel');
      const id=target.searchParams.get('track');
      // Playwright does not route the second hop of a mocked HTTP redirect.
      // Production routing and the actual 302 are checked separately.
      const next='https://cosmic-source-music.v75ultimate.workers.dev'+(id?'/track/tracks/'+id:'/')+'?cosmic=panel';
      return route.fulfill({contentType:'text/html',body:`<!doctype html><script>location.replace(${JSON.stringify(next)})</script>`});
    }
    if(target.pathname==='/api/music/catalog'){
      const q=target.searchParams.get('q');upstream.push(q);
      if(q==='unavailable'||q==='direct works')return route.fulfill({status:502,json:{ok:false}});
      if(q==='no match')return route.fulfill({json:{ok:true,tracks:[]}});
      return route.fulfill({json:{ok:true,tracks:[{id:'155102871061270528',title:'One <More> Time',artist:'Daft Punk',album:'Discovery',duration:320357,artwork:'https://apiv2.monochrome.st/default/proxy/mi/AlbumArt_1.png'}]}});
    }
    const files={'/music/online.html':'text/html','/music/catalog.js':'application/javascript','/music/catalog.css':'text/css','/music/listening-room.css':'text/css'};
    const type=files[target.pathname];
    return route.fulfill({contentType:type||'text/html',body:type?await fs.readFile('.'+target.pathname):''});
  });
  await p.goto(url);await p.waitForURL('**/pages/lessons/lessons.html');
  await p.evaluate(()=>sessionStorage.setItem('cosmicGamesAccessGrantedV1','1'));
  await p.goto(url);
  const search=p.getByRole('searchbox');
  assert.equal(await p.locator('iframe, audio').count(),0);
  await search.fill('Daft Punk & Friends');
  await search.press('Enter');
  await p.getByText('1 track found.').waitFor();
  const select=p.locator("#catalog-results").getByRole('button',{name:/One <More> Time/});
  const track=p.getByRole('button',{name:/Open One <More> Time in the music panel/});
  assert.equal(await track.count(),0);
  await p.locator('#catalog-results .catalog-cover').waitFor({state:'visible'});
  await p.waitForFunction(()=>document.querySelector('#catalog-results img')?.naturalWidth>0);
  assert.ok(covers.length>=1,'search results show public cover artwork');
  await select.press('Enter');
  assert.equal(p.url().startsWith(url+'?'),true);
  assert.equal(await select.getAttribute('aria-current'),'true');
  await p.getByRole('heading',{name:'One <More> Time'}).waitFor();
  await p.getByText('Daft Punk · Discovery · 5:20').waitFor();
  await p.locator('#screen-art img').waitFor({state:'visible'});
  assert.ok(covers.length>=1);
  await p.evaluate(()=>document.documentElement.dataset.cosmicColorMode='light');
  assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor===getComputedStyle(document.documentElement).backgroundColor && document.body.offsetHeight>=innerHeight),true);
  assert.equal(await track.getAttribute('aria-controls'),'source-panel');
  assert.equal(await p.getByRole('button',{name:'Search in the music panel'}).isVisible(),true);
  assert.deepEqual(upstream,['Daft Punk & Friends']);
  assert.deepEqual(external,[],'selecting a track must not open a different site');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const video=p.getByLabel('YouTube video URL');
  await video.fill('https://youtu.be.attacker.example/dQw4w9WgXcQ');
  await p.getByRole('button',{name:'Load video'}).click();
  await p.getByText('Enter a valid HTTPS YouTube video link.').waitFor();
  assert.equal(await p.locator('iframe').count(),0);
  await video.fill('https://youtu.be/dQw4w9WgXcQ');
  await p.getByRole('button',{name:'Load video'}).click();
  const embedded=p.getByTitle('YouTube music video');
  await embedded.waitFor();
  assert.equal(await embedded.getAttribute('src'),'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.ok((await embedded.boundingBox()).height<400);
  assert.equal(await track.isVisible(),true,'the catalog remains usable while the video is open');
  await p.getByRole('button',{name:'Close video'}).click();
  assert.equal(await embedded.count(),0,'closing the video unloads the player');
  await search.fill('unavailable');await search.press('Enter');
  await p.getByText('The catalog could not be reached.',{exact:false}).waitFor();
  assert.equal(await track.count(),0);
  await search.fill('direct works');await search.press('Enter');
  await p.getByRole('button',{name:/Direct result/}).click();
  assert.equal(await p.getByRole('button',{name:/Open Direct result in the music panel/}).isVisible(),true);
  await search.fill('no match');await search.press('Enter');
  await p.getByText('No matching tracks.',{exact:false}).waitFor();
  await p.goto(url+'?q=Daft+Punk');await select.click();
  await track.click();
  const frame=p.getByTitle('Synced music client');
  await p.frameLocator('#source-frame iframe').getByText('music source client fixture').waitFor();
  assert.ok(external.includes('https://cosmic-source-music.v75ultimate.workers.dev/track/tracks/155102871061270528?cosmic=panel'));
  assert.equal(await frame.getAttribute('sandbox'),'allow-scripts allow-same-origin');
  const child=p.frameLocator('#source-frame iframe');
  assert.equal(await child.locator('body').evaluate(()=>document.featurePolicy.allowsFeature('autoplay')),true);
  assert.equal(await child.locator('body').evaluate(()=>document.featurePolicy.allowsFeature('encrypted-media')),true);
  await child.getByRole('button',{name:'Play fixture'}).click();
  await child.locator('body[data-audio="running"]').waitFor();
  assert.equal(await p.getByRole('link',{name:'Open in new tab'}).getAttribute('href'),origin+'/api/music/source?track=155102871061270528');

  assert.ok((await frame.boundingBox()).height<600);
  assert.equal(ctx.pages().length,1);assert.equal(new URL(p.url()).origin,origin);
  await p.getByRole('button',{name:'Close music panel'}).click();
  assert.equal(await frame.count(),0);
  assert.equal(await track.evaluate(el=>document.activeElement===el),true);
  assert.deepEqual(errors,[]);
  console.log('Cosmic Music online catalog: Entry gate, keyboard search, empty/error fallback, mobile layout, and bounded fork and video panels passed.');
}finally{await browser.close();}
