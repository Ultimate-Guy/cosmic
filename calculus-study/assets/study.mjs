import {correct,parseNumber,breakdown} from './core.mjs';
const items=root=>[...root.querySelectorAll('[data-item]')];
const fields=item=>[...item.querySelectorAll('input')];
const response=item=>item.dataset.type==='choice'?item.querySelector('input:checked')?.value||'':item.querySelector('input').value;
const check=item=>correct(response(item),item.dataset.key,item.dataset.type);
function feedback(item,message,state){
  const output=item.querySelector('.feedback');output.textContent=message;output.dataset.state=state;
}
function setResponse(item,value){
  if(typeof value!=='string'||value.length>64)return;
  if(item.dataset.type==='choice')fields(item).forEach(field=>{field.checked=field.value===value;});
  else item.querySelector('input').value=value;
}
const get=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{/* Storage is optional. */}};
const erase=key=>{try{localStorage.removeItem(key);}catch{/* Storage is optional. */}};
const missing=item=>item.dataset.type==='choice'?'Choose an option first.':'Enter an integer, decimal, or fraction.';
const mistake=item=>item.querySelector('input:checked')?.dataset.why;
const practice=document.querySelector('[data-practice]');
if(practice){
  const key=`limit-lab:v1:lesson:${practice.dataset.progressKey}`,saved=get(key)||{};
  const list=items(practice);
  const progress=practice.querySelector('[data-lesson-progress]');
  function updateProgress(){
    const completed=list.filter(item=>item.dataset.checked==='true'&&check(item)).length;
    progress.textContent=`Lesson progress: ${completed} of ${list.length} correct`;
  }
  function persist(){updateProgress();save(key,Object.fromEntries(list.map(item=>[item.dataset.item,{value:response(item),checked:item.dataset.checked==='true'}])));}
  for(const item of list){
    const show=()=>{
      const value=response(item),input=item.querySelector('input');
      if(!value.trim()||(item.dataset.type==='number'&&!Number.isFinite(parseNumber(value)))){
        feedback(item,missing(item),'error');if(item.dataset.type==='number')input.setAttribute('aria-invalid','true');return false;
      }
      input.removeAttribute('aria-invalid');
      if(check(item))feedback(item,'Correct. You can open the reasoning to compare methods.','ok');
      else feedback(item,mistake(item)?`Not quite. Look for this misconception: ${mistake(item)}.`:'Not quite. Try again or open the reasoning.','error');
      return true;
    };
    const state=saved[item.dataset.item];
    if(state){setResponse(item,state.value);if(state.checked){item.dataset.checked='true';show();}}
    const handle=()=>{item.dataset.checked=String(show());persist();};
    fields(item).forEach(input=>{input.disabled=false;input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');item.dataset.checked='false';feedback(item,'','');persist();});});
    item.querySelector('[data-check]').addEventListener('click',handle);
    item.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input[type="text"]')){event.preventDefault();handle();}});
  }
  updateProgress();
}
const exam=document.querySelector('[data-exam]');
if(exam){
  const list=items(exam),questions=exam.querySelector('[data-exam-questions]'),submit=exam.querySelector('[data-submit]'),results=exam.querySelector('[data-results]'),startBtn=exam.querySelector('[data-start]'),untimed=exam.querySelector('[data-untimed]'),timer=exam.querySelector('[data-timer]'),status=exam.querySelector('[data-exam-status]');
  const key='limit-lab:v1:exam';let state=null, interval=null, lastWarning='';
  function persist(){state.answers=list.map(response);save(key,state);}
  function setMode(active){
    startBtn.hidden=untimed.hidden=Boolean(state);submit.hidden=!active;results.hidden=active||!state;questions.hidden=!state;
    timer.hidden=!active||state?.mode!=='timed';
    for(const item of list){
      fields(item).forEach(field=>field.disabled=!active);
      const reasoning=item.querySelector('details');reasoning.hidden=active;reasoning.open=false;
    }
  }
  function writeBreakdown(report){
    results.querySelector('[data-score]').textContent=`${report.score} / ${report.total} correct (${Math.round(100*report.score/report.total)}%).`;
    const block=results.querySelector('[data-breakdown]');block.replaceChildren();
    for(const [heading,rows,prefix] of [['By unit',report.units,'Unit '],['By skill',report.skills,'']]){
      const section=document.createElement('section'),h=document.createElement('h3'),list=document.createElement('ul');h.textContent=heading;
      for(const [name,stats] of Object.entries(rows)){
        const entry=document.createElement('li');entry.textContent=`${prefix}${name}: ${stats.score} / ${stats.total}`;list.append(entry);
      }
      section.append(h,list);block.append(section);
    }
  }
  function finish(expired=false,focus=true){
    if(!state)return;
    clearInterval(interval);state.finished=true;state.expired=expired;persist();setMode(false);
    status.textContent=expired?'Time is up. Your exam was submitted.':'Exam submitted.';
    const report=breakdown(list.map(item=>{
      const ok=check(item),value=response(item),why=mistake(item);
      feedback(item,ok?'Correct.':!value.trim()?'Unanswered.':why?`Incorrect. Misconception: ${why}.`:'Incorrect.',''+(ok?'ok':'error'));
      return {ok,unit:item.dataset.unit,skill:item.dataset.skill};
    }));
    writeBreakdown(report);if(focus)results.focus();
  }
  function tick(){
    if(!state||state.finished||state.mode!=='timed')return;
    const remaining=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));
    if(!remaining){finish(true);return;}
    timer.textContent=`Time left: ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
    const warning=remaining<=60?'One minute or less remaining.':remaining<=300?'Five minutes or less remaining.':'';
    if(warning&&warning!==lastWarning){status.textContent=warning;lastWarning=warning;}
  }
  function start(mode){
    lastWarning='';state={mode,deadline:mode==='timed'?Date.now()+2700000:null,finished:false};persist();setMode(true);
    status.textContent=mode==='timed'?'Timed exam started.':'Untimed practice started.';
    if(mode==='timed'){tick();interval=setInterval(tick,250);}fields(list[0])[0].focus();
  }
  startBtn.addEventListener('click',()=>start('timed'));untimed.addEventListener('click',()=>start('untimed'));
  submit.addEventListener('click',()=>{
    tick();if(!state||state.finished)return;
    const empty=list.filter(item=>!response(item).trim()).length;if(empty&&!window.confirm(`${empty} unanswered. Submit anyway?`))return;
    if(!state.finished)finish(state.mode==='timed'&&Date.now()>=state.deadline);
  });
  for(const [i,item] of list.entries()) item.addEventListener('input',()=>{if(state&&!state.finished){if(state.mode==='timed'&&Date.now()>=state.deadline)setResponse(item,state.answers[i]);tick();if(!state.finished)persist();}});
  exam.querySelector('[data-reset]').addEventListener('click',()=>{
    clearInterval(interval);erase(key);state=null;status.textContent='';
    for(const item of list){setResponse(item,'');feedback(item,'','');}
    setMode(false);startBtn.focus();
  });
  const saved=get(key);
  if(['timed','untimed'].includes(saved?.mode)&&Array.isArray(saved.answers)&&(saved.mode==='untimed'||Number.isFinite(saved.deadline))){
    state=saved;list.forEach((item,i)=>setResponse(item,state.answers[i]));
    if(state.finished)finish(Boolean(state.expired),false);
    else {setMode(true);if(state.mode==='timed'){tick();if(!state.finished)interval=setInterval(tick,250);}}
  } else setMode(false);
}
document.documentElement.classList.add('enhanced');
