(async function(){
'use strict';
const {boards,byId,match,suggest,daily,shuffled,points}=window.NoKrillionBank;
const KEY='cosmicNoKrillionV1', ROUND_MS=25000;
const game=document.querySelector('#game');
if(window.parent!==window)document.body.classList.add('is-embedded');
const $=id=>document.getElementById(id);
const esc=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const utcDay=()=>new Date().toISOString().slice(0,10);
const fmt=n=>n.toLocaleString('en-US');
let state={runs:{},practiceBest:0}, run, timer, selected='daily', slot, accountIsCurrent=()=>true;
const saveError=$('save-error');
const hasProgress=value=>value?.runs&&typeof value.runs==='object'&&!Array.isArray(value.runs);
const reportSaveError=()=>{saveError.hidden=false;};
try {
  let wrapperCloud;
  try { if(window.parent!==window)wrapperCloud=window.parent.CosmicCloudProfile; } catch (_) {}
  if(!wrapperCloud&&!window.CosmicCloudProfile){
    const source=new URL('../../../scripts/cosmic-cloud-profile.js?build=profile-sync-v8',document.baseURI);
    await new Promise(resolve=>{
      const script=document.createElement('script');
      script.onload=script.onerror=resolve;
      script.src=source.href;
      document.head.append(script);
    });
  }
  const cloud=wrapperCloud||window.CosmicCloudProfile;
  const openedAs=cloud?.local();
  accountIsCurrent=()=>{
    const current=cloud?.local();
    return openedAs?.username===current?.username&&openedAs?.account_token===current?.account_token;
  };
  if(!wrapperCloud&&cloud){
    if(!(await cloud.hydrateForLaunch()))throw new Error('account-not-approved');
    window.__COSMIC_SAVE_SURFACE_MOUNTED__=true;
  }
  slot=cloud?.openSaveSlot?.('nokrillion');
  const saved=slot?.read();
  // Preserve old unscoped saves in place. Do not upload one into a new
  // account-specific slot: there is no reliable record of who created it.
  if(hasProgress(saved))state=saved;
  else{
    const legacy=JSON.parse(localStorage.getItem(KEY));
    if(hasProgress(legacy)&&(Object.keys(legacy.runs).length||legacy.practiceBest)){
      state=legacy;
      slot=null;
    }
  }
} catch (_) { reportSaveError(); }
const valid=r=>r?.ids?.length===7 && r.ids.every(id=>byId.has(id)) && Array.isArray(r.results) && r.results.length<=7;
const save=()=>{
  if(!saveError.hidden)return;
  try{
    if(!accountIsCurrent())throw new Error('account-changed');
    if(slot)slot.write(state);
    else localStorage.setItem(KEY,JSON.stringify(state));
  }catch(_){reportSaveError();}
};
const stop=()=>clearInterval(timer);
const isUnlimited=()=>run?.mode==='unlimited';
const finishButton=()=>isUnlimited()?'<button id="finish">Finish climb</button>':'';
const score=r=>r.results.reduce((total,rank)=>total+points(rank),0);
function show(html,focus='main'){
  stop();
  document.body.dataset.screen=run?'climb':'home';
  document.body.style.setProperty('--climb',run?Math.min(1,score(run)/700):0);
  game.innerHTML='<section class="card">'+html+'</section>';
  if(focus==='main')game.focus({preventScroll:true});
  else $(focus)?.focus({preventScroll:true});
}
function home(){
  run=null;
  const saved=state.runs[utcDay()];
  const modes=[['daily','Daily','The daily climb'],['timed','Classic','The classic climb'],['unlimited','Unlimited','Keep climbing']];
  const dailyLabel=valid(saved)?saved.results.length===7?'View daily result':'Resume daily climb':'Begin ascent';
  show(`<div class="scene-title"><h1>NoKrillion</h1><p class="label" id="mode-title"></p>
    <p class="scene-line" id="mode-copy"></p></div><div class="scene-open" aria-hidden="true"></div>
    <div class="launch"><p class="save-note">${state.practiceBest?`Classic best: ${fmt(state.practiceBest)} / 700`:slot?'Progress saves automatically to Cosmic Cloud when online':'Your progress is saved on this device'}</p>
    <div class="actions" role="group" aria-label="Climb mode">${modes.map(([id,label])=>`<button type="button" data-climb="${id}">${label}</button>`).join('')}</div>
    <button id="launch" class="primary" type="button"></button>
    <p class="meta" id="mode-note"></p></div>`);
  function paintMode(){
    game.querySelectorAll('[data-climb]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.climb===selected)));
    $('mode-title').textContent=modes.find(([id])=>id===selected)[2];
    $('mode-copy').textContent=`${selected==='unlimited'?'Unlimited prompts':'7 prompts'} · 25 seconds each · common answers lift you higher`;
    $('mode-note').textContent=selected==='daily'?'Same prompts for everyone · resets at midnight UTC':selected==='unlimited'?'No round limit · finish when you want':'A fresh set of prompts · play as often as you like';
    $('launch').textContent=selected==='daily'?dailyLabel:'Begin ascent';
  }
  game.querySelectorAll('[data-climb]').forEach(button=>button.onclick=()=>{selected=button.dataset.climb;paintMode();});
  $('launch').onclick=()=>start(selected);
  paintMode();
}
function start(mode){
  const day=mode==='daily'?utcDay():null;
  const stored=day?state.runs[day]:null;
  if(valid(stored))run=stored;
  else {
    const pool=day?daily(day):shuffled(boards).slice(0,mode==='unlimited'?boards.length:7);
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
  if(!run.deadline){run.deadline=Date.now()+ROUND_MS;if(run.day)save();}
  show(`<div class="hud"><span>Round ${number}${isUnlimited()?'':' of 7'}</span><span>${fmt(score(run)*10)} m</span><span id="clock" role="timer">25 s</span></div>
    <progress id="air" value="25" max="25" aria-label="Time remaining"></progress>
    <h1>${esc(board.text.replace(/\.?$/,'.'))}</h1>
    <form id="guess-form"><label for="guess" class="hidden">Your answer</label><input id="guess" name="guess" aria-label="Your answer" placeholder="Type one answer…" maxlength="80" autocomplete="off" spellcheck="false" required><button class="primary" type="submit">Climb</button></form>
    <p id="feedback" role="status"></p><button id="skip">Skip round</button>${finishButton()}`,'guess');
  $('guess').oninput=()=>{$('feedback').textContent='';};
  $('guess-form').onsubmit=event=>{
    event.preventDefault();
    if(Date.now()>=run.deadline)return end(-1);
    const field=$('guess');
    if(!field.value.trim())return;
    const rank=match(board,field.value);
    if(rank>=0)return end(rank);
    const hint=suggest(board,field.value);
    if(hint){
      field.value=hint;field.focus();field.select();
      $('feedback').textContent=`Did you mean “${hint}”? Press Climb again to use it, or edit your answer.`;
      return;
    }
    $('feedback').textContent='Not on this board. Try another answer or a more specific wording.';
    field.select();
  };
  $('skip').onclick=()=>end(-1);
  if(isUnlimited())$('finish').onclick=finish;
  const tick=()=>{
    const ms=Math.max(0,run.deadline-Date.now());
    if(!ms)return end(-1);
    $('clock').textContent=Math.ceil(ms/1000)+' s';
    $('air').value=ms/1000;
  };
  timer=setInterval(tick,100);tick();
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
  show(`<p class="label">Round ${i+1}${isUnlimited()?'':' of 7'} · +${points(rank)} points</p>
    <h1>${rank===0?'You found the #1 answer!':rank<0?'No points this round.':`You found #${rank+1}: ${esc(board.board[rank][0])}.`}</h1>
    <p>${esc(board.text)} · Here’s the ranked answer board.</p>${answerList(board,rank)}
    <button id="next" class="primary">${i===6&&!isUnlimited()?'See results':'Next prompt'}</button>${finishButton()}`);
  $('next').onclick=()=>{
    run.reveal=false;if(run.day)save();
    if(isUnlimited()){
      if(run.results.length===run.ids.length){
        const last=run.ids.at(-1),pool=shuffled(boards);
        if(pool[0].id===last)pool.push(pool.shift());
        run.ids.push(...pool.map(board=>board.id));
      }
      round();
    }else if(run.results.length===7)finish();else round();
  };
  if(isUnlimited())$('finish').onclick=finish;
}
function finish(){
  const total=score(run), top=run.results.filter(rank=>rank===0).length;
  if(run.mode==='timed' && total>(state.practiceBest||0)){state.practiceBest=total;save();}
  show(`<p class="label">${run.day?'Daily climb · '+esc(run.day):isUnlimited()?'Unlimited climb':'Practice climb'}</p><h1>${fmt(total)}${isUnlimited()?'':' / 700'} points</h1>
    <p>${fmt(total*10)} m climbed · ${top} #1 answers in ${run.results.length} rounds</p>
    <div class="actions"><button id="share" class="primary">Share score</button><button id="again">${run.day?'Try practice':'Play again'}</button></div>
    <p id="share-status" role="status"></p><textarea id="share-copy" aria-label="Score text to copy" hidden readonly></textarea>
    <h2>Review answers</h2>${run.ids.slice(0,run.results.length).map((id,i)=>{
      const board=byId.get(id), rank=run.results[i];
      return `<details><summary>${esc(board.text)} — ${rank<0?'Skipped or timed out':`#${rank+1}, ${points(rank)} pts`}</summary>${answerList(board,rank)}</details>`;
    }).join('')}`);
  $('again').onclick=()=>start(run.day?'timed':run.mode);
  $('share').onclick=async()=>{
    const result=run;
    const text=`NoKrillion ${result.day||'practice'} · ${total}${result.mode==='unlimited'?' pts':'/700'} · ${fmt(total*10)} m\n${result.results.map(rank=>rank===0?'🟨':rank<0?'⬛':'🟦').join('')}`;
    try{await navigator.clipboard.writeText(text);if(run===result)$('share-status').textContent='Score copied.';}
    catch(_){if(run===result){const box=$('share-copy');box.hidden=false;box.value=text;box.select();}}
  };
}
$('home').onclick=home;
$('help').onclick=()=>$('rules').showModal();
home();
})();
