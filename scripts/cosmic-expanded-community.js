(()=>{'use strict';
if(window.__COSMIC_EXPANDED_COMMUNITY__)return;window.__COSMIC_EXPANDED_COMMUNITY__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const KEY='cosmicCloudAccountV1', $=id=>document.getElementById(id);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let latestHandoffItems=new Map();
function account(){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x?.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null}
async function call(action,extra={}){const a=account();if(!a)throw Error('Sign in to a Cosmic account to use this feature.');const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra,...a})});let d={};try{d=await r.json()}catch(_){}if(!r.ok||d.ok===false)throw Error(d.message||d.error||('Request failed ('+r.status+')'));return d}
function status(id,message,error=false){const n=$(id);if(n){n.textContent=message;n.classList.toggle('error',!!error);}}
function syncLocalPresencePreference(enabled){
 try{
  const cloud=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');
  const session=String(localStorage.getItem('cosmicCurrentUserV1')||'').trim();
  const username=session&&session.toLowerCase()!=='guest'?session:String(cloud?.username||'').trim();
  if(!username)return;
  const key='cosmicProfile:'+username;
  const profile=JSON.parse(localStorage.getItem(key)||'{}');
  profile.presence_settings={...(profile.presence_settings||{}),live_presence_enabled:!!enabled};
  localStorage.setItem(key,JSON.stringify(profile));
 }catch(_){}
}
async function loadSocialPrefs(){
 const d=await call('social_preferences_get'),p=d.preferences||{};
 $('social-share-games').checked=p.share_recent_games===true;
 $('social-share-achievements').checked=p.share_achievements===true;
 $('social-share-publications').checked=p.share_publications===true;
 $('social-pause').checked=p.paused===true;
 $('social-live-presence').checked=p.live_presence_enabled===true;
 syncLocalPresencePreference($('social-live-presence').checked);
}
async function saveSocialPrefs(){
 const preferences={
   share_recent_games:$('social-share-games').checked,
   share_achievements:$('social-share-achievements').checked,
   share_publications:$('social-share-publications').checked,
   paused:$('social-pause').checked,
   live_presence_enabled:$('social-live-presence').checked
 };
 await call('social_preferences_save',{preferences});
 syncLocalPresencePreference(preferences.live_presence_enabled);
 status('social-status','Saved. Activity sharing is opt-in and only visible to accepted friends.');
 await loadSocialFeed();
}
async function markQuestObjective(objectiveId,claimId){
 const identity=account();
 if(!identity)return;
 const week=Math.floor(Date.now()/604800000);
 const key='cosmicQuestClaimsV1:'+String(identity.username).toLowerCase()+':'+week;
 let claims={};try{claims=JSON.parse(localStorage.getItem(key)||'{}')}catch(_){}
 if(claims[claimId])return;
 const result=await call('quest-board-update',{objective_id:objectiveId,increment:1});
 if(result.ok){claims[claimId]=true;localStorage.setItem(key,JSON.stringify(claims));}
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
function updateCommunityManagerControls(selectId,buttonId){
 const select=$(selectId),button=$(buttonId);
 const role=String(select?.selectedOptions?.[0]?.dataset.role||'member').toLowerCase();
 const canManage=['owner','admin','mod'].includes(role);
 if(button)button.disabled=!canManage;
 const panel=button?.closest('.item');
 if(panel)panel.classList.toggle('community-read-only',!canManage);
}
function bindOnce(el,event,handler,flag='cosmicBound'){
 if(!el||el.dataset?.[flag]==='1')return;
 if(el.dataset)el.dataset[flag]='1';
 el.addEventListener(event,handler);
}
function init(){
 if($('social-save')){
  bindOnce($('social-save'),'click',()=>saveSocialPrefs().catch(e=>status('social-status',e.message,true)));
  bindOnce($('social-refresh'),'click',()=>loadSocialFeed());
  bindOnce($('social-clear'),'click',async()=>{if(!confirm('Clear your activity history?'))return;try{await call('social_activity_clear');await loadSocialFeed();status('social-status','Your activity history was cleared.')}catch(e){status('social-status',e.message,true)}});
  bindOnce($('duel-create'),'click',()=>createDuel().catch(e=>status('duel-status',e.message,true)));
  bindOnce($('duel-refresh'),'click',()=>loadDuels());
  Promise.all([loadSocialPrefs(),loadSocialFeed(),loadDuelPacks(),loadDuels()]).catch(e=>{status('social-status',e.message,true);status('duel-status',e.message,true)});
 }
 
 // Community Events initialization
 if($('events-community-select')){
  bindOnce($('events-community-select'),'change',()=>{updateCommunityManagerControls('events-community-select','event-create');loadCommunityEvents();});
  bindOnce($('event-create'),'click',()=>createCommunityEvent().catch(e=>status('events-status',e.message,true)));
  bindOnce($('events-refresh'),'click',()=>loadCommunityEvents());
  loadCommunityListForEvents();
 }
 
 // Community Polls initialization
 if($('polls-community-select')){
  bindOnce($('polls-community-select'),'change',()=>{updateCommunityManagerControls('polls-community-select','poll-create');loadCommunityPolls();});
  bindOnce($('poll-create'),'click',()=>createCommunityPoll().catch(e=>status('polls-status',e.message,true)));
  loadCommunityListForPolls();
 }
 
 // Handoff initialization
 if($('handoff-inbox')){
  const inbox=$('handoff-inbox');
  bindOnce($('send-handoff'),'click',()=>sendHandoff().catch(e=>status('handoff-status',e.message,true)));
  bindOnce($('handoff-refresh'),'click',()=>loadHandoffInbox());
  if(inbox.tagName==='SELECT'&&inbox.dataset.handoffBound!=='1'){
   inbox.dataset.handoffBound='1';
   inbox.addEventListener('change',async()=>{
    const item=latestHandoffItems.get(inbox.value);
    if(!item){inbox.value='';return;}
    try{
     const url=new URL(String(item.url||''));
     if(url.protocol!=='https:'||url.username||url.password)throw new Error('This Handoff item does not contain a supported secure link.');
     window.open(url.href,'_blank','noopener,noreferrer');
     if(!item.read_at)await call('handoff-mark-read',{id:item.id});
    }catch(error){status('handoff-status',error.message,true);}
    inbox.value='';
    await loadHandoffInbox();
   });
  }
  loadHandoffInbox();
 }
}

// Community Events functions
async function loadCommunityListForEvents(){
 const select=$('events-community-select');if(!select)return;
 if($('community-events-section'))$('community-events-section').hidden=false;
 try{
  const data=await call('community-list');
  const communities=data.communities||[];
  const previous=select.value;
  select.replaceChildren(new Option(communities.length?'Select a community...':'No communities yet — join or create one in Cosmic Chat',''));
  for(const community of communities){
   const option=new Option(community.name,community.id);
   option.dataset.role=String(community.role||'member');
   select.add(option);
  }
  if(previous&&communities.some(c=>c.id===previous))select.value=previous;
  else if(communities.length===1)select.value=communities[0].id;
  updateCommunityManagerControls('events-community-select','event-create');
  if(select.value)await loadCommunityEvents();
  else if(!communities.length)status('events-status','Join or create a community in Cosmic Chat to schedule or RSVP to events.');
 }catch(error){status('events-status',error.message,true);}
}
async function loadCommunityEvents(){
 const select=$('events-community-select');if(!select)return;
 const communityId=select.value;
 if(!communityId){
  $('events-list').textContent='';
  $('events-past-list').textContent='';
  return;
 }
 if($('community-events-section'))$('community-events-section').hidden=false;
 try{
  // Load upcoming events
  const d=await call('community-event-list',{community_id:communityId,include_past:false});
  renderEventsList(d.events||[],'events-list',communityId,false);
  
  // Load past events
  const dPast=await call('community-event-list',{community_id:communityId,include_past:true});
  const pastEvents=dPast.events?.filter(e=>e.start_time<=Date.now())||[];
  renderEventsList(pastEvents,'events-past-list',communityId,true);
 }catch(e){status('events-status',e.message,true);}
}

function renderEventsList(events,containerId,communityId,isPast){
 const host=$(containerId);if(!host)return;
 host.replaceChildren();
 if(!events.length){
  host.textContent=isPast?'No past events.':'No upcoming events. Create one above!';
  return;
 }
 for(const e of events){
  const card=document.createElement('article');card.className='item';
  const start=new Date(e.start_time).toLocaleString();
  const end=e.end_time?new Date(e.end_time).toLocaleString():'';
  const rsvp=e.user_rsvp?` · You: ${e.user_rsvp}`:'';
  const capacity=e.attendance_limit?` · ${e.rsvp_counts?.going||0}/${e.attendance_limit} going`:'';
  const room=e.room_code?` · Room: ${e.room_code}`:'';
  const game=e.featured_game_name?` · Game: ${e.featured_game_name}`:'';
  const heading=document.createElement('strong');heading.textContent=String(e.title||'Community event');
  const meta=document.createElement('small');meta.textContent=`${start}${end?' - '+end:''}${game}${room}${capacity}${rsvp}`;
  const desc=document.createElement('p');desc.textContent=String(e.description||'');
  card.append(heading,document.createElement('br'),meta,desc);
  
  // Add RSVP buttons for upcoming events
  if(!isPast){
   const btns=document.createElement('div');btns.style.marginTop='8px';
   const statuses=['going','maybe','not_going'];
   for(const s of statuses){
    const btn=document.createElement('button');btn.type='button';btn.textContent=s.charAt(0).toUpperCase()+s.slice(1)+(e.user_rsvp===s?' ✓':'');btn.className=e.user_rsvp===s?'primary':'';
    btn.addEventListener('click',async()=>{
     try{await call('community-event-rsvp',{community_id:communityId,event_id:e.id,status:s});if(s==='going'){try{await markQuestObjective('attend-event','event:'+e.id)}catch(_){}}status('events-status',`RSVP: ${s}`);await loadCommunityEvents();}catch(e){status('events-status',e.message,true);}
    });
    btns.appendChild(btn);
   }
   card.appendChild(btns);
  }
  
  host.appendChild(card);
 }
}

async function createCommunityEvent(){
 const select=$('events-community-select');if(!select)return;
 const communityId=select.value;
 if(!communityId)throw Error('Select a community first.');
 const title=$('event-title').value.trim();
 const description=$('event-description').value.trim();
 const start=$('event-start').value;
 const end=$('event-end').value;
 const timeZone=$('event-timezone').value.trim()||'UTC';
 const featuredGameId=$('event-game-id').value.trim()||null;
 const featuredGameName=$('event-game-name').value.trim()||null;
 const roomCode=$('event-room-code').value.trim().toUpperCase()||null;
 const attendanceLimit=$('event-attendance').value?Number($('event-attendance').value):null;
 
 if(!title)throw Error('Event title is required.');
 if(!start)throw Error('Start time is required.');
 
 const startTime=new Date(start).getTime();
 const endTime=end?new Date(end).getTime():null;
 
 if(startTime<=Date.now())throw Error('Start time must be in the future.');
 if(endTime && endTime<=startTime)throw Error('End time must be after start time.');
 
 await call('community-event-create',{
  community_id:communityId,
  title,description,
  start_time:startTime,
  end_time:endTime,
  time_zone:timeZone,
  featured_game_id:featuredGameId,
  featured_game_name:featuredGameName,
  room_code:roomCode,
  attendance_limit:attendanceLimit
 });
 
 // Clear form
 $('event-title').value='';
 $('event-description').value='';
 $('event-start').value='';
 $('event-end').value='';
 $('event-game-id').value='';
 $('event-game-name').value='';
 $('event-room-code').value='';
 $('event-attendance').value='';
 
 status('events-status','Event created! Notifications sent to community members.');
 await loadCommunityEvents();
}

// Community Polls functions
async function loadCommunityListForPolls(){
 const select=$('polls-community-select');if(!select)return;
 if($('community-polls-section'))$('community-polls-section').hidden=false;
 try{
  const data=await call('community-list');
  const communities=data.communities||[];
  const previous=select.value;
  select.replaceChildren(new Option(communities.length?'Select a community...':'No communities yet — join or create one in Cosmic Chat',''));
  for(const community of communities){
   const option=new Option(community.name,community.id);
   option.dataset.role=String(community.role||'member');
   select.add(option);
  }
  if(previous&&communities.some(c=>c.id===previous))select.value=previous;
  else if(communities.length===1)select.value=communities[0].id;
  updateCommunityManagerControls('polls-community-select','poll-create');
  if(select.value)await loadCommunityPolls();
  else if(!communities.length)status('polls-status','Join or create a community in Cosmic Chat to view or create polls.');
 }catch(error){status('polls-status',error.message,true);}
}
async function loadCommunityPolls(){
 const select=$('polls-community-select');if(!select)return;
 const communityId=select.value;
 if(!communityId){
  $('polls-active-list').textContent='';
  $('polls-closed-list').textContent='';
  return;
 }
 $('community-polls-section').hidden=false;
 try{
  // Load active polls
  const d=await call('community-poll-list',{community_id:communityId,include_closed:false});
  renderPollsList(d.polls||[],'polls-active-list',communityId,false);
  
  // Load closed polls
  const dClosed=await call('community-poll-list',{community_id:communityId,include_closed:true});
  const closedPolls=dClosed.polls?.filter(p=>p.is_closed)||[];
  renderPollsList(closedPolls,'polls-closed-list',communityId,true);
 }catch(e){status('polls-status',e.message,true);}
}

function renderPollsList(polls,containerId,communityId,isClosed){
 const host=$(containerId);if(!host)return;
 host.replaceChildren();
 if(!polls.length){host.textContent=isClosed?'No closed polls.':'No active polls yet.';return;}
 const role=String($('polls-community-select')?.selectedOptions?.[0]?.dataset.role||'member').toLowerCase();
 const canManage=['owner','admin','mod'].includes(role);
 for(const poll of polls){
  const card=document.createElement('article');card.className='item';
  const heading=document.createElement('strong');heading.textContent=String(poll.question||'Community poll');
  const voteCounts=Array.isArray(poll.vote_counts)?poll.vote_counts:[];
  const totalVotes=voteCounts.reduce((sum,value)=>sum+(Number(value)||0),0);
  const meta=document.createElement('small');
  meta.textContent=' · '+totalVotes+' votes'+(poll.closes_at?' · Closes '+new Date(poll.closes_at).toLocaleString():'')+(poll.is_closed?' · CLOSED':'');
  card.append(heading,document.createElement('br'),meta);
  const options=Array.isArray(poll.options)?poll.options:[];
  options.forEach((option,index)=>{
   const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:8px;margin:8px 0';
   const label=document.createElement('span');label.style.flex='1';label.textContent=String(option);
   const bar=document.createElement('progress');bar.max=100;bar.value=totalVotes?Math.round((Number(voteCounts[index])||0)*100/totalVotes):0;
   const count=document.createElement('small');count.textContent=String(Number(voteCounts[index])||0)+' votes';
   row.append(label,bar,count);card.appendChild(row);
  });
  if(!isClosed&&!poll.is_closed){
   const actions=document.createElement('div');actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:12px';
   options.forEach((option,index)=>{
    const vote=document.createElement('button');vote.type='button';
    vote.textContent=poll.user_vote===index?'Voted · '+(index+1):'Vote '+(index+1);
    vote.className=poll.user_vote===index?'primary':'';
    vote.disabled=poll.user_vote!==undefined&&poll.user_vote!==null;
    vote.addEventListener('click',async()=>{
     vote.disabled=true;
     try{
      await call('community-poll-vote',{community_id:communityId,poll_id:poll.id,option_index:index});
      status('polls-status','Vote recorded.');await loadCommunityPolls();
     }catch(error){vote.disabled=false;status('polls-status',error.message,true);}
    });
    actions.appendChild(vote);
   });
   if(canManage){
    const close=document.createElement('button');close.type='button';close.textContent='Close Poll';
    close.addEventListener('click',async()=>{
     if(!confirm('Close this poll?'))return;
     close.disabled=true;
     try{
      await call('community-poll-close',{community_id:communityId,poll_id:poll.id});
      status('polls-status','Poll closed.');await loadCommunityPolls();
     }catch(error){close.disabled=false;status('polls-status',error.message,true);}
    });
    actions.appendChild(close);
   }
   card.appendChild(actions);
  }
  host.appendChild(card);
 }
}

async function createCommunityPoll(){
 const select=$('polls-community-select');if(!select)return;
 const communityId=select.value;
 if(!communityId)throw Error('Select a community first.');
 const question=$('poll-question').value.trim();
 const options=[];
 for(let i=1;i<=8;i++){
  const val=$(`poll-opt-${i}`).value.trim();
  if(val)options.push(val);
 }
 const closesAt=$('poll-closes').value?new Date($('poll-closes').value).getTime():null;
 
 if(!question)throw Error('Poll question is required.');
 if(options.length<2)throw Error('At least 2 options are required.');
 
 await call('community-poll-create',{
  community_id:communityId,
  question,
  options,
  closes_at:closesAt
 });
 
 // Clear form
 $('poll-question').value='';
 for(let i=1;i<=8;i++)$(`poll-opt-${i}`).value='';
 $('poll-closes').value='';
 
 status('polls-status','Poll created! Notifications sent to community members.');
 await loadCommunityPolls();
}

// Handoff functions
async function loadHandoffInbox(){
 const inbox=$('handoff-inbox');
 const select=inbox?.tagName==='SELECT'?inbox:null;
 const host=$('handoff-items')||(!select?inbox:null);
 if(!select&&!host)return;
 if(host)host.textContent='Loading your Handoff inbox…';
 if(select)select.replaceChildren(new Option('Select an item…',''));
 try{
  const data=await call('handoff-list');
  const handoffs=data.handoffs||[];
  latestHandoffItems=new Map(handoffs.map(item=>[String(item.id),item]));
  if(select){
   select.replaceChildren(new Option('Select an item…',''));
   handoffs.forEach(item=>select.add(new Option(String(item.title||'Cosmic item')+' · '+String(item.type||'link'),item.id)));
  }
  if(host){
   host.replaceChildren();
   if(!handoffs.length){
    host.textContent='No items in your Handoff inbox.';
   }else{
    for(const item of handoffs){
     const card=document.createElement('article');card.className='item';
     const title=document.createElement('strong');title.textContent=String(item.title||'Cosmic item');
     const meta=document.createElement('small');
     meta.textContent='Type: '+String(item.type||'link')+' · Sent '+new Date(item.created_at).toLocaleString()+' · Expires '+new Date(item.expires_at).toLocaleString()+' · '+(item.read_at?'Read':'Unread');
     const open=document.createElement('a');open.className='play-btn';open.textContent='Open';
     let safeHref='#';
     try{const u=new URL(String(item.url||''));if(u.protocol==='https:'&&!u.username&&!u.password)safeHref=u.href;}catch(_){}
     open.href=safeHref;
     if(safeHref==='#'){open.setAttribute('aria-disabled','true');}else{open.target='_blank';open.rel='noopener noreferrer';}
     open.style.cssText='display:inline-block;margin:8px 8px 0 0';
     const actions=document.createElement('div');actions.style.marginTop='8px';
     if(!item.read_at){
      const read=document.createElement('button');read.type='button';read.textContent='Mark Read';
      read.addEventListener('click',async()=>{
       read.disabled=true;
       try{await call('handoff-mark-read',{id:item.id});await loadHandoffInbox();}
       catch(error){read.disabled=false;status('handoff-status',error.message,true);}
      });
      actions.appendChild(read);
     }
     const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Dismiss';
     dismiss.addEventListener('click',async()=>{
      dismiss.disabled=true;
      try{await call('handoff-dismiss',{id:item.id});await loadHandoffInbox();}
      catch(error){dismiss.disabled=false;status('handoff-status',error.message,true);}
     });
     actions.appendChild(dismiss);
     card.append(title,document.createElement('br'),meta,document.createElement('br'),open,actions);
     host.appendChild(card);
    }
   }
  }
 }catch(error){
  if(host)host.textContent=error.message||'Could not load your Handoff inbox.';
  status('handoff-status',error.message||'Could not load Handoff.',true);
 }
}

async function sendHandoff(){
 const url=$('handoff-url').value.trim();
 const title=$('handoff-title').value.trim();
 const type=$('handoff-type').value;
 
 if(!url || !url.startsWith('https://'))throw Error('URL must be HTTPS.');
 if(!title)throw Error('Title is required.');
 
 await call('handoff-send',{url,title,type});
 
 // Clear form
 $('handoff-url').value='';
 $('handoff-title').value='';
 
 status('handoff-status','Sent to your devices! Check the Handoff inbox on other devices.');
 await loadHandoffInbox();
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('cosmic-account-changed',()=>{try{init()}catch(_){}});
})();