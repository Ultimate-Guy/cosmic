(()=>{'use strict';
if(window.__COSMIC_EXPANDED_COMMUNITY__)return;window.__COSMIC_EXPANDED_COMMUNITY__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const KEY='cosmicCloudAccountV1', $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function account(){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x?.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null}
async function call(action,extra={}){const a=account();if(!a)throw Error('Sign in to a Cosmic account to use this feature.');const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra,...a})});let d={};try{d=await r.json()}catch(_){}if(!r.ok||d.ok===false)throw Error(d.message||d.error||('Request failed ('+r.status+')'));return d}
function status(id,message,error=false){const n=$(id);if(n){n.textContent=message;n.classList.toggle('error',!!error);}}
async function loadSocialPrefs(){
 const d=await call('social_preferences_get'),p=d.preferences||{};
 $('social-share-games').checked=p.share_recent_games===true;
 $('social-share-achievements').checked=p.share_achievements===true;
 $('social-share-publications').checked=p.share_publications===true;
 $('social-pause').checked=p.paused===true;
 $('social-live-presence').checked=p.live_presence_enabled===true;
}
async function saveSocialPrefs(){
 const preferences={
   share_recent_games:$('social-share-games').checked,
   share_achievements:$('social-share-achievements').checked,
   share_publications:$('social-share-publications').checked,
   paused:$('social-pause').checked,
   live_presence_enabled:$('social-live-presence').checked
 };
 await call('social_preferences_save',{preferences});status('social-status','Saved. Activity sharing is opt-in and only visible to accepted friends.');
 await loadSocialFeed();
}
function relativeTime(ts){const age=Math.max(0,Date.now()-(Number(ts)||0));if(age<60000)return 'just now';if(age<3600000)return Math.floor(age/60000)+' min ago';if(age<86400000)return Math.floor(age/3600000)+' hr ago';return new Date(ts).toLocaleDateString();}
async function loadSocialFeed(){
 const host=$('social-activity-list');if(!host)return;
 host.textContent='Loading friends activity…';
 try{const d=await call('social_activity_feed',{limit:40});host.replaceChildren();
  if(!(d.items||[]).length){host.textContent='No recent friend activity to show. Friends must opt in before their activity appears.';return;}
  for(const row of d.items){
   const card=document.createElement('article');card.className='item';
   const name=row.display_name||row.username,details=row.details||{};
   let message=row.event_type==='game_played'?'played '+(details.game_name||'a game'):row.event_type==='achievement_unlocked'?'unlocked '+(details.title||'an achievement'):'published '+(details.title||'community content');
   if(details.kind==='quiz_pack')message='published a community quiz pack';
   const title=document.createElement('strong');title.textContent=name+' '+message;
   const date=document.createElement('small');date.textContent=relativeTime(row.created_at);
   const hide=document.createElement('button');hide.type='button';hide.textContent='Hide';hide.addEventListener('click',async()=>{hide.disabled=true;try{await call('social_activity_hide',{activity_id:row.id});await loadSocialFeed();}catch(e){hide.disabled=false;status('social-status',e.message,true);}});
   card.append(title,date,hide);host.appendChild(card);
  }
 }catch(e){host.textContent=e.message;status('social-status',e.message,true);}
}
async function loadDuelPacks(){
 const select=$('duel-pack');if(!select)return;
 const d=await call('quiz_pack_list');const packs=(d.packs||[]).filter(p=>p.status==='approved');
 select.replaceChildren(new Option('Select an approved quiz',''));
 packs.forEach(p=>select.add(new Option(p.title+' · '+(p.question_count||0)+' questions',p.id)));
}
function duelButton(label,action,id){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>action(id).catch(e=>status('duel-status',e.message,true)));return b}
async function loadDuels(){
 const host=$('duel-list');if(!host)return;host.textContent='Loading challenges…';
 try{const d=await call('quiz_challenge_list');host.replaceChildren();
  if(!(d.challenges||[]).length){host.textContent='No quiz duels yet. Challenge one of your accepted friends to start.';return;}
  for(const x of d.challenges){
   const card=document.createElement('article');card.className='item';
   const title=document.createElement('strong');title.textContent=(x.title||'Quiz')+' · '+x.status;
   const meta=document.createElement('p');meta.textContent='@'+x.challenger+' vs @'+x.opponent+' · '+(x.total||'Quiz')+' · '+relativeTime(x.created_at);
   card.append(title,meta);
   if(x.status==='pending'&&x.opponent===account()?.username){card.append(duelButton('Accept',id=>decideDuel(id,true),x.id),duelButton('Decline',id=>decideDuel(id,false),x.id));}
   else if(x.status==='accepted')card.append(duelButton('Open duel',openDuel,x.id));
   else if(x.status==='completed'){const score=document.createElement('p');score.textContent='Verified result: '+x.challenger_score+' – '+x.opponent_score;card.append(score);}
   else if(x.status==='pending'){const pending=document.createElement('small');pending.textContent='Waiting for your friend to accept.';card.append(pending);}
   host.appendChild(card);
  }
 }catch(e){host.textContent=e.message;status('duel-status',e.message,true);}
}
async function decideDuel(id,accept){await call(accept?'quiz_challenge_accept':'quiz_challenge_decline',{challenge_id:id});status('duel-status',accept?'Challenge accepted. Open it when you are ready to play.':'Challenge declined.');await loadDuels();}
async function createDuel(){
 const opponent=$('duel-opponent').value.trim().replace(/^@/,'');const pack_id=$('duel-pack').value;
 if(!opponent||!pack_id)throw Error('Choose an accepted friend and an approved quiz first.');
 const d=await call('quiz_challenge_create',{opponent,pack_id});$('duel-opponent').value='';
 status('duel-status','Challenge sent to @'+d.challenge.opponent+'. They must accept before either player can play.');
 await loadDuels();
}
async function openDuel(id){
 const d=await call('quiz_challenge_get',{challenge_id:id}),q=d.challenge,host=$('duel-play');host.hidden=false;host.replaceChildren();
 const heading=document.createElement('h3');heading.textContent=q.title+' · '+q.status;host.appendChild(heading);
 if(q.status==='completed'){const p=document.createElement('p');p.textContent='Final score · @'+q.challenger+': '+q.challenger_score+' · @'+q.opponent+': '+q.opponent_score+' / '+q.total;host.appendChild(p);return;}
 if(q.submitted){const p=document.createElement('p');p.textContent='Your answer set is submitted. Cosmic is waiting for the other player.';host.appendChild(p);return;}
 if(q.status!=='accepted'){host.textContent='This challenge is not ready to play yet.';return;}
 const form=document.createElement('form');form.id='duel-answer-form';
 for(const question of q.questions||[]){
  const field=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent=(question.position+1)+'. '+question.prompt;field.appendChild(legend);
  (question.choices||[]).forEach((choice,index)=>{const label=document.createElement('label');label.className='inline-check';const input=document.createElement('input');input.type='radio';input.name='q'+question.position;input.value=String(index);input.required=true;label.append(input,document.createTextNode(choice));field.appendChild(label);});
  form.appendChild(field);
 }
 const submit=document.createElement('button');submit.className='primary';submit.type='submit';submit.textContent='Submit my one attempt';form.appendChild(submit);
 form.addEventListener('submit',async event=>{event.preventDefault();const answers={};for(const question of q.questions){const choice=form.querySelector('input[name="q'+question.position+'"]:checked');if(!choice){status('duel-status','Answer every question before submitting.',true);return;}answers[String(question.position)]=Number(choice.value);}
  submit.disabled=true;try{const result=await call('quiz_challenge_submit',{challenge_id:id,answers});status('duel-status',result.complete?'Both players have finished. The verified score is available below.':'Answers submitted. You can only submit once; now wait for your friend.');await openDuel(id);await loadDuels();}catch(e){submit.disabled=false;status('duel-status',e.message,true);}
 });
 host.appendChild(form);host.scrollIntoView({behavior:'smooth',block:'center'});
}
function init(){
 if($('social-save')){
  $('social-save').addEventListener('click',()=>saveSocialPrefs().catch(e=>status('social-status',e.message,true)));
  $('social-refresh').addEventListener('click',()=>loadSocialFeed());
  $('social-clear').addEventListener('click',async()=>{if(!confirm('Clear your activity history?'))return;try{await call('social_activity_clear');await loadSocialFeed();status('social-status','Your activity history was cleared.')}catch(e){status('social-status',e.message,true)}});
  $('duel-create').addEventListener('click',()=>createDuel().catch(e=>status('duel-status',e.message,true)));
  $('duel-refresh').addEventListener('click',()=>loadDuels());
  Promise.all([loadSocialPrefs(),loadSocialFeed(),loadDuelPacks(),loadDuels()]).catch(e=>{status('social-status',e.message,true);status('duel-status',e.message,true)});
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('cosmic-account-changed',()=>{try{init()}catch(_){}});
})();