import fs from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import katex from 'katex';
import {units,exam,ced,glance} from './content/course.mjs';
import formulas from './content/formulas.mjs';
import extraExamples from './content/examples.mjs';

const cosmic=process.argv.includes('--cosmic');
const root=fileURLToPath(new URL('.',import.meta.url));
const out=cosmic?join(root,'../limit-lab'):join(root,'dist');
const site=new URL(cosmic?'https://cosmicv2.v75ultimate.workers.dev':(process.env.SITE_URL||'https://calculus-study.example'));
const mount=cosmic?'/limit-lab':'';
const preview=cosmic||site.hostname.endsWith('.example');
if(!cosmic&&(site.protocol!=='https:'||site.pathname!=='/'||site.port||site.search||site.hash||site.username||site.password||site.hostname.endsWith('.workers.dev')||site.hostname.endsWith('.pages.dev')||!site.hostname.includes('.')||(process.argv.includes('--production')&&preview)))throw Error('Set SITE_URL to the standalone HTTPS custom domain, with no path, credentials, or port.');
const esc = value => String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const mathCache=new Map();
const render = value => String(value).split('$').map((part,i)=>{
  if(i%2===0)return esc(part);
  if(!mathCache.has(part)){
    try{mathCache.set(part,katex.renderToString(part,{output:'mathml',throwOnError:true,strict:'error',trust:false,maxExpand:500}).replace(/^<span class="katex">|<\/span>$/g,''));}
    catch(error){throw Error(`Could not render math: ${part}`,{cause:error});}
  }
  return mathCache.get(part);
}).join('');
const pad = n => String(n).padStart(2,'0');
const BRAND='Limit Lab';
const canonical=p=>new URL(mount+p,site).href;
const courseId=canonical('/')+'#course';
const schema=(type,name,description,path,extra={})=>({'@context':'https://schema.org','@type':type,name,description,url:canonical(path),inLanguage:'en-US',...extra});
const href=(p,caption)=>`<a href="${p}">${esc(caption)}</a>`;
const nav=(p,label,current)=>`<a href="${p}"${current?' aria-current="page"':''}>${label}</a>`;
const index=[];
let largest=0;
async function put(path,html){
  const dir=join(out,path.slice(1));await fs.mkdir(dir,{recursive:true});await fs.writeFile(join(dir,'index.html'),html);index.push(path);
}
function shell({title,desc,path,section='course',className='',data,js=false,body}){
  const structured=data?`<script type="application/ld+json">${JSON.stringify(data).replaceAll('<','\\u003c')}</script>`:'';
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#f7f6f0"><title>${esc(title)} | ${BRAND}</title><link rel="canonical" href="${canonical(path)}">${preview?'<meta name="robots" content="noindex">':''}<link rel="icon" href="/assets/mark.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/site.css">${structured}${section==='exam'?'<noscript><link rel="stylesheet" href="/assets/no-js.css"></noscript>':''}${js?'<script type="module" src="/assets/study.mjs"></script>':''}</head><body class="${className}"><a class="skip" href="#main">Skip to content</a><header class="site-header"><div class="head-wrap"><a class="brand" href="/"><img src="/assets/mark.svg" width="32" height="32" alt="">${BRAND}</a><nav aria-label="Main navigation">${nav('/','Course',section==='course')}${nav('/formulas/','Formula sheet',section==='formula')}${nav('/exam/','Practice exam',section==='exam')}</nav><span class="badge">AP Calculus AB</span></div></header><main id="main" tabindex="-1">${body}</main><footer><span>${BRAND} · An independent AP Calculus AB study resource.</span><span>Units 1–6 only · Not affiliated with College Board.</span></footer></body></html>`;
  return cosmic?html.replace(/\b(href|src)="\/(?!\/)/g,`$1="${mount}/`)
    .replace('</nav><span class="badge">','<a href="/#study-signin">Study Studio sign-in</a></nav><span class="badge">'):html;
}
const sectionTitle=(label,title,desc='')=>`<header class="section-heading"><p class="kicker">${label}</p><h2>${title}</h2>${desc?`<p>${desc}</p>`:''}</header>`;
const steps=item=>`<ol class="steps">${item.steps.map(s=>`<li>${render(s)}</li>`).join('')}</ol><p class="answer"><strong>Answer:</strong> ${render(item.a)}</p>`;
function figure(item,id){
  if(item.table){const [xs,ys]=item.table;return `<table><caption>Sample values</caption><tbody><tr><th scope="row">x</th>${xs.map(x=>`<td>${x}</td>`).join('')}</tr><tr><th scope="row">f(x)</th>${ys.map(y=>`<td>${y}</td>`).join('')}</tr></tbody></table>`;}
  if(!item.graph)return '';
  const [a,p,q]=item.graph;
  const y0=117, scale=Math.min(15,81/Math.max(q,1)), py=y0-p*scale,qy=y0-q*scale;
  return `<svg class="example-graph" viewBox="0 0 320 192" role="img" aria-labelledby="${id}-title ${id}-desc"><title id="${id}-title">Limit graph with an open circle and a filled dot</title><desc id="${id}-desc">At x equals ${a}, the line approaches the open circle at height ${p} and the filled dot has height ${q}.</desc><path d="M0 0H320V192H0Z" fill="#f1f4f3"/><path d="M24 ${y0}H293M82 12V183" fill="none" stroke="#5d6d78"/><path d="M95 ${py+14}L265 ${py-14}" fill="none" stroke="#285443" stroke-width="3"/><path d="M180 ${y0}V${py}M82 ${py}H180M82 ${qy}H180" fill="none" stroke="#5d6d78" stroke-dasharray="4 3"/><circle cx="180" cy="${py}" r="6" fill="#f1f4f3" stroke="#285443" stroke-width="3"/><circle cx="180" cy="${qy}" r="5" fill="#192634"/><g fill="#192634" font-family="system-ui,sans-serif" font-size="12"><text x="184" y="${p<0?y0-5:y0+17}">${a}</text>${p===0?'':`<text x="56" y="${py+4}">${p}</text>`}<text x="56" y="${qy+4}">${q}</text><text x="298" y="${y0-2}">x</text><text x="87" y="20">y</text><text x="70" y="${y0+14}">0</text></g></svg>`;
}
const disabled=' disabled';
function spokenChoice(label){
  const parts=/^\$\\int_(?:\{(\d+)\}|(\d+))\^\{(\d+)\} x(\^2)?\\,dx\$$/.exec(label);
  if(parts)return `Integral from ${parts[1]??parts[2]} to ${parts[3]} of x${parts[4]?' squared':''} with respect to x`;
  if(label.startsWith('$'))throw Error(`Provide an accessible radio option name for ${label}`);
  return '';
}
function options(item,seed){
  const all=item.wrong.map(([label,why])=>({label,why}));
  all.splice(seed% (all.length+1),0,{label:item.a});
  return all;
}
function question(item,i,examMode=false){
  const id=`q${i+1}`,type=item.wrong?'choice':'number', choices=item.wrong?options(item,i+1):[];
  const key=item.wrong?choices.findIndex(o=>o.why===undefined):item.a;
  const why=item.wrong?`<ul class="distractors">${choices.filter(x=>x.why).map(({label,why})=>`<li>${render(label)} — <strong>${esc(why)}</strong></li>`).join('')}</ul>`:'';
  const field=type==='choice'?`<div class="choices">${choices.map(({label,why},j)=>`<label><input type="radio" name="${id}" value="${j}"${spokenChoice(label)?` aria-label="${esc(spokenChoice(label))}"`:''}${why?` data-why="${esc(why)}"`:''}${disabled}><span>${render(label)}</span></label>`).join('')}</div>`:`<label for="${id}" class="answer-label">Your answer <span>(number or fraction)</span></label><input id="${id}" name="${id}" class="number-input" type="text" maxlength="64" autocomplete="off" spellcheck="false" aria-describedby="${id}-feedback"${disabled}>`;
  return `<fieldset class="question" data-item="${id}" data-type="${type}" data-key="${esc(key)}"${examMode?` data-unit="${item.unit}" data-skill="${esc(item.skill)}"`:''}><legend><span class="q-number">${pad(i+1)}</span><span>${render(item.q)}</span></legend>${figure(item,id)}${field}${examMode?'':`<button class="button small js-only" data-check type="button">Check answer</button>`}<p id="${id}-feedback" class="feedback" aria-live="polite"></p><details class="reasoning"><summary>Show reasoning</summary><div>${steps(item)}${why}</div></details></fieldset>`;
}
function lessonNav(unit,l){return `<details class="contents" open><summary>Unit lesson list</summary><nav aria-label="Unit lessons"><p class="kicker">Unit ${pad(unit.id)}</p><a class="unit-back" href="${unit.path}">${esc(unit.short)}</a><ol>${unit.lessons.map(x=>`<li>${nav(x.path,esc(x.title),l.path===x.path)}</li>`).join('')}</ol></nav></details>`;}
await fs.rm(out,{recursive:true,force:true});
await fs.mkdir(join(out,'assets'),{recursive:true});
for(const f of ['core.mjs','study.mjs','site.css','mark.svg','no-js.css'])await fs.copyFile(join(root,'assets',f),join(out,'assets',f));
const extraZip=(await Promise.all(['core.mjs','study.mjs','site.css','mark.svg'].map(f=>fs.readFile(join(out,'assets',f))))).reduce((sum,buf)=>sum+gzipSync(buf).length,0);
const unitCards=units.map(u=>`<li class="unit-card"><a href="${u.path}"><span class="unit-tag">Unit ${pad(u.id)}</span><h3>${esc(u.short)}</h3><p>${esc(u.desc)}</p><span class="card-end">${u.lessons.length} lessons <span aria-hidden="true">↗</span></span></a></li>`).join('');
const heroGraphic=`<div class="board" aria-hidden="true"><div class="board-top"><span>FIELD NOTES</span><span>AB / 01—06</span></div><svg viewBox="0 0 400 214" width="400" height="214" fill="none"><defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" stroke="#a4b4a533"/></pattern></defs><rect width="400" height="214" fill="url(#grid)"/><path d="M31 166H364M91 201V20" stroke="#b8cbb3" stroke-width="1"/><path d="M32 161C109 159 125 149 172 130C212 113 235 88 274 67C302 52 330 36 361 26" stroke="#f3bc7e" stroke-width="3"/><path d="M127 162L309 66" stroke="#eef0d5" stroke-dasharray="5 5"/><circle cx="218" cy="114" r="6" fill="#f3bc7e" stroke="#253830" stroke-width="2"/><path d="M218 123V166M92 114H209" stroke="#a4b4a5" stroke-dasharray="4 4"/><text x="351" y="185">x</text><text x="71" y="29">y</text><text x="226" y="107">slope at a</text></svg><div class="board-bottom"><span>THE TANGENT AS A LOCAL MODEL</span><span>FIG. A</span></div></div>`;
await put('/',shell({title:'AP Calculus AB study guide',desc:'A structured AP Calculus AB study guide for Units 1–6: 72 lessons, worked solutions, practice, formulas, and a timed mixed exam.',path:'/',data:schema('Course','AP Calculus AB study guide: Units 1–6','Independent lessons and practice covering the first six units of AP Calculus AB.','/',{'@id':courseId,provider:{'@type':'Organization',name:BRAND},isAccessibleForFree:true,hasCourseInstance:{'@type':'CourseInstance',courseMode:'online'},hasPart:units.map(u=>({'@type':'LearningResource',name:u.title,url:canonical(u.path)}))}),body:`<div class="wrap"><section class="hero"><div><p class="kicker accent">AP CALCULUS AB · UNITS 1–6</p><h1>Calculus, one idea<br> at a time.</h1><p class="lede">Follow a clear path from limits to integration. Work through the math, check your reasoning, and see what to study next.</p><div class="actions"><a class="button primary" href="${units[0].lessons[0].path}">Start the first lesson <span aria-hidden="true">→</span></a><a class="button ghost" href="#units">Explore the course</a></div></div>${heroGraphic}</section><div class="metrics"><div><strong>6</strong><span>Units</span></div><div><strong>72</strong><span>Lessons</span></div><div><strong>432</strong><span>Practice items</span></div><div><strong>45 min</strong><span>Mixed exam</span></div></div><section id="units">${sectionTitle('THE CURRICULUM','Choose a unit','Follow the sequence or jump to the topic you’re reviewing.') }<ol class="unit-grid">${unitCards}</ol></section><section class="study-band"><div><p class="kicker">READY TO REVIEW?</p><h2>Put the pieces together.</h2><p>Use the formula sheet for a quick review or take a 24-question mixed exam.</p></div><div class="actions"><a class="button ghost" href="/formulas/">Formula sheet</a><a class="button primary" href="/exam/">Practice exam <span aria-hidden="true">→</span></a></div></section><p class="course-note">Aligned to the <a href="${ced}">College Board Course and Exam Description</a>. This independent resource covers Units 1–6, not the full eight-unit AB course. All problems here are original.</p></div>`}));
for(const u of units){
  await put(u.path,shell({title:u.title,desc:u.desc,path:u.path,data:schema('LearningResource',u.title,u.desc,u.path,{learningResourceType:'Lesson collection',isPartOf:{'@id':courseId}}),body:`<div class="wrap narrow"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Course</a><span aria-hidden="true">/</span><span aria-current="page">Unit ${u.id}</span></nav><div class="unit-hero"><p class="kicker">UNIT ${pad(u.id)} / 06</p><h1>${esc(u.title)}</h1><p class="lede">${esc(u.desc)}</p><a class="button primary" href="${u.lessons[0].path}">Start unit ${u.id} <span aria-hidden="true">→</span></a></div><section>${sectionTitle('LESSON PLAN','12 lessons')}<ol class="lesson-index">${u.lessons.map(l=>`<li><a href="${l.path}"><span class="order">${pad(l.no)}</span><span><strong>${esc(l.title)}</strong><span>${esc(l.objective)}</span></span><span aria-hidden="true">→</span></a></li>`).join('')}</ol></section><div class="bottom-nav">${u.id>1?href(units[u.id-2].path,'← Previous unit'):href('/','← Course')} ${u.id<6?href(units[u.id].path,'Next unit →'):href('/exam/','Mixed exam →')}</div></div>`}));
  for(const l of u.lessons){
    const previous=u.lessons[l.no-2],next=u.lessons[l.no];
    const worked=[l.make(0),l.make(1),...(extraExamples[l.path]||[])];
    const practice=Array.from({length:6},(_,i)=>l.make(i+2));
    const body=`<div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/">Course</a><span aria-hidden="true">/</span><a href="${u.path}">Unit ${u.id}</a><span aria-hidden="true">/</span><span aria-current="page">Lesson ${l.no}</span></nav><div class="lesson-layout"><article><header class="lesson-hero"><p class="kicker">UNIT ${pad(u.id)} · LESSON ${pad(l.no)} OF 12</p><h1>${esc(l.title)}</h1><p class="objective"><strong>Objective:</strong> ${esc(l.objective)}</p><nav class="jump" aria-label="On this lesson"><a href="#learn">Learn</a><a href="#examples">Examples</a><a href="#pitfalls">Pitfalls</a><a href="#practice">Practice</a></nav></header><section id="learn" class="lesson-section">${sectionTitle('THE CORE IDEA','What to know')}<p class="concept">${render(l.notes)}</p></section><section id="examples" class="lesson-section">${sectionTitle('THINK IT THROUGH','Worked examples')}${worked.map((item,i)=>`<article class="example"><h3>Example ${i+1}</h3><p>${render(item.q)}</p>${figure(item,`example-${i+1}`)}${steps(item)}</article>`).join('')}</section><section id="pitfalls" class="lesson-section">${sectionTitle('AVOID THESE','Common mistakes')}<ul class="mistakes">${l.mistakes.map(([name,why])=>`<li><strong>${esc(name)}</strong><p>${render(why)}</p></li>`).join('')}</ul></section><section id="practice" class="lesson-section">${sectionTitle('TEST YOURSELF','Practice','Try each prompt first. Enter an integer, fraction, or a decimal rounded to four decimal places; reveal the reasoning when you’re ready.')}<noscript><p>Check answers yourself using the reasoning panels. Live feedback needs JavaScript.</p></noscript><div data-practice data-progress-key="${l.path}"><p class="lesson-progress js-only" data-lesson-progress></p>${practice.map((x,i)=>question(x,i)).join('')}</div></section><div class="bottom-nav"><a href="${previous?.path||u.path}">← ${previous?'Previous lesson':'Unit overview'}</a><a href="${next?.path||units[u.id]?.path||'/exam/'}">${next?'Next lesson':u.id===6?'Practice exam':'Next unit'} →</a></div></article>${lessonNav(u,l)}</div></div>`;
    const html=shell({title:l.title,desc: l.objective,path:l.path,js:true,data:schema('LearningResource',l.title,l.objective,l.path,{educationalLevel:'Advanced Placement',learningResourceType:'Lesson',teaches:l.objective,isPartOf: { '@id':courseId }}),body});
    const size=gzipSync(html).length+extraZip;
    if(size>115000)throw Error(`Lesson budget: ${l.path} is ${size} compressed bytes`);
    largest=Math.max(largest,size);
    await put(l.path,html);
  }
}
const formulaDesc='A printable, one-page AP Calculus AB reference for limits, derivatives, theorem conditions, and integration in Units 1–6.';
await put('/formulas/',shell({title:'Printable formula sheet',desc:formulaDesc,path:'/formulas/',section:'formula',className:'formulas-page',data:schema('LearningResource','Printable formula sheet',formulaDesc,'/formulas/',{learningResourceType:'Reference',isPartOf:{'@id':courseId}}),body:`<div class="wrap narrow"><div class="unit-hero print-head"><p class="kicker">QUICK REFERENCE · UNITS 1–6</p><h1>Formula sheet</h1><p class="lede">Key rules and the conditions that make them valid.</p><p class="print-instruction">Use your browser’s Print command. Designed for one page on Letter or A4.</p></div><div class="formula-grid">${formulas.map(([title,list])=>`<section><h2>${esc(title)}</h2><ul>${list.map(s=>`<li>${render(s)}</li>`).join('')}</ul></section>`).join('')}</div></div>`}));
const examDesc='A 45-minute, 24-question AP Calculus AB practice exam spanning Units 1–6, with scoring by unit and skill.';
await put('/exam/',shell({title:'45-minute mixed practice exam',desc:examDesc,path:'/exam/',section:'exam',js:true,data:schema('LearningResource','45-minute mixed practice exam',examDesc,'/exam/',{learningResourceType:'Practice exam',timeRequired:'PT45M',isPartOf:{'@id':courseId}}),body:`<div class="wrap narrow"><div class="unit-hero"><p class="kicker">MIXED PRACTICE · UNITS 1–6</p><h1>Practice exam</h1><p class="lede">24 original questions. Four per unit. Start a 45-minute attempt or use untimed practice.</p><p>Each item is worth one point. This is an independent practice exam, not an official exam or AP score prediction. Use scratch paper; no calculator is required.</p></div><section data-exam><div class="exam-controls js-only"><button class="button primary" type="button" data-start>Start 45-minute exam</button><button class="button ghost" type="button" data-untimed>Start without a timer</button><p data-timer role="timer" aria-label="Time remaining" hidden></p><p data-exam-status aria-live="polite"></p></div><noscript><p>Read the questions below, use a separate timer and scratch paper, and reveal reasoning to score manually. Interactive scoring requires JavaScript.</p></noscript><div data-exam-questions hidden>${exam.map((x,i)=>question(x,i,true)).join('')}</div><button class="button primary js-only" type="button" data-submit hidden>Submit exam</button><section aria-labelledby="score-title" data-results hidden tabindex="-1"><h2 id="score-title">Your results</h2><p data-score></p><div class="score-grid" data-breakdown></div><p>Review the marked answers and reasoning below.</p><button class="button ghost" data-reset type="button">Start another attempt</button></section></section></div>`}));
if(!cosmic){
await fs.writeFile(join(out,'sitemap.xml'),`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${index.map(p=>`<url><loc>${esc(canonical(p))}</loc></url>`).join('')}</urlset>`);
await fs.writeFile(join(out,'robots.txt'),preview?'User-agent: *\nDisallow: /\n':`User-agent: *\nAllow: /\nSitemap: ${canonical('/sitemap.xml')}\n`);
await fs.writeFile(join(out,'_headers'),`/*\n  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n`);
}
console.log(`Built ${index.length} static pages. Largest lesson transfer (gzip, first visit): ${largest} bytes. ${cosmic?'Cosmic study bundle.':preview?'Preview only — set SITE_URL for production.':site.origin}`);
