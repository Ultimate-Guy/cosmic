import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readdir,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {correct,parseNumber,breakdown} from '../assets/core.mjs';
import {units,exam} from '../content/course.mjs';
import extraExamples from '../content/examples.mjs';

test('number grammar and checking',()=>{
  for(const [raw,want] of [['−2',-2],['4 / 8',0.5],['.50',0.5],['-3/-6',0.5],['+1.',1]])assert.equal(parseNumber(raw),want);
  for(const raw of ['', 'NaN','Infinity','0x10','2*3','2 3','2/0','2.5/3','1e2','2//3'])assert.ok(Number.isNaN(parseNumber(raw)),raw);
  for(const response of ['0.3333','1/3','2/6'])assert.ok(correct(response,'1/3','number'));
  assert.ok(!correct('0.33','1/3','number'));
  assert.ok(!correct('3333/10000','1/3','number'));
  assert.ok(!correct('1.00001','1','number'));
  assert.ok(correct('0','0','choice'));
  assert.ok(!correct('1','0','choice'));
});
function validate(item){
  assert.ok(item.q.length>5&&item.steps.length>=2);
  if(!item.wrong){assert.ok(Number.isFinite(parseNumber(item.a)),item.q);return;}
  assert.equal(new Set([item.a,...item.wrong.map(x=>x[0])]).size,1+item.wrong.length,item.q);
  item.wrong.forEach(([label,misconception])=>{assert.ok(label&&misconception,item.q);});
}
test('lesson sizes, routes, media and generated questions',()=>{
  assert.equal(units.length,6);const paths=new Set();
  for(const unit of units){
    assert.equal(unit.lessons.length,12);
    for(const lesson of unit.lessons){
      assert.ok(!paths.has(lesson.path));paths.add(lesson.path);
      assert.match(lesson.objective,/^[A-Z].+\.$/);assert.equal(lesson.mistakes.length,3);
      const items=Array.from({length:16},(_,i)=>lesson.make(i));items.forEach(validate);
      assert.equal(new Set(items.slice(0,8).map(x=>JSON.stringify([x.q,x.table,x.graph]))).size,8,lesson.path);
    }
  }
  assert.ok(paths.has('/units/3/implicit-differentiation/'));
  for(const [path,examples] of Object.entries(extraExamples)){assert.ok(paths.has(path),path);examples.forEach(validate);}
  assert.equal(exam.length,24);exam.forEach(validate);
  const b=breakdown(exam.map((x,i)=>({...x,ok:i<6})));
  assert.equal(b.score,6);assert.equal(b.total,24);
  for(const v of Object.values(b.units))assert.deepEqual(v,{score:1,total:4});
  assert.equal(Object.values(b.skills).reduce((sum,x)=>sum+x.total,0),24);
});
test('build produces static pages with strict math, canonical metadata and no third-party runtime assets',async()=>{
  const cwd=new URL('../',import.meta.url);
  const build=spawnSync(process.execPath,['build.mjs'],{cwd,encoding:'utf8',env:{...process.env,SITE_URL:''}});
  assert.equal(build.status,0,build.stderr);assert.match(build.stdout,/Built 81 static pages/);
  const sitemap=await readFile(new URL('../dist/sitemap.xml',import.meta.url),'utf8');
  const pages=[...sitemap.matchAll(/<loc>https:\/\/calculus-study\.example(.*?)<\/loc>/g)].map(x=>x[1]);
  assert.equal(pages.length,81);assert.equal(new Set(pages).size,81);
  for(const path of pages){
    const html=await readFile(new URL(`../dist${path}index.html`,import.meta.url),'utf8');
    assert.ok(html.includes(`<link rel="canonical" href="https://calculus-study.example${path}">`));
    for(const [,src] of html.matchAll(/ src="([^"]+)"/g))assert.match(src,/^\/assets\//);
    const structured=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(structured['@type'],path==='/'?'Course':'LearningResource');
    if(/^\/units\/\d\/[^/]/.test(path)){
      assert.equal((html.match(/<fieldset class="question"/g)||[]).length,6);
      assert.equal((html.match(/<article class="example"/g)||[]).length,2+(extraExamples[path]?.length||0));
      assert.ok(html.includes('<math'));
    }
  }
  assert.equal((await readdir(new URL('../dist/assets/',import.meta.url))).length,5);
  for(const url of ['', 'https://foo.workers.dev','http://calculus.example']){
    const bad=spawnSync(process.execPath,['build.mjs','--production'],{cwd,env:{...process.env,SITE_URL:url}});
    assert.notEqual(bad.status,0);
  }
});
