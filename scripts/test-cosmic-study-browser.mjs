import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';

const source=await fs.readFile('worker.js','utf8');
const markup=source.slice(source.indexOf('function studyDecoyHtmlResponse()'), source.indexOf('function studyDecoySwResponse()'));
const html=await new Function(`${markup};return studyDecoyHtmlResponse();`)().text();
const origin='https://study.example';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});
try{
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.route(origin+'/**',route=>route.fulfill({contentType:'text/html',body:html}));
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  const search=page.getByRole('searchbox',{name:'Find a calculus topic'});
  await search.fill('RIEMANN sums');
  await search.press('Enter');
  const hit=page.getByRole('search').getByRole('link',{name:/Unit 6/});
  await hit.waitFor();await hit.press('Enter');
  await page.getByRole('tabpanel',{name:'Unit 6'}).waitFor();
  await page.getByRole('tab',{name:'Unit 6'}).press('ArrowLeft');
  await page.getByRole('tabpanel',{name:'Unit 5'}).waitFor();
  await page.goto(origin+'/#unit-1');
  await page.getByRole('tabpanel',{name:'Unit 1'}).waitFor();
  await search.fill('not a calculus topic');
  await page.getByText('No matching units.',{exact:false}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  await context.close();

  const noJs=await browser.newContext({javaScriptEnabled:false});
  await noJs.route(origin+'/**',route=>route.fulfill({contentType:'text/html',body:html}));
  const basic=await noJs.newPage();await basic.goto(origin);
  await basic.getByLabel('Access code',{exact:true}).fill('test-code-only');
  const owner=basic.getByLabel('Owner approval (new browsers)');
  assert.equal(await owner.inputValue(),'');
  const [post]=await Promise.all([basic.waitForRequest(r=>r.url()===origin+'/api/entry-auth'&&r.method()==='POST'),basic.getByRole('button',{name:'Enter',exact:true}).click()]);
  assert.equal(new URLSearchParams(post.postData()).get('code'),'test-code-only');
  await noJs.close();
  console.log('Calculus Studio: topic search, keyboard tabs, course deep link, and classic Entry form passed.');
}finally{await browser.close();}
