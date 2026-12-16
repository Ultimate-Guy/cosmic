import assert from 'node:assert/strict';
import {test,before,after} from 'node:test';
import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const axe=await readFile(require.resolve('axe-core/axe.min.js'),'utf8');
const host=process.env.TEST_URL||'http://localhost:4173';
const lesson='/units/3/implicit-differentiation/';
let browser;
before(async()=>{browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox']});});
after(async()=>{await browser?.close();});
test('static navigation, accessible math, reasoning and one-page Letter / A4 print without JavaScript',async()=>{
  const ctx=await browser.newContext({javaScriptEnabled:false});const p=await ctx.newPage();
  await p.goto(host);await p.getByRole('link',{name:'Start the first lesson'}).click();
  assert.match(p.url(),/\/units\/1\/from-average-change-to-a-limit\/$/);
  const reasoning=p.getByText('Show reasoning',{exact:true}).first();await reasoning.focus();await p.keyboard.press('Enter');
  assert.equal(await reasoning.locator('..').getAttribute('open'),'');
  await p.goto(host+'/units/6/midpoint-and-trapezoidal-sums/');assert.equal(await p.getByRole('table').count(),8);
  await p.goto(host+'/units/1/read-limits-from-a-graph/');assert.equal(await p.getByRole('img',{name:/Limit graph/}).count(),8);
  assert.ok(await p.locator('math').count()>0);
  await p.getByRole('link',{name:'Formula sheet',exact:true}).click();
  for(const format of ['Letter','A4']){const pdf=await p.pdf({format,preferCSSPageSize:false});assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1,format);}
  await p.goto(host+'/exam/');assert.equal(await p.locator('fieldset').count(),24);await ctx.close();
});
test('numeric and keyboard choice checks, misconception feedback, local persistence, clean routes',async()=>{
  const p=await browser.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const res=await p.goto(host+lesson.slice(0,-1));assert.equal(res.status(),200);assert.ok(p.url().endsWith(lesson));
  const item=p.locator('[data-item]').first(),input=item.getByRole('textbox');
  await input.fill('3/0');await input.press('Enter');assert.match(await item.locator('.feedback').textContent(),/integer/);
  await input.fill(await item.getAttribute('data-key'));await input.press('Enter');assert.match(await item.locator('.feedback').textContent(),/^Correct/);
  await p.reload();assert.match(await item.locator('.feedback').textContent(),/^Correct/);
  await p.goto(host+'/units/1/limit-notation-and-one-sided-behavior/');
  await item.locator('[data-why]').first().focus();await p.keyboard.press('Space');
  await item.getByRole('button',{name:'Check answer'}).click();assert.match(await item.locator('.feedback').textContent(),/misconception/i);
  assert.deepEqual(errors,[]);await p.close();
});
test('timed expiry across reload, untimed attempt and full score breakdown',async()=>{
  const p=await browser.newPage();await p.goto(host+'/exam/');
  await p.getByRole('button',{name:'Start 45-minute exam'}).click();assert.match(await p.locator('[data-timer]').textContent(),/45:00|44:59/);
  assert.equal(await p.locator('details:visible').count(),0);
  await p.evaluate(()=>{const k='limit-lab:v1:exam',st=JSON.parse(localStorage.getItem(k));st.deadline=Date.now()-1;localStorage.setItem(k,JSON.stringify(st));});
  await p.reload();await p.getByRole('heading',{name:'Your results'}).waitFor();assert.match(await p.locator('[data-exam-status]').textContent(),/Time is up/);
  await p.getByRole('button',{name:'Start another attempt'}).click();await p.getByRole('button',{name:'Start without a timer'}).click();
  await p.locator('[data-item]').evaluateAll(items=>items.forEach(item=>{const field=item.dataset.type==='choice'?item.querySelector(`input[value="${item.dataset.key}"]`):item.querySelector('input');if(field.type==='radio')field.checked=true;else field.value=item.dataset.key;field.dispatchEvent(new Event('input',{bubbles:true}));}));
  await p.reload();await p.getByRole('button',{name:'Submit exam'}).click();assert.match(await p.locator('[data-score]').textContent(),/24 \/ 24/);
  assert.equal(await p.getByText(/Unit [1-6]: 4 \/ 4/).count(),6);assert.equal(await p.locator('details:visible').count(),24);await p.close();
});
test('representative templates pass automated WCAG A/AA checks and fit narrow screens',async()=>{
  const p=await browser.newPage({viewport:{width:320,height:850},bypassCSP:true});
  for(const route of ['/', '/units/3/',lesson,'/units/1/read-limits-from-a-graph/','/units/6/riemann-limits-and-integral-notation/','/formulas/','/exam/']){
    await p.goto(host+route);if(route==='/exam/')await p.getByRole('button',{name:'Start without a timer'}).click();
    await p.evaluate(axe);const violations=await p.evaluate(async()=> (await window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
    assert.deepEqual(violations,[],route);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route);
  }
  await p.close();
});

test('all 72 lessons fit a 320px screen with reasoning open',async()=>{
  const {units}=await import('../content/course.mjs');
  const p=await browser.newPage({viewport:{width:320,height:850}});
  for(const unit of units)for(const lesson of unit.lessons){
    await p.goto(host+lesson.path);
    await p.locator('.reasoning').evaluateAll(items=>items.forEach(details=>details.open=true));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),lesson.path);
  }
  await p.close();
});
