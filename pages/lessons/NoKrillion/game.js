(function(){
'use strict';
const {boards,byId,match,daily,shuffled,points}=window.NoKrillionBank;
const KEY='cosmicNoKrillionV1', ROUND_MS=25000;
const game=document.querySelector('#game');
const $=id=>document.getElementById(id);
const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const utcDay=()=>new Date().toISOString().slice(0,10);
const fmt=n=>n.toLocaleString('en-US');
let state={runs:{},practiceBest:0}, run, timer;
try {
  const stored=JSON.parse(localStorage.getItem(KEY));
  if(stored?.runs && typeof stored.runs==='object')state=stored;
} catch (_) {}
const valid=r=>r?.ids?.length===7 && r.ids.every(id=>byId.has(id)) && Array.isArray(r.results) && r.results.length<=7;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch(_){}};
const stop=()=>clearInterval(timer);
const score=r=>r.results.reduce((total,rank)=>total+points(rank),0);
function show(html,focus='main'){
  stop();
  game.innerHTML='<section class="card">'+html+'</section>';
  if(focus==='main')game.focus({preventScroll:true});
  else $(focus)?.focus({preventScroll:true});
}
function home(){
  run=null;
  const saved=state.runs[utcDay()];
  show(`<p class="label">The opposite of Krillion</p><h1>Guess the obvious.</h1>
    <p>Seven prompts. Put yourself in everyone else’s shoes and name the answer most people would think of first. The #1 answer is worth 100 points.</p>
    <p class="meta">Answer rankings are curated, not live survey results. Your progress stays in this browser.</p>
    <div class="actions"><button id="daily" class="primary">${valid(saved)?saved.results.length===7?'View daily result':'Resume daily climb':'Play daily climb'}</button>
    <button id="timed">Timed practice</button><button id="untimed">Untimed practice</button></div>
    <p class="meta">Daily puzzles reset at midnight UTC. Timed rounds give you 25 seconds; unlisted guesses don’t cost extra time.</p>
    ${state.practiceBest?`<p class="meta">Best timed practice: ${fmt(state.practiceBest)} / 700 points.</p>`:''}`);
  $('daily').onclick=()=>start('daily');
  $('timed').onclick=()=>start('timed');
  $('untimed').onclick=()=>start('untimed');
}
function start(mode){
  const day=mode==='daily'?utcDay():null;
  const stored=day?state.runs[day]:null;
  if(valid(stored))run=stored;
  else {
    const pool=day?daily(day):shuffled(boards).slice(0,7);
    run={mode,day,ids:pool.map(b=>b.id),results:[],deadline:null};
    if(day){state.runs[day]=run;save();}
  }
  if(run.results.length===7 && !run.reveal)finish();
  else if(run.reveal)reveal();
  else round();
}
function round(){
  const number=run.results.length+1;
  const board=byId.get(run.ids[number-1]);
  const timed=run.mode!=='untimed';
  if(timed && !run.deadline){run.deadline=Date.now()+ROUND_MS;if(run.day)save();}
  show(`<div class="hud"><span>Round ${number} of 7</span><span>${fmt(score(run)*10)} m</span>${timed?'<span id="clock"></span>':'<span>Untimed</span>'}</div>
    ${timed?'<progress id="air" value="25" max="25" aria-label="Time remaining"></progress>':''}
    <h1>${esc(board.text.replace(/\.?$/,'.'))}</h1>
    <form id="guess-form"><label for="guess" class="hidden">Your answer</label><input id="guess" name="guess" aria-label="Your answer" placeholder="Type one answer…" maxlength="80" autocomplete="off" spellcheck="false" required><button class="primary" type="submit">Submit</button></form>
    <p id="feedback" role="status"></p><button id="skip">Skip round</button>`,'guess');
  $('guess-form').onsubmit=event=>{
    event.preventDefault();
    if(timed && Date.now()>=run.deadline)return end(-1);
    const field=$('guess');
    if(!field.value.trim())return;
    const rank=match(board,field.value);
    if(rank>=0)return end(rank);
    $('feedback').textContent='Not on this board. Try another answer or a more specific wording.';
    field.select();
  };
  $('skip').onclick=()=>end(-1);
  if(timed){
    const tick=()=>{
      const ms=Math.max(0,run.deadline-Date.now());
      if(!ms)return end(-1);
      $('clock').textContent=Math.ceil(ms/1000)+' s';
      $('air').value=ms/1000;
    };
    timer=setInterval(tick,100);tick();
  }
}
function end(rank){
  run.results.push(rank);run.deadline=null;run.reveal=true;
  if(run.day)save();
  reveal();
}
function answerList(board,matched){
  return '<ol class="board">'+board.board.map(([answer],i)=>`<li${i===matched?' class="matched"':''}>${esc(answer)} <span>${points(i)} pts</span></li>`).join('')+'</ol>';
}
function reveal(){
  const i=run.results.length-1, rank=run.results[i], board=byId.get(run.ids[i]);
  show(`<p class="label">Round ${i+1} of 7 · +${points(rank)} points</p>
    <h1>${rank===0?'You found the #1 answer!':rank<0?'No points this round.':`You found #${rank+1}: ${esc(board.board[rank][0])}.`}</h1>
    <p>${esc(board.text)} · Here’s the ranked answer board.</p>${answerList(board,rank)}
    <button id="next" class="primary">${i===6?'See results':'Next prompt'}</button>`);
  $('next').onclick=()=>{
    run.reveal=false;if(run.day)save();
    if(run.results.length===7)finish();else round();
  };
}
function finish(){
  const total=score(run), top=run.results.filter(rank=>rank===0).length;
  if(run.mode==='timed' && total>(state.practiceBest||0)){state.practiceBest=total;save();}
  show(`<p class="label">${run.day?'Daily climb · '+esc(run.day):'Practice climb'}</p><h1>${fmt(total)} / 700 points</h1>
    <p>${fmt(total*10)} m climbed · ${top} of 7 #1 answers</p>
    <div class="actions"><button id="share" class="primary">Share score</button><button id="again">${run.day?'Try practice':'Play again'}</button></div>
    <p id="share-status" role="status"></p><textarea id="share-copy" aria-label="Score text to copy" hidden readonly></textarea>
    <h2>Review answers</h2>${run.ids.map((id,i)=>{
      const board=byId.get(id), rank=run.results[i];
      return `<details><summary>${esc(board.text)} — ${rank<0?'Skipped or timed out':`#${rank+1}, ${points(rank)} pts`}</summary>${answerList(board,rank)}</details>`;
    }).join('')}`);
  $('again').onclick=()=>start(run.day?'timed':run.mode);
  $('share').onclick=async()=>{
    const result=run;
    const text=`NoKrillion ${result.day||'practice'} · ${total}/700 · ${fmt(total*10)} m\n${result.results.map(rank=>rank===0?'🟨':rank<0?'⬛':'🟦').join('')}`;
    try{await navigator.clipboard.writeText(text);if(run===result)$('share-status').textContent='Score copied.';}
    catch(_){if(run===result){const box=$('share-copy');box.hidden=false;box.value=text;box.select();}}
  };
}
$('home').onclick=home;
home();
})();
